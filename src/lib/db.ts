import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import {
  User,
  EventEnrollment,
  HomeShowcaseItem,
  EventSocialLinks,
  CertificateStatus,
  CertificateRequestRecord,
  UserCategory,
  AwardLevel,
  TicketStatus,
  TicketTheme,
  TicketAttendanceMode,
} from './types';
import { isSameEvent, inferEventType, normalizeEventName } from './eventStatus';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'db.json');
const ENROLLMENTS_FILE = path.join(DB_DIR, 'enrollments.json');
const HOME_SHOWCASE_FILE = path.join(DB_DIR, 'home-showcase.json');
const CERT_REQUESTS_FILE = path.join(DB_DIR, 'cert-requests.json');

export class DatabaseUnavailableError extends Error {
  public readonly statusCode = 503;

  constructor(message = 'Database temporarily unavailable. Please try again shortly.') {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export interface HostTicketConfigSummary {
  id: string;
  name: string;
  role: 'user' | 'admin' | 'super_admin';
  category: UserCategory;
  assignedEvent?: string;
  presentedOn: string;
  ticketConfig?: string;
}

export interface HostCertTemplateSummary {
  id: string;
  name: string;
  role: 'user' | 'admin' | 'super_admin';
  category: UserCategory;
  assignedEvent?: string;
  presentedOn: string;
  certOrientation?: 'landscape' | 'portrait';
  certBgStyle?: string;
  certFontStyle?: string;
  certAccentColor?: string;
  certCustomTitle?: string;
  certHostSignatory?: string;
  certCustomLogoUrl?: string;
  certLogoPosition?: string;
  certCustomRibbonText?: string;
  certCustomBodyText?: string;
  certSignatures?: string;
}

export interface PublicApprovedRecord {
  id: string;
  name: string;
  category: UserCategory;
  awardLevel: AwardLevel;
  teamName?: string;
  college: string;
  organization: string;
  designation: string;
  specialization: string;
  topicTitle: string;
  presentedOn: string;
  certificateId: string;
  approvedAt: string;
}

// In-memory cache for fast reads and fallback (local dev without Postgres only)
let memoryUsers: User[] = [];
let memoryInitialized = false;
let memoryEnrollments: EventEnrollment[] = [];
let enrollmentsMemoryInitialized = false;

export interface HostCertOptionSummaryItem {
  id: string;
  optionType: string;
  label: string;
  description?: string;
}

const DB_READ_CACHE_TTL_MS = 60_000;
const DB_PUBLIC_CACHE_TTL_MS = 30_000;

const gDbCache = globalThis as typeof globalThis & {
  __avxDbReadCache?: {
    hostTicketConfigs?: { data: HostTicketConfigSummary[]; expiresAt: number };
    hostCertTemplates?: { data: HostCertTemplateSummary[]; expiresAt: number };
    hostCertOptionSummaries?: {
      data: Record<string, HostCertOptionSummaryItem[]>;
      expiresAt: number;
    };
    homeShowcase?: { data: HomeShowcaseItem[]; expiresAt: number };
    approvedPublic?: { data: PublicApprovedRecord[]; expiresAt: number };
  };
};

function getDbReadCache() {
  if (!gDbCache.__avxDbReadCache) {
    gDbCache.__avxDbReadCache = {};
  }
  return gDbCache.__avxDbReadCache;
}

export function invalidateDbReadCache(
  scope: 'all' | 'hostMeta' | 'showcase' | 'approved' = 'all'
) {
  const c = getDbReadCache();
  if (scope === 'all' || scope === 'hostMeta') {
    c.hostTicketConfigs = undefined;
    c.hostCertTemplates = undefined;
    c.hostCertOptionSummaries = undefined;
  }
  if (scope === 'all' || scope === 'showcase') {
    c.homeShowcase = undefined;
  }
  if (scope === 'all' || scope === 'approved') {
    c.approvedPublic = undefined;
  }
}
let memoryHomeShowcase: HomeShowcaseItem[] = [];
let homeShowcaseMemoryInitialized = false;
let memoryCertRequests: CertificateRequestRecord[] = [];
let certRequestsMemoryInitialized = false;

// Postgres connection pool
let pool: Pool | null = null;
let initPromise: Promise<void> | null = null;

interface PostgresEnvCandidate {
  envKey: string;
  url: string;
  host?: string;
  port?: string;
  provider: string;
  rank: number;
  order: number;
}

function detectPostgresProvider(host: string): string {
  if (host.includes('supabase.co') || host.includes('supabase.com')) return 'supabase';
  if (host.includes('neon.tech')) return 'neon';
  if (host === 'localhost' || host === '127.0.0.1') return 'local';
  return 'postgres';
}

function extractPostgresUrl(rawValue: string): string | null {
  const trimmed = rawValue.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  const match = trimmed.match(/postgres(?:ql)?:\/\/[^\s'"]+/i);
  if (!match) return null;
  const cleaned = match[0].replace(/['";]+$/, '').trim();
  return cleaned || null;
}

function collectPostgresEnvCandidates(): PostgresEnvCandidate[] {
  const primaryKeys = [
    'SUPABASE_POSTGRES_URL',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'DATABASE_URL',
    'POSTGRES_URL_NON_POOLING',
  ];
  const dynamicPattern =
    /(_POSTGRES_URL|_POSTGRES_PRISMA_URL|_DATABASE_URL|_POSTGRES_URL_NON_POOLING)$/i;

  const seenKeys = new Set<string>();
  const orderedKeys: string[] = [];

  for (const k of primaryKeys) {
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      orderedKeys.push(k);
    }
  }
  for (const k of Object.keys(process.env).sort()) {
    if (!seenKeys.has(k) && dynamicPattern.test(k)) {
      seenKeys.add(k);
      orderedKeys.push(k);
    }
  }

  const candidates: PostgresEnvCandidate[] = [];
  orderedKeys.forEach((envKey, order) => {
    const raw = process.env[envKey];
    const extracted = raw ? extractPostgresUrl(raw) : null;
    if (!extracted) return;
    try {
      const parsed = new URL(extracted);
      const host = parsed.hostname;
      const port = parsed.port || '5432';
      const provider = detectPostgresProvider(host);
      let rank = 3;
      if (provider === 'supabase') {
        if (host.includes('pooler.supabase.com') && port === '6543') {
          rank = 0;
        } else if (host.includes('pooler.supabase.com')) {
          rank = 1;
        } else {
          rank = 2;
        }
      }
      candidates.push({ envKey, url: extracted, host, port, provider, rank, order });
    } catch {
      candidates.push({ envKey, url: extracted, provider: 'unknown', rank: 4, order });
    }
  });

  candidates.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return candidates;
}

export function resolvePostgresUrl(): string | null {
  const candidates = collectPostgresEnvCandidates();
  return candidates.length > 0 ? candidates[0].url : null;
}

export function resolveSourceMigrationUrl(): {
  envKey: string;
  host?: string;
  port?: string;
  provider: string;
  url: string;
} | null {
  const candidates = collectPostgresEnvCandidates();
  const primary = candidates[0];
  if (!primary) return null;

  const secondary =
    candidates.find((c) => c.provider === 'neon') ||
    candidates.find(
      (c) =>
        c.provider !== 'supabase' &&
        (c.host !== primary.host || c.port !== primary.port)
    );

  if (!secondary) return null;
  return {
    envKey: secondary.envKey,
    host: secondary.host,
    port: secondary.port,
    provider: secondary.provider,
    url: secondary.url,
  };
}

export function createPoolForPostgresUrl(rawUrl: string, maxConnections = 3): Pool | null {
  try {
    const parsed = new URL(rawUrl);
    ['sslmode', 'workaround', 'pgbouncer', 'supa'].forEach((param) =>
      parsed.searchParams.delete(param)
    );
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const created = new Pool({
      connectionString: parsed.toString(),
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: maxConnections,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      allowExitOnIdle: true,
    });
    return created;
  } catch (err) {
    console.error('Error creating Postgres pool:', err);
    return null;
  }
}

export function getPostgresEnvDiagnostics(): Array<{
  envKey: string;
  host?: string;
  port?: string;
  provider: string;
}> {
  const results: Array<{
    envKey: string;
    host?: string;
    port?: string;
    provider: string;
  }> = collectPostgresEnvCandidates().map(({ envKey, host, port, provider }) => ({
    envKey,
    host,
    port,
    provider,
  }));
  const rawSupabase = process.env.SUPABASE_POSTGRES_URL;
  if (rawSupabase && rawSupabase.trim() && !extractPostgresUrl(rawSupabase)) {
    results.unshift({ envKey: 'SUPABASE_POSTGRES_URL', provider: 'invalid_format' });
  }
  return results;
}

export function getPostgresHostSummary(): {
  configured: boolean;
  envKey?: string;
  host?: string;
  port?: string;
  provider?: string;
} {
  const candidates = collectPostgresEnvCandidates();
  if (candidates.length === 0) return { configured: false };
  const top = candidates[0];
  return {
    configured: true,
    envKey: top.envKey,
    host: top.host,
    port: top.port,
    provider: top.provider,
  };
}

export function getPool(): Pool | null {
  const rawUrl = resolvePostgresUrl();
  if (!rawUrl) return null;
  if (!pool) {
    pool = createPoolForPostgresUrl(rawUrl, 3);
    if (pool) {
      pool.on('error', (err) => {
        console.error('Unexpected Postgres pool error:', err);
        pool = null;
        initPromise = null;
      });
    }
  }
  return pool;
}

function ensureDataDirectory() {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
  } catch (err) {
    console.error('Error creating data directory:', err);
  }
}

function loadUsersFromDisk(): User[] {
  try {
    ensureDataDirectory();
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error loading users from disk:', err);
  }
  return [];
}

function saveUsersToDisk(users: User[]) {
  if (process.env.VERCEL) return;
  try {
    ensureDataDirectory();
    fs.writeFileSync(DB_FILE, JSON.stringify(users, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving users to disk:', err);
  }
}

function loadEnrollmentsFromDisk(): EventEnrollment[] {
  try {
    ensureDataDirectory();
    if (fs.existsSync(ENROLLMENTS_FILE)) {
      const data = fs.readFileSync(ENROLLMENTS_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error loading enrollments from disk:', err);
  }
  return [];
}

function saveEnrollmentsToDisk(enrollments: EventEnrollment[]) {
  if (process.env.VERCEL) return;
  try {
    ensureDataDirectory();
    fs.writeFileSync(ENROLLMENTS_FILE, JSON.stringify(enrollments, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving enrollments to disk:', err);
  }
}

function initEnrollmentsMemory() {
  if (enrollmentsMemoryInitialized) return;
  memoryEnrollments = loadEnrollmentsFromDisk();
  enrollmentsMemoryInitialized = true;
}

function loadHomeShowcaseFromDisk(): HomeShowcaseItem[] {
  try {
    ensureDataDirectory();
    if (fs.existsSync(HOME_SHOWCASE_FILE)) {
      const data = fs.readFileSync(HOME_SHOWCASE_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    console.error('Error loading home showcase config from disk:', err);
  }
  return [];
}

function saveHomeShowcaseToDisk(items: HomeShowcaseItem[]) {
  if (process.env.VERCEL) return;
  try {
    ensureDataDirectory();
    fs.writeFileSync(HOME_SHOWCASE_FILE, JSON.stringify(items, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving home showcase config to disk:', err);
  }
}

function initHomeShowcaseMemory() {
  if (homeShowcaseMemoryInitialized) return;
  memoryHomeShowcase = loadHomeShowcaseFromDisk();
  homeShowcaseMemoryInitialized = true;
}

function rowToHomeShowcase(row: any): HomeShowcaseItem {
  return {
    eventKey: String(row.event_key || '').trim(),
    eventName: String(row.event_name || '').trim(),
    visibleOnHome: row.visible_on_home !== undefined ? Boolean(row.visible_on_home) : true,
    sortOrder: row.sort_order != null ? Number(row.sort_order) : 1000,
    certificatesEnabled: Boolean(row.certificates_enabled),
    socialLinkedinUrl: row.social_linkedin_url ? String(row.social_linkedin_url).trim() : undefined,
    socialInstagramUrl: row.social_instagram_url ? String(row.social_instagram_url).trim() : undefined,
    updatedBy: row.updated_by || undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
}

function rowToUser(row: any): User {
  return {
    id: row.id,
    name: row.name,
    teamName: row.team_name || undefined,
    email: row.email,
    contact: row.contact,
    college: row.college || undefined,
    location: row.location || undefined,
    state: row.state || undefined,
    country: row.country || undefined,
    pincode: row.pincode || undefined,
    topicTitle: row.topic_title || undefined,
    topicDomain: row.topic_domain || undefined,
    presentedOn: row.presented_on !== null && row.presented_on !== undefined ? row.presented_on : '',
    passwordHash: row.password_hash,
    role: row.role as 'user' | 'admin' | 'super_admin',
    category: (row.category || 'PARTICIPANT') as UserCategory,
    awardLevel: (row.award_level || 'PARTICIPATION') as AwardLevel,
    awardOrientation: (row.award_orientation || undefined) as 'landscape' | 'portrait' | undefined,
    runnerTheme: (row.runner_theme || undefined) as 'white' | 'black' | undefined,
    organization: row.organization || undefined,
    designation: row.designation || undefined,
    specialization: row.specialization || undefined,
    technicalResponsibility: row.technical_responsibility || undefined,
    committeeRole: row.committee_role || undefined,
    linkedinUrl: row.linkedin_url || undefined,
    canApproveCertificates: Boolean(row.can_approve_certificates),
    assignedEvent: row.assigned_event || undefined,
    eventRounds: row.event_rounds || undefined,
    eventDates: row.event_dates || undefined,
    eventPrizes: row.event_prizes || undefined,
    eventBannerUrl: row.event_banner_url || undefined,
    eventDescription: row.event_description || undefined,
    eventApproved: Boolean(row.event_approved),
    certOrientation: (row.cert_orientation || undefined) as 'landscape' | 'portrait' | undefined,
    certBgStyle: (row.cert_bg_style || undefined) as 'classic' | 'gold' | 'dark' | 'white' | undefined,
    certFontStyle: (row.cert_font_style || undefined) as 'royal' | 'modern' | 'classic' | undefined,
    certAccentColor: row.cert_accent_color || undefined,
    certCustomTitle: row.cert_custom_title || undefined,
    certHostSignatory: row.cert_host_signatory || undefined,
    certCustomLogoUrl: row.cert_custom_logo_url || undefined,
    certLogoPosition: (row.cert_logo_position || undefined) as 'left' | 'center' | 'right' | undefined,
    certCustomRibbonText: row.cert_custom_ribbon_text || undefined,
    certCustomBodyText: row.cert_custom_body_text || undefined,
    certSignatures: row.cert_signatures || undefined,
    submissionFileUrl: row.submission_file_url || undefined,
    hasSubmissionFile: Boolean(row.has_submission_file || row.submission_file_url),
    submissionFileName: row.submission_file_name || undefined,
    submissionFileSize: row.submission_file_size || undefined,
    submissionFileType: row.submission_file_type || undefined,
    submissionGithubUrl: row.submission_github_url || undefined,
    submissionNotes: row.submission_notes || undefined,
    submissionRound: row.submission_round || undefined,
    submissionStatus: row.submission_status || undefined,
    submissionFeedback: row.submission_feedback || undefined,
    scoreInnovation: row.score_innovation != null ? Number(row.score_innovation) : undefined,
    scoreTechnical: row.score_technical != null ? Number(row.score_technical) : undefined,
    scorePresentation: row.score_presentation != null ? Number(row.score_presentation) : undefined,
    scoreImpact: row.score_impact != null ? Number(row.score_impact) : undefined,
    leaderboardScore: row.leaderboard_score != null ? Number(row.leaderboard_score) : undefined,
    leaderboardRank: row.leaderboard_rank != null ? Number(row.leaderboard_rank) : undefined,
    isFinalist: Boolean(row.is_finalist),
    isLeaderboardPublished: Boolean(row.is_leaderboard_published),
    submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : undefined,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    certificateStatus: (row.certificate_status || 'NOT_REQUESTED') as CertificateStatus,
    certificateId: row.certificate_id || undefined,
    participationCertificateId: row.participation_certificate_id || undefined,
    certificateApprovedAt: row.certificate_approved_at
      ? new Date(row.certificate_approved_at).toISOString()
      : undefined,
    certificateApprovedBy: row.certificate_approved_by || undefined,
    rejectionReason: row.rejection_reason || undefined,
    resetPasswordToken: row.reset_password_token || undefined,
    resetPasswordExpires: row.reset_password_expires
      ? new Date(row.reset_password_expires).toISOString()
      : undefined,
    ticketId: row.ticket_id || undefined,
    ticketStatus: (row.ticket_status || 'NOT_ISSUED') as TicketStatus,
    ticketIssuedAt: row.ticket_issued_at
      ? new Date(row.ticket_issued_at).toISOString()
      : undefined,
    ticketIssuedBy: row.ticket_issued_by || undefined,
    ticketPassType: row.ticket_pass_type || undefined,
    ticketVenue: row.ticket_venue || undefined,
    ticketEventDate: row.ticket_event_date || undefined,
    ticketGate: row.ticket_gate || undefined,
    ticketTheme: (row.ticket_theme || undefined) as TicketTheme | undefined,
    eventType: row.event_type || undefined,
    ticketConfig: row.ticket_config || undefined,
    ticketAttendanceMode: (row.ticket_attendance_mode || undefined) as TicketAttendanceMode | undefined,
    ticketRemarks: row.ticket_remarks || undefined,
  };
}

function rowToEnrollment(row: any): EventEnrollment {
  return {
    id: row.id,
    userId: row.user_id,
    eventName: row.event_name,
    eventType: row.event_type || 'Hackathon',
    teamName: row.team_name || undefined,
    topicTitle: row.topic_title || undefined,
    topicDomain: row.topic_domain || undefined,
    contact: row.contact || undefined,
    ticketId: row.ticket_id || undefined,
    ticketStatus: (row.ticket_status || 'NOT_ISSUED') as TicketStatus,
    ticketIssuedAt: row.ticket_issued_at ? new Date(row.ticket_issued_at).toISOString() : undefined,
    ticketIssuedBy: row.ticket_issued_by || undefined,
    ticketPassType: row.ticket_pass_type || undefined,
    ticketVenue: row.ticket_venue || undefined,
    ticketEventDate: row.ticket_event_date || undefined,
    ticketGate: row.ticket_gate || undefined,
    ticketTheme: (row.ticket_theme || undefined) as TicketTheme | undefined,
    ticketConfig: row.ticket_config || undefined,
    ticketAttendanceMode: (row.ticket_attendance_mode || undefined) as TicketAttendanceMode | undefined,
    ticketRemarks: row.ticket_remarks || undefined,
    submissionFileUrl: row.submission_file_url || undefined,
    hasSubmissionFile: Boolean(row.has_submission_file || row.submission_file_url),
    submissionFileName: row.submission_file_name || undefined,
    submissionFileSize: row.submission_file_size || undefined,
    submissionFileType: row.submission_file_type || undefined,
    submissionGithubUrl: row.submission_github_url || undefined,
    submissionNotes: row.submission_notes || undefined,
    submissionRound: row.submission_round || undefined,
    submissionStatus: row.submission_status || undefined,
    submissionFeedback: row.submission_feedback || undefined,
    submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : undefined,
    scoreInnovation: row.score_innovation != null ? Number(row.score_innovation) : undefined,
    scoreTechnical: row.score_technical != null ? Number(row.score_technical) : undefined,
    scorePresentation: row.score_presentation != null ? Number(row.score_presentation) : undefined,
    scoreImpact: row.score_impact != null ? Number(row.score_impact) : undefined,
    leaderboardScore: row.leaderboard_score != null ? Number(row.leaderboard_score) : undefined,
    leaderboardRank: row.leaderboard_rank != null ? Number(row.leaderboard_rank) : undefined,
    isFinalist: Boolean(row.is_finalist),
    certificateStatus: (row.certificate_status || 'NOT_REQUESTED') as CertificateStatus,
    certificateId: row.certificate_id || undefined,
    participationCertificateId: row.participation_certificate_id || undefined,
    certificateApprovedAt: row.certificate_approved_at
      ? new Date(row.certificate_approved_at).toISOString()
      : undefined,
    certificateApprovedBy: row.certificate_approved_by || undefined,
    rejectionReason: row.rejection_reason || undefined,
    awardLevel: (row.award_level || 'PARTICIPATION') as AwardLevel,
    awardOrientation: (row.award_orientation || undefined) as 'landscape' | 'portrait' | undefined,
    runnerTheme: (row.runner_theme || undefined) as 'white' | 'black' | undefined,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
}

function initMemoryDatabase() {
  initEnrollmentsMemory();
  initHomeShowcaseMemory();
  if (memoryInitialized) return;

  let users = loadUsersFromDisk();
  const adminEmails = ['info@aveeranex.com', 'kvrkkumarphd@gmail.com', 'rajeshkumar.agile@gmail.com'];
  const adminPasswordHash = bcrypt.hashSync('aveeranex@123', 10);

  adminEmails.forEach((email, idx) => {
    const existing = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!existing) {
      const superAdmin: User = {
        id: `usr_admin_00${idx + 1}`,
        name: 'Dr. Rajesh Kumar (Director)',
        teamName: 'AVEERANEX Leadership',
        email: email,
        contact: '+91 9876543210',
        college: 'AVEERANEX Headquarters',
        location: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        pincode: '560001',
        topicTitle: 'AVEERANEX Innovate Hackathon 2026 Super Admin',
        topicDomain: 'Leadership & Research',
        presentedOn: "AVEERANEX INNOVATE ONLINE HACKATHON  Nov'26",
        passwordHash: adminPasswordHash,
        role: 'super_admin',
        category: 'ADMIN',
        canApproveCertificates: true,
        createdAt: '2026-11-20T10:00:00.000Z',
        certificateStatus: 'APPROVED',
        certificateId: `AVX-2026-NOV-ADMIN${idx > 0 ? idx + 1 : ''}`,
        certificateApprovedAt: '2026-11-22T10:00:00.000Z',
        certificateApprovedBy: 'SUPER_ADMIN',
      };
      users.unshift(superAdmin);
    } else {
      existing.role = 'super_admin';
      existing.category = 'ADMIN';
      existing.canApproveCertificates = true;
    }
  });

  // Ensure all users have category
  users.forEach((u) => {
    if (!u.category) {
      u.category = u.role === 'admin' || u.role === 'super_admin' ? 'ADMIN' : 'PARTICIPANT';
    }
    if (!u.awardLevel && u.category === 'PARTICIPANT') {
      u.awardLevel = 'PARTICIPATION';
    }
  });

  memoryUsers = users;
  saveUsersToDisk(users);
  memoryInitialized = true;
}

export async function initDatabase(): Promise<void> {
  initMemoryDatabase();

  const p = getPool();
  if (!p) return;

  if (!initPromise) {
    initPromise = (async () => {
      try {
        // Fast-path: 1 lightweight query per cold start when schema is already initialized
        const probeRes = await p.query(`
          SELECT
            to_regclass('public.users') IS NOT NULL AS has_users,
            to_regclass('public.event_enrollments') IS NOT NULL AS has_enrollments,
            to_regclass('public.home_showcase_config') IS NOT NULL AS has_showcase,
            EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'ticket_remarks'
            ) AS has_latest_user_col,
            EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'home_showcase_config' AND column_name = 'social_instagram_url'
            ) AS has_latest_showcase_col
        `);
        const flags = probeRes.rows[0];
        if (
          flags?.has_users &&
          flags?.has_enrollments &&
          flags?.has_showcase &&
          flags?.has_latest_user_col &&
          flags?.has_latest_showcase_col
        ) {
          return;
        }

        await p.query(`
          CREATE TABLE IF NOT EXISTS users (
            id VARCHAR(255) PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            team_name VARCHAR(255),
            email VARCHAR(255) UNIQUE NOT NULL,
            contact VARCHAR(100) NOT NULL,
            college VARCHAR(255),
            location VARCHAR(255),
            state VARCHAR(255),
            country VARCHAR(100),
            pincode VARCHAR(50),
            topic_title TEXT,
            topic_domain VARCHAR(255),
            presented_on VARCHAR(255) NOT NULL,
            password_hash TEXT NOT NULL,
            role VARCHAR(50) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            certificate_status VARCHAR(50) NOT NULL,
            certificate_id VARCHAR(100),
            certificate_approved_at TIMESTAMPTZ,
            certificate_approved_by VARCHAR(255),
            rejection_reason TEXT,
            reset_password_token TEXT,
            reset_password_expires TIMESTAMPTZ
          );
        `);

        // Execute each column addition individually to ensure 100% schema compliance across pools
        const columnMigrations = [
          "ALTER TABLE users ALTER COLUMN team_name DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN college DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN location DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN state DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN country DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN pincode DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN topic_title DROP NOT NULL",
          "ALTER TABLE users ALTER COLUMN topic_domain DROP NOT NULL",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS category VARCHAR(50) DEFAULT 'PARTICIPANT'",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS award_level VARCHAR(50) DEFAULT 'PARTICIPATION'",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS organization VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS designation VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS specialization VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS technical_responsibility TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS committee_role VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS linkedin_url TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS can_approve_certificates BOOLEAN DEFAULT FALSE",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_event VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_rounds VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_dates VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_prizes TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_banner_url TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_description TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_approved BOOLEAN DEFAULT FALSE",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_orientation VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_bg_style VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_font_style VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_accent_color VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_custom_title VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_host_signatory VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_custom_logo_url TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_logo_position VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_custom_ribbon_text VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_custom_body_text TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS cert_signatures TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS participation_certificate_id VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS award_orientation VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS runner_theme VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_file_url TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_file_name VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_file_size VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_file_type VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_github_url TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_notes TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_password_token TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_password_expires TIMESTAMPTZ",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_round VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_status VARCHAR(100) DEFAULT 'PENDING_REVIEW'",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS submission_feedback TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS score_innovation NUMERIC(5,2)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS score_technical NUMERIC(5,2)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS score_presentation NUMERIC(5,2)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS score_impact NUMERIC(5,2)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS leaderboard_score NUMERIC(5,2)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS leaderboard_rank INT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_finalist BOOLEAN DEFAULT FALSE",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_leaderboard_published BOOLEAN DEFAULT FALSE",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_id VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_status VARCHAR(50) DEFAULT 'NOT_ISSUED'",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_issued_at TIMESTAMPTZ",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_issued_by VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_pass_type VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_venue VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_event_date VARCHAR(255)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_gate VARCHAR(150)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_theme VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS event_type VARCHAR(100)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_config TEXT",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_attendance_mode VARCHAR(50)",
          "ALTER TABLE users ADD COLUMN IF NOT EXISTS ticket_remarks TEXT",
        ];

        for (const colSql of columnMigrations) {
          try {
            await p.query(colSql);
          } catch (colErr) {
            console.error('Column migration note:', colErr);
          }
        }

        // Check if super admins exist in Postgres (info@aveeranex.com, kvrkkumarphd@gmail.com, rajeshkumar.agile@gmail.com)
        const adminList = [
          { id: 'usr_admin_001', email: 'info@aveeranex.com', certId: 'AVX-2026-NOV-ADMIN' },
          { id: 'usr_admin_002', email: 'kvrkkumarphd@gmail.com', certId: 'AVX-2026-NOV-ADMIN2' },
          { id: 'usr_admin_003', email: 'rajeshkumar.agile@gmail.com', certId: 'AVX-2026-NOV-ADMIN3' },
        ];
        const adminPasswordHash = bcrypt.hashSync('aveeranex@123', 10);

        for (const adm of adminList) {
          await p.query(
            `INSERT INTO users (
               id, name, team_name, email, contact, college, location, state, country, pincode,
               topic_title, topic_domain, presented_on, password_hash, role, category, can_approve_certificates,
               certificate_status, certificate_id, certificate_approved_at, certificate_approved_by, created_at
             ) VALUES (
               $1, 'Dr. Rajesh Kumar (Director)', 'AVEERANEX Leadership', $2,
               '+91 9876543210', 'AVEERANEX Headquarters', 'Bengaluru', 'Karnataka', 'India', '560001',
               'AVEERANEX Innovate Hackathon 2026 Super Admin', 'Leadership & Research',
               'AVEERANEX INNOVATE ONLINE HACKATHON  Nov''26', $3, 'super_admin', 'ADMIN', true, 'APPROVED',
               $4, NOW(), 'SUPER_ADMIN', NOW()
             ) ON CONFLICT (email) DO UPDATE SET
                role = 'super_admin',
                category = 'ADMIN',
                can_approve_certificates = true`,
            [adm.id, adm.email, adminPasswordHash, adm.certId]
          );
        }

        // Migrate existing rows safely to Participant category without overwriting any data
        await p.query(`
          UPDATE users SET category = 'PARTICIPANT'
          WHERE (category IS NULL OR category = '') AND role = 'user';
          UPDATE users SET award_level = 'PARTICIPATION'
          WHERE (award_level IS NULL OR award_level = '') AND category = 'PARTICIPANT';
        `);

        // Migrate seed users from disk ONLY if not already present in Postgres (never overwrite live DB)
        const diskUsers = loadUsersFromDisk();
        for (const u of diskUsers) {
          if (u.email.toLowerCase() !== 'info@aveeranex.com') {
            await p.query(
              `INSERT INTO users (
                 id, name, team_name, email, contact, college, location, state, country, pincode,
                 topic_title, topic_domain, presented_on, password_hash, role, category, award_level,
                 organization, designation, specialization, technical_responsibility, committee_role,
                 can_approve_certificates, assigned_event,
                 certificate_status, certificate_id, certificate_approved_at, certificate_approved_by, created_at
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29)
               ON CONFLICT (email) DO NOTHING`,
              [
                u.id,
                u.name,
                u.teamName || null,
                u.email,
                u.contact,
                u.college || null,
                u.location || null,
                u.state || null,
                u.country || null,
                u.pincode || null,
                u.topicTitle || null,
                u.topicDomain || null,
                u.presentedOn,
                u.passwordHash,
                u.role,
                u.category || 'PARTICIPANT',
                u.awardLevel || 'PARTICIPATION',
                u.organization || null,
                u.designation || null,
                u.specialization || null,
                u.technicalResponsibility || null,
                u.committeeRole || null,
                Boolean(u.canApproveCertificates),
                u.assignedEvent || null,
                u.certificateStatus,
                u.certificateId || null,
                u.certificateApprovedAt || null,
                u.certificateApprovedBy || null,
                u.createdAt || new Date().toISOString(),
              ]
            ).catch(() => {});
          }
        }

        // Create multi-event enrollments table, home showcase config, indexes & RLS lockdown
        await p.query(`
          CREATE TABLE IF NOT EXISTS event_enrollments (
            id VARCHAR(255) PRIMARY KEY,
            user_id VARCHAR(255) NOT NULL,
            event_name VARCHAR(255) NOT NULL,
            event_type VARCHAR(100) NOT NULL DEFAULT 'Hackathon',
            team_name VARCHAR(255),
            topic_title TEXT,
            topic_domain VARCHAR(255),
            contact VARCHAR(100),
            ticket_id VARCHAR(100),
            ticket_status VARCHAR(50) NOT NULL DEFAULT 'NOT_ISSUED',
            ticket_issued_at TIMESTAMPTZ,
            ticket_issued_by VARCHAR(255),
            ticket_pass_type VARCHAR(100),
            ticket_venue VARCHAR(255),
            ticket_event_date VARCHAR(255),
            ticket_gate VARCHAR(150),
            ticket_theme VARCHAR(50),
            ticket_config TEXT,
            ticket_attendance_mode VARCHAR(50),
            ticket_remarks TEXT,
            submission_file_url TEXT,
            submission_file_name VARCHAR(255),
            submission_file_size VARCHAR(100),
            submission_file_type VARCHAR(100),
            submission_github_url TEXT,
            submission_notes TEXT,
            submission_round VARCHAR(100),
            submission_status VARCHAR(100) DEFAULT 'PENDING_REVIEW',
            submission_feedback TEXT,
            submitted_at TIMESTAMPTZ,
            score_innovation NUMERIC(5,2),
            score_technical NUMERIC(5,2),
            score_presentation NUMERIC(5,2),
            score_impact NUMERIC(5,2),
            leaderboard_score NUMERIC(5,2),
            leaderboard_rank INT,
            is_finalist BOOLEAN DEFAULT FALSE,
            certificate_status VARCHAR(50) NOT NULL DEFAULT 'NOT_REQUESTED',
            certificate_id VARCHAR(100),
            participation_certificate_id VARCHAR(100),
            certificate_approved_at TIMESTAMPTZ,
            certificate_approved_by VARCHAR(255),
            rejection_reason TEXT,
            award_level VARCHAR(50) DEFAULT 'PARTICIPATION',
            award_orientation VARCHAR(50),
            runner_theme VARCHAR(50),
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
          );

          CREATE INDEX IF NOT EXISTS idx_users_lower_email ON public.users (LOWER(email));
          CREATE INDEX IF NOT EXISTS idx_users_category ON public.users (category);
          CREATE INDEX IF NOT EXISTS idx_users_assigned_event ON public.users (assigned_event);
          CREATE INDEX IF NOT EXISTS idx_users_upper_certificate_id ON public.users (UPPER(certificate_id));
          CREATE INDEX IF NOT EXISTS idx_users_upper_ticket_id ON public.users (UPPER(ticket_id));
          CREATE INDEX IF NOT EXISTS idx_event_enrollments_user_id ON public.event_enrollments (user_id);
          CREATE INDEX IF NOT EXISTS idx_event_enrollments_upper_cert_id ON public.event_enrollments (UPPER(certificate_id));
          CREATE INDEX IF NOT EXISTS idx_event_enrollments_upper_ticket_id ON public.event_enrollments (UPPER(ticket_id));

          CREATE TABLE IF NOT EXISTS home_showcase_config (
            event_key VARCHAR(255) PRIMARY KEY,
            event_name VARCHAR(255) NOT NULL,
            visible_on_home BOOLEAN NOT NULL DEFAULT TRUE,
            sort_order INT NOT NULL DEFAULT 1000,
            certificates_enabled BOOLEAN NOT NULL DEFAULT FALSE,
            social_linkedin_url TEXT,
            social_instagram_url TEXT,
            updated_by VARCHAR(255),
            updated_at TIMESTAMPTZ DEFAULT NOW()
          );
          ALTER TABLE home_showcase_config ADD COLUMN IF NOT EXISTS certificates_enabled BOOLEAN NOT NULL DEFAULT FALSE;
          ALTER TABLE home_showcase_config ADD COLUMN IF NOT EXISTS social_linkedin_url TEXT;
          ALTER TABLE home_showcase_config ADD COLUMN IF NOT EXISTS social_instagram_url TEXT;

          CREATE TABLE IF NOT EXISTS certificate_requests (
            id VARCHAR(255) PRIMARY KEY,
            user_id VARCHAR(255) NOT NULL,
            event_name VARCHAR(255) NOT NULL,
            option_id VARCHAR(255) NOT NULL,
            option_type VARCHAR(100) NOT NULL DEFAULT 'General',
            option_label VARCHAR(255) NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT 'PENDING_APPROVAL',
            certificate_id VARCHAR(100),
            award_level VARCHAR(50) DEFAULT 'PARTICIPATION',
            team_name VARCHAR(255),
            topic_title TEXT,
            college VARCHAR(255),
            organization VARCHAR(255),
            approved_at TIMESTAMPTZ,
            approved_by VARCHAR(255),
            rejection_reason TEXT,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW(),
            UNIQUE (user_id, event_name, option_id)
          );
          CREATE INDEX IF NOT EXISTS idx_cert_requests_user_id ON public.certificate_requests (user_id);
          CREATE INDEX IF NOT EXISTS idx_cert_requests_event_name ON public.certificate_requests (event_name);
          CREATE INDEX IF NOT EXISTS idx_cert_requests_upper_cert_id ON public.certificate_requests (UPPER(certificate_id));
        `);

        try {
          await p.query(`
            ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
            ALTER TABLE public.event_enrollments ENABLE ROW LEVEL SECURITY;
            ALTER TABLE public.home_showcase_config ENABLE ROW LEVEL SECURITY;
            ALTER TABLE public.certificate_requests ENABLE ROW LEVEL SECURITY;
            REVOKE ALL ON TABLE public.users, public.event_enrollments, public.home_showcase_config, public.certificate_requests FROM anon, authenticated;
          `);
        } catch (rlsErr) {
          console.error('RLS lockdown note:', rlsErr);
        }
      } catch (err: any) {
        initPromise = null;
        console.error('Postgres initDatabase error:', err);
        throw new DatabaseUnavailableError(
          'Database connection error: ' + (err?.message || 'Unable to connect')
        );
      }
    })();
  }

  await initPromise;
}

export function isPostgresConnected(): boolean {
  return Boolean(resolvePostgresUrl());
}

const LIGHTWEIGHT_USER_COLUMNS = `
  id, name, team_name, email, contact, college, location, state, country, pincode,
  topic_title, topic_domain, presented_on, ''::text AS password_hash, role, category, award_level,
  award_orientation, runner_theme, organization, designation, specialization,
  technical_responsibility, committee_role, linkedin_url, can_approve_certificates,
  assigned_event, event_rounds, event_dates, event_prizes,
  CASE
    WHEN event_banner_url IS NOT NULL AND event_banner_url LIKE 'data:%'
    THEN '/api/event/banner?id=' || id
    ELSE event_banner_url
  END AS event_banner_url,
  event_description, event_approved,
  cert_orientation, cert_bg_style, cert_font_style, cert_accent_color, cert_custom_title,
  cert_host_signatory, NULL::text AS cert_custom_logo_url, cert_logo_position,
  cert_custom_ribbon_text, cert_custom_body_text, NULL::text AS cert_signatures,
  CASE
    WHEN submission_file_url IS NOT NULL AND submission_file_url NOT LIKE 'data:%'
    THEN submission_file_url
    ELSE NULL
  END AS submission_file_url,
  (submission_file_url IS NOT NULL AND submission_file_url <> '') AS has_submission_file,
  submission_file_name, submission_file_size, submission_file_type,
  submission_github_url, submission_notes, submission_round, submission_status, submission_feedback,
  score_innovation, score_technical, score_presentation, score_impact,
  leaderboard_score, leaderboard_rank, is_finalist, is_leaderboard_published,
  submitted_at, created_at, certificate_status, certificate_id, participation_certificate_id,
  certificate_approved_at, certificate_approved_by, rejection_reason,
  NULL::text AS reset_password_token, NULL::timestamptz AS reset_password_expires,
  ticket_id, ticket_status, ticket_issued_at, ticket_issued_by, ticket_pass_type,
  ticket_venue, ticket_event_date, ticket_gate, ticket_theme, event_type,
  ticket_config, ticket_attendance_mode, ticket_remarks
`;

export async function getAllUsers(): Promise<User[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query('SELECT * FROM users ORDER BY created_at DESC');
      const users = res.rows.map(rowToUser);
      memoryUsers = users;
      return users;
    } catch (err: any) {
      console.error('Postgres getAllUsers error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load users')
      );
    }
  }
  return memoryUsers;
}

export async function getAllUsersLightweight(): Promise<User[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT ${LIGHTWEIGHT_USER_COLUMNS} FROM users ORDER BY created_at DESC`
      );
      return res.rows.map(rowToUser);
    } catch (err: any) {
      console.error('Postgres getAllUsersLightweight error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load users')
      );
    }
  }
  return memoryUsers.map((u) => ({
    ...u,
    eventBannerUrl:
      u.eventBannerUrl && u.eventBannerUrl.startsWith('data:')
        ? `/api/event/banner?id=${encodeURIComponent(u.id)}`
        : u.eventBannerUrl,
    hasSubmissionFile: Boolean(u.hasSubmissionFile || u.submissionFileUrl),
    submissionFileUrl:
      u.submissionFileUrl && !u.submissionFileUrl.startsWith('data:')
        ? u.submissionFileUrl
        : undefined,
    certCustomLogoUrl: undefined,
    certSignatures: undefined,
  }));
}

export async function getHostTicketConfigs(): Promise<HostTicketConfigSummary[]> {
  await initDatabase();
  const cache = getDbReadCache();
  const now = Date.now();
  if (cache.hostTicketConfigs && cache.hostTicketConfigs.expiresAt > now) {
    return cache.hostTicketConfigs.data;
  }

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT id, name, role, category, assigned_event, presented_on, ticket_config
         FROM users
         WHERE category IN ('ADMIN', 'EVENT_COORDINATOR') AND ticket_config IS NOT NULL`
      );
      const list = res.rows.map((row: any) => ({
        id: row.id,
        name: row.name,
        role: (row.role || 'user') as 'user' | 'admin' | 'super_admin',
        category: (row.category || 'ADMIN') as UserCategory,
        assignedEvent: row.assigned_event || undefined,
        presentedOn: row.presented_on || '',
        ticketConfig: row.ticket_config || undefined,
      }));
      cache.hostTicketConfigs = { data: list, expiresAt: now + DB_READ_CACHE_TTL_MS };
      return list;
    } catch (err: any) {
      console.error('Postgres getHostTicketConfigs error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load host ticket configs')
      );
    }
  }
  return memoryUsers
    .filter(
      (u) =>
        (u.category === 'ADMIN' || u.category === 'EVENT_COORDINATOR') &&
        Boolean(u.ticketConfig)
    )
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      category: u.category || 'ADMIN',
      assignedEvent: u.assignedEvent,
      presentedOn: u.presentedOn,
      ticketConfig: u.ticketConfig,
    }));
}

export async function getHostCertOptionSummaries(): Promise<
  Record<string, HostCertOptionSummaryItem[]>
> {
  await initDatabase();
  const cache = getDbReadCache();
  const now = Date.now();
  if (cache.hostCertOptionSummaries && cache.hostCertOptionSummaries.expiresAt > now) {
    return cache.hostCertOptionSummaries.data;
  }

  let rows: Array<{
    role?: string;
    assignedEvent?: string;
    presentedOn?: string;
    certSignatures?: string;
  }> = [];

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT role, assigned_event, presented_on, cert_signatures
         FROM users
         WHERE category IN ('ADMIN', 'EVENT_COORDINATOR')
           AND cert_signatures IS NOT NULL`
      );
      rows = res.rows.map((r: any) => ({
        role: r.role,
        assignedEvent: r.assigned_event || undefined,
        presentedOn: r.presented_on || '',
        certSignatures: r.cert_signatures || undefined,
      }));
    } catch (err: any) {
      console.error('Postgres getHostCertOptionSummaries error:', err);
      return {};
    }
  } else {
    rows = memoryUsers.filter(
      (u) => (u.category === 'ADMIN' || u.category === 'EVENT_COORDINATOR') && Boolean(u.certSignatures)
    );
  }

  const sorted = [...rows].sort(
    (a, b) => (a.role === 'super_admin' ? 1 : 0) - (b.role === 'super_admin' ? 1 : 0)
  );
  const result: Record<string, HostCertOptionSummaryItem[]> = {};
  for (const row of sorted) {
    const evKey = normalizeEventName(row.assignedEvent || row.presentedOn);
    if (!evKey || result[evKey] || !row.certSignatures) continue;
    try {
      const parsed = JSON.parse(row.certSignatures);
      const rawOpts = Array.isArray(parsed?.certificateOptions) ? parsed.certificateOptions : [];
      const dedup = new Map<string, HostCertOptionSummaryItem>();
      for (const opt of rawOpts) {
        if (!opt || !opt.id || opt.enabled === false) continue;
        const lbl = typeof opt.label === 'string' ? opt.label.trim().replace(/\s+/g, ' ') : '';
        if (!lbl) continue;
        dedup.set(lbl.toLowerCase(), {
          id: String(opt.id),
          optionType: String(opt.optionType || 'General'),
          label: lbl,
          description: typeof opt.description === 'string' ? opt.description : undefined,
        });
      }
      if (dedup.size > 0) {
        result[evKey] = Array.from(dedup.values());
      }
    } catch {}
  }

  cache.hostCertOptionSummaries = {
    data: result,
    expiresAt: now + DB_READ_CACHE_TTL_MS * 2,
  };
  return result;
}

export async function getHostCertTemplates(
  filterEventNames?: string[]
): Promise<HostCertTemplateSummary[]> {
  await initDatabase();
  const cache = getDbReadCache();
  const now = Date.now();
  let allTemplates: HostCertTemplateSummary[] | null = null;

  if (cache.hostCertTemplates && cache.hostCertTemplates.expiresAt > now) {
    allTemplates = cache.hostCertTemplates.data;
  } else {
    const p = getPool();
    if (p) {
      try {
        const res = await p.query(
          `SELECT id, name, role, category, assigned_event, presented_on,
                  cert_orientation, cert_bg_style, cert_font_style, cert_accent_color,
                  cert_custom_title, cert_host_signatory, cert_custom_logo_url,
                  cert_logo_position, cert_custom_ribbon_text, cert_custom_body_text,
                  cert_signatures
           FROM users
           WHERE category IN ('ADMIN', 'EVENT_COORDINATOR')
             AND (
               cert_custom_title IS NOT NULL
               OR cert_custom_logo_url IS NOT NULL
               OR cert_custom_body_text IS NOT NULL
               OR cert_signatures IS NOT NULL
               OR cert_bg_style IS NOT NULL
               OR cert_orientation IS NOT NULL
             )`
        );
        allTemplates = res.rows.map((row: any) => ({
          id: row.id,
          name: row.name,
          role: (row.role || 'user') as 'user' | 'admin' | 'super_admin',
          category: (row.category || 'ADMIN') as UserCategory,
          assignedEvent: row.assigned_event || undefined,
          presentedOn: row.presented_on || '',
          certOrientation: (row.cert_orientation || undefined) as 'landscape' | 'portrait' | undefined,
          certBgStyle: row.cert_bg_style || undefined,
          certFontStyle: row.cert_font_style || undefined,
          certAccentColor: row.cert_accent_color || undefined,
          certCustomTitle: row.cert_custom_title || undefined,
          certHostSignatory: row.cert_host_signatory || undefined,
          certCustomLogoUrl: row.cert_custom_logo_url || undefined,
          certLogoPosition: row.cert_logo_position || undefined,
          certCustomRibbonText: row.cert_custom_ribbon_text || undefined,
          certCustomBodyText: row.cert_custom_body_text || undefined,
          certSignatures: row.cert_signatures || undefined,
        }));
        cache.hostCertTemplates = { data: allTemplates, expiresAt: now + DB_READ_CACHE_TTL_MS };
      } catch (err: any) {
        console.error('Postgres getHostCertTemplates error:', err);
        return [];
      }
    }
  }

  const resolvedList =
    allTemplates ||
    memoryUsers
      .filter((u) => u.category === 'ADMIN' || u.category === 'EVENT_COORDINATOR')
      .map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        category: u.category || 'ADMIN',
        assignedEvent: u.assignedEvent,
        presentedOn: u.presentedOn,
        certOrientation: u.certOrientation,
        certBgStyle: u.certBgStyle,
        certFontStyle: u.certFontStyle,
        certAccentColor: u.certAccentColor,
        certCustomTitle: u.certCustomTitle,
        certHostSignatory: u.certHostSignatory,
        certCustomLogoUrl: u.certCustomLogoUrl,
        certLogoPosition: u.certLogoPosition,
        certCustomRibbonText: u.certCustomRibbonText,
        certCustomBodyText: u.certCustomBodyText,
        certSignatures: u.certSignatures,
      }));

  if (!filterEventNames || filterEventNames.length === 0) {
    return resolvedList;
  }
  const cleanTargets = filterEventNames.map((n) => (n || '').trim()).filter(Boolean);
  if (cleanTargets.length === 0) return [];
  return resolvedList.filter((tpl) => {
    const ev = tpl.assignedEvent || tpl.presentedOn || '';
    return cleanTargets.some((t) => isSameEvent(ev, t));
  });
}

export async function getApprovedUsersPublic(): Promise<PublicApprovedRecord[]> {
  await initDatabase();
  const cache = getDbReadCache();
  const now = Date.now();
  if (cache.approvedPublic && cache.approvedPublic.expiresAt > now) {
    return cache.approvedPublic.data;
  }

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT id, name, category, award_level, team_name, college, organization,
                designation, specialization, topic_title, assigned_event, presented_on,
                certificate_id, certificate_approved_at, created_at
         FROM users
         WHERE certificate_status = 'APPROVED' AND LOWER(email) <> 'info@aveeranex.com'
         ORDER BY COALESCE(certificate_approved_at, created_at) DESC`
      );
      const mapped = res.rows.map((row: any) => {
        const category = (row.category || 'PARTICIPANT') as UserCategory;
        return {
          id: row.id,
          name: row.name,
          category,
          awardLevel: (row.award_level || 'PARTICIPATION') as AwardLevel,
          teamName: category === 'MENTOR_JURY' ? undefined : row.team_name || undefined,
          college: row.college || row.organization || '',
          organization: row.organization || row.college || '',
          designation: row.designation || '',
          specialization: row.specialization || '',
          topicTitle: row.topic_title || '',
          presentedOn: row.assigned_event || row.presented_on || "AVEERANEX INNOVATE - NOV'26",
          certificateId: row.certificate_id || '',
          approvedAt: row.certificate_approved_at
            ? new Date(row.certificate_approved_at).toISOString()
            : row.created_at
            ? new Date(row.created_at).toISOString()
            : new Date().toISOString(),
        };
      });
      cache.approvedPublic = { data: mapped, expiresAt: now + DB_PUBLIC_CACHE_TTL_MS };
      return mapped;
    } catch (err: any) {
      console.error('Postgres getApprovedUsersPublic error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load approved list')
      );
    }
  }
  return memoryUsers
    .filter(
      (u) => u.certificateStatus === 'APPROVED' && u.email.toLowerCase() !== 'info@aveeranex.com'
    )
    .map((u) => ({
      id: u.id,
      name: u.name,
      category: (u.category || 'PARTICIPANT') as UserCategory,
      awardLevel: (u.awardLevel || 'PARTICIPATION') as AwardLevel,
      teamName: u.category === 'MENTOR_JURY' ? undefined : u.teamName,
      college: u.college || u.organization || '',
      organization: u.organization || u.college || '',
      designation: u.designation || '',
      specialization: u.specialization || '',
      topicTitle: u.topicTitle || '',
      presentedOn: u.assignedEvent || u.presentedOn || "AVEERANEX INNOVATE - NOV'26",
      certificateId: u.certificateId || '',
      approvedAt: u.certificateApprovedAt || u.createdAt,
    }));
}

export async function getUserByEmail(email: string): Promise<User | undefined> {
  if (!email) return undefined;
  await initDatabase();
  const cleanEmail = email.trim().toLowerCase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query('SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1', [cleanEmail]);
      if (res.rows.length > 0) {
        return rowToUser(res.rows[0]);
      }
      return undefined;
    } catch (err: any) {
      console.error('Postgres getUserByEmail error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to look up email')
      );
    }
  }
  return memoryUsers.find((u) => u.email.toLowerCase() === cleanEmail);
}

