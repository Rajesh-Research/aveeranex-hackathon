import { NextResponse } from 'next/server';
import { getAllEnrollments, getAllUsers } from '@/lib/db';
import { EVENT_TYPES, EventType, User } from '@/lib/types';
import {
  PublicShowcaseEvent,
  PublicEventOption,
  parseEventEndDate,
  isEventDatePassed,
  inferEventType,
  isSameEvent,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

const BASELINE_EVENT_NAME = "AVEERANEX INNOVATE - NOV'26";

function resolveHostEventType(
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

function buildBaselineShowcaseEvent(
  participantCount: number = 0,
  approvedCertCount: number = 0
): PublicShowcaseEvent {
  return {
    id: 'baseline-aveeranex-innovate-nov26',
    name: BASELINE_EVENT_NAME,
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
  };
}

export async function GET() {
  try {
    const now = new Date();
    const [allUsers, allEnrollments] = await Promise.all([
      getAllUsers(),
      getAllEnrollments(),
    ]);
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

    // Deduplicate approved hosts by normalized lowercase event name and merge non-empty fields
    interface MergedHostRecord {
      id: string;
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
    }

    const hostMap = new Map<string, MergedHostRecord>();
    for (const u of approvedHosts) {
      const evName = ((u.assignedEvent || u.presentedOn) as string).trim();
      const key = evName.toLowerCase();
      const existing = hostMap.get(key);
      const effectiveDate = (u.eventDates || u.ticketEventDate || '').trim();
      const effectiveOrg = (u.organization || u.college || '').trim() || 'Aveeranex Partner';
      const effectiveVenue = (u.ticketVenue || '').trim();
      const { eventType: resolvedType, isExplicit } = resolveHostEventType(u, evName);

      if (!existing) {
        hostMap.set(key, {
          id: u.id,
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
        });
      } else {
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
    }

    const showcaseEvents: PublicShowcaseEvent[] = [];

    for (const [key, rec] of Array.from(hostMap.entries())) {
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

      showcaseEvents.push({
        id: rec.id,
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
      });
    }

    // Always include baseline Completed Edition "AVEERANEX INNOVATE - NOV'26" unless already registered
    const baselineKey = BASELINE_EVENT_NAME.toLowerCase();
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

      showcaseEvents.push(
        buildBaselineShowcaseEvent(baselineParticipantIds.size, baselineCertKeys.size)
      );
    }

    // Sort: LIVE first (soonest endDateIso first, undated live events after dated live events),
    // then COMPLETED (most recent endDateIso first)
    showcaseEvents.sort((a, b) => {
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
    });

    const eventOptions: PublicEventOption[] = showcaseEvents.map((ev) => ({
      id: ev.id,
      name: ev.name,
      eventType: inferEventType(ev.eventType, ev.name),
      dates: ev.dates,
      organization: ev.organization,
      venue: ev.venue,
      hostName: ev.hostName,
      status: ev.status,
    }));

    const eventNames = showcaseEvents.map((ev) => ev.name);

    return NextResponse.json(
      {
        events: eventNames,
        details,
        eventOptions,
        showcaseEvents,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Fetch public events error:', error);
    const baselineFallback = buildBaselineShowcaseEvent();
    const fallbackOption: PublicEventOption = {
      id: baselineFallback.id,
      name: baselineFallback.name,
      eventType: 'Hackathon',
      dates: baselineFallback.dates,
      organization: baselineFallback.organization,
      venue: baselineFallback.venue,
      hostName: baselineFallback.hostName,
      status: 'COMPLETED',
    };
    return NextResponse.json(
      {
        events: [BASELINE_EVENT_NAME],
        details: [],
        eventOptions: [fallbackOption],
        showcaseEvents: [baselineFallback],
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  }
}
