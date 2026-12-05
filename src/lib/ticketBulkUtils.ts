import * as XLSX from 'xlsx';
import {
  EventSocialLinks,
  TicketAttendanceMode,
  TicketConfigData,
  UserCategory,
} from '@/lib/types';
import { isSameEvent, normalizeEventName } from '@/lib/eventStatus';

export interface BulkTicketRoleOption {
  key: string;
  label: string;
  category: UserCategory;
  passType: string;
  designation?: string;
  aliases: string[];
}

export const BULK_TICKET_ROLES: BulkTicketRoleOption[] = [
  {
    key: 'PARTICIPANT',
    label: 'Participant',
    category: 'PARTICIPANT',
    passType: 'PARTICIPANT PASS',
    aliases: ['participant', 'student', 'competitor', 'hacker', 'team member'],
  },
  {
    key: 'SPEAKER',
    label: 'Speaker',
    category: 'MENTOR_JURY',
    passType: 'SPEAKER PASS',
    designation: 'Keynote / Event Speaker',
    aliases: ['speaker', 'keynote', 'keynote speaker', 'guest speaker', 'panelist'],
  },
  {
    key: 'JURY_MEMBER',
    label: 'Jury Member',
    category: 'MENTOR_JURY',
    passType: 'JURY MEMBER PASS',
    designation: 'Jury Member',
    aliases: ['jury member', 'jury', 'judge', 'evaluator'],
  },
  {
    key: 'MENTOR',
    label: 'Mentor',
    category: 'MENTOR_JURY',
    passType: 'MENTOR PASS',
    designation: 'Event Mentor',
    aliases: ['mentor', 'advisor', 'coach', 'guide'],
  },
  {
    key: 'CHIEF_GUEST',
    label: 'Chief Guest / VIP',
    category: 'MENTOR_JURY',
    passType: 'VIP / CHIEF GUEST PASS',
    designation: 'Chief Guest / VIP',
    aliases: ['chief guest / vip', 'chief guest', 'guest of honor', 'dignitary', 'vip guest', 'vip'],
  },
  {
    key: 'DELEGATE',
    label: 'Delegate / Attendee',
    category: 'PARTICIPANT',
    passType: 'DELEGATE PASS',
    aliases: ['delegate / attendee', 'delegate', 'attendee', 'visitor', 'guest'],
  },
  {
    key: 'TECHNICAL_COORDINATOR',
    label: 'Technical Coordinator',
    category: 'TECHNICAL_COORDINATOR',
    passType: 'TECHNICAL COORDINATOR PASS',
    designation: 'Technical Coordinator',
    aliases: ['technical coordinator', 'tech coordinator', 'tech coord', 'tech team'],
  },
  {
    key: 'EVENT_COORDINATOR',
    label: 'Event Coordinator',
    category: 'EVENT_COORDINATOR',
    passType: 'EVENT COORDINATOR PASS',
    designation: 'Organizing Committee',
    aliases: ['event coordinator', 'coordinator', 'organizer', 'organizing committee', 'host coordinator'],
  },
  {
    key: 'VOLUNTEER',
    label: 'Volunteer / Crew',
    category: 'TECHNICAL_COORDINATOR',
    passType: 'VOLUNTEER / CREW PASS',
    designation: 'Event Volunteer',
    aliases: ['volunteer / crew', 'volunteer', 'crew', 'staff', 'support'],
  },
  {
    key: 'SPONSOR',
    label: 'Sponsor / Partner',
    category: 'MENTOR_JURY',
    passType: 'SPONSOR / PARTNER PASS',
    designation: 'Official Sponsor / Partner',
    aliases: ['sponsor / partner', 'sponsor', 'partner', 'exhibitor'],
  },
];

export interface ResolvedBulkTicketRole {
  key: string;
  roleLabel: string;
  category: UserCategory;
  passType: string;
  designation?: string;
}

