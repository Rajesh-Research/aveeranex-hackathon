import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { getSubmissionDownloadRecord } from '@/lib/db';
import { isEventHostOrCoordinator, isSameEvent, isSuperAdminUser } from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const userId = (request.nextUrl.searchParams.get('userId') || caller.id || '').trim();
    const enrollmentId = (request.nextUrl.searchParams.get('enrollmentId') || '').trim() || undefined;

    const record = await getSubmissionDownloadRecord(userId, enrollmentId);
    if (!record || !record.submissionFileUrl) {
      return NextResponse.json({ error: 'Submission file not found.' }, { status: 404 });
    }

    const isOwner = caller.id === record.userId;
    const isSuper = isSuperAdminUser(caller);
    const isReviewer =
      isEventHostOrCoordinator(caller) ||
      caller.category === 'MENTOR_JURY' ||
      caller.category === 'TECHNICAL_COORDINATOR';
    const callerEvent = (caller.assignedEvent || caller.presentedOn || '').trim();
    const sameEvent =
      Boolean(callerEvent && record.eventName) && isSameEvent(callerEvent, record.eventName);

    if (!isOwner && !isSuper && !(isReviewer && sameEvent)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    const fileUrl = record.submissionFileUrl.trim();
    if (/^https?:\/\//i.test(fileUrl) || fileUrl.startsWith('/')) {
      const targetUrl = fileUrl.startsWith('/') ? new URL(fileUrl, request.url).toString() : fileUrl;
      return NextResponse.redirect(targetUrl);
    }

    const match = fileUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return NextResponse.json({ error: 'Unsupported submission file format.' }, { status: 400 });
    }

    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    const safeName = (record.submissionFileName || `submission.${record.submissionFileType || 'pdf'}`)
      .replace(/["\r\n]/g, '_')
      .trim();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': `inline; filename="${safeName}"`,
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err: any) {
    console.error('Submission download error:', err);
    return NextResponse.json({ error: err?.message || 'Internal server error.' }, { status: 500 });
  }
}
