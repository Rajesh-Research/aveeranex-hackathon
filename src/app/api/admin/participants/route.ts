import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  getAllEnrollmentsLightweight,
  getAllUsersLightweight,
  getCertificatesEnabledMap,
  isPostgresConnected,
  projectUserWithEnrollment,
} from '@/lib/db';
import {
  isSuperAdminUser,
  isEventHostOrCoordinator,
  isSameEvent,
} from '@/lib/eventStatus';
import { EventEnrollment, PublicParticipantInfo } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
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

    const [allUsers, allEnrollments, certificatesEnabledByEvent] = await Promise.all([
      getAllUsersLightweight(),
      getAllEnrollmentsLightweight(),
      getCertificatesEnabledMap(),
    ]);
    // Exclude all Super Admins from user lists
    const nonRootUsers = allUsers.filter((u) => !isSuperAdminUser(u));
    const userById = new Map(nonRootUsers.map((u) => [u.id, u]));
    const enrollmentsByUser = new Map<string, EventEnrollment[]>();
    for (const enr of allEnrollments) {
      const list = enrollmentsByUser.get(enr.userId) || [];
      list.push(enr);
      enrollmentsByUser.set(enr.userId, list);
    }

    const callerEvent = (caller.assignedEvent || caller.presentedOn || '').trim();

    // Super Admin sees all users (read-only on participants) with their full multi-event enrollments list;
    // Host Admins / Event Coordinators see only their own event's non-host users + projected multi-event enrollments.
    let publicList: PublicParticipantInfo[] = [];

    if (isSuperAdmin) {
      publicList = nonRootUsers.map((u) => ({
        ...toPublicUser(u),
        enrollments: buildEffectiveEnrollmentsForUser(u, enrollmentsByUser.get(u.id) || []),
      }));
    } else if (callerEvent) {
      const scopedMap = new Map<string, PublicParticipantInfo>();
      for (const u of nonRootUsers) {
        if (
          u.id === caller.id ||
          u.role === 'admin' ||
          u.category === 'ADMIN' ||
          u.category === 'EVENT_COORDINATOR'
        ) {
          continue;
        }
        if (isSameEvent(callerEvent, u.assignedEvent || u.presentedOn)) {
          scopedMap.set(u.id, toPublicUser(u));
        }
      }

      for (const enr of allEnrollments) {
        if (!isSameEvent(callerEvent, enr.eventName)) continue;
        const parent = userById.get(enr.userId);
        if (
          !parent ||
          parent.id === caller.id ||
          parent.role === 'admin' ||
          parent.category === 'ADMIN' ||
          parent.category === 'EVENT_COORDINATOR'
        ) {
          continue;
        }
        scopedMap.set(parent.id, toPublicUser(projectUserWithEnrollment(parent, enr)));
      }

      publicList = Array.from(scopedMap.values());
    }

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
        certificatesEnabledByEvent,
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
