import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';
import { getAuthUserFromRequest } from '@/lib/auth';
import { isSuperAdminUser } from '@/lib/eventStatus';
import {
  createPoolForPostgresUrl,
  getPool,
  initDatabase,
  resolveSourceMigrationUrl,
} from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function getSharedColumns(
  sourcePool: Pool,
  targetPool: Pool,
  tableName: string
): Promise<string[]> {
  const query = `
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = $1
    ORDER BY ordinal_position
  `;
  const [srcRes, tgtRes] = await Promise.all([
    sourcePool.query(query, [tableName]),
    targetPool.query(query, [tableName]),
  ]);
  const tgtSet = new Set(tgtRes.rows.map((r: any) => String(r.column_name)));
  return srcRes.rows
    .map((r: any) => String(r.column_name))
    .filter((c) => tgtSet.has(c));
}

function buildMultiRowPlaceholders(rowCount: number, colCount: number): string {
  const groups: string[] = [];
  for (let r = 0; r < rowCount; r++) {
    const rowParams: string[] = [];
    for (let c = 0; c < colCount; c++) {
      rowParams.push(`$${r * colCount + c + 1}`);
    }
    groups.push(`(${rowParams.join(', ')})`);
  }
  return groups.join(', ');
}

export async function POST(request: NextRequest) {
  const caller = await getAuthUserFromRequest(request);
  if (!caller) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  if (!isSuperAdminUser(caller)) {
    return NextResponse.json(
      { error: 'Forbidden. Only Super Admins can run Neon-to-Supabase data migration.' },
      { status: 403 }
    );
  }

  const sourceCfg = resolveSourceMigrationUrl();
  if (!sourceCfg) {
    return NextResponse.json(
      { ok: false, error: 'No secondary/Neon Postgres URL found in environment.' },
      { status: 404 }
    );
  }

  const targetPool = getPool();
  if (!targetPool) {
    return NextResponse.json(
      { ok: false, error: 'Target Supabase pool is not configured.' },
      { status: 503 }
    );
  }

  const sourcePool = createPoolForPostgresUrl(sourceCfg.url, 1);
  if (!sourcePool) {
    return NextResponse.json(
      { ok: false, error: 'Unable to initialize source Neon connection pool.' },
      { status: 500 }
    );
  }

  sourcePool.on('error', (err) => {
    console.error('Source Neon migration pool error:', err.message);
  });

  try {
    await initDatabase();

    try {
      await sourcePool.query('SELECT 1');
    } catch (connErr: any) {
      return NextResponse.json(
        {
          ok: false,
          stage: 'source_connect',
          source: {
            envKey: sourceCfg.envKey,
            host: sourceCfg.host,
            port: sourceCfg.port,
            provider: sourceCfg.provider,
          },
          error: connErr?.message || 'Unable to connect or read from Neon source database.',
        },
        { status: 503 }
      );
    }

    // 1. Migrate public.users (preserving valid bcrypt hashes and tracking id remap)
    const userCols = await getSharedColumns(sourcePool, targetPool, 'users');
    const idRemap = new Map<string, string>();
    let usersMigrated = 0;
    let sourceUsersCount = 0;

    if (userCols.length > 0) {
      const srcUsersRes = await sourcePool.query(
        `SELECT ${userCols.map((c) => `"${c}"`).join(', ')} FROM public.users ORDER BY created_at ASC NULLS LAST`
      );
      sourceUsersCount = srcUsersRes.rows.length;

      const dedupByEmail = new Map<string, any>();
      for (const row of srcUsersRes.rows) {
        const emailKey = String(row.email || '').trim().toLowerCase();
        if (emailKey) dedupByEmail.set(emailKey, row);
      }
      const uniqueRows = Array.from(dedupByEmail.values());
      const nonConflictCols = userCols.filter((c) => c !== 'id' && c !== 'email');
      const colListSql = userCols.map((c) => `"${c}"`).join(', ');
      const updateSetSql = nonConflictCols
        .map((c) =>
          c === 'password_hash'
            ? `"password_hash" = CASE WHEN EXCLUDED."password_hash" LIKE '$2%' THEN EXCLUDED."password_hash" ELSE public.users."password_hash" END`
            : `"${c}" = EXCLUDED."${c}"`
        )
        .join(', ');

      const CHUNK_SIZE = 20;
      for (let i = 0; i < uniqueRows.length; i += CHUNK_SIZE) {
        const chunk = uniqueRows.slice(i, i + CHUNK_SIZE);
        const values: any[] = [];
        for (const row of chunk) {
          for (const col of userCols) {
            values.push(row[col] ?? null);
          }
        }
        const placeholders = buildMultiRowPlaceholders(chunk.length, userCols.length);
        const upsertSql = `
          INSERT INTO public.users (${colListSql})
          VALUES ${placeholders}
          ON CONFLICT (email) DO UPDATE SET ${updateSetSql}
          RETURNING id, email
        `;
        const upRes = await targetPool.query(upsertSql, values);
        const emailToTargetId = new Map<string, string>(
          upRes.rows.map((r: any) => [String(r.email).trim().toLowerCase(), String(r.id)])
        );
        for (const row of chunk) {
          const tId = emailToTargetId.get(String(row.email).trim().toLowerCase());
          if (row.id && tId && String(row.id) !== tId) {
            idRemap.set(String(row.id), tId);
          }
        }
        usersMigrated += chunk.length;
      }
    }

    // 2. Migrate public.event_enrollments (applying user_id remap if needed)
    let enrollmentsMigrated = 0;
    let sourceEnrollmentsCount = 0;
    const enrCols = await getSharedColumns(sourcePool, targetPool, 'event_enrollments');
    if (enrCols.length > 0) {
      const srcEnrRes = await sourcePool.query(
        `SELECT ${enrCols.map((c) => `"${c}"`).join(', ')} FROM public.event_enrollments ORDER BY created_at ASC NULLS LAST`
      );
      sourceEnrollmentsCount = srcEnrRes.rows.length;

      const updateCols = enrCols.filter((c) => c !== 'id');
      const colListSql = enrCols.map((c) => `"${c}"`).join(', ');
      const updateSetSql = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');

      const CHUNK_SIZE = 20;
      for (let i = 0; i < srcEnrRes.rows.length; i += CHUNK_SIZE) {
        const chunk = srcEnrRes.rows.slice(i, i + CHUNK_SIZE);
        const values: any[] = [];
        for (const row of chunk) {
          for (const col of enrCols) {
            if (col === 'user_id' && row.user_id) {
              values.push(idRemap.get(String(row.user_id)) || row.user_id);
            } else {
              values.push(row[col] ?? null);
            }
          }
        }
        const placeholders = buildMultiRowPlaceholders(chunk.length, enrCols.length);
        await targetPool.query(
          `INSERT INTO public.event_enrollments (${colListSql})
           VALUES ${placeholders}
           ON CONFLICT (id) DO UPDATE SET ${updateSetSql}`,
          values
        );
        enrollmentsMigrated += chunk.length;
      }
    }

    // 3. Migrate public.home_showcase_config
    let showcaseMigrated = 0;
    let sourceShowcaseCount = 0;
    const scCols = await getSharedColumns(sourcePool, targetPool, 'home_showcase_config');
    if (scCols.length > 0) {
      const srcScRes = await sourcePool.query(
        `SELECT ${scCols.map((c) => `"${c}"`).join(', ')} FROM public.home_showcase_config ORDER BY event_key ASC`
      );
      sourceShowcaseCount = srcScRes.rows.length;

      const updateCols = scCols.filter((c) => c !== 'event_key');
      const colListSql = scCols.map((c) => `"${c}"`).join(', ');
      const updateSetSql = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');

      const CHUNK_SIZE = 20;
      for (let i = 0; i < srcScRes.rows.length; i += CHUNK_SIZE) {
        const chunk = srcScRes.rows.slice(i, i + CHUNK_SIZE);
        const values: any[] = [];
        for (const row of chunk) {
          for (const col of scCols) {
            values.push(row[col] ?? null);
          }
        }
        const placeholders = buildMultiRowPlaceholders(chunk.length, scCols.length);
        await targetPool.query(
          `INSERT INTO public.home_showcase_config (${colListSql})
           VALUES ${placeholders}
           ON CONFLICT (event_key) DO UPDATE SET ${updateSetSql}`,
          values
        );
        showcaseMigrated += chunk.length;
      }
    }

    const totalsRes = await targetPool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM public.users) AS users,
        (SELECT COUNT(*)::int FROM public.event_enrollments) AS event_enrollments,
        (SELECT COUNT(*)::int FROM public.home_showcase_config) AS home_showcase_config
    `);

    return NextResponse.json({
      ok: true,
      source: {
        envKey: sourceCfg.envKey,
        host: sourceCfg.host,
        port: sourceCfg.port,
        provider: sourceCfg.provider,
      },
      migrated: {
        users: { sourceCount: sourceUsersCount, migrated: usersMigrated },
        event_enrollments: { sourceCount: sourceEnrollmentsCount, migrated: enrollmentsMigrated },
        home_showcase_config: { sourceCount: sourceShowcaseCount, migrated: showcaseMigrated },
      },
      totals: totalsRes.rows[0],
    });
  } catch (err: any) {
    console.error('Neon-to-Supabase migration error:', err);
    return NextResponse.json(
      { ok: false, error: err?.message || 'Migration failed.' },
      { status: 500 }
    );
  } finally {
    await sourcePool.end().catch(() => {});
  }
}
