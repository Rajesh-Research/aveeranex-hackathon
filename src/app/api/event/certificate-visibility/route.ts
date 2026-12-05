import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import {
  getCertificatesEnabledMap,
  setEventCertificatesEnabled,
} from '@/lib/db';
import {
  isEventHostOrCoordinator,
  isSameEvent,
  isSuperAdminUser,
  normalizeEventName,
} from '@/lib/eventStatus';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const certificatesEnabledByEvent = await getCertificatesEnabledMap();
    return NextResponse.json(
      { certificatesEnabledByEvent },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Certificate visibility GET error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);
    if (!isSuperAdmin && !isHostOrCoord) {
      return NextResponse.json(
        {
          error:
            'Forbidden. Only Event Host Admins, Event Coordinators, or Super Admins can enable or disable participant certificates.',
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { eventKey, eventName, certificatesEnabled } = body;

    let targetName = '';
    if (isSuperAdmin) {
      targetName = String(eventName || eventKey || '').trim();
      if (!targetName) {
        return NextResponse.json(
          { error: 'Event name or key is required.' },
          { status: 400 }
        );
      }
    } else {
      const callerScope = (caller.assignedEvent || caller.presentedOn || '').trim();
      if (!callerScope) {
        return NextResponse.json(
          { error: 'Your host account has no assigned event configured yet.' },
          { status: 400 }
        );
      }
      targetName = String(eventName || eventKey || callerScope).trim();
      if (!isSameEvent(callerScope, targetName)) {
        return NextResponse.json(
          {
            error:
              'Forbidden. Event Host Admins and Coordinators can only toggle certificate generation for their own assigned event.',
          },
          { status: 403 }
        );
      }
    }

    const cleanKey = normalizeEventName(eventKey || targetName);
    const enabled = Boolean(certificatesEnabled);
    const item = await setEventCertificatesEnabled(
      cleanKey,
      targetName,
      enabled,
      caller.email
    );
    const certificatesEnabledByEvent = await getCertificatesEnabledMap();

    return NextResponse.json({
      message: enabled
        ? `Participant certificate generation & preview enabled for "${targetName}".`
        : `Participant certificate generation & preview disabled for "${targetName}".`,
      item,
      certificatesEnabled: enabled,
      certificatesEnabledByEvent,
    });
  } catch (error) {
    console.error('Certificate visibility POST error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