export function resolveBulkTicketRole(
  rawRole?: string | null,
  fallbackRoleKey: string = 'PARTICIPANT',
  customPassType?: string | null
): ResolvedBulkTicketRole {
  const cleanCustomPass = customPassType?.trim() || '';
  const fallbackOption =
    BULK_TICKET_ROLES.find((r) => r.key === fallbackRoleKey.toUpperCase()) || BULK_TICKET_ROLES[0];

  const cleanRaw = String(rawRole || '').trim();
  if (!cleanRaw) {
    return {
      key: fallbackOption.key,
      roleLabel: fallbackOption.label,
      category: fallbackOption.category,
      passType: cleanCustomPass || fallbackOption.passType,
      designation: fallbackOption.designation,
    };
  }

  const normalizedInput = cleanRaw
    .toLowerCase()
    .replace(/\bpass\b/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Prefer exact key/label/alias match first
  const exactMatch = BULK_TICKET_ROLES.find((opt) => {
    if (opt.key.toLowerCase() === normalizedInput.replace(/\s+/g, '_')) return true;
    if (opt.label.toLowerCase() === normalizedInput) return true;
    return opt.aliases.some((alias) => alias.toLowerCase() === normalizedInput);
  });

  if (exactMatch) {
    return {
      key: exactMatch.key,
      roleLabel: exactMatch.label,
      category: exactMatch.category,
      passType: cleanCustomPass || exactMatch.passType,
      designation: exactMatch.designation,
    };
  }

  // Fuzzy substring match prioritized by longest alias so "technical coordinator" beats "coordinator"
  const sortedAliases: Array<{ alias: string; opt: BulkTicketRoleOption }> = [];
  for (const opt of BULK_TICKET_ROLES) {
    sortedAliases.push({ alias: opt.label.toLowerCase(), opt });
    for (const alias of opt.aliases) {
      sortedAliases.push({ alias: alias.toLowerCase(), opt });
    }
  }
  sortedAliases.sort((a, b) => b.alias.length - a.alias.length);

  for (const entry of sortedAliases) {
    if (normalizedInput.includes(entry.alias)) {
      return {
        key: entry.opt.key,
        roleLabel: entry.opt.label,
        category: entry.opt.category,
        passType: cleanCustomPass || entry.opt.passType,
        designation: entry.opt.designation,
      };
    }
  }

  // Unrecognized custom role (e.g. "Panelist" or "Moderator"): preserve label & derive pass badge
  const derivedPass = cleanRaw.toUpperCase().endsWith('PASS')
    ? cleanRaw.toUpperCase()
    : `${cleanRaw.toUpperCase()} PASS`;

  return {
    key: cleanRaw.toUpperCase().replace(/[^A-Z0-9]+/g, '_') || fallbackOption.key,
    roleLabel: cleanRaw,
    category: fallbackOption.category,
    passType: cleanCustomPass || derivedPass,
    designation: cleanRaw,
  };
}

export function normalizeSocialLink(
  platform: 'linkedin' | 'instagram',
  rawInput?: string | null
): { url: string; handle: string } | null {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  if (/^(javascript|data|vbscript|file):/i.test(raw)) {
    return null;
  }

  if (platform === 'linkedin') {
    let candidate = raw;
    if (/^https?:\/\//i.test(candidate)) {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        const cleanUrl = parsed.toString().replace(/\/+$/, '');
        const segs = parsed.pathname.split('/').filter(Boolean);
        let handle = parsed.hostname.replace(/^www\./i, '');
        if (segs.length >= 2 && (segs[0] === 'company' || segs[0] === 'school' || segs[0] === 'showcase')) {
          handle = `@${segs[1]}`;
        } else if (segs.length >= 2 && segs[0] === 'in') {
          handle = `linkedin.com/in/${segs[1]}`;
        } else if (segs.length >= 1) {
          handle = `${parsed.hostname.replace(/^www\./i, '')}/${segs.join('/')}`;
        }
        return { url: cleanUrl, handle };
      } catch {
        return null;
      }
    }

    if (/^(www\.)?linkedin\.com/i.test(candidate)) {
      return normalizeSocialLink('linkedin', `https://${candidate}`);
    }

    if (/^(in|company|school|showcase)\//i.test(candidate)) {
      return normalizeSocialLink('linkedin', `https://www.linkedin.com/${candidate}`);
    }

    if (/\s/.test(candidate)) return null;
    if (candidate.includes('.')) {
      return normalizeSocialLink('linkedin', `https://${candidate}`);
    }

    const cleanHandle = candidate.replace(/^@+/, '').replace(/\/+$/, '');
    if (!cleanHandle) return null;
    return {
      url: `https://www.linkedin.com/company/${encodeURIComponent(cleanHandle)}`,
      handle: `@${cleanHandle}`,
    };
  }

  // Instagram
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      const cleanUrl = parsed.toString().replace(/\/+$/, '');
      const segs = parsed.pathname.split('/').filter(Boolean);
      const handle =
        segs.length >= 1 ? `@${segs[0].replace(/^@+/, '')}` : parsed.hostname.replace(/^www\./i, '');
      return { url: cleanUrl, handle };
    } catch {
      return null;
    }
  }

  if (/^(www\.)?(instagram\.com|instagr\.am)/i.test(raw)) {
    return normalizeSocialLink('instagram', `https://${raw}`);
  }

  if (/\s/.test(raw)) return null;
  if (raw.includes('.') && raw.includes('/')) {
    return normalizeSocialLink('instagram', `https://${raw}`);
  }

  const cleanHandle = raw.replace(/^@+/, '').replace(/\/+$/, '');
  if (!cleanHandle) return null;
  return {
    url: `https://www.instagram.com/${encodeURIComponent(cleanHandle)}`,
    handle: `@${cleanHandle}`,
  };
}

