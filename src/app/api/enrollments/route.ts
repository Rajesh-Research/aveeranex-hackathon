import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  createEventEnrollment,
  getEnrollmentsByUserId,
  updateUser,
} from '@/lib/db';
import { inferEventType, isSameEvent } from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const rows = await getEnrollmentsByUserId(caller.id);
    const enrollments = buildEffectiveEnrollmentsForUser(caller, rows);

    return NextResponse.json(
      { enrollments },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error: any) {
    console.error('Enrollments GET error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    if ((caller.category || 'PARTICIPANT') !== 'PARTICIPANT') {
      return NextResponse.json(
        { error: 'Multi-event applications are only available for Participant accounts.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const cleanEvent = typeof body.eventName === 'string' ? body.eventName.trim() : '';
    if (!cleanEvent) {
      return NextResponse.json(
        { error: 'Event Name is required to apply.' },
        { status: 400 }
      );
    }

    const dbRows = await getEnrollmentsByUserId(caller.id);
    const effective = buildEffectiveEnrollmentsForUser(caller, dbRows);

    const existing = effective.find((e) => isSameEvent(e.eventName, cleanEvent));
    if (existing) {
      return NextResponse.json({
        message: 'You are already enrolled in this event.',
        enrollment: existing,
        enrollments: effective,
        user: toPublicUser(caller),
      });
    }

    const resolvedType = inferEventType(body.eventType, cleanEvent);
    const cleanTeam = typeof body.teamName === 'string' ? body.teamName.trim() : undefined;
    const cleanTopic = typeof body.topicTitle === 'string' ? body.topicTitle.trim() : undefined;
    const cleanDomain = typeof body.topicDomain === 'string' ? body.topicDomain.trim() : undefined;

    const created = await createEventEnrollment({
      userId: caller.id,
      eventName: cleanEvent,
      eventType: resolvedType,
      teamName: cleanTeam || caller.teamName,
      topicTitle: cleanTopic || caller.topicTitle,
      topicDomain: cleanDomain || caller.topicDomain,
      contact: caller.contact,
    });

    let refreshedUser = caller;
    const hasPrimaryEvent = Boolean((caller.assignedEvent || caller.presentedOn || '').trim());
    if (!hasPrimaryEvent) {
      const updated = await updateUser(caller.id, {
        assignedEvent: cleanEvent,
        presentedOn: cleanEvent,
        eventType: resolvedType,
        ...(cleanTeam ? { teamName: cleanTeam } : {}),
        ...(cleanTopic ? { topicTitle: cleanTopic } : {}),
        ...(cleanDomain ? { topicDomain: cleanDomain } : {}),
      });
      if (updated) {
        refreshedUser = updated;
      }
    }

    const updatedRows = await getEnrollmentsByUserId(caller.id);
    const refreshedEnrollments = buildEffectiveEnrollmentsForUser(refreshedUser, updatedRows);

    return NextResponse.json(
      {
        message: `Successfully enrolled in "${cleanEvent}"! You can now apply for your Entry Ticket, Project Submission, and Certificate.`,
        enrollment: created,
        enrollments: refreshedEnrollments,
        user: toPublicUser(refreshedUser),
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Enrollments POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error.' },
      { status: 500 }
    );
  }
}