export async function getUserById(id: string): Promise<User | undefined> {
  if (!id) return undefined;
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
      if (res.rows.length > 0) {
        return rowToUser(res.rows[0]);
      }
      return undefined;
    } catch (err: any) {
      console.error('Postgres getUserById error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to look up user')
      );
    }
  }
  return memoryUsers.find((u) => u.id === id);
}

export async function getUserByIdLightweight(id: string): Promise<User | undefined> {
  if (!id) return undefined;
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT ${LIGHTWEIGHT_USER_COLUMNS} FROM users WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (res.rows.length > 0) {
        return rowToUser(res.rows[0]);
      }
      return undefined;
    } catch (err: any) {
      console.error('Postgres getUserByIdLightweight error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to look up user')
      );
    }
  }
  const u = memoryUsers.find((m) => m.id === id);
  if (!u) return undefined;
  return {
    ...u,
    eventBannerUrl:
      u.eventBannerUrl && u.eventBannerUrl.startsWith('data:')
        ? `/api/event/banner?id=${encodeURIComponent(u.id)}`
        : u.eventBannerUrl,
    hasSubmissionFile: Boolean(u.hasSubmissionFile || u.submissionFileUrl),
    submissionFileUrl:
      u.submissionFileUrl && !u.submissionFileUrl.startsWith('data:')
        ? u.submissionFileUrl
        : undefined,
    certCustomLogoUrl: undefined,
    certSignatures: undefined,
  };
}

