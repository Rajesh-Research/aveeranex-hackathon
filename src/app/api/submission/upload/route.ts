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
import { sendProjectSubmissionAlert } from '@/lib/notifications';
import { isEventHostOrCoordinator, isSameEvent } from '@/lib/eventStatus';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized. Please log in first.' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const enrollmentId = ((formData.get('enrollmentId') as string) || '').trim();
    const rawAssignedEvent = (formData.get('assignedEvent') as string) || '';
    const githubUrl = (formData.get('githubUrl') as string) || '';
    const notes = (formData.get('notes') as string) || '';

    const isMultiEnrollment = enrollmentId.startsWith('enr_');
    const targetEnr = isMultiEnrollment ? await getEnrollmentById(enrollmentId) : undefined;
    if (isMultiEnrollment) {
      if (!targetEnr) {
        return NextResponse.json({ error: 'Enrollment record not found.' }, { status: 404 });
      }
      if (targetEnr.userId !== caller.id) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
    }

    const assignedEvent =
      rawAssignedEvent.trim() ||
      targetEnr?.eventName ||
      caller.assignedEvent ||
      caller.presentedOn ||
      'Aveeranex Innovate Nov 2026';

    if (!file) {
      return NextResponse.json({ error: 'Please choose a submission file (PDF or PPT, max 10 MB).' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds the 10 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).` },
        { status: 400 }
      );
    }

    const fileExt = path.extname(file.name).toLowerCase();
    const validExtensions = ['.pdf', '.ppt', '.pptx'];
    if (!validExtensions.includes(fileExt)) {
      return NextResponse.json(
        { error: 'Only PDF or PPT/PPTX presentations under 10 MB are accepted for project evaluation.' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    let submissionFileUrl = '';
    const sanitizedBase = path.basename(file.name, fileExt).replace(/[^a-zA-Z0-9_-]/g, '_');
    const uniqueFileName = `${caller.id.slice(0, 8)}_${sanitizedBase}_${Date.now()}${fileExt}`;

    // Save locally if filesystem is writable; on serverless Vercel store Base64 Data URL in Postgres
    try {
      if (process.env.VERCEL) {
        throw new Error('Serverless read-only FS');
      }
      const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      fs.writeFileSync(path.join(uploadsDir, uniqueFileName), buffer);
      submissionFileUrl = `/uploads/${uniqueFileName}`;
    } catch {
      const mimeType =
        fileExt === '.pdf'
          ? 'application/pdf'
          : fileExt === '.pptx'
          ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
          : 'application/vnd.ms-powerpoint';
      submissionFileUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
    }
    const fileSizeStr = file.size > 1024 * 1024 
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` 
      : `${(file.size / 1024).toFixed(1)} KB`;

    const round = (formData.get('round') as string) || targetEnr?.submissionRound || caller.submissionRound || 'Round 1: Abstract & PPT';
    const submittedAtIso = new Date().toISOString();

    let updatedEnr = null;
    let updated = caller;

    if (targetEnr) {
      updatedEnr = await updateEventEnrollment(targetEnr.id, {
        eventName: assignedEvent,
        submissionFileUrl,
        submissionFileName: file.name,
        submissionFileSize: fileSizeStr,
        submissionFileType: fileExt.slice(1).toUpperCase(),
        submissionGithubUrl: githubUrl,
        submissionNotes: notes,
        submissionRound: round,
        submissionStatus: 'PENDING_REVIEW',
        submittedAt: submittedAtIso,
      });

      if (isSameEvent(caller.assignedEvent || caller.presentedOn, assignedEvent)) {
        const synced = await updateUser(caller.id, {
          assignedEvent,
          submissionFileUrl,
          submissionFileName: file.name,
          submissionFileSize: fileSizeStr,
          submissionFileType: fileExt.slice(1).toUpperCase(),
          submissionGithubUrl: githubUrl,
          submissionNotes: notes,
          submissionRound: round,
          submissionStatus: 'PENDING_REVIEW',
          submittedAt: submittedAtIso,
        });
        if (synced) updated = synced;
      } else {
        updated = (await getUserById(caller.id)) || caller;
      }
    } else {
      const updatedDirect = await updateUser(caller.id, {
        assignedEvent,
        submissionFileUrl,
        submissionFileName: file.name,
        submissionFileSize: fileSizeStr,
        submissionFileType: fileExt.slice(1).toUpperCase(),
        submissionGithubUrl: githubUrl,
        submissionNotes: notes,
        submissionRound: round,
        submissionStatus: 'PENDING_REVIEW',
        submittedAt: submittedAtIso,
      });

      if (!updatedDirect) {
        return NextResponse.json({ error: 'Failed to update submission record.' }, { status: 500 });
      }
      updated = updatedDirect;
    }

    // Determine target Event Host Admin & Event Coordinator emails for this event (never route to Super Admin)
    const allUsers = await getAllUsersLightweight();
    const hostAdmins = allUsers
      .filter(
        (u) =>
          isEventHostOrCoordinator(u) &&
          Boolean(u.email) &&
          isSameEvent(u.assignedEvent || u.presentedOn, assignedEvent)
      )
      .map((u) => u.email);

    // Send email alert to event hosts
    await sendProjectSubmissionAlert(
      updated,
      hostAdmins,
      assignedEvent,
      file.name,
      fileSizeStr,
      githubUrl,
      notes
    ).catch((err) => console.error('Error sending project submission email:', err));

    const rows = await getEnrollmentsByUserId(caller.id);
    return NextResponse.json({
      message:
        'Project presentation submitted successfully! Your Event Host Admin & Event Coordinator have been notified for evaluation.',
      user: toPublicUser(updated),
      ...(updatedEnr ? { enrollment: updatedEnr } : {}),
      enrollments: buildEffectiveEnrollmentsForUser(updated, rows),
    });
  } catch (error: any) {
    console.error('Submission upload error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error.' }, { status: 500 });
  }
}
