import { EVENT_TYPES, EventType } from '@/lib/types';

export interface PublicShowcaseEvent {
  id: string;
  name: string;
  eventType: string;
  hostName: string;
  organization: string;
  rounds: string;
  dates: string;
  venue: string;
  prizes: string;
  bannerUrl: string;
  description: string;
  status: 'LIVE' | 'COMPLETED';
  endDateIso: string | null;
  participantCount: number;
  approvedCertCount: number;
  sampleCertificateId: string | null;
  eventKey?: string;
  visibleOnHome?: boolean;
  sortOrder?: number;
  certificatesEnabled?: boolean;
  isApproved?: boolean;
  isBaseline?: boolean;
  hostUserId?: string;
}

export interface PublicEventOption {
  id: string;
  name: string;
  eventType: EventType;
  dates: string;
  organization: string;
  venue: string;
  hostName: string;
  status: 'LIVE' | 'COMPLETED';
}

export function inferEventType(
  explicitType?: string | null,
  eventName?: string | null
): EventType {
  const cleanedExplicit = explicitType?.trim();
  if (cleanedExplicit) {
    const matched = EVENT_TYPES.find(
      (et) => et.toLowerCase() === cleanedExplicit.toLowerCase()
    );
    if (matched) return matched;
  }

  const lowerName = (eventName || '').toLowerCase();
  if (/\bsummit\b/.test(lowerName)) return 'Summit';
  if (/\bworkshop\b/.test(lowerName)) return 'Workshop';
  if (/\bconference\b/.test(lowerName)) return 'Conference';
  if (/\bsymposium\b/.test(lowerName)) return 'Symposium';
  if (/\bboot\s?camp\b/.test(lowerName)) return 'Bootcamp';
  if (/\b(competition|challenge|contest)\b/.test(lowerName)) return 'Competition';
  if (/\bhackathon\b|\bhack\b/.test(lowerName)) return 'Hackathon';
  return 'Event';
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function findMonthIndex(segment: string): number | null {
  const m = segment.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i);
  if (!m) return null;
  const key = m[1].toLowerCase().slice(0, 3);
  return key in MONTH_MAP ? MONTH_MAP[key] : null;
}

function endOfDay(year: number, monthIdx: number, day: number): Date | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  const d = new Date(year, monthIdx, day, 23, 59, 59, 999);
  if (isNaN(d.getTime()) || d.getMonth() !== monthIdx) return null;
  return d;
}

/**
 * Parses common event date strings and ranges (e.g., "DEC 9", "25 Dec - 26 Dec 2026",
 * "15-17 Dec 2026", "Dec 15-17, 2026", "2026-11-30", "10/11/2026", "NOV'26") and returns
 * the end-of-day Date for the final day of the event, or null if unparseable / TBD.
 */
export function parseEventEndDate(
  dateStr?: string,
  referenceNow: Date = new Date()
): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;

  let cleaned = dateStr
    .split(/[•|]/)[0]
    .replace(/[–—]/g, '-')
    .replace(/\bto\b/gi, '-')
    .trim();

  if (!cleaned || /^(upcoming|tbd|to be announced|ongoing)$/i.test(cleaned)) {
    return null;
  }

  // 1. Check ISO YYYY-MM-DD dates before splitting ranges on "-"
  const isoMatches = Array.from(cleaned.matchAll(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g));
  if (isoMatches.length > 0) {
    const last = isoMatches[isoMatches.length - 1];
    return endOfDay(Number(last[1]), Number(last[2]) - 1, Number(last[3]));
  }

  // Extract explicit year across the string (4-digit year preferred, fallback 'YY like NOV'26)
  const fourDigitYears = Array.from(cleaned.matchAll(/\b(20\d{2})\b/g));
  const twoDigitYearMatch = cleaned.match(/['’](\d{2})\b/);
  let resolvedYear = referenceNow.getFullYear();
  let hasExplicitYear = false;

  if (fourDigitYears.length > 0) {
    resolvedYear = Number(fourDigitYears[fourDigitYears.length - 1][1]);
    hasExplicitYear = true;
  } else if (twoDigitYearMatch) {
    resolvedYear = 2000 + Number(twoDigitYearMatch[1]);
    hasExplicitYear = true;
  }

  // 2. Split date range on "-" and isolate the final date segment
  const segments = cleaned
    .split(/\s*-\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  let endSeg = segments[segments.length - 1] || cleaned;
  if (segments.length > 1 && findMonthIndex(endSeg) === null) {
    const startMonthMatch = segments[0].match(
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i
    );
    if (startMonthMatch) {
      endSeg = `${startMonthMatch[0]} ${endSeg}`;
    }
  }

  // Strip ordinal suffixes (1st, 2nd, 3rd, 15th) and extra commas for reliable matching
  const normalizedEndSeg = endSeg
    .replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Pattern A: DD Mon [YYYY] (e.g. "26 Dec 2026", "22 November 2026")
  const ddMonMatch = normalizedEndSeg.match(
    /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(20\d{2}))?\b/i
  );
  if (ddMonMatch) {
    const day = Number(ddMonMatch[1]);
    const monthIdx = MONTH_MAP[ddMonMatch[2].toLowerCase().slice(0, 3)];
    const yr = ddMonMatch[3] ? Number(ddMonMatch[3]) : resolvedYear;
    return endOfDay(yr, monthIdx, day);
  }

  // Pattern B: Mon DD [YYYY] (e.g. "DEC 9", "Dec 17 2026")
  const monDdMatch = normalizedEndSeg.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:\s+(20\d{2}))?\b/i
  );
  if (monDdMatch) {
    const monthIdx = MONTH_MAP[monDdMatch[1].toLowerCase().slice(0, 3)];
    const day = Number(monDdMatch[2]);
    const yr = monDdMatch[3] ? Number(monDdMatch[3]) : resolvedYear;
    return endOfDay(yr, monthIdx, day);
  }

  // Pattern C: Numeric DD/MM/YYYY or DD.MM.YYYY
  const numericMatch = normalizedEndSeg.match(/\b(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})\b/);
  if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);
    const yr = numericMatch[3].length === 2 ? 2000 + Number(numericMatch[3]) : Number(numericMatch[3]);
    let day = first;
    let month = second;
    if (first > 12) {
      day = first;
      month = second;
    } else if (second > 12) {
      day = second;
      month = first;
    }
    return endOfDay(yr, month - 1, day);
  }

  // Pattern D: Month + Year only (e.g. "NOV'26", "November 2026") -> last day of that month
  if (hasExplicitYear) {
    const monthIdx = findMonthIndex(normalizedEndSeg);
    if (monthIdx !== null) {
      return new Date(resolvedYear, monthIdx + 1, 0, 23, 59, 59, 999);
    }
  }

  return null;
}