export async function getEventHostUsersLightweight(): Promise<User[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT ${LIGHTWEIGHT_USER_COLUMNS}
         FROM users
         WHERE category IN ('ADMIN', 'EVENT_COORDINATOR')
            OR role IN ('admin', 'super_admin')
         ORDER BY created_at DESC`
      );
      return res.rows.map(rowToUser);
    } catch (err: any) {
      console.error('Postgres getEventHostUsersLightweight error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load host users')
      );
    }
  }
  return memoryUsers
    .filter(
      (u) =>
        u.category === 'ADMIN' ||
        u.category === 'EVENT_COORDINATOR' ||
        u.role === 'admin' ||
        u.role === 'super_admin'
    )
    .map((u) => ({
      ...u,
      hasSubmissionFile: Boolean(u.submissionFileUrl),
      submissionFileUrl: undefined,
      certCustomLogoUrl: undefined,
      certSignatures: undefined,
    }));
}

export async function getSubmissionDownloadRecord(
  userId: string,
  enrollmentId?: string
): Promise<{
  userId: string;
  eventName: string;
  submissionFileUrl?: string;
  submissionFileName?: string;
  submissionFileType?: string;
} | null> {
  if (!userId && !enrollmentId) return null;
  await initDatabase();
  const p = getPool();
  if (p) {
    if (enrollmentId && enrollmentId.startsWith('enr_')) {
      const res = await p.query(
        `SELECT user_id, event_name, submission_file_url, submission_file_name, submission_file_type
         FROM event_enrollments
         WHERE id = $1 LIMIT 1`,
        [enrollmentId]
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          userId: r.user_id,
          eventName: r.event_name || '',
          submissionFileUrl: r.submission_file_url || undefined,
          submissionFileName: r.submission_file_name || undefined,
          submissionFileType: r.submission_file_type || undefined,
        };
      }
    }
    if (userId) {
      const res = await p.query(
        `SELECT id, assigned_event, presented_on, submission_file_url, submission_file_name, submission_file_type
         FROM users
         WHERE id = $1 LIMIT 1`,
        [userId]
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          userId: r.id,
          eventName: r.assigned_event || r.presented_on || '',
          submissionFileUrl: r.submission_file_url || undefined,
          submissionFileName: r.submission_file_name || undefined,
          submissionFileType: r.submission_file_type || undefined,
        };
      }
    }
    return null;
  }

  if (enrollmentId && enrollmentId.startsWith('enr_')) {
    const enr = memoryEnrollments.find((e) => e.id === enrollmentId);
    if (enr) {
      return {
        userId: enr.userId,
        eventName: enr.eventName,
        submissionFileUrl: enr.submissionFileUrl,
        submissionFileName: enr.submissionFileName,
        submissionFileType: enr.submissionFileType,
      };
    }
  }
  const usr = memoryUsers.find((u) => u.id === userId);
  if (!usr) return null;
  return {
    userId: usr.id,
    eventName: usr.assignedEvent || usr.presentedOn,
    submissionFileUrl: usr.submissionFileUrl,
    submissionFileName: usr.submissionFileName,
    submissionFileType: usr.submissionFileType,
  };
}

export async function getEventBannerByUserId(userId: string): Promise<string | null> {
  if (!userId) return null;
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query('SELECT event_banner_url FROM users WHERE id = $1 LIMIT 1', [
        userId,
      ]);
      return res.rows[0]?.event_banner_url || null;
    } catch (err) {
      console.error('Postgres getEventBannerByUserId error:', err);
      return null;
    }
  }
  const usr = memoryUsers.find((u) => u.id === userId);
  return usr?.eventBannerUrl || null;
}

export async function getUserByCertificateId(certId: string): Promise<User | undefined> {
  if (!certId) return undefined;
  await initDatabase();
  const normalized = certId.trim().toUpperCase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        'SELECT * FROM users WHERE UPPER(certificate_id) = $1 OR UPPER(participation_certificate_id) = $1 LIMIT 1',
        [normalized]
      );
      if (res.rows.length > 0) {
        return rowToUser(res.rows[0]);
      }
      const enrRes = await p.query(
        'SELECT * FROM event_enrollments WHERE UPPER(certificate_id) = $1 OR UPPER(participation_certificate_id) = $1 LIMIT 1',
        [normalized]
      );
      if (enrRes.rows.length > 0) {
        const enr = rowToEnrollment(enrRes.rows[0]);
        const parent = await getUserById(enr.userId);
        if (parent) return projectUserWithEnrollment(parent, enr);
      }
      const crRes = await p.query(
        "SELECT * FROM certificate_requests WHERE UPPER(certificate_id) = $1 AND status = 'APPROVED' LIMIT 1",
        [normalized]
      );
      if (crRes.rows.length > 0) {
        const cr = rowToCertRequest(crRes.rows[0]);
        const parent = await getUserById(cr.userId);
        if (parent) {
          return {
            ...parent,
            assignedEvent: cr.eventName || parent.assignedEvent || parent.presentedOn,
            presentedOn: cr.eventName || parent.presentedOn,
            certificateStatus: 'APPROVED',
            certificateId: cr.certificateId,
            awardLevel: cr.awardLevel || 'PARTICIPATION',
            teamName: cr.teamName || parent.teamName,
            topicTitle: cr.topicTitle || parent.topicTitle,
            college: cr.college || parent.college,
            organization: cr.organization || parent.organization,
            certificateApprovedAt: cr.approvedAt || parent.certificateApprovedAt,
            certificateApprovedBy: cr.approvedBy || parent.certificateApprovedBy,
          };
        }
      }
      return undefined;
    } catch (err: any) {
      console.error('Postgres getUserByCertificateId error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to verify certificate')
      );
    }
  }
  const directMem = memoryUsers.find(
    (u) =>
      u.certificateId?.toUpperCase() === normalized ||
      u.participationCertificateId?.toUpperCase() === normalized
  );
  if (directMem) return directMem;

  const memEnr = memoryEnrollments.find(
    (e) =>
      e.certificateId?.toUpperCase() === normalized ||
      e.participationCertificateId?.toUpperCase() === normalized
  );
  if (memEnr) {
    const parent = await getUserById(memEnr.userId);
    if (parent) return projectUserWithEnrollment(parent, memEnr);
  }

  initCertRequestsMemory();
  const memCr = memoryCertRequests.find(
    (cr) => cr.certificateId?.toUpperCase() === normalized && cr.status === 'APPROVED'
  );
  if (memCr) {
    const parent = await getUserById(memCr.userId);
    if (parent) {
      return {
        ...parent,
        assignedEvent: memCr.eventName || parent.assignedEvent || parent.presentedOn,
        presentedOn: memCr.eventName || parent.presentedOn,
        certificateStatus: 'APPROVED',
        certificateId: memCr.certificateId,
        awardLevel: memCr.awardLevel || 'PARTICIPATION',
        teamName: memCr.teamName || parent.teamName,
        topicTitle: memCr.topicTitle || parent.topicTitle,
        college: memCr.college || parent.college,
        organization: memCr.organization || parent.organization,
        certificateApprovedAt: memCr.approvedAt || parent.certificateApprovedAt,
        certificateApprovedBy: memCr.approvedBy || parent.certificateApprovedBy,
      };
    }
  }
  return undefined;
}

export async function getCertificateVerificationRecord(
  certId: string
): Promise<{ user: User; certRequest?: CertificateRequestRecord } | undefined> {
  if (!certId) return undefined;
  await initDatabase();
  const normalized = certId.trim().toUpperCase();
  const p = getPool();
  if (p) {
    try {
      const crRes = await p.query(
        "SELECT * FROM certificate_requests WHERE UPPER(certificate_id) = $1 AND status = 'APPROVED' LIMIT 1",
        [normalized]
      );
      if (crRes.rows.length > 0) {
        const cr = rowToCertRequest(crRes.rows[0]);
        const parent = await getUserById(cr.userId);
        if (parent) {
          return { user: parent, certRequest: cr };
        }
      }
    } catch {
      // Fallback below
    }
  } else {
    initCertRequestsMemory();
    const memCr = memoryCertRequests.find(
      (cr) => cr.certificateId?.toUpperCase() === normalized && cr.status === 'APPROVED'
    );
    if (memCr) {
      const parent = await getUserById(memCr.userId);
      if (parent) return { user: parent, certRequest: memCr };
    }
  }
  const user = await getUserByCertificateId(certId);
  return user ? { user } : undefined;
}

export async function getUserByTicketId(ticketId: string): Promise<User | undefined> {
  if (!ticketId) return undefined;
  await initDatabase();
  const normalized = ticketId.trim().toUpperCase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        'SELECT * FROM users WHERE UPPER(ticket_id) = $1 LIMIT 1',
        [normalized]
      );
      if (res.rows.length > 0) {
        return rowToUser(res.rows[0]);
      }
      const enrRes = await p.query(
        'SELECT * FROM event_enrollments WHERE UPPER(ticket_id) = $1 LIMIT 1',
        [normalized]
      );
      if (enrRes.rows.length > 0) {
        const enr = rowToEnrollment(enrRes.rows[0]);
        const parent = await getUserById(enr.userId);
        if (parent) return projectUserWithEnrollment(parent, enr);
      }
      return undefined;
    } catch (err: any) {
      console.error('Postgres getUserByTicketId error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to verify ticket')
      );
    }
  }
  const directMem = memoryUsers.find((u) => u.ticketId?.toUpperCase() === normalized);
  if (directMem) return directMem;

  const memEnr = memoryEnrollments.find((e) => e.ticketId?.toUpperCase() === normalized);
  if (memEnr) {
    const parent = await getUserById(memEnr.userId);
    if (parent) return projectUserWithEnrollment(parent, memEnr);
  }
  return undefined;
}

export async function createUser(
  userData: Omit<User, 'id' | 'createdAt' | 'certificateStatus'>
): Promise<User> {
  await initDatabase();
  const newUser: User = {
    ...userData,
    id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
    certificateStatus: 'NOT_REQUESTED',
    category: userData.category || 'PARTICIPANT',
    awardLevel: userData.awardLevel || 'PARTICIPATION',
  };

  const p = getPool();
  if (p) {
    try {
      await p.query(
        `INSERT INTO users (
           id, name, team_name, email, contact, college, location, state, country, pincode,
           topic_title, topic_domain, presented_on, password_hash, role, category, award_level,
           organization, designation, specialization, technical_responsibility, committee_role,
           linkedin_url, can_approve_certificates, assigned_event,
           event_rounds, event_dates, event_prizes, event_banner_url, event_description, event_approved,
           created_at, certificate_status, event_type
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34)
         ON CONFLICT (email) DO UPDATE SET
           name = EXCLUDED.name,
           team_name = EXCLUDED.team_name,
           contact = EXCLUDED.contact,
           college = EXCLUDED.college,
           location = EXCLUDED.location,
           state = EXCLUDED.state,
           country = EXCLUDED.country,
           pincode = EXCLUDED.pincode,
           topic_title = EXCLUDED.topic_title,
           topic_domain = EXCLUDED.topic_domain,
           presented_on = EXCLUDED.presented_on,
           category = EXCLUDED.category,
           organization = EXCLUDED.organization,
           designation = EXCLUDED.designation,
           specialization = EXCLUDED.specialization,
           technical_responsibility = EXCLUDED.technical_responsibility,
           committee_role = EXCLUDED.committee_role,
           linkedin_url = EXCLUDED.linkedin_url,
           assigned_event = EXCLUDED.assigned_event,
           event_rounds = EXCLUDED.event_rounds,
           event_dates = EXCLUDED.event_dates,
           event_prizes = EXCLUDED.event_prizes,
           event_banner_url = EXCLUDED.event_banner_url,
           event_description = EXCLUDED.event_description,
            password_hash = EXCLUDED.password_hash,
            role = EXCLUDED.role,
            award_level = EXCLUDED.award_level,
            event_approved = EXCLUDED.event_approved,
            can_approve_certificates = EXCLUDED.can_approve_certificates,
            event_type = EXCLUDED.event_type`,
        [
          newUser.id,
          newUser.name,
          newUser.teamName || null,
          newUser.email,
          newUser.contact,
          newUser.college || null,
          newUser.location || null,
          newUser.state || null,
          newUser.country || null,
          newUser.pincode || null,
          newUser.topicTitle || null,
          newUser.topicDomain || null,
          newUser.presentedOn,
          newUser.passwordHash,
          newUser.role,
          newUser.category,
          newUser.awardLevel || 'PARTICIPATION',
          newUser.organization || null,
          newUser.designation || null,
          newUser.specialization || null,
          newUser.technicalResponsibility || null,
          newUser.committeeRole || null,
          newUser.linkedinUrl || null,
          Boolean(newUser.canApproveCertificates),
          newUser.assignedEvent || null,
          newUser.eventRounds || null,
          newUser.eventDates || null,
          newUser.eventPrizes || null,
          newUser.eventBannerUrl || null,
          newUser.eventDescription || null,
          Boolean(newUser.eventApproved),
          newUser.createdAt,
          newUser.certificateStatus,
          newUser.eventType || 'Hackathon',
        ]
      );
    } catch (err: any) {
      console.error('Postgres createUser error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Database insert failed')
      );
    }
  }

  // Update memory and disk (local fallback only)
  const existingIdx = memoryUsers.findIndex((u) => u.email.toLowerCase() === newUser.email.toLowerCase());
  if (existingIdx !== -1) {
    memoryUsers[existingIdx] = newUser;
  } else {
    memoryUsers.unshift(newUser);
  }
  saveUsersToDisk(memoryUsers);
  invalidateDbReadCache('all');

  return newUser;
}

export async function updateUser(id: string, updates: Partial<User>): Promise<User | null> {
  await initDatabase();

  const p = getPool();
  if (p) {
    try {
      const existing = await getUserById(id);
      if (!existing) return null;

      const merged: User = { ...existing, ...updates };

      await p.query(
        `UPDATE users SET
           name = $1,
           team_name = $2,
           contact = $3,
           college = $4,
           location = $5,
           state = $6,
           topic_title = $7,
           topic_domain = $8,
           presented_on = $9,
           role = $10,
           category = $11,
           award_level = $12,
           organization = $13,
           designation = $14,
           specialization = $15,
           technical_responsibility = $16,
           committee_role = $17,
           can_approve_certificates = $18,
           assigned_event = $19,
           submission_file_url = $20,
           submission_file_name = $21,
           submission_file_size = $22,
           submission_file_type = $23,
           submission_github_url = $24,
           submission_notes = $25,
           submitted_at = $26,
           certificate_status = $27,
           certificate_id = $28,
           certificate_approved_at = $29,
           certificate_approved_by = $30,
           rejection_reason = $31,
           password_hash = $32,
           reset_password_token = $33,
           reset_password_expires = $34,
           event_rounds = $35,
           event_dates = $36,
           event_prizes = $37,
           event_banner_url = $38,
           event_description = $39,
           event_approved = $40,
           cert_orientation = $41,
           cert_bg_style = $42,
           cert_font_style = $43,
           cert_accent_color = $44,
           cert_custom_title = $45,
           cert_host_signatory = $46,
           cert_custom_logo_url = $47,
           cert_logo_position = $48,
           cert_custom_ribbon_text = $49,
           cert_custom_body_text = $50,
           cert_signatures = $51,
           participation_certificate_id = $52,
           award_orientation = $53,
           runner_theme = $54,
           submission_round = $55,
           submission_status = $56,
           submission_feedback = $57,
           score_innovation = $58,
           score_technical = $59,
           score_presentation = $60,
           score_impact = $61,
           leaderboard_score = $62,
           leaderboard_rank = $63,
           is_finalist = $64,
           is_leaderboard_published = $65,
           ticket_id = $66,
           ticket_status = $67,
           ticket_issued_at = $68,
           ticket_issued_by = $69,
           ticket_pass_type = $70,
           ticket_venue = $71,
           ticket_event_date = $72,
           ticket_gate = $73,
           ticket_theme = $74,
           event_type = $75,
           ticket_config = $76,
           ticket_attendance_mode = $77,
           ticket_remarks = $78,
           email = $79,
           country = $80,
           pincode = $81,
           linkedin_url = $82
         WHERE id = $83`,
        [
          merged.name,
          merged.teamName || null,
          merged.contact,
          merged.college || null,
          merged.location || null,
          merged.state || null,
          merged.topicTitle || null,
          merged.topicDomain || null,
          merged.presentedOn,
          merged.role,
          merged.category,
          merged.awardLevel || 'PARTICIPATION',
          merged.organization || null,
          merged.designation || null,
          merged.specialization || null,
          merged.technicalResponsibility || null,
          merged.committeeRole || null,
          Boolean(merged.canApproveCertificates),
          merged.assignedEvent || null,
          merged.submissionFileUrl || null,
          merged.submissionFileName || null,
          merged.submissionFileSize || null,
          merged.submissionFileType || null,
          merged.submissionGithubUrl || null,
          merged.submissionNotes || null,
          merged.submittedAt || null,
          merged.certificateStatus,
          merged.certificateId || null,
          merged.certificateApprovedAt || null,
          merged.certificateApprovedBy || null,
          merged.rejectionReason || null,
          merged.passwordHash,
          merged.resetPasswordToken || null,
          merged.resetPasswordExpires || null,
          merged.eventRounds || null,
          merged.eventDates || null,
          merged.eventPrizes || null,
          merged.eventBannerUrl || null,
          merged.eventDescription || null,
          Boolean(merged.eventApproved),
          merged.certOrientation || null,
          merged.certBgStyle || null,
          merged.certFontStyle || null,
          merged.certAccentColor || null,
          merged.certCustomTitle || null,
          merged.certHostSignatory || null,
          merged.certCustomLogoUrl || null,
          merged.certLogoPosition || null,
          merged.certCustomRibbonText || null,
          merged.certCustomBodyText || null,
          merged.certSignatures || null,
          merged.participationCertificateId || null,
          merged.awardOrientation || null,
          merged.runnerTheme || null,
          merged.submissionRound || null,
          merged.submissionStatus || 'PENDING_REVIEW',
          merged.submissionFeedback || null,
          merged.scoreInnovation !== undefined ? merged.scoreInnovation : null,
          merged.scoreTechnical !== undefined ? merged.scoreTechnical : null,
          merged.scorePresentation !== undefined ? merged.scorePresentation : null,
          merged.scoreImpact !== undefined ? merged.scoreImpact : null,
          merged.leaderboardScore !== undefined ? merged.leaderboardScore : null,
          merged.leaderboardRank !== undefined ? merged.leaderboardRank : null,
          Boolean(merged.isFinalist),
          Boolean(merged.isLeaderboardPublished),
          merged.ticketId || null,
          merged.ticketStatus || 'NOT_ISSUED',
          merged.ticketIssuedAt || null,
          merged.ticketIssuedBy || null,
          merged.ticketPassType || null,
          merged.ticketVenue || null,
          merged.ticketEventDate || null,
          merged.ticketGate || null,
          merged.ticketTheme || null,
          merged.eventType || null,
          merged.ticketConfig || null,
          merged.ticketAttendanceMode || null,
          merged.ticketRemarks || null,
          merged.email,
          merged.country || null,
          merged.pincode || null,
          merged.linkedinUrl || null,
          id,
        ]
      );

      const memIdx = memoryUsers.findIndex((u) => u.id === id);
      if (memIdx !== -1) {
        memoryUsers[memIdx] = merged;
      }
      saveUsersToDisk(memoryUsers);
      invalidateDbReadCache('all');
      return merged;
    } catch (err: any) {
      if (err instanceof DatabaseUnavailableError) throw err;
      console.error('Postgres updateUser error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Database update failed')
      );
    }
  }

  // Fallback to memory
  const index = memoryUsers.findIndex((u) => u.id === id);
  if (index === -1) return null;

  memoryUsers[index] = {
    ...memoryUsers[index],
    ...updates,
  };
  saveUsersToDisk(memoryUsers);
  invalidateDbReadCache('all');
  return memoryUsers[index];
}

export async function requestCertificate(userId: string): Promise<User | null> {
  return updateUser(userId, {
    certificateStatus: 'PENDING_APPROVAL',
  });
}

export async function approveCertificate(
  userId: string,
  adminName: string,
  awardLevel?: AwardLevel,
  includeParticipationToo: boolean = true,
  awardOrientation?: 'landscape' | 'portrait',
  runnerTheme?: 'white' | 'black'
): Promise<User | null> {
  const user = await getUserById(userId);
  if (!user) return null;

  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const partSuffix = Math.floor(1000 + Math.random() * 9000);
  let certIdPrefix = 'AVX-2026-NOV';

  const category = user.category || 'PARTICIPANT';
  const finalAward = awardLevel || user.awardLevel || 'PARTICIPATION';

  if (category === 'MENTOR_JURY') {
    certIdPrefix = 'AVX-MJ-2026';
  } else if (category === 'TECHNICAL_COORDINATOR') {
    certIdPrefix = 'AVX-TC-2026';
  } else if (category === 'EVENT_COORDINATOR') {
    certIdPrefix = 'AVX-EC-2026';
  } else if (category === 'ADMIN') {
    certIdPrefix = 'AVX-ADM-2026';
  } else if (category === 'PARTICIPANT') {
    if (finalAward === 'WINNER_1ST') certIdPrefix = 'AVX-WIN1-2026';
    else if (finalAward === 'WINNER_2ND') certIdPrefix = 'AVX-WIN2-2026';
    else if (finalAward === 'WINNER_3RD') certIdPrefix = 'AVX-WIN3-2026';
    else if (finalAward === 'RUNNER_4TH') certIdPrefix = 'AVX-RUN4-2026';
    else if (finalAward === 'RUNNER_5TH') certIdPrefix = 'AVX-RUN5-2026';
  }

  // If upgrading a participant to a Winner/Runner award, ensure certId uses the winner/runner prefix
  const hasMatchingPrefix = user.certificateId?.startsWith(certIdPrefix);
  const certId = hasMatchingPrefix && user.certificateId ? user.certificateId : `${certIdPrefix}-${randomSuffix}`;

  // Dual certificate support: if Winner/Runner AND includeParticipationToo is true, also issue Participation ID
  let participationCertId = user.participationCertificateId;
  if (category === 'PARTICIPANT' && finalAward !== 'PARTICIPATION' && includeParticipationToo) {
    if (!participationCertId) {
      participationCertId =
        user.certificateId && user.certificateId.startsWith('AVX-2026-NOV')
          ? user.certificateId
          : `AVX-2026-NOV-${partSuffix}`;
    }
  } else if (!includeParticipationToo) {
    participationCertId = undefined;
  }

  const updated = await updateUser(userId, {
    certificateStatus: 'APPROVED',
    certificateId: certId,
    participationCertificateId: participationCertId,
    awardLevel: finalAward,
    awardOrientation: awardOrientation || user.awardOrientation || 'landscape',
    runnerTheme: runnerTheme || user.runnerTheme || 'white',
    certificateApprovedAt: new Date().toISOString(),
    certificateApprovedBy: adminName || 'Dr. Rajesh Kumar (Director)',
    rejectionReason: undefined,
  });

  return updated;
}

export async function rejectCertificate(userId: string, reason: string): Promise<User | null> {
  return updateUser(userId, {
    certificateStatus: 'REJECTED',
    rejectionReason: reason || 'Details did not match criteria.',
  });
}

export function resolveRoleAwarePassType(
  category: UserCategory | undefined,
  effectiveMode: TicketAttendanceMode | undefined,
  optionPassType?: string,
  existingPassType?: string
): string {
  const trimmedOption = optionPassType?.trim();
  const trimmedExisting = existingPassType?.trim();
  const isGenericOption =
    !trimmedOption || trimmedOption.toUpperCase() === 'PARTICIPANT PASS';

  if (category === 'MENTOR_JURY') {
    if (!isGenericOption) return trimmedOption;
    if (effectiveMode === 'ONLINE') return 'ONLINE MENTOR / JURY PASS';
    if (effectiveMode === 'OFFLINE') return 'OFFLINE MENTOR / JURY PASS';
    return trimmedExisting && trimmedExisting.toUpperCase() !== 'PARTICIPANT PASS'
      ? trimmedExisting
      : 'MENTOR / JURY PASS';
  }

  if (category === 'TECHNICAL_COORDINATOR') {
    if (!isGenericOption) return trimmedOption;
    if (effectiveMode === 'ONLINE') return 'ONLINE TECH COORDINATOR PASS';
    if (effectiveMode === 'OFFLINE') return 'OFFLINE TECH COORDINATOR PASS';
    return trimmedExisting && trimmedExisting.toUpperCase() !== 'PARTICIPANT PASS'
      ? trimmedExisting
      : 'TECHNICAL COORDINATOR PASS';
  }

  if (category === 'EVENT_COORDINATOR') {
    if (!isGenericOption) return trimmedOption;
    if (effectiveMode === 'ONLINE') return 'ONLINE EVENT COORDINATOR PASS';
    if (effectiveMode === 'OFFLINE') return 'OFFLINE EVENT COORDINATOR PASS';
    return trimmedExisting && trimmedExisting.toUpperCase() !== 'PARTICIPANT PASS'
      ? trimmedExisting
      : 'EVENT COORDINATOR PASS';
  }

  if (effectiveMode === 'ONLINE') {
    if (!isGenericOption && trimmedOption) {
      return trimmedOption.toUpperCase().includes('ONLINE')
        ? trimmedOption
        : `ONLINE ${trimmedOption}`;
    }
    return trimmedOption && trimmedOption.toUpperCase().includes('ONLINE')
      ? trimmedOption
      : 'ONLINE PARTICIPANT PASS';
  }
  if (effectiveMode === 'OFFLINE') {
    return trimmedOption || trimmedExisting || 'OFFLINE PARTICIPANT PASS';
  }
  return trimmedOption || trimmedExisting || 'PARTICIPANT PASS';
}

export async function issueEventTicket(
  userId: string,
  options: {
    issuedBy: string;
    passType?: string;
    venue?: string;
    eventDate?: string;
    gate?: string;
    theme?: TicketTheme;
    eventType?: string;
    ticketConfig?: string;
    attendanceMode?: TicketAttendanceMode;
    remarks?: string;
  }
): Promise<User | null> {
  const user = await getUserById(userId);
  if (!user) return null;

  const hasValidPrefix = user.ticketId?.startsWith('AVX-TKT-');
  const num = Math.floor(1000 + Math.random() * 9000);
  const letter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
  const ticketId = hasValidPrefix && user.ticketId ? user.ticketId : `AVX-TKT-2026-${num}${letter}`;

  const effectiveMode: TicketAttendanceMode | undefined =
    options.attendanceMode || user.ticketAttendanceMode;

  const resolvedEventDate =
    user.ticketStatus === 'PENDING_APPROVAL' && user.ticketEventDate?.trim()
      ? user.ticketEventDate
      : options.eventDate || user.ticketEventDate || 'Scheduled Event Date';

  const effectivePassType = resolveRoleAwarePassType(
    user.category,
    effectiveMode,
    options.passType,
    user.ticketPassType
  );

  let effectiveVenue = options.venue || user.ticketVenue || 'Official Event Venue';
  if (effectiveMode === 'ONLINE') {
    effectiveVenue =
      options.venue && /online|virtual|zoom|meet/i.test(options.venue)
        ? options.venue
        : 'Online / Virtual Event Access';
  }

  const resolvedRemarks =
    options.remarks !== undefined
      ? options.remarks.trim() || undefined
      : user.ticketRemarks;

  return updateUser(userId, {
    ticketId,
    ticketStatus: 'ISSUED',
    ticketIssuedAt: new Date().toISOString(),
    ticketIssuedBy: options.issuedBy,
    ticketPassType: effectivePassType,
    ticketVenue: effectiveVenue,
    ticketEventDate: resolvedEventDate,
    ticketGate: options.gate || user.ticketGate || 'Gate A • Main Entry',
    ticketTheme: options.theme || user.ticketTheme || 'riseup',
    eventType: options.eventType || user.eventType || 'Hackathon',
    ticketConfig: options.ticketConfig !== undefined ? options.ticketConfig : user.ticketConfig,
    ticketAttendanceMode: effectiveMode,
    ticketRemarks: resolvedRemarks,
  });
}

export async function createPasswordResetToken(
  email: string
): Promise<{ token: string; user: User } | null> {
  const user = await getUserByEmail(email);
  if (!user) return null;

  const token = Math.random().toString(36).substring(2) + Date.now().toString(36);
  const expires = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1 hour

  await updateUser(user.id, {
    resetPasswordToken: token,
    resetPasswordExpires: expires,
  });

  return { token, user };
}

export async function getUserByResetToken(token: string): Promise<User | null> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT * FROM users
         WHERE reset_password_token = $1
           AND reset_password_expires > NOW()
         LIMIT 1`,
        [token]
      );
      if (res.rows.length > 0) {
        return rowToUser(res.rows[0]);
      }
      return null;
    } catch (err: any) {
      console.error('Postgres getUserByResetToken error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to verify reset token')
      );
    }
  }

  const user = memoryUsers.find(
    (u) =>
      u.resetPasswordToken === token &&
      u.resetPasswordExpires &&
      new Date(u.resetPasswordExpires) > new Date()
  );
  return user || null;
}