export function resolveEventSocialLinks(
  eventName: string | undefined | null,
  socialMap?: Record<string, EventSocialLinks> | null,
  fallbackConfig?: TicketConfigData | null
): EventSocialLinks {
  const fromConfig: EventSocialLinks = {
    linkedinUrl: fallbackConfig?.socialLinkedinUrl?.trim() || undefined,
    instagramUrl: fallbackConfig?.socialInstagramUrl?.trim() || undefined,
  };

  if (!eventName || !socialMap) {
    return fromConfig;
  }

  const norm = normalizeEventName(eventName);
  let fromMap: EventSocialLinks | undefined;

  if (norm && Object.prototype.hasOwnProperty.call(socialMap, norm)) {
    fromMap = socialMap[norm];
  } else if (norm) {
    for (const [k, v] of Object.entries(socialMap)) {
      if (isSameEvent(k, norm)) {
        fromMap = v;
        break;
      }
    }
  }

  return {
    linkedinUrl: fromMap?.linkedinUrl?.trim() || fromConfig.linkedinUrl,
    instagramUrl: fromMap?.instagramUrl?.trim() || fromConfig.instagramUrl,
  };
}

export interface ParsedBulkTicketRow {
  rowNumber: number;
  name: string;
  email: string;
  role?: string;
  organization?: string;
  contact?: string;
  teamName?: string;
  designation?: string;
  topicTitle?: string;
  attendanceMode?: TicketAttendanceMode;
  eventDate?: string;
  venue?: string;
  gate?: string;
  isValid: boolean;
  validationError?: string;
}

const HEADER_ALIAS_MAP: Record<string, keyof ParsedBulkTicketRow> = {
  name: 'name',
  fullname: 'name',
  attendeename: 'name',
  participantname: 'name',
  attendee: 'name',
  studentname: 'name',
  guestname: 'name',
  membername: 'name',

  email: 'email',
  emailaddress: 'email',
  emailid: 'email',
  mail: 'email',

  role: 'role',
  category: 'role',
  ticketrole: 'role',
  passtype: 'role',
  attendeerole: 'role',
  type: 'role',

  organization: 'organization',
  organisation: 'organization',
  college: 'organization',
  institution: 'organization',
  company: 'organization',
  university: 'organization',
  org: 'organization',
  affiliation: 'organization',

  contact: 'contact',
  phone: 'contact',
  phonenumber: 'contact',
  mobile: 'contact',
  mobilenumber: 'contact',
  whatsapp: 'contact',
  contactnumber: 'contact',

  team: 'teamName',
  teamname: 'teamName',
  group: 'teamName',

  designation: 'designation',
  title: 'designation',
  position: 'designation',
  jobtitle: 'designation',

  topic: 'topicTitle',
  topictitle: 'topicTitle',
  project: 'topicTitle',
  projecttitle: 'topicTitle',
  session: 'topicTitle',
  talktitle: 'topicTitle',

  mode: 'attendanceMode',
  attendancemode: 'attendanceMode',
  attendance: 'attendanceMode',
  format: 'attendanceMode',

  date: 'eventDate',
  eventdate: 'eventDate',
  dates: 'eventDate',
  reportingdate: 'eventDate',

  venue: 'venue',
  location: 'venue',
  hall: 'venue',

  gate: 'gate',
  entrygate: 'gate',
  zone: 'gate',
};

