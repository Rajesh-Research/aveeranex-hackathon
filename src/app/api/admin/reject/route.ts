import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { rejectCertificate, getUserById } from '@/lib/db';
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
    const { userId, reason } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const targetUser = await getUserById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: 'Participant not found.' }, { status: 404 });
    }

    const targetIsParticipant = (targetUser.category || 'PARTICIPANT') === 'PARTICIPANT';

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

      if (
        !isHostOrCoord ||
        !isSameEvent(
          caller.assignedEvent || caller.presentedOn,
          targetUser.assignedEvent || targetUser.presentedOn
        )
      ) {
        return NextResponse.json(
          { error: 'Forbidden. Participant belongs to another hosted event.' },
          { status: 403 }
        );
      }
    } else if (!isSuperAdmin) {
      const targetIsProtectedHost =
        isSuperAdminUser(targetUser) ||
        targetUser.role === 'admin' ||
        targetUser.category === 'ADMIN' ||
        targetUser.category === 'EVENT_COORDINATOR';
      if (
        targetIsProtectedHost ||
        !isSameEvent(
          caller.assignedEvent || caller.presentedOn,
          targetUser.assignedEvent || targetUser.presentedOn
        )
      ) {
        return NextResponse.json(
          { error: 'Forbidden. You can only manage stakeholders within your own hosted event.' },
          { status: 403 }
        );
      }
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