export async function resetPasswordWithToken(
  token: string,
  newPasswordHash: string
): Promise<User | null> {
  const user = await getUserByResetToken(token);
  if (!user) return null;

  return updateUser(user.id, {
    passwordHash: newPasswordHash,
    resetPasswordToken: undefined,
    resetPasswordExpires: undefined,
  });
}

// =========================================================================
// MULTI-EVENT ENROLLMENTS CRUD & PROJECTION HELPERS
// =========================================================================

const LIGHTWEIGHT_ENROLLMENT_COLUMNS = `
  id, user_id, event_name, event_type, team_name, topic_title, topic_domain, contact,
  ticket_id, ticket_status, ticket_issued_at, ticket_issued_by, ticket_pass_type,
  ticket_venue, ticket_event_date, ticket_gate, ticket_theme, ticket_config,
  ticket_attendance_mode, ticket_remarks,
  CASE
    WHEN submission_file_url IS NOT NULL AND submission_file_url NOT LIKE 'data:%'
    THEN submission_file_url
    ELSE NULL
  END AS submission_file_url,
  (submission_file_url IS NOT NULL AND submission_file_url <> '') AS has_submission_file,
  submission_file_name, submission_file_size,
  submission_file_type, submission_github_url, submission_notes, submission_round,
  submission_status, submission_feedback, submitted_at,
  score_innovation, score_technical, score_presentation, score_impact,
  leaderboard_score, leaderboard_rank, is_finalist,
  certificate_status, certificate_id, participation_certificate_id,
  certificate_approved_at, certificate_approved_by, rejection_reason,
  award_level, award_orientation, runner_theme, created_at, updated_at
`;

