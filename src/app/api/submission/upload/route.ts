import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  buildEffectiveEnrollmentsForUser,
  getEnrollmentById,
  getEnrollmentsByUserId,
  getEventHostUsersLightweight,
  getHostTicketConfigs,
  getUserByIdLightweight,
  updateEventEnrollment,
  updateUser,
} from '@/lib/db';
import { sendProjectSubmissionAlert } from '@/lib/notifications';
import { isEventHostOrCoordinator, isSameEvent, normalizeEventName } from '@/lib/eventStatus';
import { isVercelBlobConfigured, uploadBufferToVercelBlob } from '@/lib/blobStorage';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized. Please log in first.' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const rawDriveUrl = ((formData.get('driveUrl') as string) || '').trim();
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

    let cleanDriveUrl = '';
    if (rawDriveUrl) {
      try {
        const parsed = new URL(rawDriveUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          cleanDriveUrl = parsed.toString();
        }
      } catch {
        return NextResponse.json(
          { error: 'Please enter a valid Google Drive or https:// presentation link.' },
          { status: 400 }
        );
      }
    }

    const existingSubName = targetEnr?.submissionFileName || caller.submissionFileName;
    if ((!file || file.size === 0) && !cleanDriveUrl && !existingSubName) {
      return NextResponse.json(
        { error: 'Please select a PDF/PPT file OR provide a Google Drive presentation link.' },
        { status: 400 }
      );
    }

    let submissionFileUrl = targetEnr?.submissionFileUrl || caller.submissionFileUrl || '';
    let submissionFileName = existingSubName || 'Presentation';
    let submissionFileSize = targetEnr?.submissionFileSize || caller.submissionFileSize || 'Linked';
    let submissionFileType = targetEnr?.submissionFileType || caller.submissionFileType || 'PDF';
    let storageProvider: 'google_drive' | 'vercel_blob' | 'local' | 'postgres' = cleanDriveUrl
      ? 'google_drive'
      : 'postgres';

    // Check if Event Host configured a Google Drive Webhook for direct uploads
    let hostDriveWebhookUrl = '';
    try {
      const hostCfgs = await getHostTicketConfigs();
      const matchedHostCfg = hostCfgs.find((hc) =>
        isSameEvent(hc.assignedEvent || hc.presentedOn, assignedEvent)
      );
      if (matchedHostCfg?.ticketConfig) {
        const parsed = JSON.parse(matchedHostCfg.ticketConfig);
        if (typeof parsed?.submissionDriveWebhookUrl === 'string') {
          hostDriveWebhookUrl = parsed.submissionDriveWebhookUrl.trim();
        }
      }
    } catch {}

    if (file && file.size > 0) {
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
      const mimeType =
        fileExt === '.pdf'
          ? 'application/pdf'
          : fileExt === '.pptx'
          ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
          : 'application/vnd.ms-powerpoint';
      const sanitizedBase = path.basename(file.name, fileExt).replace(/[^a-zA-Z0-9_-]/g, '_');
      const uniqueFileName = `${caller.id.slice(0, 8)}_${sanitizedBase}_${Date.now()}${fileExt}`;
      submissionFileName = file.name;
      submissionFileSize =
        file.size > 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
          : `${(file.size / 1024).toFixed(1)} KB`;
      submissionFileType = fileExt.slice(1).toUpperCase();

      // 1. Upload directly to Host Google Drive via Apps Script webhook if configured
      let storedUrl: string | null = null;
      if (hostDriveWebhookUrl) {
        try {
          const driveRes = await fetch(hostDriveWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'UPLOAD_SUBMISSION_FILE',
              eventName: assignedEvent,
              participantName: caller.name,
              participantEmail: caller.email,
              teamName: targetEnr?.teamName || caller.teamName || '',
              fileName: uniqueFileName,
              originalFileName: file.name,
              mimeType,
              fileBase64: buffer.toString('base64'),
            }),
          });
          if (driveRes.ok) {
            const driveData = await driveRes.json().catch(() => ({}));
            const returnedUrl = driveData?.url || driveData?.fileUrl || driveData?.webViewLink;
            if (typeof returnedUrl === 'string' && /^https?:\/\//i.test(returnedUrl.trim())) {
              storedUrl = returnedUrl.trim();
              storageProvider = 'google_drive';
            }
          }
        } catch (driveErr) {
          console.warn('Host Google Drive webhook upload failed, falling back:', driveErr);
        }
      }

      // 2. Upload to Vercel Blob if configured (eliminates Postgres base64 storage/egress)
      if (!storedUrl && isVercelBlobConfigured()) {
        const blobUrl = await uploadBufferToVercelBlob(
          buffer,
          `aveeranex/submissions/${normalizeEventName(assignedEvent) || 'event'}/${uniqueFileName}`,
          mimeType
        );
        if (blobUrl) {
          storedUrl = blobUrl;
          storageProvider = 'vercel_blob';
        }
      }

      // 3. Fallback: local filesystem in dev, or Postgres data URL when serverless has neither Drive webhook nor Blob
      if (!storedUrl) {
        try {
          if (process.env.VERCEL) {
            throw new Error('Serverless read-only FS');
          }
          const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
          if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
          }
          fs.writeFileSync(path.join(uploadsDir, uniqueFileName), buffer);
          storedUrl = `/uploads/${uniqueFileName}`;
          storageProvider = 'local';
        } catch {
          storedUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
          storageProvider = 'postgres';
        }
      }

      submissionFileUrl = cleanDriveUrl || storedUrl;
    } else if (cleanDriveUrl) {
      submissionFileUrl = cleanDriveUrl;
      submissionFileName =
        cleanDriveUrl.includes('drive.google.com') || cleanDriveUrl.includes('docs.google.com')
          ? 'Google Drive Presentation'
          : 'Cloud Presentation Link';
      submissionFileSize = 'Google Drive Link';
      submissionFileType = cleanDriveUrl.includes('presentation') ? 'PPT' : 'PDF / LINK';
      storageProvider = 'google_drive';
    }

    const round = (formData.get('round') as string) || targetEnr?.submissionRound || caller.submissionRound || 'Round 1: Abstract & PPT';
    const submittedAtIso = new Date().toISOString();

    let updatedEnr = null;
    let updated = caller;

    if (targetEnr) {
      updatedEnr = await updateEventEnrollment(targetEnr.id, {
        eventName: assignedEvent,
        submissionFileUrl,
        submissionFileName,
        submissionFileSize,
        submissionFileType,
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
          submissionFileName,
          submissionFileSize,
          submissionFileType,
          submissionGithubUrl: githubUrl,
          submissionNotes: notes,
          submissionRound: round,
          submissionStatus: 'PENDING_REVIEW',
          submittedAt: submittedAtIso,
        });
        if (synced) updated = synced;
      } else {
        updated = (await getUserByIdLightweight(caller.id)) || caller;
      }
    } else {
      const updatedDirect = await updateUser(caller.id, {
        assignedEvent,
        submissionFileUrl,
        submissionFileName,
        submissionFileSize,
        submissionFileType,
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
    const hostUsers = await getEventHostUsersLightweight();
    const hostAdmins = hostUsers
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
      submissionFileName,
      submissionFileSize,
      githubUrl,
      notes
    ).catch((err) => console.error('Error sending project submission email:', err));

    const safeUpdated: typeof updated = {
      ...updated,
      hasSubmissionFile: Boolean(updated.submissionFileUrl || submissionFileUrl),
      submissionFileUrl:
        updated.submissionFileUrl && !updated.submissionFileUrl.startsWith('data:')
          ? updated.submissionFileUrl
          : undefined,
    };
    const rows = await getEnrollmentsByUserId(caller.id);
    const safeEnrs = buildEffectiveEnrollmentsForUser(safeUpdated, rows).map((en) => ({
      ...en,
      hasSubmissionFile: Boolean(en.hasSubmissionFile || en.submissionFileUrl),
      submissionFileUrl:
        en.submissionFileUrl && !en.submissionFileUrl.startsWith('data:')
          ? en.submissionFileUrl
          : undefined,
    }));
    const safeEnrOut = updatedEnr
      ? {
          ...updatedEnr,
          hasSubmissionFile: Boolean(updatedEnr.submissionFileUrl),
          submissionFileUrl:
            updatedEnr.submissionFileUrl && !updatedEnr.submissionFileUrl.startsWith('data:')
              ? updatedEnr.submissionFileUrl
              : undefined,
        }
      : undefined;

    return NextResponse.json({
      message:
        storageProvider === 'google_drive'
          ? 'Presentation linked / saved to Host Google Drive! Event coordinators can review & approve directly.'
          : storageProvider === 'vercel_blob'
          ? 'Presentation uploaded to cloud storage successfully! Event hosts have been notified.'
          : 'Project presentation submitted successfully! Your Event Host Admin & Event Coordinator have been notified for evaluation.',
      storageProvider,
      user: toPublicUser(safeUpdated),
      ...(safeEnrOut ? { enrollment: safeEnrOut } : {}),
      enrollments: safeEnrs,
    });
  } catch (error: any) {
    console.error('Submission upload error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error.' }, { status: 500 });
  }
}