/**
 * Returns true if the event end date has passed relative to `now`.
 * Unparseable / TBD dates return false so approved events stay active until a past date is reached.
 */
export function isEventDatePassed(dateStr?: string, now: Date = new Date()): boolean {
  const endDate = parseEventEndDate(dateStr, now);
  if (!endDate) return false;
  return now.getTime() > endDate.getTime();
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function isValidIsoCalendarDate(isoDate?: string | null): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) return false;
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function formatIsoCalendarDate(isoDate: string): string {
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${SHORT_MONTHS[m - 1]} ${y}`;
}

export function formatCalendarDateRange(
  startDate: string,
  endDate?: string | null
): string | null {
  const cleanStart = startDate.trim();
  const cleanEnd = endDate?.trim() || '';
  if (!isValidIsoCalendarDate(cleanStart)) return null;
  if (cleanEnd) {
    if (!isValidIsoCalendarDate(cleanEnd) || cleanEnd < cleanStart) return null;
    if (cleanEnd !== cleanStart) {
      return `${formatIsoCalendarDate(cleanStart)} - ${formatIsoCalendarDate(cleanEnd)}`;
    }
  }
  return formatIsoCalendarDate(cleanStart);
}

export function hasConcreteEventSchedule(dateStr?: string | null): boolean {
  const cleaned = (dateStr || '').trim();
  if (!cleaned) return false;
  return !/^(upcoming|tbd|to be announced|ongoing|scheduled event date|upcoming event date)$/i.test(
    cleaned
  );
}

function toIsoDate(year: number, monthIdx: number, day: number): string | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, monthIdx, day));
  if (
    isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIdx ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(monthIdx + 1).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
}

function parseDateSegmentToIso(
  seg: string,
  fallbackYear: number,
  fallbackMonthIdx: number | null
): string | null {
  const normalized = seg
    .replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return null;

  const ddMonMatch = normalized.match(
    /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(20\d{2}))?\b/i
  );
  if (ddMonMatch) {
    const day = Number(ddMonMatch[1]);
    const monthIdx = MONTH_MAP[ddMonMatch[2].toLowerCase().slice(0, 3)];
    const yr = ddMonMatch[3] ? Number(ddMonMatch[3]) : fallbackYear;
    return toIsoDate(yr, monthIdx, day);
  }

  const monDdMatch = normalized.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:\s+(20\d{2}))?\b/i
  );
  if (monDdMatch) {
    const monthIdx = MONTH_MAP[monDdMatch[1].toLowerCase().slice(0, 3)];
    const day = Number(monDdMatch[2]);
    const yr = monDdMatch[3] ? Number(monDdMatch[3]) : fallbackYear;
    return toIsoDate(yr, monthIdx, day);
  }

  const numericMatch = normalized.match(/\b(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})\b/);
  if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);
    const yr =
      numericMatch[3].length === 2 ? 2000 + Number(numericMatch[3]) : Number(numericMatch[3]);
    let day = first;
    let month = second;
    if (first > 12) {
      day = first;
      month = second;
    } else if (second > 12) {
      day = second;
      month = first;
    }
    return toIsoDate(yr, month - 1, day);
  }

  if (fallbackMonthIdx !== null) {
    const dayOnlyMatch = normalized.match(/^(\d{1,2})(?:\s+(20\d{2}))?$/);
    if (dayOnlyMatch) {
      const day = Number(dayOnlyMatch[1]);
      const yr = dayOnlyMatch[2] ? Number(dayOnlyMatch[2]) : fallbackYear;
      return toIsoDate(yr, fallbackMonthIdx, day);
    }
  }

  return null;
}

export function parseEventDateRangeIso(
  dateStr?: string | null,
  referenceNow: Date = new Date()
): { startIso: string; endIso: string } | null {
  if (!hasConcreteEventSchedule(dateStr)) return null;

  const cleaned = String(dateStr)
    .split(/[•|]/)[0]
    .replace(/[–—]/g, '-')
    .replace(/\bto\b/gi, '-')
    .trim();

  const isoMatches = Array.from(cleaned.matchAll(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g));
  if (isoMatches.length > 0) {
    const first = isoMatches[0];
    const last = isoMatches[isoMatches.length - 1];
    const startIso = toIsoDate(Number(first[1]), Number(first[2]) - 1, Number(first[3]));
    const endIso = toIsoDate(Number(last[1]), Number(last[2]) - 1, Number(last[3])) || startIso;
    if (!startIso || !endIso) return null;
    return endIso < startIso ? { startIso: endIso, endIso: startIso } : { startIso, endIso };
  }

  const fourDigitYears = Array.from(cleaned.matchAll(/\b(20\d{2})\b/g));
  const twoDigitYearMatch = cleaned.match(/['’](\d{2})\b/);
  let resolvedYear = referenceNow.getFullYear();
  if (fourDigitYears.length > 0) {
    resolvedYear = Number(fourDigitYears[fourDigitYears.length - 1][1]);
  } else if (twoDigitYearMatch) {
    resolvedYear = 2000 + Number(twoDigitYearMatch[1]);
  }

  const segments = cleaned
    .split(/\s*-\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;

  const firstSeg = segments[0];
  const lastSeg = segments[segments.length - 1];
  const startMonth = findMonthIndex(firstSeg);
  const endMonth = findMonthIndex(lastSeg);

  const startIso = parseDateSegmentToIso(firstSeg, resolvedYear, endMonth);
  const endIso = parseDateSegmentToIso(lastSeg, resolvedYear, startMonth) || startIso;
  if (!startIso || !endIso) return null;

  return endIso < startIso ? { startIso: endIso, endIso: startIso } : { startIso, endIso };
}

export const SUPER_ADMIN_EMAILS = [
  'info@aveeranex.com',
  'kvrkkumarphd@gmail.com',
  'rajeshkumar.agile@gmail.com',
] as const;

/**
 * Returns true if the account is a platform Super Admin.
 * Super Admins only govern event approvals and host rights; they do not approve/manage participants.
 */
export function isSuperAdminUser(
  user?: { role?: string | null; email?: string | null } | null
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  return (SUPER_ADMIN_EMAILS as readonly string[]).includes(normalizedEmail);
}

/**
 * Returns true if the account is a non-Super-Admin Event Host Admin or Event Coordinator.
 */
export function isEventHostOrCoordinator(
  user?: { role?: string | null; category?: string | null; email?: string | null } | null
): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  return (
    user.role === 'admin' ||
    user.category === 'ADMIN' ||
    user.category === 'EVENT_COORDINATOR'
  );
}

export function normalizeEventName(name?: string | null): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Strict event-scope matching to isolate Event Hosts & Coordinators to their own event.
 * Matches normalized exact event names, plus baseline "AVEERANEX INNOVATE" edition equivalence,
 * without generic substring matching that can leak across distinct events.
 */
export function isSameEvent(
  eventA?: string | null,
  eventB?: string | null
): boolean {
  const a = normalizeEventName(eventA);
  const b = normalizeEventName(eventB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes('aveeranex innovate') && b.includes('aveeranex innovate')) {
    return true;
  }
  return false;
}

export function isCertGenerationEnabledForEvent(
  eventName: string | undefined | null,
  enabledMap?: Record<string, boolean> | null
): boolean {
  if (!eventName || !enabledMap) return false;
  const norm = normalizeEventName(eventName);
  if (!norm) return false;
  if (Object.prototype.hasOwnProperty.call(enabledMap, norm)) {
    return Boolean(enabledMap[norm]);
  }
  for (const [key, val] of Object.entries(enabledMap)) {
    if (val && isSameEvent(key, norm)) return true;
  }
  return false;
}
