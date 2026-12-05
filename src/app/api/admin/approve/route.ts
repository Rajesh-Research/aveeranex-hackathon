import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  approveCertificate,
  approveEnrollmentCertificate,
  getEnrollmentById,
  getEnrollmentsByUserId,
  getUserById,
  projectUserWithEnrollment,
} from '@/lib/db';
import { syncApprovalToGoogleSheets } from '@/lib/notifications';
import {
  isSuperAdminUser,
  isEventHostOrCoordinator,
  isSameEvent,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);

    if (!isSuperAdmin && !isHostOrCoord) {
      return NextResponse.json(
        { error: 'Forbidden. You do not have certificate approval privileges.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { userId, enrollmentId, awardLevel, includeParticipationToo, awardOrientation, runnerTheme } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const targetUser = await getUserById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const targetIsParticipant = (targetUser.category || 'PARTICIPANT') === 'PARTICIPANT';
    const callerEvent = (caller.assignedEvent || caller.presentedOn || '').trim();
    let targetEnr =
      typeof enrollmentId === 'string' && enrollmentId.startsWith('enr_')
        ? await getEnrollmentById(enrollmentId)
        : undefined;

    if (targetIsParticipant) {
      if (isSuperAdmin) {
        return NextResponse.json(
          {
            error:
              'Forbidden. Super Admin only approves hosted events. Participant certificates are approved exclusively by their Event Host Admin or Event Coordinator.',
          },
          { status: 403 }
        );
      }

      if (!isHostOrCoord) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      if (typeof enrollmentId === 'string' && enrollmentId.startsWith('enr_')) {
        if (!targetEnr || targetEnr.userId !== targetUser.id) {
          return NextResponse.json({ error: 'Enrollment record not found.' }, { status: 404 });
        }
        if (!isSameEvent(callerEvent, targetEnr.eventName)) {
          return NextResponse.json(
            { error: 'Forbidden. Participant enrollment belongs to another hosted event.' },
            { status: 403 }
          );
        }
      } else if (!isSameEvent(callerEvent, targetUser.assignedEvent || targetUser.presentedOn)) {
        const userEnrs = await getEnrollmentsByUserId(targetUser.id);
        targetEnr = userEnrs.find((e) => isSameEvent(callerEvent, e.eventName));
        if (!targetEnr) {
          return NextResponse.json(
            { error: 'Forbidden. Participant belongs to another hosted event.' },
            { status: 403 }
          );
        }
      }
    } else if (!isSuperAdmin) {
      const targetIsProtectedHost =
        isSuperAdminUser(targetUser) ||
        targetUser.role === 'admin' ||
        targetUser.category === 'ADMIN' ||
        targetUser.category === 'EVENT_COORDINATOR';
      if (
        targetIsProtectedHost ||
        !isSameEvent(callerEvent, targetUser.assignedEvent || targetUser.presentedOn)
      ) {
        return NextResponse.json(
          { error: 'Forbidden. You can only approve stakeholders within your own hosted event.' },
          { status: 403 }
        );
      }
    }

    if (targetEnr) {
      const updatedEnr = await approveEnrollmentCertificate(
        targetEnr.id,
        caller.name,
        awardLevel,
        includeParticipationToo !== undefined ? Boolean(includeParticipationToo) : true,
        awardOrientation,
        runnerTheme
      );
      if (!updatedEnr) {
        return NextResponse.json({ error: 'Failed to approve certificate.' }, { status: 500 });
      }
      const refreshedParent = (await getUserById(userId)) || targetUser;
      const projectedUser = projectUserWithEnrollment(refreshedParent, updatedEnr);
      await syncApprovalToGoogleSheets(projectedUser).catch((e) =>
        console.error('Error syncing approval to Google Sheets:', e)
      );
      return NextResponse.json({
        message: `Certificate approved successfully for ${targetUser.name}!`,
        user: toPublicUser(projectedUser),
      });
    }

    const updatedUser = await approveCertificate(
      userId,
      caller.name,
      awardLevel,
      includeParticipationToo !== undefined ? Boolean(includeParticipationToo) : true,
      awardOrientation,
      runnerTheme
    );
    if (!updatedUser) {
      return NextResponse.json({ error: 'Failed to approve certificate.' }, { status: 500 });
    }

    // Sync approval and Certificate ID to Google Sheets if configured
    await syncApprovalToGoogleSheets(updatedUser).catch((e) =>
      console.error('Error syncing approval to Google Sheets:', e)
    );

    return NextResponse.json({
      message: `Certificate approved successfully for ${updatedUser.name}!`,
      user: toPublicUser(updatedUser),
    });
  } catch (error) {
    console.error('Approve certificate error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
