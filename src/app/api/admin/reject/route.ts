import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  getEnrollmentById,
  getEnrollmentsByUserId,
  getUserById,
  projectUserWithEnrollment,
  rejectCertificate,
  rejectEnrollmentCertificate,
} from '@/lib/db';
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
        { error: 'Forbidden. You do not have certificate management privileges.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { userId, enrollmentId, reason } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const targetUser = await getUserById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: 'Participant not found.' }, { status: 404 });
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
              'Forbidden. Super Admin cannot reject participant certificates. Participant approvals are managed exclusively by Event Host Admins and Event Coordinators.',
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
          { error: 'Forbidden. You can only manage stakeholders within your own hosted event.' },
          { status: 403 }
        );
      }
    }

    if (targetEnr) {
      const updatedEnr = await rejectEnrollmentCertificate(targetEnr.id, reason);
      if (!updatedEnr) {
        return NextResponse.json({ error: 'Failed to update certificate status.' }, { status: 500 });
      }
      const refreshedParent = (await getUserById(userId)) || targetUser;
      return NextResponse.json({
        message: `Certificate request rejected for ${targetUser.name}.`,
        user: toPublicUser(projectUserWithEnrollment(refreshedParent, updatedEnr)),
      });
    }

    const updatedUser = await rejectCertificate(userId, reason);
    if (!updatedUser) {
      return NextResponse.json({ error: 'Failed to update certificate status.' }, { status: 500 });
    }

    return NextResponse.json({
      message: `Certificate request rejected for ${updatedUser.name}.`,
      user: toPublicUser(updatedUser),
    });
  } catch (error) {
    console.error('Reject certificate error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
