import {
  EVENT_TYPES,
  EventEnrollment,
  EventType,
  HomeShowcaseItem,
  User,
} from '@/lib/types';
import {
  PublicShowcaseEvent,
  inferEventType,
  isEventDatePassed,
  isSameEvent,
  normalizeEventName,
  parseEventEndDate,
} from '@/lib/eventStatus';

export const BASELINE_EVENT_NAME = "AVEERANEX INNOVATE - NOV'26";

export function resolveHostEventType(
  user: Pick<User, 'eventType' | 'ticketConfig'>,
  eventName: string
): { eventType: EventType; isExplicit: boolean } {
  let ticketCfgEventType: string | undefined;
  if (user.ticketConfig && typeof user.ticketConfig === 'string') {
    try {
      const parsed = JSON.parse(user.ticketConfig);
      if (parsed && typeof parsed.eventType === 'string') {
        ticketCfgEventType = parsed.eventType;
      }
    } catch {
      // Ignore malformed ticketConfig JSON
    }
  }

  const rawExplicit = (user.eventType || ticketCfgEventType || '').trim();
  const isExplicit = Boolean(
    rawExplicit && EVENT_TYPES.some((et) => et.toLowerCase() === rawExplicit.toLowerCase())
  );

  return {
    eventType: inferEventType(rawExplicit || null, eventName),
    isExplicit,
  };
}

export function buildBaselineShowcaseEvent(
  participantCount: number = 0,
  approvedCertCount: number = 0,
  cfg?: HomeShowcaseItem
): PublicShowcaseEvent {
  const baselineKey = normalizeEventName(BASELINE_EVENT_NAME);
  return {
    id: 'baseline-aveeranex-innovate-nov26',
    name: cfg?.eventName || BASELINE_EVENT_NAME,
    eventType: 'Hackathon',
    hostName: 'Dr. Rajesh Kumar',
    organization: 'AVEERANEX (OPC) PRIVATE LIMITED',
    rounds: 'Grand Edition Completed',
    dates: '22 November 2026',
    venue: 'Online Portal',
    prizes: '',
    bannerUrl: '',
    description: '',
    status: 'COMPLETED',
    endDateIso: '2026-11-22T23:59:59.999Z',
    participantCount,
    approvedCertCount,
    sampleCertificateId: 'AVX-2026-NOV-9841',
    eventKey: baselineKey,
    visibleOnHome: cfg ? Boolean(cfg.visibleOnHome) : true,
    sortOrder: cfg ? cfg.sortOrder : undefined,
    certificatesEnabled: cfg ? Boolean(cfg.certificatesEnabled) : false,
    isApproved: true,
    isBaseline: true,
  };
}

export function compareShowcaseAutoOrder(
  a: PublicShowcaseEvent,
  b: PublicShowcaseEvent
): number {
  if (a.status !== b.status) {
    return a.status === 'LIVE' ? -1 : 1;
  }
  const aTime = a.endDateIso ? new Date(a.endDateIso).getTime() : null;
  const bTime = b.endDateIso ? new Date(b.endDateIso).getTime() : null;

  if (a.status === 'LIVE') {
    if (aTime !== null && bTime !== null) return aTime - bTime;
    if (aTime !== null) return -1;
    if (bTime !== null) return 1;
    return a.name.localeCompare(b.name);
  }

  if (aTime !== null && bTime !== null) return bTime - aTime;
  if (aTime !== null) return -1;
  if (bTime !== null) return 1;
  return a.name.localeCompare(b.name);
}

