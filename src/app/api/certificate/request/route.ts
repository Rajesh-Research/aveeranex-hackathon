import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  getCertificatesEnabledMap,
  getEnrollmentById,
  getEnrollmentsByUserId,
  getUserById,
  requestCertificate,
  updateEventEnrollment,
} from '@/lib/db';
import { isCertGenerationEnabledForEvent, isSameEvent } from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    let enrollmentId = '';
    try {
      const body = await request.json();
      if (body && typeof body.enrollmentId === 'string') {
        enrollmentId = body.enrollmentId.trim();
      }
    } catch {
      // Optional JSON body
    }

    const isParticipant = (user.category || 'PARTICIPANT') === 'PARTICIPANT';
    const responseMsg = isParticipant
      ? 'Certificate generation request submitted for Event Host Admin / Event Coordinator approval.'
      : 'Certificate generation request submitted for administrative approval.';

    if (enrollmentId.startsWith('enr_')) {
      const enr = await getEnrollmentById(enrollmentId);
      if (!enr) {
        return NextResponse.json({ error: 'Enrollment record not found.' }, { status: 404 });
      }
      if (enr.userId !== user.id) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
      if (isParticipant) {
        const enabledMap = await getCertificatesEnabledMap();
        if (!isCertGenerationEnabledForEvent(enr.eventName, enabledMap)) {
          return NextResponse.json(
            {
              error:
                'Certificate generation is currently disabled for this event. It will open once enabled by the Event Host Admin, Event Coordinator, or Super Admin.',
            },
            { status: 403 }
          );
        }
      }
      if (enr.certificateStatus === 'APPROVED') {
        const rows = await getEnrollmentsByUserId(user.id);
        return NextResponse.json({
          message: 'Certificate is already approved!',
          user: toPublicUser(user),
          enrollment: enr,
          enrollments: buildEffectiveEnrollmentsForUser(user, rows),
        });
      }

      const updatedEnr = await updateEventEnrollment(enr.id, {
        certificateStatus: 'PENDING_APPROVAL',
      });
      if (isSameEvent(user.assignedEvent || user.presentedOn, enr.eventName)) {
        await requestCertificate(user.id);
      }

      const refreshedUser = (await getUserById(user.id)) || user;
      const rows = await getEnrollmentsByUserId(user.id);
      return NextResponse.json({
        message: responseMsg,
        user: toPublicUser(refreshedUser),
        enrollment: updatedEnr,
        enrollments: buildEffectiveEnrollmentsForUser(refreshedUser, rows),
      });
    }

    if (isParticipant) {
      const targetEventName = (user.assignedEvent || user.presentedOn || '').trim();
      const enabledMap = await getCertificatesEnabledMap();
      if (!isCertGenerationEnabledForEvent(targetEventName, enabledMap)) {
        return NextResponse.json(
          {
            error:
              'Certificate generation is currently disabled for this event. It will open once enabled by the Event Host Admin, Event Coordinator, or Super Admin.',
          },
          { status: 403 }
        );
      }
    }

    if (user.certificateStatus === 'APPROVED') {
      const rows = await getEnrollmentsByUserId(user.id);
      return NextResponse.json(
        {
          message: 'Certificate is already approved!',
          user: toPublicUser(user),
          enrollments: buildEffectiveEnrollmentsForUser(user, rows),
        },
        { status: 200 }
      );
    }

    const updatedUser = await requestCertificate(user.id);
    if (!updatedUser) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const rows = await getEnrollmentsByUserId(user.id);
    return NextResponse.json({
      message: responseMsg,
      user: toPublicUser(updatedUser),
      enrollments: buildEffectiveEnrollmentsForUser(updatedUser, rows),
    });
  } catch (error: any) {
    console.error('Certificate request error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
