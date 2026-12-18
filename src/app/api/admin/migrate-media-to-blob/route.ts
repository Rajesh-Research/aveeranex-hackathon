import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import {
  getAllEnrollments,
  getAllUsers,
  updateEventEnrollment,
  updateUser,
} from '@/lib/db';
import {
  isVercelBlobConfigured,
  offloadCertTemplateMediaToBlob,
  offloadDataUrlToVercelBlob,
  offloadTicketConfigMediaToBlob,
} from '@/lib/blobStorage';
import { isSuperAdminUser, normalizeEventName } from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const caller = await getAuthUserFromRequest(request, { lite: true });
  if (!caller || !isSuperAdminUser(caller)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  return NextResponse.json({
    blobConfigured: isVercelBlobConfigured(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller || !isSuperAdminUser(caller)) {
      return NextResponse.json(
        { error: 'Forbidden. Super Admin access required.' },
        { status: 403 }
      );
    }

    if (!isVercelBlobConfigured()) {
      return NextResponse.json(
        {
          error:
            'BLOB_READ_WRITE_TOKEN is not configured in environment variables yet. Add a Vercel Blob store in Vercel Storage first.',
        },
        { status: 400 }
      );
    }

    const [allUsers, allEnrollments] = await Promise.all([
      getAllUsers(),
      getAllEnrollments(),
    ]);

    let updatedUsers = 0;
    let updatedEnrollments = 0;

    for (const u of allUsers) {
      const eventKey = normalizeEventName(u.assignedEvent || u.presentedOn || u.id);
      const certOffload = await offloadCertTemplateMediaToBlob(
        u.certCustomLogoUrl,
        u.certSignatures,
        eventKey
      );
      const ticketOffload = await offloadTicketConfigMediaToBlob(u.ticketConfig, eventKey);
      const nextSubUrl =
        u.submissionFileUrl && u.submissionFileUrl.startsWith('data:')
          ? await offloadDataUrlToVercelBlob(
              u.submissionFileUrl,
              `submissions-${eventKey}`,
              `usr-${u.id.slice(0, 8)}`
            )
          : u.submissionFileUrl;
      const nextBannerUrl =
        u.eventBannerUrl && u.eventBannerUrl.startsWith('data:')
          ? await offloadDataUrlToVercelBlob(u.eventBannerUrl, `banners-${eventKey}`, 'banner')
          : u.eventBannerUrl;

      const subChanged = nextSubUrl !== u.submissionFileUrl;
      const bannerChanged = nextBannerUrl !== u.eventBannerUrl;

      if (certOffload.changed || ticketOffload.changed || subChanged || bannerChanged) {
        await updateUser(u.id, {
          ...(certOffload.changed
            ? {
                certCustomLogoUrl: certOffload.certCustomLogoUrl,
                certSignatures: certOffload.certSignaturesStr,
              }
            : {}),
          ...(ticketOffload.changed ? { ticketConfig: ticketOffload.ticketConfig } : {}),
          ...(subChanged ? { submissionFileUrl: nextSubUrl } : {}),
          ...(bannerChanged ? { eventBannerUrl: nextBannerUrl } : {}),
        });
        updatedUsers++;
      }
    }

    for (const enr of allEnrollments) {
      const eventKey = normalizeEventName(enr.eventName || enr.id);
      const ticketOffload = await offloadTicketConfigMediaToBlob(enr.ticketConfig, eventKey);
      const nextSubUrl =
        enr.submissionFileUrl && enr.submissionFileUrl.startsWith('data:')
          ? await offloadDataUrlToVercelBlob(
              enr.submissionFileUrl,
              `submissions-${eventKey}`,
              `enr-${enr.id.slice(0, 8)}`
            )
          : enr.submissionFileUrl;
      const subChanged = nextSubUrl !== enr.submissionFileUrl;
      if (ticketOffload.changed || subChanged) {
        await updateEventEnrollment(enr.id, {
          ...(ticketOffload.changed ? { ticketConfig: ticketOffload.ticketConfig } : {}),
          ...(subChanged ? { submissionFileUrl: nextSubUrl } : {}),
        });
        updatedEnrollments++;
      }
    }

    return NextResponse.json({
      message: `Migrated base64 media to Vercel Blob for ${updatedUsers} user record(s) and ${updatedEnrollments} enrollment(s).`,
      updatedUsers,
      updatedEnrollments,
    });
  } catch (err: any) {
    console.error('Blob migration error:', err);
    return NextResponse.json({ error: err?.message || 'Internal server error.' }, { status: 500 });
  }
}