export async function getAllEnrollments(): Promise<EventEnrollment[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query('SELECT * FROM event_enrollments ORDER BY created_at DESC');
      const rows = res.rows.map(rowToEnrollment);
      memoryEnrollments = rows;
      return rows;
    } catch (err: any) {
      console.error('Postgres getAllEnrollments error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load enrollments')
      );
    }
  }
  return memoryEnrollments;
}

export async function getAllEnrollmentsLightweight(): Promise<EventEnrollment[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT ${LIGHTWEIGHT_ENROLLMENT_COLUMNS} FROM event_enrollments ORDER BY created_at DESC`
      );
      return res.rows.map(rowToEnrollment);
    } catch (err: any) {
      console.error('Postgres getAllEnrollmentsLightweight error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load enrollments')
      );
    }
  }
  return memoryEnrollments.map((e) => ({
    ...e,
    hasSubmissionFile: Boolean(e.hasSubmissionFile || e.submissionFileUrl),
    submissionFileUrl:
      e.submissionFileUrl && !e.submissionFileUrl.startsWith('data:')
        ? e.submissionFileUrl
        : undefined,
  }));
}

export async function getEnrollmentsByUserId(userId: string): Promise<EventEnrollment[]> {
  if (!userId) return [];
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        'SELECT * FROM event_enrollments WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      return res.rows.map(rowToEnrollment);
    } catch (err: any) {
      console.error('Postgres getEnrollmentsByUserId error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load user enrollments')
      );
    }
  }
  return memoryEnrollments.filter((e) => e.userId === userId);
}

export async function getEnrollmentById(id: string): Promise<EventEnrollment | undefined> {
  if (!id) return undefined;
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query('SELECT * FROM event_enrollments WHERE id = $1 LIMIT 1', [id]);
      if (res.rows.length > 0) {
        return rowToEnrollment(res.rows[0]);
      }
      return undefined;
    } catch (err: any) {
      console.error('Postgres getEnrollmentById error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load enrollment')
      );
    }
  }
  return memoryEnrollments.find((e) => e.id === id);
}

export async function createEventEnrollment(data: {
  userId: string;
  eventName: string;
  eventType?: string;
  teamName?: string;
  topicTitle?: string;
  topicDomain?: string;
  contact?: string;
}): Promise<EventEnrollment> {
  await initDatabase();
  const nowIso = new Date().toISOString();
  const newEnrollment: EventEnrollment = {
    id: `enr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    userId: data.userId,
    eventName: data.eventName.trim(),
    eventType: inferEventType(data.eventType, data.eventName),
    teamName: data.teamName?.trim() || undefined,
    topicTitle: data.topicTitle?.trim() || undefined,
    topicDomain: data.topicDomain?.trim() || undefined,
    contact: data.contact?.trim() || undefined,
    ticketStatus: 'NOT_ISSUED',
    certificateStatus: 'NOT_REQUESTED',
    awardLevel: 'PARTICIPATION',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const p = getPool();
  if (p) {
    try {
      await p.query(
        `INSERT INTO event_enrollments (
           id, user_id, event_name, event_type, team_name, topic_title, topic_domain, contact,
           ticket_status, certificate_status, award_level, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO NOTHING`,
        [
          newEnrollment.id,
          newEnrollment.userId,
          newEnrollment.eventName,
          newEnrollment.eventType,
          newEnrollment.teamName || null,
          newEnrollment.topicTitle || null,
          newEnrollment.topicDomain || null,
          newEnrollment.contact || null,
          newEnrollment.ticketStatus,
          newEnrollment.certificateStatus,
          newEnrollment.awardLevel || 'PARTICIPATION',
          newEnrollment.createdAt,
          newEnrollment.updatedAt || nowIso,
        ]
      );
    } catch (err: any) {
      console.error('Postgres createEventEnrollment error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Enrollment insert failed')
      );
    }
  }

  memoryEnrollments = [newEnrollment, ...memoryEnrollments.filter((e) => e.id !== newEnrollment.id)];
  saveEnrollmentsToDisk(memoryEnrollments);
  invalidateDbReadCache('all');
  return newEnrollment;
}

