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
    const user = await getAuthUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const [userEnrollments, certificatesEnabledByEvent, eventSocialLinksByEvent, certificateRequests] = await Promise.all([
      getEnrollmentsByUserId(user.id),
      getCertificatesEnabledMap(),
      getEventSocialLinksMap(),
      getCertificateRequestsByUserId(user.id),
    ]);
    const enrollments = buildEffectiveEnrollmentsForUser(user, userEnrollments);

    let hostTicketConfig: string | null = user.ticketConfig || null;
    const hostTicketConfigsByEvent: Record<string, string> = {};
    const hostCertTemplatesByEvent: Record<string, CertificateTemplateConfig> = {};
    const certificateOptionsByEvent: Record<string, CertificateOptionItem[]> = {};

    try {
      const [allUsers, hostCertRows] = await Promise.all([
        getHostTicketConfigs(),
        getHostCertTemplates(),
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