function normalizeHeaderKey(header: string): string {
  return String(header || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseAttendanceModeValue(raw: string): TicketAttendanceMode | undefined {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return undefined;
  if (s.includes('ONLINE') || s.includes('VIRTUAL') || s.includes('REMOTE')) return 'ONLINE';
  if (s.includes('OFFLINE') || s.includes('IN-PERSON') || s.includes('IN PERSON') || s.includes('ONSITE')) {
    return 'OFFLINE';
  }
  return undefined;
}

export function parseSpreadsheetRows(rawRecords: Record<string, unknown>[]): ParsedBulkTicketRow[] {
  const parsed: ParsedBulkTicketRow[] = [];

  rawRecords.forEach((record, index) => {
    const mapped: Partial<ParsedBulkTicketRow> = {};

    for (const [rawKey, rawVal] of Object.entries(record || {})) {
      const targetField = HEADER_ALIAS_MAP[normalizeHeaderKey(rawKey)];
      if (!targetField) continue;
      const valStr = String(rawVal ?? '').trim();
      if (!valStr) continue;

      if (targetField === 'attendanceMode') {
        mapped.attendanceMode = parseAttendanceModeValue(valStr);
      } else if (
        targetField !== 'rowNumber' &&
        targetField !== 'isValid' &&
        targetField !== 'validationError'
      ) {
        (mapped as Record<string, string>)[targetField] = valStr;
      }
    }

    const name = (mapped.name || '').trim();
    const email = (mapped.email || '').trim().toLowerCase();

    // Skip trailing completely blank rows
    const hasAnyData = Boolean(
      name ||
        email ||
        mapped.role ||
        mapped.organization ||
        mapped.contact ||
        mapped.teamName ||
        mapped.designation ||
        mapped.topicTitle
    );
    if (!hasAnyData) return;

    let validationError: string | undefined;
    if (!name) {
      validationError = 'Missing Name';
    } else if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      validationError = 'Invalid or missing Email';
    }

    parsed.push({
      rowNumber: index + 2,
      name,
      email,
      role: mapped.role,
      organization: mapped.organization,
      contact: mapped.contact,
      teamName: mapped.teamName,
      designation: mapped.designation,
      topicTitle: mapped.topicTitle,
      attendanceMode: mapped.attendanceMode,
      eventDate: mapped.eventDate,
      venue: mapped.venue,
      gate: mapped.gate,
      isValid: !validationError,
      validationError,
    });
  });

  return parsed;
}

export function parseSpreadsheetBuffer(arrayBuffer: ArrayBuffer): ParsedBulkTicketRow[] {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return parseSpreadsheetRows(jsonRows);
}

export function parseCsvText(csvText: string): ParsedBulkTicketRow[] {
  const trimmed = String(csvText || '').trim();
  if (!trimmed) return [];
  const wb = XLSX.read(trimmed, { type: 'string' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return parseSpreadsheetRows(jsonRows);
}

export const SAMPLE_BULK_TICKET_ROWS = [
  {
    Name: 'Aarav Mehta',
    Email: 'aarav.mehta@example.edu',
    Role: 'Participant',
    Organization: 'IIT Hyderabad',
    Contact: '+91 9876543210',
    TeamName: 'Team Quantum',
    Designation: 'Student Innovator',
    Mode: 'Offline',
  },
  {
    Name: 'Dr. Kavya Rao',
    Email: 'kavya.rao@example.org',
    Role: 'Speaker',
    Organization: 'TechCorp AI Labs',
    Contact: '+91 9811223344',
    TeamName: 'Keynote Track',
    Designation: 'Principal AI Architect',
    Mode: 'Offline',
  },
  {
    Name: 'Rohan Kulkarni',
    Email: 'rohan.kulkarni@example.com',
    Role: 'Jury Member',
    Organization: 'VentureCatalyst',
    Contact: '+91 9900112233',
    TeamName: 'Evaluation Panel',
    Designation: 'Partner & Judge',
    Mode: 'Online',
  },
];

export function downloadSampleExcel(filename: string = 'aveeranex-bulk-tickets-template.xlsx') {
  const ws = XLSX.utils.json_to_sheet(SAMPLE_BULK_TICKET_ROWS);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tickets');
  XLSX.writeFile(wb, filename);
}

export function downloadSampleCsv(filename: string = 'aveeranex-bulk-tickets-template.csv') {
  const ws = XLSX.utils.json_to_sheet(SAMPLE_BULK_TICKET_ROWS);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