export async function updateEventEnrollment(
  id: string,
  updates: Partial<EventEnrollment>
): Promise<EventEnrollment | null> {
  await initDatabase();
  const existing = await getEnrollmentById(id);
  if (!existing) return null;

  const merged: EventEnrollment = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  const p = getPool();
  if (p) {
    try {
      await p.query(
        `UPDATE event_enrollments SET
           event_name = $1,
           event_type = $2,
           team_name = $3,
           topic_title = $4,
           topic_domain = $5,
           contact = $6,
           ticket_id = $7,
           ticket_status = $8,
           ticket_issued_at = $9,
           ticket_issued_by = $10,
           ticket_pass_type = $11,
           ticket_venue = $12,
           ticket_event_date = $13,
           ticket_gate = $14,
           ticket_theme = $15,
           ticket_config = $16,
           ticket_attendance_mode = $17,
           ticket_remarks = $18,
           submission_file_url = $19,
           submission_file_name = $20,
           submission_file_size = $21,
           submission_file_type = $22,
           submission_github_url = $23,
           submission_notes = $24,
           submission_round = $25,
           submission_status = $26,
           submission_feedback = $27,
           submitted_at = $28,
           score_innovation = $29,
           score_technical = $30,
           score_presentation = $31,
           score_impact = $32,
           leaderboard_score = $33,
           leaderboard_rank = $34,
           is_finalist = $35,
           certificate_status = $36,
           certificate_id = $37,
           participation_certificate_id = $38,
           certificate_approved_at = $39,
           certificate_approved_by = $40,
           rejection_reason = $41,
           award_level = $42,
           award_orientation = $43,
           runner_theme = $44,
           updated_at = $45
         WHERE id = $46`,
        [
          merged.eventName,
          merged.eventType || 'Hackathon',
          merged.teamName || null,
          merged.topicTitle || null,
          merged.topicDomain || null,
          merged.contact || null,
          merged.ticketId || null,
          merged.ticketStatus || 'NOT_ISSUED',
          merged.ticketIssuedAt || null,
          merged.ticketIssuedBy || null,
          merged.ticketPassType || null,
          merged.ticketVenue || null,
          merged.ticketEventDate || null,
          merged.ticketGate || null,
          merged.ticketTheme || null,
          merged.ticketConfig || null,
          merged.ticketAttendanceMode || null,
          merged.ticketRemarks || null,
          merged.submissionFileUrl || null,
          merged.submissionFileName || null,
          merged.submissionFileSize || null,
          merged.submissionFileType || null,
          merged.submissionGithubUrl || null,
          merged.submissionNotes || null,
          merged.submissionRound || null,
          merged.submissionStatus || 'PENDING_REVIEW',
          merged.submissionFeedback || null,
          merged.submittedAt || null,
          merged.scoreInnovation !== undefined ? merged.scoreInnovation : null,
          merged.scoreTechnical !== undefined ? merged.scoreTechnical : null,
          merged.scorePresentation !== undefined ? merged.scorePresentation : null,
          merged.scoreImpact !== undefined ? merged.scoreImpact : null,
          merged.leaderboardScore !== undefined ? merged.leaderboardScore : null,
          merged.leaderboardRank !== undefined ? merged.leaderboardRank : null,
          Boolean(merged.isFinalist),
          merged.certificateStatus || 'NOT_REQUESTED',
          merged.certificateId || null,
          merged.participationCertificateId || null,
          merged.certificateApprovedAt || null,
          merged.certificateApprovedBy || null,
          merged.rejectionReason || null,
          merged.awardLevel || 'PARTICIPATION',
          merged.awardOrientation || null,
          merged.runnerTheme || null,
          merged.updatedAt,
          id,
        ]
      );
    } catch (err: any) {
      console.error('Postgres updateEventEnrollment error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Enrollment update failed')
      );
    }
  }

  const memIdx = memoryEnrollments.findIndex((e) => e.id === id);
  if (memIdx !== -1) {
    memoryEnrollments[memIdx] = merged;
  } else {
    memoryEnrollments.unshift(merged);
  }
  saveEnrollmentsToDisk(memoryEnrollments);
  invalidateDbReadCache('all');
  return merged;
}

export async function approveEnrollmentCertificate(
  enrollmentId: string,
  adminName: string,
  awardLevel?: AwardLevel,
  includeParticipationToo: boolean = true,
  awardOrientation?: 'landscape' | 'portrait',
  runnerTheme?: 'white' | 'black'
): Promise<EventEnrollment | null> {
  const enr = await getEnrollmentById(enrollmentId);
  if (!enr) return null;

  const user = await getUserById(enr.userId);
  const category = user?.category || 'PARTICIPANT';
  const finalAward = awardLevel || enr.awardLevel || 'PARTICIPATION';
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const partSuffix = Math.floor(1000 + Math.random() * 9000);
  let certIdPrefix = 'AVX-2026-NOV';

  if (category === 'PARTICIPANT') {
    if (finalAward === 'WINNER_1ST') certIdPrefix = 'AVX-WIN1-2026';
    else if (finalAward === 'WINNER_2ND') certIdPrefix = 'AVX-WIN2-2026';
    else if (finalAward === 'WINNER_3RD') certIdPrefix = 'AVX-WIN3-2026';
    else if (finalAward === 'RUNNER_4TH') certIdPrefix = 'AVX-RUN4-2026';
    else if (finalAward === 'RUNNER_5TH') certIdPrefix = 'AVX-RUN5-2026';
  }

  const hasMatchingPrefix = enr.certificateId?.startsWith(certIdPrefix);
  const certId =
    hasMatchingPrefix && enr.certificateId ? enr.certificateId : `${certIdPrefix}-${randomSuffix}`;

  let participationCertId = enr.participationCertificateId;
  if (category === 'PARTICIPANT' && finalAward !== 'PARTICIPATION' && includeParticipationToo) {
    if (!participationCertId) {
      participationCertId =
        enr.certificateId && enr.certificateId.startsWith('AVX-2026-NOV')
          ? enr.certificateId
          : `AVX-2026-NOV-${partSuffix}`;
    }
  } else if (!includeParticipationToo) {
    participationCertId = undefined;
  }

  const certUpdates = {
    certificateStatus: 'APPROVED' as CertificateStatus,
    certificateId: certId,
    participationCertificateId: participationCertId,
    awardLevel: finalAward,
    awardOrientation: awardOrientation || enr.awardOrientation || 'landscape',
    runnerTheme: runnerTheme || enr.runnerTheme || 'white',
    certificateApprovedAt: new Date().toISOString(),
    certificateApprovedBy: adminName || 'Event Host Admin',
    rejectionReason: undefined,
  };

  const updated = await updateEventEnrollment(enrollmentId, certUpdates);
  if (updated && user && isSameEvent(user.assignedEvent || user.presentedOn, updated.eventName)) {
    await updateUser(user.id, certUpdates).catch(() => {});
  }
  return updated;
}

