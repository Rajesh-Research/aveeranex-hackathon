import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { getAllUsers } from '@/lib/db';
import { isEventHostOrCoordinator, isSameEvent } from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    let hostTicketConfig: string | null = user.ticketConfig || null;
    if (
      user.ticketId &&
      (user.ticketStatus === 'ISSUED' || user.ticketStatus === 'CHECKED_IN')
    ) {
      try {
        const allUsers = await getAllUsers();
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
      } catch {
        // Keep existing user ticketConfig fallback
      }
    }

    return NextResponse.json(
      {
        user: toPublicUser(user),
        hostTicketConfig,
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
