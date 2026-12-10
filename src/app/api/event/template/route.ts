import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import { getAllUsers, updateUser } from '@/lib/db';
import { isEventHostOrCoordinator, isSameEvent, isSuperAdminUser } from '@/lib/eventStatus';
import { normalizeSocialShareConfig } from '@/lib/socialShareUtils';
import { buildHostCertTemplate } from '@/lib/certTemplate';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const callerIsSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord =
      caller.category === 'ADMIN' ||
      caller.category === 'EVENT_COORDINATOR' ||
      caller.role === 'admin' ||
      callerIsSuperAdmin;

    if (!isHostOrCoord) {
      return NextResponse.json(
        { error: 'Only Event Hosts and Event Coordinators can customize event certificate templates.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      targetEventName,
      certOrientation,
      certBgStyle,
      certFontStyle,
      certAccentColor,
      certCustomTitle,
      certHostSignatory,
      certCustomLogoUrl,
      certLogoPosition,
      certCustomRibbonText,
      certCustomBodyText,
      certSignatures,
    } = body;

    const allUsers = await getAllUsers();
    let saveTargetUserId = caller.id;
    if (
      callerIsSuperAdmin &&
      typeof targetEventName === 'string' &&
      targetEventName.trim() &&
      targetEventName.trim() !== '__ALL__'
    ) {
      const eventHost = allUsers.find(
        (u) =>
          !isSuperAdminUser(u) &&
          isEventHostOrCoordinator(u) &&
          isSameEvent(u.assignedEvent || u.presentedOn, targetEventName.trim())
      );
      if (eventHost) {
        saveTargetUserId = eventHost.id;
      }
    }

    if (body.partialSocialShareOnly === true) {
      const targetUser = allUsers.find((u) => u.id === saveTargetUserId) || caller;
      let existingExtended: Record<string, any> = {};
      if (targetUser?.certSignatures) {
        try {
          const parsed = JSON.parse(targetUser.certSignatures);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            existingExtended = parsed;
          } else if (Array.isArray(parsed)) {
            existingExtended = { signatures: parsed };
          }
        } catch {}
      }
      const cleanSocial = normalizeSocialShareConfig(body.socialShareConfig);
      const mergedExtended = {
        ...existingExtended,
        socialShareConfig: cleanSocial,
      };
      const updatedSocialUser = await updateUser(saveTargetUserId, {
        certSignatures: JSON.stringify(mergedExtended),
      });
      if (!updatedSocialUser) {
        return NextResponse.json({ error: 'Failed to save social share settings.' }, { status: 500 });
      }
      return NextResponse.json({
        message: 'Social media links & share caption saved for this event!',
        user: toPublicUser(updatedSocialUser),
        hostCertTemplate: buildHostCertTemplate(updatedSocialUser),
      });
    }

    const updated = await updateUser(saveTargetUserId, {
      certOrientation: certOrientation || 'landscape',
      certBgStyle: certBgStyle || 'classic',
      certFontStyle: certFontStyle || 'modern',
      certAccentColor: certAccentColor || '#067F92',
      certCustomTitle: certCustomTitle?.trim() || undefined,
      certHostSignatory: certHostSignatory?.trim() || undefined,
      certCustomLogoUrl: certCustomLogoUrl || undefined,
      certLogoPosition: certLogoPosition || 'center',
      certCustomRibbonText: certCustomRibbonText?.trim() || undefined,
      certCustomBodyText: certCustomBodyText?.trim() || undefined,
      certSignatures: certSignatures ? (typeof certSignatures === 'string' ? certSignatures : JSON.stringify(certSignatures)) : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Failed to save template configuration.' }, { status: 500 });
    }

    return NextResponse.json({
      message: 'Event certificate template saved successfully!',
      user: toPublicUser(updated),
    });
  } catch (error: any) {
    console.error('Save template error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error.' }, { status: 500 });
  }
}
