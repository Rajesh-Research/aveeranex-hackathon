import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  getCertificatesEnabledMap,
  getEnrollmentsByUserId,
  getEventSocialLinksMap,
  getHostTicketConfigs,
  getHostCertTemplates,
  getCertificateRequestsByUserId,
} from '@/lib/db';
import { buildHostCertTemplate } from '@/lib/certTemplate';
import type { CertificateTemplateConfig } from '@/components/CertificateCanvas';
import type { CertificateOptionItem } from '@/lib/types';
import {
  isEventHostOrCoordinator,
  isSameEvent,
  normalizeEventName,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const isLite = request.nextUrl.searchParams.get('lite') === '1';
    const user = await getAuthUserFromRequest(request, { lite: true });
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const [userEnrollments, certificatesEnabledByEvent] = await Promise.all([
      getEnrollmentsByUserId(user.id),
      getCertificatesEnabledMap(),
    ]);
    const enrollments = buildEffectiveEnrollmentsForUser(user, userEnrollments);

    if (isLite) {
      return NextResponse.json(
        {
          user: toPublicUser(user),
          enrollments: enrollments.map((e) => ({
            id: e.id,
            userId: e.userId,
            eventName: e.eventName,
            eventType: e.eventType,
          })),
          certificatesEnabledByEvent,
        },
        {
          headers: {
            'Cache-Control': 'no-store, max-age=0',
          },
        }
      );
    }

    const [eventSocialLinksByEvent, certificateRequests] = await Promise.all([
      getEventSocialLinksMap(),
      getCertificateRequestsByUserId(user.id),
    ]);

    const relevantEvents = Array.from(
      new Set(
        [
          user.assignedEvent || '',
          user.presentedOn || '',
          ...enrollments.map((e) => e.eventName || ''),
        ]
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

    let hostTicketConfig: string | null = user.ticketConfig || null;
    const hostTicketConfigsByEvent: Record<string, string> = {};
    const hostCertTemplatesByEvent: Record<string, CertificateTemplateConfig> = {};
    const certificateOptionsByEvent: Record<string, CertificateOptionItem[]> = {};

    try {
      const [allUsers, hostCertRows] = await Promise.all([
        getHostTicketConfigs(),
        getHostCertTemplates(relevantEvents.length > 0 ? relevantEvents : undefined),
      ]);

      // Prefer non-super-admin host/coordinator templates first when mapping events
      const sortedCertRows = [...hostCertRows].sort((a, b) =>
        (a.role === 'super_admin' ? 1 : 0) - (b.role === 'super_admin' ? 1 : 0)
      );

      for (const hc of sortedCertRows) {
        if (!isEventHostOrCoordinator(hc)) continue;
        const evKey = normalizeEventName(hc.assignedEvent || hc.presentedOn);
        const parsedTpl = buildHostCertTemplate(hc);
        if (evKey && parsedTpl && !hostCertTemplatesByEvent[evKey]) {
          hostCertTemplatesByEvent[evKey] = parsedTpl;
          if (Array.isArray(parsedTpl.certificateOptions) && parsedTpl.certificateOptions.length > 0) {
            certificateOptionsByEvent[evKey] = parsedTpl.certificateOptions.filter((o) => o.enabled !== false);
          }
        }
      }

      for (const u of allUsers) {
        if (!isEventHostOrCoordinator(u) || !u.ticketConfig) continue;
        const evKey = normalizeEventName(u.assignedEvent || u.presentedOn);
        if (evKey && !hostTicketConfigsByEvent[evKey]) {
          hostTicketConfigsByEvent[evKey] = u.ticketConfig;
        }
      }

      if (
        user.ticketId &&
        (user.ticketStatus === 'ISSUED' || user.ticketStatus === 'CHECKED_IN')
      ) {
        const userEvent = (user.assignedEvent || user.presentedOn || '').trim();
        const matchingHost =
          allUsers.find(
            (u) =>
              isEventHostOrCoordinator(u) &&
              Boolean(u.ticketConfig) &&
              isSameEvent(u.assignedEvent || u.presentedOn, userEvent)
          ) ||
          allUsers.find(
            (u) =>
              isEventHostOrCoordinator(u) &&
              Boolean(u.ticketConfig) &&
              u.name === user.ticketIssuedBy
          );

        if (matchingHost?.ticketConfig) {
          hostTicketConfig = matchingHost.ticketConfig;
        }
      }
    } catch {
      // Keep existing fallback
    }

    return NextResponse.json(
      {
        user: toPublicUser(user),
        enrollments,
        hostTicketConfig,
        hostTicketConfigsByEvent,
        hostCertTemplatesByEvent,
        certificateOptionsByEvent,
        certificateRequests,
        certificatesEnabledByEvent,
        eventSocialLinksByEvent,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    return NextResponse.json({ user: null }, { status: 500 });
  }
}
