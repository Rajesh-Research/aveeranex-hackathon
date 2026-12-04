import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { getAllUsers } from '@/lib/db';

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
        const userEvent = (user.assignedEvent || user.presentedOn || '').trim().toLowerCase();
        const matchingHost =
          allUsers.find(
            (u) =>
              (u.category === 'ADMIN' ||
                u.category === 'EVENT_COORDINATOR' ||
                u.role === 'admin' ||
                u.role === 'super_admin') &&
              Boolean(u.ticketConfig) &&
              Boolean(userEvent) &&
              ((u.assignedEvent || u.presentedOn || '').trim().toLowerCase() === userEvent ||
                (u.assignedEvent || u.presentedOn || '').trim().toLowerCase().includes(userEvent) ||
                userEvent.includes((u.assignedEvent || u.presentedOn || '').trim().toLowerCase()))
          ) ||
          allUsers.find(
            (u) =>
              (u.category === 'ADMIN' ||
                u.category === 'EVENT_COORDINATOR' ||
                u.role === 'admin' ||
                u.role === 'super_admin') &&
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
