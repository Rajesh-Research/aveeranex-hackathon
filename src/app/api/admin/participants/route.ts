import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { getAllUsers, isPostgresConnected } from '@/lib/db';
import {
  isSuperAdminUser,
  isEventHostOrCoordinator,
  isSameEvent,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);

    if (!isSuperAdmin && !isHostOrCoord) {
      return NextResponse.json(
        { error: 'Forbidden. Admin or Event Coordinator access required.' },
        { status: 403 }
      );
    }

    const allUsers = await getAllUsers();
    // Exclude all Super Admins from user lists
    const nonRootUsers = allUsers.filter((u) => !isSuperAdminUser(u));
    const callerEvent = (caller.assignedEvent || caller.presentedOn || '').trim();

    // Super Admin sees all participants (read-only) and hosts/coordinators;
    // Host Admins / Event Coordinators strictly see only their own event's non-host users.
    const visibleUsers = isSuperAdmin
      ? nonRootUsers
      : !callerEvent
      ? []
      : nonRootUsers.filter(
          (u) =>
            u.id !== caller.id &&
            u.role !== 'admin' &&
            u.category !== 'ADMIN' &&
            u.category !== 'EVENT_COORDINATOR' &&
            isSameEvent(callerEvent, u.assignedEvent || u.presentedOn)
        );

    const publicList = visibleUsers.map(toPublicUser);

    const stats = {
      total: publicList.length,
      participants: publicList.filter((p) => (p.category || 'PARTICIPANT') === 'PARTICIPANT').length,
      mentors: publicList.filter((p) => p.category === 'MENTOR_JURY').length,
      techCoordinators: publicList.filter((p) => p.category === 'TECHNICAL_COORDINATOR').length,
      eventCoordinators: publicList.filter((p) => p.category === 'EVENT_COORDINATOR').length,
      admins: isSuperAdmin
        ? nonRootUsers.filter((p) => p.role === 'admin' || p.category === 'ADMIN').length
        : 0,
      pending: publicList.filter((p) => p.certificateStatus === 'PENDING_APPROVAL').length,
      approved: publicList.filter((p) => p.certificateStatus === 'APPROVED').length,
      rejected: publicList.filter((p) => p.certificateStatus === 'REJECTED').length,
      notRequested: publicList.filter((p) => p.certificateStatus === 'NOT_REQUESTED').length,
      pendingTickets: publicList.filter((p) => p.ticketStatus === 'PENDING_APPROVAL').length,
      isPostgres: isPostgresConnected(),
    };

    return NextResponse.json(
      {
        participants: publicList,
        stats,
        caller: toPublicUser(caller),
        isSuperAdmin,
        hostEvent: callerEvent || null,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin participants fetch error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
