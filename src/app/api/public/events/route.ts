import { NextResponse } from 'next/server';
import { getAllUsers } from '@/lib/db';
import {
  PublicShowcaseEvent,
  parseEventEndDate,
  isEventDatePassed,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

const BASELINE_EVENT_NAME = "AVEERANEX INNOVATE - NOV'26";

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
    const allUsers = await getAllUsers();
    const approvedHosts = allUsers.filter(
      (u) => u.eventApproved && Boolean((u.assignedEvent || u.presentedOn)?.trim())
    );

    const details = approvedHosts.map((u) => ({
      name: (u.assignedEvent || u.presentedOn) as string,
      eventType: u.eventType || 'Hackathon',
      hostName: u.name,
      organization: u.organization || u.college || 'Aveeranex Partner',
      rounds: u.eventRounds || '',
      dates: u.eventDates || '',
      prizes: u.eventPrizes || '',
      bannerUrl: u.eventBannerUrl || '',
      description: u.eventDescription || '',
    }));

    // Preserve backward-compatible deduplicated arrays for /signup & /dashboard
    const eventNames = Array.from(
      new Set([BASELINE_EVENT_NAME, ...details.map((e) => e.name)])
    );

    const seenOptionNames = new Set<string>([BASELINE_EVENT_NAME]);
    const eventOptions = [
      {
        name: BASELINE_EVENT_NAME,
        eventType: 'Hackathon',
        dates: '',
        organization: 'AVEERANEX',
      },
    ];
    for (const ev of details) {
      if (!seenOptionNames.has(ev.name)) {
        seenOptionNames.add(ev.name);
        eventOptions.push({
          name: ev.name,
          eventType: ev.eventType,
          dates: ev.dates,
          organization: ev.organization,
        });
      }
    }

    // Deduplicate approved hosts by normalized lowercase event name and merge non-empty fields
    interface MergedHostRecord {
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
    }

    const hostMap = new Map<string, MergedHostRecord>();
    for (const u of approvedHosts) {
      const evName = ((u.assignedEvent || u.presentedOn) as string).trim();
      const key = evName.toLowerCase();
      const existing = hostMap.get(key);
      const effectiveDate = (u.eventDates || u.ticketEventDate || '').trim();
      const effectiveOrg = (u.organization || u.college || '').trim() || 'Aveeranex Partner';
      const effectiveVenue = (u.ticketVenue || '').trim();

      if (!existing) {
        hostMap.set(key, {
          id: u.id,
          name: evName,
          eventType: u.eventType || 'Hackathon',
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
        existing.eventType = existing.eventType || u.eventType || 'Hackathon';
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
      const matchingUsers = allUsers.filter((p) => {
        const pEv = (p.assignedEvent || p.presentedOn || '').trim().toLowerCase();
        return pEv === key;
      });
      const participantCount = matchingUsers.filter(
        (p) => (p.category || 'PARTICIPANT') === 'PARTICIPANT'
      ).length;
      const approvedCerts = matchingUsers.filter(
        (p) => p.certificateStatus === 'APPROVED' && Boolean(p.certificateId)
      );
      const endDate = parseEventEndDate(rec.dates, now);
      const passed = isEventDatePassed(rec.dates, now);

      showcaseEvents.push({
        id: rec.id,
        name: rec.name,
        eventType: rec.eventType || 'Hackathon',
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
        participantCount,
        approvedCertCount: approvedCerts.length,
        sampleCertificateId: approvedCerts[0]?.certificateId || null,
      });
    }

    // Always include baseline Completed Edition "AVEERANEX INNOVATE - NOV'26" unless already registered
    const baselineKey = BASELINE_EVENT_NAME.toLowerCase();
    if (!hostMap.has(baselineKey)) {
      const baselineUsers = allUsers.filter((p) => {
        const pEv = (p.assignedEvent || p.presentedOn || '').trim().toLowerCase();
        return pEv.includes('aveeranex innovate');
      });
      const baselineParticipants = baselineUsers.filter(
        (p) => (p.category || 'PARTICIPANT') === 'PARTICIPANT'
      ).length;
      const baselineCerts = baselineUsers.filter(
        (p) => p.certificateStatus === 'APPROVED' && Boolean(p.certificateId)
      ).length;

      showcaseEvents.push(buildBaselineShowcaseEvent(baselineParticipants, baselineCerts));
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
    return NextResponse.json(
      {
        events: [BASELINE_EVENT_NAME],
        details: [],
        eventOptions: [
          {
            name: BASELINE_EVENT_NAME,
            eventType: 'Hackathon',
            dates: '',
            organization: 'AVEERANEX',
          },
        ],
        showcaseEvents: [buildBaselineShowcaseEvent()],
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  }
}