export async function rejectEnrollmentCertificate(
  enrollmentId: string,
  reason: string
): Promise<EventEnrollment | null> {
  const enr = await getEnrollmentById(enrollmentId);
  if (!enr) return null;

  const updates = {
    certificateStatus: 'REJECTED' as CertificateStatus,
    rejectionReason: reason || 'Details did not match criteria.',
  };
  const updated = await updateEventEnrollment(enrollmentId, updates);
  const user = await getUserById(enr.userId);
  if (updated && user && isSameEvent(user.assignedEvent || user.presentedOn, updated.eventName)) {
    await updateUser(user.id, updates).catch(() => {});
  }
  return updated;
}

export async function issueEnrollmentTicket(
  enrollmentId: string,
  options: {
    issuedBy: string;
    passType?: string;
    venue?: string;
    eventDate?: string;
    gate?: string;
    theme?: TicketTheme;
    eventType?: string;
    ticketConfig?: string;
    attendanceMode?: TicketAttendanceMode;
    remarks?: string;
  }
): Promise<EventEnrollment | null> {
  const enr = await getEnrollmentById(enrollmentId);
  if (!enr) return null;

  const user = await getUserById(enr.userId);
  const hasValidPrefix = enr.ticketId?.startsWith('AVX-TKT-');
  const num = Math.floor(1000 + Math.random() * 9000);
  const letter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
  const ticketId = hasValidPrefix && enr.ticketId ? enr.ticketId : `AVX-TKT-2026-${num}${letter}`;

  const effectiveMode: TicketAttendanceMode | undefined =
    options.attendanceMode || enr.ticketAttendanceMode;

  const resolvedEventDate =
    enr.ticketStatus === 'PENDING_APPROVAL' && enr.ticketEventDate?.trim()
      ? enr.ticketEventDate
      : options.eventDate || enr.ticketEventDate || 'Scheduled Event Date';

  const effectivePassType = resolveRoleAwarePassType(
    user?.category,
    effectiveMode,
    options.passType,
    enr.ticketPassType
  );

  let effectiveVenue = options.venue || enr.ticketVenue || 'Official Event Venue';
  if (effectiveMode === 'ONLINE') {
    effectiveVenue =
      options.venue && /online|virtual|zoom|meet/i.test(options.venue)
        ? options.venue
        : 'Online / Virtual Event Access';
  }

  const resolvedRemarks =
    options.remarks !== undefined
      ? options.remarks.trim() || undefined
      : enr.ticketRemarks;

  const ticketUpdates: Partial<EventEnrollment> = {
    ticketId,
    ticketStatus: 'ISSUED',
    ticketIssuedAt: new Date().toISOString(),
    ticketIssuedBy: options.issuedBy,
    ticketPassType: effectivePassType,
    ticketVenue: effectiveVenue,
    ticketEventDate: resolvedEventDate,
    ticketGate: options.gate || enr.ticketGate || 'Gate A • Main Entry',
    ticketTheme: options.theme || enr.ticketTheme || 'riseup',
    eventType: options.eventType || enr.eventType || 'Hackathon',
    ticketConfig: options.ticketConfig !== undefined ? options.ticketConfig : enr.ticketConfig,
    ticketAttendanceMode: effectiveMode,
    ticketRemarks: resolvedRemarks,
  };

  const updated = await updateEventEnrollment(enrollmentId, ticketUpdates);
  if (updated && user && isSameEvent(user.assignedEvent || user.presentedOn, updated.eventName)) {
    await updateUser(user.id, ticketUpdates).catch(() => {});
  }
  return updated;
}

export function buildEffectiveEnrollmentsForUser(
  user: User,
  dbEnrollments: EventEnrollment[]
): EventEnrollment[] {
  const result = [...dbEnrollments];
  const primaryEv = (user.assignedEvent || user.presentedOn || '').trim();
  if (primaryEv && !result.some((e) => isSameEvent(e.eventName, primaryEv))) {
    result.unshift({
      id: `primary_${user.id}`,
      userId: user.id,
      eventName: primaryEv,
      eventType: inferEventType(user.eventType, primaryEv),
      teamName: user.teamName,
      topicTitle: user.topicTitle,
      topicDomain: user.topicDomain,
      contact: user.contact,
      ticketId: user.ticketId,
      ticketStatus: user.ticketStatus || 'NOT_ISSUED',
      ticketIssuedAt: user.ticketIssuedAt,
      ticketIssuedBy: user.ticketIssuedBy,
      ticketPassType: user.ticketPassType,
      ticketVenue: user.ticketVenue,
      ticketEventDate: user.ticketEventDate,
      ticketGate: user.ticketGate,
      ticketTheme: user.ticketTheme,
      ticketConfig: user.ticketConfig,
      ticketAttendanceMode: user.ticketAttendanceMode,
      ticketRemarks: user.ticketRemarks,
      submissionFileUrl: user.submissionFileUrl,
      hasSubmissionFile: Boolean(user.hasSubmissionFile || user.submissionFileUrl),
      submissionFileName: user.submissionFileName,
      submissionFileSize: user.submissionFileSize,
      submissionFileType: user.submissionFileType,
      submissionGithubUrl: user.submissionGithubUrl,
      submissionNotes: user.submissionNotes,
      submissionRound: user.submissionRound,
      submissionStatus: user.submissionStatus,
      submissionFeedback: user.submissionFeedback,
      submittedAt: user.submittedAt,
      scoreInnovation: user.scoreInnovation,
      scoreTechnical: user.scoreTechnical,
      scorePresentation: user.scorePresentation,
      scoreImpact: user.scoreImpact,
      leaderboardScore: user.leaderboardScore,
      leaderboardRank: user.leaderboardRank,
      isFinalist: user.isFinalist,
      certificateStatus: user.certificateStatus,
      certificateId: user.certificateId,
      participationCertificateId: user.participationCertificateId,
      certificateApprovedAt: user.certificateApprovedAt,
      certificateApprovedBy: user.certificateApprovedBy,
      rejectionReason: user.rejectionReason,
      awardLevel: user.awardLevel,
      awardOrientation: user.awardOrientation,
      runnerTheme: user.runnerTheme,
      createdAt: user.createdAt,
      updatedAt: user.createdAt,
    });
  }
  return result;
}

export function projectUserWithEnrollment(
  user: User,
  enrollment: EventEnrollment
): User & { enrollmentId?: string } {
  return {
    ...user,
    enrollmentId: enrollment.id,
    assignedEvent: enrollment.eventName,
    presentedOn: enrollment.eventName,
    eventType: enrollment.eventType || user.eventType,
    teamName: enrollment.teamName || user.teamName,
    topicTitle: enrollment.topicTitle || user.topicTitle,
    topicDomain: enrollment.topicDomain || user.topicDomain,
    contact: enrollment.contact || user.contact,
    ticketId: enrollment.ticketId,
    ticketStatus: enrollment.ticketStatus || 'NOT_ISSUED',
    ticketIssuedAt: enrollment.ticketIssuedAt,
    ticketIssuedBy: enrollment.ticketIssuedBy,
    ticketPassType: enrollment.ticketPassType,
    ticketVenue: enrollment.ticketVenue,
    ticketEventDate: enrollment.ticketEventDate,
    ticketGate: enrollment.ticketGate,
    ticketTheme: enrollment.ticketTheme,
    ticketConfig: enrollment.ticketConfig,
    ticketAttendanceMode: enrollment.ticketAttendanceMode,
    ticketRemarks: enrollment.ticketRemarks,
    submissionFileUrl: enrollment.submissionFileUrl,
    hasSubmissionFile: Boolean(enrollment.hasSubmissionFile || enrollment.submissionFileUrl),
    submissionFileName: enrollment.submissionFileName,
    submissionFileSize: enrollment.submissionFileSize,
    submissionFileType: enrollment.submissionFileType,
    submissionGithubUrl: enrollment.submissionGithubUrl,
    submissionNotes: enrollment.submissionNotes,
    submissionRound: enrollment.submissionRound,
    submissionStatus: enrollment.submissionStatus,
    submissionFeedback: enrollment.submissionFeedback,
    submittedAt: enrollment.submittedAt,
    scoreInnovation: enrollment.scoreInnovation,
    scoreTechnical: enrollment.scoreTechnical,
    scorePresentation: enrollment.scorePresentation,
    scoreImpact: enrollment.scoreImpact,
    leaderboardScore: enrollment.leaderboardScore,
    leaderboardRank: enrollment.leaderboardRank,
    isFinalist: enrollment.isFinalist,
    certificateStatus: enrollment.certificateStatus || 'NOT_REQUESTED',
    certificateId: enrollment.certificateId,
    participationCertificateId: enrollment.participationCertificateId,
    certificateApprovedAt: enrollment.certificateApprovedAt,
    certificateApprovedBy: enrollment.certificateApprovedBy,
    rejectionReason: enrollment.rejectionReason,
    awardLevel: enrollment.awardLevel || 'PARTICIPATION',
    awardOrientation: enrollment.awardOrientation,
    runnerTheme: enrollment.runnerTheme,
  };
}

export async function getHomeShowcaseConfig(): Promise<HomeShowcaseItem[]> {
  await initDatabase();
  initHomeShowcaseMemory();
  const cache = getDbReadCache();
  const now = Date.now();
  if (cache.homeShowcase && cache.homeShowcase.expiresAt > now) {
    return cache.homeShowcase.data;
  }

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        'SELECT * FROM home_showcase_config ORDER BY sort_order ASC, event_name ASC'
      );
      const items = res.rows.map(rowToHomeShowcase);
      memoryHomeShowcase = items;
      cache.homeShowcase = { data: items, expiresAt: now + DB_PUBLIC_CACHE_TTL_MS };
      return items;
    } catch (err: any) {
      console.error('Postgres getHomeShowcaseConfig error:', err);
      throw new DatabaseUnavailableError(
        'Database read error: ' + (err?.message || 'Unable to load showcase configuration')
      );
    }
  }
  return [...memoryHomeShowcase].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.eventName.localeCompare(b.eventName)
  );
}

export async function upsertHomeShowcaseItem(
  item: HomeShowcaseItem
): Promise<HomeShowcaseItem> {
  await initDatabase();
  initHomeShowcaseMemory();
  const cleanKey = normalizeEventName(item.eventKey || item.eventName);
  const cleanName = (item.eventName || cleanKey).trim();
  const sortOrder = Number.isFinite(Number(item.sortOrder))
    ? Math.trunc(Number(item.sortOrder))
    : 1000;
  const visibleOnHome = Boolean(item.visibleOnHome);
  const explicitCertFlag =
    item.certificatesEnabled !== undefined ? Boolean(item.certificatesEnabled) : null;
  const updatedBy = item.updatedBy || undefined;
  const nowIso = new Date().toISOString();

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `INSERT INTO home_showcase_config (
           event_key, event_name, visible_on_home, sort_order, certificates_enabled, updated_by, updated_at
         ) VALUES ($1, $2, $3, $4, COALESCE($6, FALSE), $5, NOW())
         ON CONFLICT (event_key) DO UPDATE SET
           event_name = EXCLUDED.event_name,
           visible_on_home = EXCLUDED.visible_on_home,
           sort_order = EXCLUDED.sort_order,
           certificates_enabled = COALESCE($6, home_showcase_config.certificates_enabled),
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
         RETURNING *`,
        [cleanKey, cleanName, visibleOnHome, sortOrder, updatedBy || null, explicitCertFlag]
      );
      if (res.rows.length > 0) {
        const saved = rowToHomeShowcase(res.rows[0]);
        const idx = memoryHomeShowcase.findIndex((i) => i.eventKey === cleanKey);
        if (idx >= 0) memoryHomeShowcase[idx] = saved;
        else memoryHomeShowcase.push(saved);
        invalidateDbReadCache('showcase');
        return saved;
      }
      throw new Error('Failed to persist showcase configuration');
    } catch (err: any) {
      console.error('Postgres upsertHomeShowcaseItem error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Unable to save showcase configuration')
      );
    }
  }

  const existingIdx = memoryHomeShowcase.findIndex((i) => i.eventKey === cleanKey);
  const prevItem = existingIdx >= 0 ? memoryHomeShowcase[existingIdx] : undefined;
  const savedMem: HomeShowcaseItem = {
    eventKey: cleanKey,
    eventName: cleanName,
    visibleOnHome,
    sortOrder,
    certificatesEnabled:
      explicitCertFlag !== null ? explicitCertFlag : Boolean(prevItem?.certificatesEnabled),
    socialLinkedinUrl:
      item.socialLinkedinUrl !== undefined ? item.socialLinkedinUrl : prevItem?.socialLinkedinUrl,
    socialInstagramUrl:
      item.socialInstagramUrl !== undefined ? item.socialInstagramUrl : prevItem?.socialInstagramUrl,
    updatedBy,
    updatedAt: nowIso,
  };
  if (existingIdx >= 0) memoryHomeShowcase[existingIdx] = savedMem;
  else memoryHomeShowcase.push(savedMem);
  saveHomeShowcaseToDisk(memoryHomeShowcase);
  return savedMem;
}

export async function setEventCertificatesEnabled(
  eventKey: string,
  eventName: string,
  enabled: boolean,
  updatedBy?: string
): Promise<HomeShowcaseItem> {
  await initDatabase();
  initHomeShowcaseMemory();
  const cleanKey = normalizeEventName(eventKey || eventName);
  const cleanName = (eventName || cleanKey).trim();
  const certificatesEnabled = Boolean(enabled);
  const nowIso = new Date().toISOString();

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `INSERT INTO home_showcase_config (
           event_key, event_name, visible_on_home, sort_order, certificates_enabled, updated_by, updated_at
         ) VALUES ($1, $2, TRUE, 1000, $3, $4, NOW())
         ON CONFLICT (event_key) DO UPDATE SET
           event_name = COALESCE(NULLIF(EXCLUDED.event_name, ''), home_showcase_config.event_name),
           certificates_enabled = EXCLUDED.certificates_enabled,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
         RETURNING *`,
        [cleanKey, cleanName, certificatesEnabled, updatedBy || null]
      );
      if (res.rows.length > 0) {
        const saved = rowToHomeShowcase(res.rows[0]);
        const idx = memoryHomeShowcase.findIndex((i) => i.eventKey === cleanKey);
        if (idx >= 0) memoryHomeShowcase[idx] = saved;
        else memoryHomeShowcase.push(saved);
        invalidateDbReadCache('showcase');
        return saved;
      }
      throw new Error('Failed to persist certificate visibility');
    } catch (err: any) {
      console.error('Postgres setEventCertificatesEnabled error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Unable to update certificate visibility')
      );
    }
  }

  const idx = memoryHomeShowcase.findIndex((i) => i.eventKey === cleanKey);
  const existing = idx >= 0 ? memoryHomeShowcase[idx] : undefined;
  const savedMem: HomeShowcaseItem = {
    eventKey: cleanKey,
    eventName: cleanName || existing?.eventName || cleanKey,
    visibleOnHome: existing ? existing.visibleOnHome : true,
    sortOrder: existing ? existing.sortOrder : 1000,
    certificatesEnabled,
    socialLinkedinUrl: existing?.socialLinkedinUrl,
    socialInstagramUrl: existing?.socialInstagramUrl,
    updatedBy,
    updatedAt: nowIso,
  };
  if (idx >= 0) memoryHomeShowcase[idx] = savedMem;
  else memoryHomeShowcase.push(savedMem);
  saveHomeShowcaseToDisk(memoryHomeShowcase);
  return savedMem;
}

