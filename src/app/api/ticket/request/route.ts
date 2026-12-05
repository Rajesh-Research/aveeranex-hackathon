import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  getAllUsersLightweight,
  getEnrollmentById,
  getEnrollmentsByUserId,
  getUserById,
  updateEventEnrollment,
  updateUser,
} from '@/lib/db';
import {
  formatCalendarDateRange,
  hasConcreteEventSchedule,
  inferEventType,
  isEventHostOrCoordinator,
  isSameEvent,
  isValidIsoCalendarDate,
  parseEventDateRangeIso,
} from '@/lib/eventStatus';
import { BASELINE_EVENT_NAME } from '@/lib/homeShowcase';
import { TicketAttendanceMode } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const body = await request.json();
    const {
      enrollmentId,
      eventType,
      assignedEvent,
      attendanceMode,
      startDate,
      endDate,
      eventDate,
      teamName,
      contact,
    } = body;

    const isMultiEnrollment =
      typeof enrollmentId === 'string' && enrollmentId.startsWith('enr_');
    const targetEnr = isMultiEnrollment ? await getEnrollmentById(enrollmentId) : undefined;

    if (isMultiEnrollment) {
      if (!targetEnr) {
        return NextResponse.json({ error: 'Enrollment record not found.' }, { status: 404 });
      }
      if (targetEnr.userId !== user.id) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
      if (targetEnr.ticketStatus === 'ISSUED' || targetEnr.ticketStatus === 'CHECKED_IN') {
        const rows = await getEnrollmentsByUserId(user.id);
        return NextResponse.json(
          {
            message: 'Your entry ticket for this event is already approved and issued!',
            user: toPublicUser(user),
            enrollment: targetEnr,
            enrollments: buildEffectiveEnrollmentsForUser(user, rows),
          },
          { status: 200 }
        );
      }
    } else if (user.ticketStatus === 'ISSUED' || user.ticketStatus === 'CHECKED_IN') {
      const rows = await getEnrollmentsByUserId(user.id);
      return NextResponse.json(
        {
          message: 'Your entry ticket is already approved and issued!',
          user: toPublicUser(user),
          enrollments: buildEffectiveEnrollmentsForUser(user, rows),
        },
        { status: 200 }
      );
    }

    const cleanEvent = (
      assignedEvent ||
      targetEnr?.eventName ||
      user.assignedEvent ||
      user.presentedOn ||
      ''
    ).trim();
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
    const rawEventDate = typeof eventDate === 'string' ? eventDate.trim() : '';

    // Check Event Host Admin / Event Coordinator schedule so attendees get official dates printed directly
    let hostScheduleDate = '';
    let hostOfflineVenue = '';
    try {
      const allUsers = await getAllUsersLightweight();
      const matchingHost =
        allUsers.find(
          (u) =>
            isEventHostOrCoordinator(u) &&
            isSameEvent(u.assignedEvent || u.presentedOn, cleanEvent) &&
            hasConcreteEventSchedule(u.ticketEventDate || u.eventDates)
        ) ||
        allUsers.find(
          (u) =>
            isEventHostOrCoordinator(u) &&
            isSameEvent(u.assignedEvent || u.presentedOn, cleanEvent)
        );
      if (matchingHost) {
        const rawHostDate = (matchingHost.ticketEventDate || matchingHost.eventDates || '').trim();
        if (hasConcreteEventSchedule(rawHostDate)) {
          hostScheduleDate = rawHostDate;
        }
        const rawHostVenue = (matchingHost.ticketVenue || '').trim();
        if (rawHostVenue && !/online|virtual|zoom|meet/i.test(rawHostVenue)) {
          hostOfflineVenue = rawHostVenue;
        }
      }
    } catch {
      // Safe fallback
    }
    if (!hostScheduleDate && isSameEvent(cleanEvent, BASELINE_EVENT_NAME)) {
      hostScheduleDate = '22 November 2026';
    }

    let formattedDateRange: string | null = null;
    let resolvedStartIso: string | undefined;
    let resolvedEndIso: string | undefined;

    if (hostScheduleDate) {
      formattedDateRange = hostScheduleDate;
      const parsedRange = parseEventDateRangeIso(hostScheduleDate);
      resolvedStartIso =
        parsedRange?.startIso || (isValidIsoCalendarDate(cleanStart) ? cleanStart : undefined);
      resolvedEndIso =
        parsedRange?.endIso ||
        (isValidIsoCalendarDate(cleanEnd) ? cleanEnd : resolvedStartIso);
    } else if (!cleanStart && hasConcreteEventSchedule(rawEventDate)) {
      formattedDateRange = rawEventDate;
      const parsedRange = parseEventDateRangeIso(rawEventDate);
      resolvedStartIso = parsedRange?.startIso;
      resolvedEndIso = parsedRange?.endIso || resolvedStartIso;
    } else {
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

      formattedDateRange = formatCalendarDateRange(cleanStart, cleanEnd || cleanStart);
      if (!formattedDateRange) {
        return NextResponse.json(
          { error: 'Unable to parse the selected calendar date range.' },
          { status: 400 }
        );
      }
      resolvedStartIso = cleanStart;
      resolvedEndIso = cleanEnd || cleanStart;
    }

    const cleanContact = typeof contact === 'string' ? contact.trim() : user.contact?.trim() || '';
    if (!cleanContact) {
      return NextResponse.json(
        { error: 'Contact / WhatsApp number is required.' },
        { status: 400 }
      );
    }

    const resolvedEventType = inferEventType(eventType || targetEnr?.eventType, cleanEvent);
    const mode: TicketAttendanceMode = attendanceMode;

    const passTypePrefix =
      user.category === 'MENTOR_JURY'
        ? mode === 'ONLINE'
          ? 'ONLINE MENTOR / JURY PASS'
          : 'OFFLINE MENTOR / JURY PASS'
        : user.category === 'TECHNICAL_COORDINATOR'
        ? mode === 'ONLINE'
          ? 'ONLINE TECH COORDINATOR PASS'
          : 'OFFLINE TECH COORDINATOR PASS'
        : mode === 'ONLINE'
        ? 'ONLINE PARTICIPANT PASS'
        : 'OFFLINE PARTICIPANT PASS';

    const venueSource = targetEnr?.ticketVenue || user.ticketVenue || hostOfflineVenue;
    const computedVenue =
      mode === 'ONLINE'
        ? 'Online / Virtual Event Access'
        : venueSource && !/online|virtual/i.test(venueSource)
        ? venueSource
        : 'Official Event Venue';

    const existingConfigSource = targetEnr?.ticketConfig || user.ticketConfig;
    let existingCfg: Record<string, unknown> = {};
    if (existingConfigSource && typeof existingConfigSource === 'string') {
      try {
        const parsed = JSON.parse(existingConfigSource);
        if (parsed && typeof parsed === 'object') {
          existingCfg = parsed;
        }
      } catch {
        // Ignore malformed ticketConfig JSON
      }
    }

    const mergedCfg = {
      ...existingCfg,
      ...(resolvedStartIso ? { requestedStartDate: resolvedStartIso } : {}),
      ...(resolvedEndIso ? { requestedEndDate: resolvedEndIso } : {}),
      attendanceMode: mode,
      eventType: resolvedEventType,
    };

    const cleanTeamName =
      typeof teamName === 'string' && teamName.trim()
        ? teamName.trim()
        : targetEnr?.teamName || user.teamName;

    if (targetEnr) {
      const updatedEnr = await updateEventEnrollment(targetEnr.id, {
        ticketStatus: 'PENDING_APPROVAL',
        eventName: cleanEvent,
        eventType: resolvedEventType,
        ticketAttendanceMode: mode,
        ticketEventDate: formattedDateRange,
        ticketPassType: passTypePrefix,
        ticketVenue: computedVenue,
        ticketRemarks: undefined,
        teamName: cleanTeamName,
        contact: cleanContact,
        ticketConfig: JSON.stringify(mergedCfg),
      });

      if (isSameEvent(user.assignedEvent || user.presentedOn, cleanEvent)) {
        await updateUser(user.id, {
          ticketStatus: 'PENDING_APPROVAL',
          eventType: resolvedEventType,
          ticketAttendanceMode: mode,
          ticketEventDate: formattedDateRange,
          ticketPassType: passTypePrefix,
          ticketVenue: computedVenue,
          ticketRemarks: undefined,
          teamName: cleanTeamName,
          contact: cleanContact,
          assignedEvent: cleanEvent,
          presentedOn: cleanEvent,
          ticketConfig: JSON.stringify(mergedCfg),
        });
      }

      const refreshedUser = (await getUserById(user.id)) || user;
      const rows = await getEnrollmentsByUserId(user.id);
      return NextResponse.json({
        message: 'Entry ticket request submitted for Event Host Admin / Event Coordinator approval!',
        user: toPublicUser(refreshedUser),
        enrollment: updatedEnr,
        enrollments: buildEffectiveEnrollmentsForUser(refreshedUser, rows),
      });
    }

    const updated = await updateUser(user.id, {
      ticketStatus: 'PENDING_APPROVAL',
      eventType: resolvedEventType,
      ticketAttendanceMode: mode,
      ticketEventDate: formattedDateRange,
      ticketPassType: passTypePrefix,
      ticketVenue: computedVenue,
      ticketRemarks: undefined,
      teamName: cleanTeamName,
      contact: cleanContact,
      assignedEvent: cleanEvent,
      presentedOn: cleanEvent,
      ticketConfig: JSON.stringify(mergedCfg),
    });

    if (!updated) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const rows = await getEnrollmentsByUserId(user.id);
    return NextResponse.json({
      message: 'Entry ticket request submitted for Event Host Admin / Event Coordinator approval!',
      user: toPublicUser(updated),
      enrollments: buildEffectiveEnrollmentsForUser(updated, rows),
    });
  } catch (error: any) {
    console.error('Ticket request error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
