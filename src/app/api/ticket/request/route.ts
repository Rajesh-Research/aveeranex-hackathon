import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { updateUser } from '@/lib/db';
import {
  formatCalendarDateRange,
  inferEventType,
  isValidIsoCalendarDate,
} from '@/lib/eventStatus';
import { TicketAttendanceMode } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    if (user.ticketStatus === 'ISSUED' || user.ticketStatus === 'CHECKED_IN') {
      return NextResponse.json(
        {
          message: 'Your entry ticket is already approved and issued!',
          user: toPublicUser(user),
        },
        { status: 200 }
      );
    }

    const body = await request.json();
    const {
      eventType,
      assignedEvent,
      attendanceMode,
      startDate,
      endDate,
      teamName,
      contact,
    } = body;

    const cleanEvent = (assignedEvent || user.assignedEvent || user.presentedOn || '').trim();
    if (!cleanEvent) {
      return NextResponse.json(
        { error: 'Please select an Event Name or enter it manually.' },
        { status: 400 }
      );
    }

    if (attendanceMode !== 'ONLINE' && attendanceMode !== 'OFFLINE') {
      return NextResponse.json(
        { error: 'Please select Online or Offline attendance mode.' },
        { status: 400 }
      );
    }

    const cleanStart = typeof startDate === 'string' ? startDate.trim() : '';
    const cleanEnd = typeof endDate === 'string' ? endDate.trim() : '';

    if (!isValidIsoCalendarDate(cleanStart)) {
      return NextResponse.json(
        { error: 'Please choose a valid Event Start Date from the calendar.' },
        { status: 400 }
      );
    }

    if (cleanEnd && (!isValidIsoCalendarDate(cleanEnd) || cleanEnd < cleanStart)) {
      return NextResponse.json(
        { error: 'End Date must be a valid calendar date on or after Start Date.' },
        { status: 400 }
      );
    }

    const cleanContact = typeof contact === 'string' ? contact.trim() : '';
    if (!cleanContact) {
      return NextResponse.json(
        { error: 'Contact / WhatsApp number is required.' },
        { status: 400 }
      );
    }

    const formattedDateRange = formatCalendarDateRange(cleanStart, cleanEnd || cleanStart);
    if (!formattedDateRange) {
      return NextResponse.json(
        { error: 'Unable to parse the selected calendar date range.' },
        { status: 400 }
      );
    }

    const resolvedEventType = inferEventType(eventType, cleanEvent);
    const mode: TicketAttendanceMode = attendanceMode;

    let existingCfg: Record<string, unknown> = {};
    if (user.ticketConfig && typeof user.ticketConfig === 'string') {
      try {
        const parsed = JSON.parse(user.ticketConfig);
        if (parsed && typeof parsed === 'object') {
          existingCfg = parsed;
        }
      } catch {
        // Ignore malformed ticketConfig JSON
      }
    }

    const mergedCfg = {
      ...existingCfg,
      requestedStartDate: cleanStart,
      requestedEndDate: cleanEnd || cleanStart,
      attendanceMode: mode,
      eventType: resolvedEventType,
    };

    const updated = await updateUser(user.id, {
      ticketStatus: 'PENDING_APPROVAL',
      eventType: resolvedEventType,
      ticketAttendanceMode: mode,
      ticketEventDate: formattedDateRange,
      ticketPassType:
        mode === 'ONLINE' ? 'ONLINE PARTICIPANT PASS' : 'OFFLINE PARTICIPANT PASS',
      ticketVenue:
        mode === 'ONLINE'
          ? 'Online / Virtual Event Access'
          : user.ticketVenue && !/online|virtual/i.test(user.ticketVenue)
          ? user.ticketVenue
          : 'Official Event Venue',
      ticketRemarks: undefined,
      teamName: typeof teamName === 'string' && teamName.trim() ? teamName.trim() : user.teamName,
      contact: cleanContact,
      assignedEvent: cleanEvent,
      presentedOn: cleanEvent,
      ticketConfig: JSON.stringify(mergedCfg),
    });

    if (!updated) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    return NextResponse.json({
      message: 'Entry ticket request submitted for Event Host Admin / Event Coordinator approval!',
      user: toPublicUser(updated),
    });
  } catch (error: any) {
    console.error('Ticket request error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
