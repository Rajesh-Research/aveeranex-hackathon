import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { getAllUsers, getUserById, issueEventTicket, updateUser } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin =
      caller.role === 'super_admin' || caller.email.toLowerCase() === 'info@aveeranex.com';
    const isHostOrAdmin =
      isSuperAdmin ||
      caller.role === 'admin' ||
      caller.category === 'ADMIN' ||
      caller.category === 'EVENT_COORDINATOR';

    if (!isHostOrAdmin) {
      return NextResponse.json(
        { error: 'Forbidden. Admin or Event Host privileges required.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { action, userId, remarks, submissionStatus, submissionRound, submissionFeedback } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const target = await getUserById(userId);
    if (!target) {
      return NextResponse.json({ error: 'Participant not found.' }, { status: 404 });
    }

    if (!isSuperAdmin) {
      const callerEvent = (caller.assignedEvent || caller.presentedOn || '').trim().toLowerCase();
      const targetEvent = (target.assignedEvent || target.presentedOn || '').trim().toLowerCase();
      if (
        callerEvent &&
        targetEvent &&
        targetEvent !== callerEvent &&
        !targetEvent.includes(callerEvent) &&
        !callerEvent.includes(targetEvent)
      ) {
        return NextResponse.json(
          { error: 'Forbidden. Participant belongs to another hosted event.' },
          { status: 403 }
        );
      }
    }

    if (action === 'APPROVE_TICKET') {
      const allUsers = await getAllUsers();
      const targetEventLower = (target.assignedEvent || target.presentedOn || '')
        .trim()
        .toLowerCase();

      const matchingHost = targetEventLower
        ? allUsers.find((u) => {
            const isHost =
              u.category === 'ADMIN' ||
              u.category === 'EVENT_COORDINATOR' ||
              u.role === 'admin' ||
              u.role === 'super_admin';
            if (!isHost) return false;
            const hostEvent = (u.assignedEvent || u.presentedOn || '').trim().toLowerCase();
            return (
              hostEvent === targetEventLower ||
              (hostEvent.length > 0 && targetEventLower.includes(hostEvent))
            );
          })
        : undefined;

      let liteConfigStr: string | undefined = target.ticketConfig;
      if (matchingHost?.ticketConfig) {
        try {
          const parsedHostCfg = JSON.parse(matchingHost.ticketConfig);
          const { customTemplateUrl: _omit, ...restHostCfg } = parsedHostCfg;
          let existingUserCfg: Record<string, unknown> = {};
          if (target.ticketConfig) {
            try {
              existingUserCfg = JSON.parse(target.ticketConfig);
            } catch {}
          }
          liteConfigStr = JSON.stringify({
            ...restHostCfg,
            requestedStartDate: existingUserCfg.requestedStartDate,
            requestedEndDate: existingUserCfg.requestedEndDate,
            attendanceMode: target.ticketAttendanceMode || existingUserCfg.attendanceMode,
            eventType: target.eventType || restHostCfg.eventType,
          });
        } catch {
          // Keep existing target ticketConfig
        }
      }

      const updated = await issueEventTicket(userId, {
        issuedBy: caller.name,
        attendanceMode: target.ticketAttendanceMode,
        venue: matchingHost?.ticketVenue || target.ticketVenue,
        eventDate:
          target.ticketEventDate ||
          matchingHost?.ticketEventDate ||
          matchingHost?.eventDates,
        gate: matchingHost?.ticketGate || target.ticketGate,
        theme: matchingHost?.ticketTheme || target.ticketTheme,
        eventType: target.eventType || matchingHost?.eventType,
        ticketConfig: liteConfigStr,
        remarks: typeof remarks === 'string' ? remarks : undefined,
      });

      return NextResponse.json({
        message: `Entry ticket (${updated?.ticketId}) approved & issued for ${target.name}!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    if (action === 'DECLINE_TICKET') {
      const updated = await updateUser(userId, {
        ticketStatus: 'REVOKED',
        ticketRemarks:
          typeof remarks === 'string' && remarks.trim()
            ? remarks.trim()
            : 'Entry ticket request declined by Host Admin.',
      });

      return NextResponse.json({
        message: `Entry ticket request declined for ${target.name}.`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    if (action === 'REVIEW_SUBMISSION') {
      const updated = await updateUser(userId, {
        submissionStatus: submissionStatus || target.submissionStatus || 'PENDING_REVIEW',
        submissionRound: submissionRound || target.submissionRound,
        submissionFeedback:
          typeof submissionFeedback === 'string'
            ? submissionFeedback.trim()
            : target.submissionFeedback,
      });

      return NextResponse.json({
        message: `Submission evaluation & remarks saved for ${target.name}!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (error: any) {
    console.error('Admin ticket action error:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error.' },
      { status: 500 }
    );
  }
}
