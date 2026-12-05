import { NextResponse } from 'next/server';
import {
  getPool,
  getPostgresEnvDiagnostics,
  getPostgresHostSummary,
  initDatabase,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const hostSummary = getPostgresHostSummary();
  const detectedEnvVars = getPostgresEnvDiagnostics();
  const pool = getPool();

  if (!pool) {
    return NextResponse.json(
      {
        ok: false,
        database: hostSummary,
        detectedEnvVars,
        error: 'No Postgres URL configured',
      },
      { status: 503 }
    );
  }

  try {
    await initDatabase();

    const [pingRes, colsRes, countsRes] = await Promise.all([
      pool.query('SELECT 1 AS ok'),
      pool.query(`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users'
        ORDER BY ordinal_position
      `),
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM public.users) AS users,
          (SELECT COUNT(*)::int FROM public.event_enrollments) AS event_enrollments,
          (SELECT COUNT(*)::int FROM public.home_showcase_config) AS home_showcase_config
      `),
    ]);

    return NextResponse.json({
      ok: Boolean(pingRes.rows[0]?.ok === 1),
      database: hostSummary,
      detectedEnvVars,
      counts: countsRes.rows[0],
      userColumnsCount: colsRes.rows.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        database: hostSummary,
        detectedEnvVars,
        error: err?.message || 'Database health check failed',
      },
      { status: 503 }
    );
  }
}
