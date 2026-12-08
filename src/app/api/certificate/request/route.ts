import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  getCertificatesEnabledMap,
  getCertificateRequestsByUserId,
  getEnrollmentById,
  getEnrollmentsByUserId,
  getUserById,
  requestCertificate,
  updateEventEnrollment,
  upsertCertificateRequest,
} from '@/lib/db';
import { isCertGenerationEnabledForEvent, isSameEvent } from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

interface TrackOptionPayload {
  optionId: string;
  optionType: string;
  optionLabel: string;
  eventName?: string;
  teamName?: string;
  topicTitle?: string;
  organization?: string;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    let enrollmentId = '';
    let requestedOptions: TrackOptionPayload[] = [];
    let bodyEventName = '';
    try {
      const body = await request.json();
      if (body && typeof body.enrollmentId === 'string') {
        enrollmentId = body.enrollmentId.trim();
      }
      if (body && typeof body.eventName === 'string') {
        bodyEventName = body.eventName.trim();
      }
      if (body && Array.isArray(body.options)) {
        requestedOptions = body.options
          .filter((o: any) => o && (o.optionId || o.optionLabel))
          .map((o: any) => ({
            optionId: String(o.optionId || o.optionLabel).trim(),
            optionType: String(o.optionType || 'General').trim(),
            optionLabel: String(o.optionLabel || o.optionType || 'Participation').trim(),
            eventName: typeof o.eventName === 'string' ? o.eventName.trim() : undefined,
            teamName: typeof o.teamName === 'string' ? o.teamName.trim() : undefined,
            topicTitle: typeof o.topicTitle === 'string' ? o.topicTitle.trim() : undefined,
            organization: typeof o.organization === 'string' ? o.organization.trim() : undefined,
          }));
      } else if (body && body.optionId && body.optionLabel) {
        requestedOptions = [
          {
            optionId: String(body.optionId).trim(),
            optionType: String(body.optionType || 'General').trim(),
            optionLabel: String(body.optionLabel).trim(),
            eventName: bodyEventName || undefined,
            teamName: typeof body.teamName === 'string' ? body.teamName.trim() : undefined,
            topicTitle: typeof body.topicTitle === 'string' ? body.topicTitle.trim() : undefined,
            organization: typeof body.organization === 'string' ? body.organization.trim() : undefined,
          },
        ];
      }
    } catch {
      // Optional JSON body
    }

    const isParticipant = (user.category || 'PARTICIPANT') === 'PARTICIPANT';

    // Handle Multi-Option / Multi-Track Certificate Requests (one or many tracks)
    if (requestedOptions.length > 0) {
      const enabledMap = await getCertificatesEnabledMap();
      const fallbackEvent = bodyEventName || (user.assignedEvent || user.presentedOn || '').trim();
      const targetEnr = enrollmentId.startsWith('enr_') ? await getEnrollmentById(enrollmentId) : null;
      const createdOrUpdated = [];

      for (const opt of requestedOptions) {
        const targetEv = opt.eventName || targetEnr?.eventName || fallbackEvent;
        if (!targetEv) continue;
        if (isParticipant && !isCertGenerationEnabledForEvent(targetEv, enabledMap)) {
          return NextResponse.json(
            {
              error: `Certificate generation is currently disabled for ${targetEv}. It will open once enabled by the Event Host Admin, Event Coordinator, or Super Admin.`,
            },
            { status: 403 }
          );
        }

        const record = await upsertCertificateRequest({
          userId: user.id,
          eventName: targetEv,
          optionId: opt.optionId,
          optionType: opt.optionType,
          optionLabel: opt.optionLabel,
          teamName: opt.teamName || targetEnr?.teamName || user.teamName,
          topicTitle: opt.topicTitle || targetEnr?.topicTitle || user.topicTitle,
          college: user.college,
          organization: opt.organization || user.organization || user.college,
          status: 'PENDING_APPROVAL',
        });
        createdOrUpdated.push(record);
      }

      const [rows, certRequests] = await Promise.all([
        getEnrollmentsByUserId(user.id),
        getCertificateRequestsByUserId(user.id),
      ]);
      const refreshedUser = (await getUserById(user.id)) || user;
      return NextResponse.json({
        message:
          createdOrUpdated.length === 1
            ? `Certificate request submitted for "${createdOrUpdated[0].optionLabel}"!`
            : `Submitted ${createdOrUpdated.length} certificate generation requests for Event Host / Coordinator approval!`,
        user: toPublicUser(refreshedUser),
        enrollments: buildEffectiveEnrollmentsForUser(refreshedUser, rows),
        certificateRequests: certRequests,
      });
    }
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

    const [rows, certRequests] = await Promise.all([
      getEnrollmentsByUserId(user.id),
      getCertificateRequestsByUserId(user.id),
    ]);
    return NextResponse.json({
      message: responseMsg,
      user: toPublicUser(updatedUser),
      enrollments: buildEffectiveEnrollmentsForUser(updatedUser, rows),
      certificateRequests: certRequests,
    });
  } catch (error: any) {
    console.error('Certificate request error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