export function buildHomeShowcaseCatalog(
  allUsers: User[],
  allEnrollments: EventEnrollment[],
  showcaseConfig: HomeShowcaseItem[],
  now: Date = new Date(),
  includeUnapproved: boolean = false
): {
  allItems: PublicShowcaseEvent[];
  visibleItems: PublicShowcaseEvent[];
  details: Array<{
    name: string;
    eventType: EventType;
    hostName: string;
    organization: string;
    rounds: string;
    dates: string;
    prizes: string;
    bannerUrl: string;
    description: string;
  }>;
} {
  const userById = new Map(allUsers.map((u) => [u.id, u]));
  const approvedHosts = allUsers.filter(
    (u) => u.eventApproved && Boolean((u.assignedEvent || u.presentedOn)?.trim())
  );

  const details = approvedHosts.map((u) => {
    const evName = ((u.assignedEvent || u.presentedOn) as string).trim();
    const { eventType } = resolveHostEventType(u, evName);
    return {
      name: evName,
      eventType,
      hostName: u.name,
      organization: u.organization || u.college || 'Aveeranex Partner',
      rounds: u.eventRounds || '',
      dates: (u.eventDates || u.ticketEventDate || '').trim(),
      prizes: u.eventPrizes || '',
      bannerUrl: u.eventBannerUrl || '',
      description: u.eventDescription || '',
    };
  });

  interface MergedHostRecord {
    id: string;
    hostUserId: string;
    eventKey: string;
    name: string;
    eventType: EventType;
    hasExplicitEventType: boolean;
    hostName: string;
    organization: string;
    rounds: string;
    dates: string;
    venue: string;
    prizes: string;
    bannerUrl: string;
    description: string;
    isApproved: boolean;
  }

  const hostMap = new Map<string, MergedHostRecord>();

  const addHostToMap = (u: User, isApproved: boolean) => {
    const evName = ((u.assignedEvent || u.presentedOn) as string).trim();
    const key = normalizeEventName(evName);
    if (!key) return;
    const existing = hostMap.get(key);
    const effectiveDate = (u.eventDates || u.ticketEventDate || '').trim();
    const effectiveOrg = (u.organization || u.college || '').trim() || 'Aveeranex Partner';
    const effectiveVenue = (u.ticketVenue || '').trim();
    const { eventType: resolvedType, isExplicit } = resolveHostEventType(u, evName);

    if (!existing) {
      hostMap.set(key, {
        id: u.id,
        hostUserId: u.id,
        eventKey: key,
        name: evName,
        eventType: resolvedType,
        hasExplicitEventType: isExplicit,
        hostName: u.name,
        organization: effectiveOrg,
        rounds: u.eventRounds || '',
        dates: effectiveDate,
        venue: effectiveVenue,
        prizes: u.eventPrizes || '',
        bannerUrl: u.eventBannerUrl || '',
        description: u.eventDescription || '',
        isApproved,
      });
    } else if (existing.isApproved === isApproved) {
      if (!existing.hasExplicitEventType && isExplicit) {
        existing.eventType = resolvedType;
        existing.hasExplicitEventType = true;
      }
      if (existing.organization === 'Aveeranex Partner' && effectiveOrg !== 'Aveeranex Partner') {
        existing.organization = effectiveOrg;
      }
      if (!existing.rounds && u.eventRounds) existing.rounds = u.eventRounds;
      if (!existing.dates && effectiveDate) existing.dates = effectiveDate;
      if (!existing.venue && effectiveVenue) existing.venue = effectiveVenue;
      if (!existing.prizes && u.eventPrizes) existing.prizes = u.eventPrizes;
      if (!existing.bannerUrl && u.eventBannerUrl) existing.bannerUrl = u.eventBannerUrl;
      if (!existing.description && u.eventDescription) existing.description = u.eventDescription;
    }
  };

  for (const u of approvedHosts) {
    addHostToMap(u, true);
  }

  if (includeUnapproved) {
    const unapprovedHosts = allUsers.filter(
      (u) =>
        (u.category === 'ADMIN' || u.category === 'EVENT_COORDINATOR') &&
        !u.eventApproved &&
        Boolean((u.assignedEvent || u.presentedOn)?.trim())
    );
    for (const u of unapprovedHosts) {
      const evName = ((u.assignedEvent || u.presentedOn) as string).trim();
      const key = normalizeEventName(evName);
      if (!key || hostMap.has(key)) continue;
      addHostToMap(u, false);
    }
  }

  const configMap = new Map<string, HomeShowcaseItem>();
  for (const cfg of showcaseConfig) {
    const k = normalizeEventName(cfg.eventKey || cfg.eventName);
    if (k) configMap.set(k, { ...cfg, eventKey: k });
  }

  const allItems: PublicShowcaseEvent[] = [];

  for (const rec of Array.from(hostMap.values())) {
    const participantIds = new Set<string>();
    const approvedCertIds = new Map<string, string>();

    for (const p of allUsers) {
      const pEv = (p.assignedEvent || p.presentedOn || '').trim();
      if (!pEv || !isSameEvent(rec.name, pEv)) continue;
      if ((p.category || 'PARTICIPANT') === 'PARTICIPANT') {
        participantIds.add(p.id);
      }
      if (p.certificateStatus === 'APPROVED' && p.certificateId) {
        approvedCertIds.set(p.id, p.certificateId);
      }
    }

    for (const enr of allEnrollments) {
      if (!isSameEvent(rec.name, enr.eventName)) continue;
      const parent = userById.get(enr.userId);
      if (!parent || (parent.category || 'PARTICIPANT') === 'PARTICIPANT') {
        participantIds.add(enr.userId);
      }
      if (enr.certificateStatus === 'APPROVED' && enr.certificateId) {
        approvedCertIds.set(enr.id, enr.certificateId);
      }
    }

    const approvedCertList = Array.from(approvedCertIds.values());
    const endDate = parseEventEndDate(rec.dates, now);
    const passed = isEventDatePassed(rec.dates, now);
    const cfg = configMap.get(rec.eventKey);

    allItems.push({
      id: rec.id,
      hostUserId: rec.hostUserId,
      eventKey: rec.eventKey,
      name: rec.name,
      eventType: rec.eventType,
      hostName: rec.hostName,
      organization: rec.organization,
      rounds: rec.rounds,
      dates: rec.dates,
      venue: rec.venue,
      prizes: rec.prizes,
      bannerUrl: rec.bannerUrl,
      description: rec.description,
      status: passed ? 'COMPLETED' : 'LIVE',
      endDateIso: endDate ? endDate.toISOString() : null,
      participantCount: participantIds.size,
      approvedCertCount: approvedCertList.length,
      sampleCertificateId: approvedCertList[0] || null,
      visibleOnHome: rec.isApproved ? (cfg ? Boolean(cfg.visibleOnHome) : true) : false,
      sortOrder: cfg ? cfg.sortOrder : undefined,
      certificatesEnabled: cfg ? Boolean(cfg.certificatesEnabled) : false,
      isApproved: rec.isApproved,
      isBaseline: false,
    });
  }

  // Always include baseline Completed Edition "AVEERANEX INNOVATE - NOV'26" unless overridden by host
  const baselineKey = normalizeEventName(BASELINE_EVENT_NAME);
  if (!hostMap.has(baselineKey)) {
    const baselineParticipantIds = new Set<string>();
    const baselineCertKeys = new Set<string>();

    for (const p of allUsers) {
      const pEv = (p.assignedEvent || p.presentedOn || '').trim().toLowerCase();
      if (!pEv.includes('aveeranex innovate')) continue;
      if ((p.category || 'PARTICIPANT') === 'PARTICIPANT') {
        baselineParticipantIds.add(p.id);
      }
      if (p.certificateStatus === 'APPROVED' && p.certificateId) {
        baselineCertKeys.add(p.certificateId);
      }
    }

    for (const enr of allEnrollments) {
      if (!enr.eventName.trim().toLowerCase().includes('aveeranex innovate')) continue;
      const parent = userById.get(enr.userId);
      if (!parent || (parent.category || 'PARTICIPANT') === 'PARTICIPANT') {
        baselineParticipantIds.add(enr.userId);
      }
      if (enr.certificateStatus === 'APPROVED' && enr.certificateId) {
        baselineCertKeys.add(enr.certificateId);
      }
    }

    allItems.push(
      buildBaselineShowcaseEvent(
        baselineParticipantIds.size,
        baselineCertKeys.size,
        configMap.get(baselineKey)
      )
    );
  }

  allItems.sort((a, b) => {
    const aHasOrder = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder);
    const bHasOrder = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder);
    if (aHasOrder && bHasOrder) {
      if (a.sortOrder !== b.sortOrder) {
        return (a.sortOrder as number) - (b.sortOrder as number);
      }
      return compareShowcaseAutoOrder(a, b);
    }
    if (aHasOrder) return -1;
    if (bHasOrder) return 1;
    return compareShowcaseAutoOrder(a, b);
  });

  const visibleItems = allItems.filter(
    (item) => item.isApproved && item.visibleOnHome !== false
  );

  return {
    allItems,
    visibleItems,
    details,
  };
}
