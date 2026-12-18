import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  getEnrollmentById,
  getEnrollmentsByUserId,
  getEventHostUsersLightweight,
  getUserById,
  issueEnrollmentTicket,
  issueEventTicket,
  projectUserWithEnrollment,
  updateEventEnrollment,
  updateUser,
} from '@/lib/db';
import {
  isSuperAdminUser,
  isEventHostOrCoordinator,
  isSameEvent,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);
    if (!isSuperAdmin && !isHostOrCoord) {
      return NextResponse.json(
        { error: 'Forbidden. Super Admin, Event Host Admin, or Event Coordinator privileges required.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { action, userId, enrollmentId, remarks, submissionStatus, submissionRound, submissionFeedback } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const target = await getUserById(userId);
    if (!target) {
      return NextResponse.json({ error: 'Participant or stakeholder not found.' }, { status: 404 });
    }

    const callerEvent = (caller.assignedEvent || caller.presentedOn || '').trim();
    const isPrimaryMatch = isSameEvent(callerEvent, target.assignedEvent || target.presentedOn);
    let targetEnr =
      typeof enrollmentId === 'string' && enrollmentId.startsWith('enr_')
        ? await getEnrollmentById(enrollmentId)
        : undefined;

    if (typeof enrollmentId === 'string' && enrollmentId.startsWith('enr_')) {
      if (!targetEnr || targetEnr.userId !== target.id) {
        return NextResponse.json({ error: 'Enrollment record not found.' }, { status: 404 });
      }
      if (!isSuperAdmin && !isSameEvent(callerEvent, targetEnr.eventName)) {
        return NextResponse.json(
          { error: 'Forbidden. Enrollment belongs to another hosted event.' },
          { status: 403 }
        );
      }
    } else if (!isSuperAdmin && !isPrimaryMatch) {
      const userEnrs = await getEnrollmentsByUserId(target.id);
      targetEnr = userEnrs.find((e) => isSameEvent(callerEvent, e.eventName));
      if (!targetEnr) {
        return NextResponse.json(
          { error: 'Forbidden. Attendee belongs to another hosted event.' },
          { status: 403 }
        );
      }
    }

    const shouldSyncPrimary = targetEnr
      ? isSameEvent(target.assignedEvent || target.presentedOn, targetEnr.eventName)
      : true;

    if (action === 'APPROVE_TICKET') {
      const hostUsers = await getEventHostUsersLightweight();
      const targetEventName = (
        targetEnr?.eventName ||
        target.assignedEvent ||
        target.presentedOn ||
        ''
      ).trim();

      const matchingHost = targetEventName
        ? hostUsers.find(
            (u) =>
              isEventHostOrCoordinator(u) &&
              isSameEvent(u.assignedEvent || u.presentedOn, targetEventName)
          )
        : undefined;

      const baseSource = targetEnr || target;
      let liteConfigStr: string | undefined = baseSource.ticketConfig;
      if (matchingHost?.ticketConfig) {
        try {
          const parsedHostCfg = JSON.parse(matchingHost.ticketConfig);
          const { customTemplateUrl: _omit, ...restHostCfg } = parsedHostCfg;
          let existingUserCfg: Record<string, unknown> = {};
          if (baseSource.ticketConfig) {
            try {
              existingUserCfg = JSON.parse(baseSource.ticketConfig);
            } catch {}
          }
          liteConfigStr = JSON.stringify({
            ...restHostCfg,
            requestedStartDate: existingUserCfg.requestedStartDate,
            requestedEndDate: existingUserCfg.requestedEndDate,
            attendanceMode: baseSource.ticketAttendanceMode || existingUserCfg.attendanceMode,
            eventType: baseSource.eventType || restHostCfg.eventType,
          });
        } catch {
          // Keep existing target ticketConfig
        }
      }

      const ticketOptions = {
        issuedBy: caller.name,
        attendanceMode: baseSource.ticketAttendanceMode,
        venue: matchingHost?.ticketVenue || baseSource.ticketVenue,
        eventDate:
          baseSource.ticketEventDate ||
          matchingHost?.ticketEventDate ||
          matchingHost?.eventDates,
        gate: matchingHost?.ticketGate || baseSource.ticketGate,
        theme: matchingHost?.ticketTheme || baseSource.ticketTheme,
        eventType: baseSource.eventType || matchingHost?.eventType,
        ticketConfig: liteConfigStr,
        remarks: typeof remarks === 'string' ? remarks : undefined,
      };

      if (targetEnr) {
        const updatedEnr = await issueEnrollmentTicket(targetEnr.id, ticketOptions);
        const refreshedParent = (await getUserById(userId)) || target;
        return NextResponse.json({
          message: `Entry ticket (${updatedEnr?.ticketId}) approved & issued for ${target.name}!`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(refreshedParent, updatedEnr)) : null,
        });
      }

      const updated = await issueEventTicket(userId, ticketOptions);

      return NextResponse.json({
        message: `Entry ticket (${updated?.ticketId}) approved & issued for ${target.name}!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    if (action === 'DECLINE_TICKET') {
      const declineUpdates = {
        ticketStatus: 'REVOKED' as const,
        ticketRemarks:
          typeof remarks === 'string' && remarks.trim()
            ? remarks.trim()
            : 'Entry ticket request declined by Host Admin.',
      };
      if (targetEnr) {
        const updatedEnr = await updateEventEnrollment(targetEnr.id, declineUpdates);
        let syncedUser = target;
        if (shouldSyncPrimary) {
          syncedUser = (await updateUser(userId, declineUpdates)) || target;
        }
        return NextResponse.json({
          message: `Entry ticket request declined for ${target.name}.`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(syncedUser, updatedEnr)) : null,
        });
      }

      const updated = await updateUser(userId, declineUpdates);

      return NextResponse.json({
        message: `Entry ticket request declined for ${target.name}.`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    if (action === 'REVIEW_SUBMISSION') {
      const baseSource = targetEnr || target;
      const reviewUpdates = {
        submissionStatus: submissionStatus || baseSource.submissionStatus || 'PENDING_REVIEW',
        submissionRound: submissionRound || baseSource.submissionRound,
        submissionFeedback:
          typeof submissionFeedback === 'string'
            ? submissionFeedback.trim()
            : baseSource.submissionFeedback,
      };
      if (targetEnr) {
        const updatedEnr = await updateEventEnrollment(targetEnr.id, reviewUpdates);
        let syncedUser = target;
        if (shouldSyncPrimary) {
          syncedUser = (await updateUser(userId, reviewUpdates)) || target;
        }
        return NextResponse.json({
          message: `Submission evaluation & remarks saved for ${target.name}!`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(syncedUser, updatedEnr)) : null,
        });
      }

      const updated = await updateUser(userId, reviewUpdates);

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
