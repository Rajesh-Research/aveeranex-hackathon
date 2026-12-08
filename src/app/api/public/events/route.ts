import { NextResponse } from 'next/server';
import {
  getAllEnrollmentsLightweight,
  getAllUsersLightweight,
  getHomeShowcaseConfig,
  getHostCertTemplates,
} from '@/lib/db';
import {
  PublicEventOption,
  inferEventType,
  normalizeEventName,
} from '@/lib/eventStatus';
import { buildHostCertTemplate } from '@/lib/certTemplate';
import {
  BASELINE_EVENT_NAME,
  buildBaselineShowcaseEvent,
  buildHomeShowcaseCatalog,
} from '@/lib/homeShowcase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const now = new Date();
    const [allUsers, allEnrollments, showcaseConfig, hostCertTemplates] = await Promise.all([
      getAllUsersLightweight(),
      getAllEnrollmentsLightweight(),
      getHomeShowcaseConfig(),
      getHostCertTemplates().catch(() => []),
    ]);

    const certOptionsByEvent: Record<
      string,
      Array<{ id: string; optionType: string; label: string; description?: string }>
    > = {};
    for (const hc of hostCertTemplates) {
      const evKey = normalizeEventName(hc.assignedEvent || hc.presentedOn);
      if (!evKey || certOptionsByEvent[evKey]) continue;
      const tpl = buildHostCertTemplate(hc);
      if (tpl?.certificateOptions && tpl.certificateOptions.length > 0) {
        certOptionsByEvent[evKey] = tpl.certificateOptions
          .filter((o) => o.enabled !== false)
          .map((o) => ({
            id: o.id,
            optionType: o.optionType,
            label: o.label,
            description: o.description,
          }));
      }
    }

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
