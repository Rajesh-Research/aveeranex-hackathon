import pg from 'pg';

const { Pool } = pg;

function createPool(rawUrl, label) {
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(`Missing required environment variable for ${label}.`);
  }
  const parsed = new URL(rawUrl.trim());
  ['sslmode', 'workaround', 'pgbouncer', 'supa'].forEach((param) =>
    parsed.searchParams.delete(param)
  );
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const pool = new Pool({
    connectionString: parsed.toString(),
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 2,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 15000,
  });
  pool.on('error', (err) => {
    console.error(`[${label}] Unexpected pool error:`, err.message);
  });
  return { pool, host: parsed.hostname, port: parsed.port || '5432' };
}

async function getColumns(pool, tableName) {
  const res = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [tableName]
  );
  return res.rows.map((r) => r.column_name);
}

async function migrateUsers(sourcePool, targetPool) {
  const [srcCols, tgtCols] = await Promise.all([
    getColumns(sourcePool, 'users'),
    getColumns(targetPool, 'users'),
  ]);
  const tgtSet = new Set(tgtCols);
  const sharedCols = srcCols.filter((c) => tgtSet.has(c));
  if (sharedCols.length === 0) {
    throw new Error('No shared columns found in public.users.');
  }

  const res = await sourcePool.query(
    `SELECT ${sharedCols.map((c) => `"${c}"`).join(', ')} FROM public.users ORDER BY created_at ASC NULLS LAST`
  );

  const nonConflictCols = sharedCols.filter((c) => c !== 'id' && c !== 'email');
  const colListSql = sharedCols.map((c) => `"${c}"`).join(', ');
  const placeholdersSql = sharedCols.map((_, idx) => `$${idx + 1}`).join(', ');
  const updateSql = nonConflictCols
    .map((c) => `"${c}" = EXCLUDED."${c}"`)
    .join(', ');

  const query = `
    INSERT INTO public.users (${colListSql})
    VALUES (${placeholdersSql})
    ON CONFLICT (email) DO UPDATE SET ${updateSql}
  `;

  let migrated = 0;
  for (const row of res.rows) {
    const values = sharedCols.map((c) => row[c] ?? null);
    await targetPool.query(query, values);
    migrated += 1;
  }
  console.log(`[users] Migrated/verified ${migrated} / ${res.rows.length} rows.`);
  return { sourceCount: res.rows.length, migrated };
}

async function migrateTableByKey(sourcePool, targetPool, tableName, conflictKey, orderBy) {
  const [srcCols, tgtCols] = await Promise.all([
    getColumns(sourcePool, tableName),
    getColumns(targetPool, tableName),
  ]);
  const tgtSet = new Set(tgtCols);
  const sharedCols = srcCols.filter((c) => tgtSet.has(c));
  if (sharedCols.length === 0) {
    console.log(`[${tableName}] Skipped (no shared columns found).`);
    return { sourceCount: 0, migrated: 0 };
  }

  const res = await sourcePool.query(
    `SELECT ${sharedCols.map((c) => `"${c}"`).join(', ')} FROM public."${tableName}" ORDER BY ${orderBy}`
  );

  const updateCols = sharedCols.filter((c) => c !== conflictKey);
  const colListSql = sharedCols.map((c) => `"${c}"`).join(', ');
  const placeholdersSql = sharedCols.map((_, idx) => `$${idx + 1}`).join(', ');
  const updateSql = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');

  const query = `
    INSERT INTO public."${tableName}" (${colListSql})
    VALUES (${placeholdersSql})
    ON CONFLICT ("${conflictKey}") DO UPDATE SET ${updateSql}
  `;

  let migrated = 0;
  for (const row of res.rows) {
    const values = sharedCols.map((c) => row[c] ?? null);
    await targetPool.query(query, values);
    migrated += 1;
  }
  console.log(`[${tableName}] Migrated/verified ${migrated} / ${res.rows.length} rows.`);
  return { sourceCount: res.rows.length, migrated };
}

async function main() {
  const sourceUrl = process.env.SOURCE_POSTGRES_URL;
  const targetUrl = process.env.TARGET_POSTGRES_URL || process.env.SUPABASE_POSTGRES_URL;

  const source = createPool(sourceUrl, 'SOURCE (Neon)');
  const target = createPool(targetUrl, 'TARGET (Supabase)');

  try {
    console.log(`Connecting SOURCE (${source.host}:${source.port}) -> TARGET (${target.host}:${target.port})...`);
    await source.pool.query('SELECT 1');
    await target.pool.query('SELECT 1');

    const usersResult = await migrateUsers(source.pool, target.pool);
    const enrollmentsResult = await migrateTableByKey(
      source.pool,
      target.pool,
      'event_enrollments',
      'id',
      'created_at ASC NULLS LAST'
    );
    const showcaseResult = await migrateTableByKey(
      source.pool,
      target.pool,
      'home_showcase_config',
      'event_key',
      'event_key ASC'
    );

    const summaryRes = await target.pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM public.users) AS users,
        (SELECT COUNT(*)::int FROM public.event_enrollments) AS event_enrollments,
        (SELECT COUNT(*)::int FROM public.home_showcase_config) AS home_showcase_config
    `);

    console.log('Migration complete:', {
      usersResult,
      enrollmentsResult,
      showcaseResult,
      targetTotals: summaryRes.rows[0],
    });
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([source.pool.end(), target.pool.end()]);
  }
}

main();
