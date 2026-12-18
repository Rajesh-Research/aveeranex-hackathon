import { NextResponse } from 'next/server';
import {
  getAllEnrollmentsLightweight,
  getAllUsersLightweight,
  getHomeShowcaseConfig,
  getHostCertOptionSummaries,
} from '@/lib/db';
import {
  PublicEventOption,
  inferEventType,
} from '@/lib/eventStatus';
import {
  BASELINE_EVENT_NAME,
  buildBaselineShowcaseEvent,
  buildHomeShowcaseCatalog,
} from '@/lib/homeShowcase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const now = new Date();
    const [allUsers, allEnrollments, showcaseConfig, certOptionsByEvent] = await Promise.all([
      getAllUsersLightweight(),
      getAllEnrollmentsLightweight(),
      getHomeShowcaseConfig(),
      getHostCertOptionSummaries().catch(() => ({})),
    ]);

    const { allItems, visibleItems, details } = buildHomeShowcaseCatalog(
      allUsers,
      allEnrollments,
      showcaseConfig,
      now,
      false
    );

    const eventOptions: PublicEventOption[] = allItems.map((ev) => ({
      id: ev.id,
      name: ev.name,
      eventType: inferEventType(ev.eventType, ev.name),
      dates: ev.dates,
      organization: ev.organization,
      venue: ev.venue,
      hostName: ev.hostName,
      status: ev.status,
    }));

    const eventNames = allItems.map((ev) => ev.name);

    return NextResponse.json(
      {
        events: eventNames,
        details,
        eventOptions,
        showcaseEvents: visibleItems,
        certOptionsByEvent,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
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
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  }
}