export async function setEventSocialLinks(
  eventKey: string,
  eventName: string,
  socialLinkedinUrl: string | undefined,
  socialInstagramUrl: string | undefined,
  updatedBy?: string
): Promise<HomeShowcaseItem> {
  await initDatabase();
  initHomeShowcaseMemory();
  const cleanKey = normalizeEventName(eventKey || eventName);
  const cleanName = (eventName || cleanKey).trim();
  const linkedinVal = socialLinkedinUrl?.trim() ? socialLinkedinUrl.trim() : null;
  const instagramVal = socialInstagramUrl?.trim() ? socialInstagramUrl.trim() : null;
  const nowIso = new Date().toISOString();

  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `INSERT INTO home_showcase_config (
           event_key, event_name, visible_on_home, sort_order, certificates_enabled,
           social_linkedin_url, social_instagram_url, updated_by, updated_at
         ) VALUES ($1, $2, TRUE, 1000, FALSE, $3, $4, $5, NOW())
         ON CONFLICT (event_key) DO UPDATE SET
           event_name = COALESCE(NULLIF(EXCLUDED.event_name, ''), home_showcase_config.event_name),
           social_linkedin_url = EXCLUDED.social_linkedin_url,
           social_instagram_url = EXCLUDED.social_instagram_url,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
         RETURNING *`,
        [cleanKey, cleanName, linkedinVal, instagramVal, updatedBy || null]
      );
      if (res.rows.length > 0) {
        const saved = rowToHomeShowcase(res.rows[0]);
        const idx = memoryHomeShowcase.findIndex((i) => i.eventKey === cleanKey);
        if (idx >= 0) memoryHomeShowcase[idx] = saved;
        else memoryHomeShowcase.push(saved);
        invalidateDbReadCache('showcase');
        return saved;
      }
      throw new Error('Failed to persist social links');
    } catch (err: any) {
      console.error('Postgres setEventSocialLinks error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Unable to update social links')
      );
    }
  }

  const idx = memoryHomeShowcase.findIndex((i) => i.eventKey === cleanKey);
  const existing = idx >= 0 ? memoryHomeShowcase[idx] : undefined;
  const savedMem: HomeShowcaseItem = {
    eventKey: cleanKey,
    eventName: cleanName || existing?.eventName || cleanKey,
    visibleOnHome: existing ? existing.visibleOnHome : true,
    sortOrder: existing ? existing.sortOrder : 1000,
    certificatesEnabled: existing ? Boolean(existing.certificatesEnabled) : false,
    socialLinkedinUrl: linkedinVal || undefined,
    socialInstagramUrl: instagramVal || undefined,
    updatedBy,
    updatedAt: nowIso,
  };
  if (idx >= 0) memoryHomeShowcase[idx] = savedMem;
  else memoryHomeShowcase.push(savedMem);
  saveHomeShowcaseToDisk(memoryHomeShowcase);
  return savedMem;
}

export async function getEventSocialLinksMap(): Promise<Record<string, EventSocialLinks>> {
  const items = await getHomeShowcaseConfig();
  const map: Record<string, EventSocialLinks> = {};
  for (const item of items) {
    const k = normalizeEventName(item.eventKey || item.eventName);
    const linkedinUrl = item.socialLinkedinUrl?.trim() || undefined;
    const instagramUrl = item.socialInstagramUrl?.trim() || undefined;
    if (k && (linkedinUrl || instagramUrl)) {
      map[k] = { linkedinUrl, instagramUrl };
    }
  }
  return map;
}

export async function getCertificatesEnabledMap(): Promise<Record<string, boolean>> {
  const items = await getHomeShowcaseConfig();
  const map: Record<string, boolean> = {};
  for (const item of items) {
    const k = normalizeEventName(item.eventKey || item.eventName);
    if (k) {
      map[k] = Boolean(item.certificatesEnabled);
    }
  }
  return map;
}

export async function saveHomeShowcaseOrder(
  items: Array<{
    eventKey: string;
    eventName: string;
    visibleOnHome: boolean;
    sortOrder: number;
  }>,
  updatedBy?: string
): Promise<HomeShowcaseItem[]> {
  await initDatabase();
  initHomeShowcaseMemory();
  for (const item of items) {
    const cleanKey = normalizeEventName(item.eventKey || item.eventName);
    if (!cleanKey) continue;
    await upsertHomeShowcaseItem({
      eventKey: cleanKey,
      eventName: (item.eventName || cleanKey).trim(),
      visibleOnHome: Boolean(item.visibleOnHome),
      sortOrder: Number.isFinite(Number(item.sortOrder))
        ? Math.trunc(Number(item.sortOrder))
        : 1000,
      updatedBy,
    });
  }
  return getHomeShowcaseConfig();
}

// =========================================================================
// MULTI-OPTION / TRACK CERTIFICATE REQUESTS (POSTGRES + FALLBACK STORAGE)
// =========================================================================

function rowToCertRequest(row: any): CertificateRequestRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name || undefined,
    userEmail: row.user_email || undefined,
    userCategory: (row.user_category || undefined) as UserCategory | undefined,
    eventName: row.event_name,
    optionId: row.option_id,
    optionType: row.option_type || 'General',
    optionLabel: row.option_label,
    status: (row.status || 'PENDING_APPROVAL') as CertificateStatus,
    certificateId: row.certificate_id || undefined,
    awardLevel: (row.award_level || 'PARTICIPATION') as AwardLevel,
    teamName: row.team_name || undefined,
    topicTitle: row.topic_title || undefined,
    college: row.college || undefined,
    organization: row.organization || undefined,
    approvedAt: row.approved_at ? new Date(row.approved_at).toISOString() : undefined,
    approvedBy: row.approved_by || undefined,
    rejectionReason: row.rejection_reason || undefined,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
}

function loadCertRequestsFromDisk(): CertificateRequestRecord[] {
  try {
    if (fs.existsSync(CERT_REQUESTS_FILE)) {
      const raw = fs.readFileSync(CERT_REQUESTS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.error('Failed reading cert requests from disk:', e);
  }
  return [];
}

function saveCertRequestsToDisk(items: CertificateRequestRecord[]) {
  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    fs.writeFileSync(CERT_REQUESTS_FILE, JSON.stringify(items, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed writing cert requests to disk:', e);
  }
}

function initCertRequestsMemory() {
  if (!certRequestsMemoryInitialized) {
    memoryCertRequests = loadCertRequestsFromDisk();
    certRequestsMemoryInitialized = true;
  }
}

export async function getCertificateRequestsByUserId(
  userId: string
): Promise<CertificateRequestRecord[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        'SELECT * FROM certificate_requests WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      return res.rows.map(rowToCertRequest);
    } catch (err: any) {
      console.error('Postgres getCertificateRequestsByUserId error:', err);
      return [];
    }
  }
  initCertRequestsMemory();
  return memoryCertRequests
    .filter((cr) => cr.userId === userId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function getAllCertificateRequests(): Promise<CertificateRequestRecord[]> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT cr.*, u.name AS user_name, u.email AS user_email, u.category AS user_category,
                COALESCE(cr.college, u.college) AS college,
                COALESCE(cr.organization, u.organization) AS organization
         FROM certificate_requests cr
         LEFT JOIN users u ON u.id = cr.user_id
         ORDER BY cr.created_at DESC`
      );
      return res.rows.map(rowToCertRequest);
    } catch (err: any) {
      console.error('Postgres getAllCertificateRequests error:', err);
      return [];
    }
  }
  initCertRequestsMemory();
  return [...memoryCertRequests].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export async function getCertificateRequestById(
  requestId: string
): Promise<CertificateRequestRecord | undefined> {
  await initDatabase();
  const p = getPool();
  if (p) {
    try {
      const res = await p.query(
        `SELECT cr.*, u.name AS user_name, u.email AS user_email, u.category AS user_category
         FROM certificate_requests cr
         LEFT JOIN users u ON u.id = cr.user_id
         WHERE cr.id = $1 LIMIT 1`,
        [requestId]
      );
      return res.rows.length > 0 ? rowToCertRequest(res.rows[0]) : undefined;
    } catch (err: any) {
      console.error('Postgres getCertificateRequestById error:', err);
      return undefined;
    }
  }
  initCertRequestsMemory();
  return memoryCertRequests.find((cr) => cr.id === requestId);
}

export async function upsertCertificateRequest(input: {
  userId: string;
  eventName: string;
  optionId: string;
  optionType: string;
  optionLabel: string;
  awardLevel?: AwardLevel;
  teamName?: string;
  topicTitle?: string;
  college?: string;
  organization?: string;
  status?: CertificateStatus;
}): Promise<CertificateRequestRecord> {
  await initDatabase();
  const cleanEvent = (input.eventName || '').trim();
  const cleanOptionId = (input.optionId || 'default').trim();
  const cleanOptionType = (input.optionType || 'General').trim();
  const cleanOptionLabel = (input.optionLabel || cleanOptionType).trim();
  const newId = `crtreq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const p = getPool();

  if (p) {
    try {
      const existing = await p.query(
        'SELECT * FROM certificate_requests WHERE user_id = $1 AND LOWER(TRIM(event_name)) = LOWER($2) AND option_id = $3 LIMIT 1',
        [input.userId, cleanEvent, cleanOptionId]
      );
      if (existing.rows.length > 0) {
        const cur = rowToCertRequest(existing.rows[0]);
        if (cur.status === 'APPROVED') return cur;
        const upd = await p.query(
          `UPDATE certificate_requests
           SET option_type = $2,
               option_label = $3,
               status = COALESCE($4, 'PENDING_APPROVAL'),
               team_name = COALESCE($5, team_name),
               topic_title = COALESCE($6, topic_title),
               college = COALESCE($7, college),
               organization = COALESCE($8, organization),
               rejection_reason = NULL,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            cur.id,
            cleanOptionType,
            cleanOptionLabel,
            input.status || 'PENDING_APPROVAL',
            input.teamName || null,
            input.topicTitle || null,
            input.college || null,
            input.organization || null,
          ]
        );
        return rowToCertRequest(upd.rows[0]);
      }

      const ins = await p.query(
        `INSERT INTO certificate_requests (
           id, user_id, event_name, option_id, option_type, option_label, status,
           award_level, team_name, topic_title, college, organization, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
         RETURNING *`,
        [
          newId,
          input.userId,
          cleanEvent,
          cleanOptionId,
          cleanOptionType,
          cleanOptionLabel,
          input.status || 'PENDING_APPROVAL',
          input.awardLevel || 'PARTICIPATION',
          input.teamName || null,
          input.topicTitle || null,
          input.college || null,
          input.organization || null,
        ]
      );
      return rowToCertRequest(ins.rows[0]);
    } catch (err: any) {
      console.error('Postgres upsertCertificateRequest error:', err);
      throw new DatabaseUnavailableError(
        'Database write error: ' + (err?.message || 'Unable to submit certificate request')
      );
    }
  }

  initCertRequestsMemory();
  const idx = memoryCertRequests.findIndex(
    (cr) =>
      cr.userId === input.userId &&
      isSameEvent(cr.eventName, cleanEvent) &&
      cr.optionId === cleanOptionId
  );
  if (idx >= 0) {
    const cur = memoryCertRequests[idx];
    if (cur.status === 'APPROVED') return cur;
    const updated: CertificateRequestRecord = {
      ...cur,
      optionType: cleanOptionType,
      optionLabel: cleanOptionLabel,
      status: input.status || 'PENDING_APPROVAL',
      teamName: input.teamName || cur.teamName,
      topicTitle: input.topicTitle || cur.topicTitle,
      college: input.college || cur.college,
      organization: input.organization || cur.organization,
      rejectionReason: undefined,
      updatedAt: nowIso,
    };
    memoryCertRequests[idx] = updated;
    saveCertRequestsToDisk(memoryCertRequests);
    return updated;
  }

  const created: CertificateRequestRecord = {
    id: newId,
    userId: input.userId,
    eventName: cleanEvent,
    optionId: cleanOptionId,
    optionType: cleanOptionType,
    optionLabel: cleanOptionLabel,
    status: input.status || 'PENDING_APPROVAL',
    awardLevel: input.awardLevel || 'PARTICIPATION',
    teamName: input.teamName,
    topicTitle: input.topicTitle,
    college: input.college,
    organization: input.organization,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  memoryCertRequests.push(created);
  saveCertRequestsToDisk(memoryCertRequests);
  return created;
}

export async function approveCertificateRequestRecord(
  requestId: string,
  adminName: string,
  awardLevel?: AwardLevel
): Promise<CertificateRequestRecord | null> {
  const existing = await getCertificateRequestById(requestId);
  if (!existing) return null;

  const finalAward = awardLevel || existing.awardLevel || 'PARTICIPATION';
  const rand = Math.floor(1000 + Math.random() * 9000);
  const tag = (existing.optionType || 'CRT')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 3) || 'CRT';
  const certId = existing.certificateId || `AVX-2026-${tag}-${rand}`;
  const nowIso = new Date().toISOString();
  const p = getPool();

  if (p) {
    const res = await p.query(
      `UPDATE certificate_requests
       SET status = 'APPROVED',
           certificate_id = $2,
           award_level = $3,
           approved_at = NOW(),
           approved_by = $4,
           rejection_reason = NULL,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [requestId, certId, finalAward, adminName || 'Event Host Admin']
    );
    return res.rows.length > 0 ? rowToCertRequest(res.rows[0]) : null;
  }

  initCertRequestsMemory();
  const idx = memoryCertRequests.findIndex((cr) => cr.id === requestId);
  if (idx < 0) return null;
  const updated: CertificateRequestRecord = {
    ...memoryCertRequests[idx],
    status: 'APPROVED',
    certificateId: certId,
    awardLevel: finalAward,
    approvedAt: nowIso,
    approvedBy: adminName || 'Event Host Admin',
    rejectionReason: undefined,
    updatedAt: nowIso,
  };
  memoryCertRequests[idx] = updated;
  saveCertRequestsToDisk(memoryCertRequests);
  return updated;
}

export async function rejectCertificateRequestRecord(
  requestId: string,
  reason: string
): Promise<CertificateRequestRecord | null> {
  const existing = await getCertificateRequestById(requestId);
  if (!existing) return null;

  const cleanReason = (reason || 'Did not meet track certificate criteria.').trim();
  const p = getPool();
  if (p) {
    const res = await p.query(
      `UPDATE certificate_requests
       SET status = 'REJECTED',
           rejection_reason = $2,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [requestId, cleanReason]
    );
    return res.rows.length > 0 ? rowToCertRequest(res.rows[0]) : null;
  }

  initCertRequestsMemory();
  const idx = memoryCertRequests.findIndex((cr) => cr.id === requestId);
  if (idx < 0) return null;
  const updated: CertificateRequestRecord = {
    ...memoryCertRequests[idx],
    status: 'REJECTED',
    rejectionReason: cleanReason,
    updatedAt: new Date().toISOString(),
  };
  memoryCertRequests[idx] = updated;
  saveCertRequestsToDisk(memoryCertRequests);
  return updated;
}
