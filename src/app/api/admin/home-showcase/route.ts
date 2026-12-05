import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import {
  getAllEnrollmentsLightweight,
  getAllUsersLightweight,
  getHomeShowcaseConfig,
  saveHomeShowcaseOrder,
  updateUser,
  upsertHomeShowcaseItem,
} from '@/lib/db';
import { isSuperAdminUser, normalizeEventName } from '@/lib/eventStatus';
import {
  buildHomeShowcaseCatalog,
  compareShowcaseAutoOrder,
} from '@/lib/homeShowcase';

export const dynamic = 'force-dynamic';

async function buildAdminPayload() {
  const [allUsers, allEnrollments, showcaseConfig] = await Promise.all([
    getAllUsersLightweight(),
    getAllEnrollmentsLightweight(),
    getHomeShowcaseConfig(),
  ]);

  const { allItems, visibleItems } = buildHomeShowcaseCatalog(
    allUsers,
    allEnrollments,
    showcaseConfig,
    new Date(),
    true
  );

  const hiddenItems = allItems.filter(
    (item) => !item.isApproved || item.visibleOnHome === false
  );

  return {
    items: allItems,
    visibleItems,
    hiddenItems,
    visibleCount: visibleItems.length,
    hiddenCount: hiddenItems.length,
  };
}

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }
    if (!isSuperAdminUser(caller)) {
      return NextResponse.json(
        { error: 'Forbidden. Only Super Admins can manage Home Screen Showcase boxes.' },
        { status: 403 }
      );
    }

    const payload = await buildAdminPayload();
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (error) {
    console.error('Admin home-showcase GET error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }
    if (!isSuperAdminUser(caller)) {
      return NextResponse.json(
        { error: 'Forbidden. Only Super Admins can manage Home Screen Showcase boxes.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { action } = body;

    if (action === 'TOGGLE_VISIBILITY') {
      const { eventKey, eventName, visibleOnHome, approveHostUserId } = body;
      const cleanKey = normalizeEventName(eventKey || eventName);
      if (!cleanKey) {
        return NextResponse.json(
          { error: 'Valid eventKey or eventName is required.' },
          { status: 400 }
        );
      }

      const showOnHome = Boolean(visibleOnHome);
      if (showOnHome && typeof approveHostUserId === 'string' && approveHostUserId.trim()) {
        await updateUser(approveHostUserId.trim(), { eventApproved: true });
      }

      const currentPayload = await buildAdminPayload();
      const existingItem = currentPayload.items.find((i) => i.eventKey === cleanKey);
      const displayName = (eventName || existingItem?.name || cleanKey).trim();

      let nextSortOrder: number;
      if (showOnHome) {
        if (
          existingItem &&
          typeof existingItem.sortOrder === 'number' &&
          Number.isFinite(existingItem.sortOrder) &&
          existingItem.sortOrder < 9000
        ) {
          nextSortOrder = existingItem.sortOrder;
        } else {
          nextSortOrder = currentPayload.visibleItems.length;
        }
      } else {
        nextSortOrder = 9999;
      }

      await upsertHomeShowcaseItem({
        eventKey: cleanKey,
        eventName: displayName,
        visibleOnHome: showOnHome,
        sortOrder: nextSortOrder,
        updatedBy: caller.email,
      });

      const refreshed = await buildAdminPayload();
      return NextResponse.json({
        message: showOnHome
          ? `"${displayName}" is now live on the Home Screen.`
          : `"${displayName}" has been removed from the Home Screen.`,
        ...refreshed,
      });
    }

    if (action === 'SAVE_ORDER') {
      const { orderedItems } = body;
      if (!Array.isArray(orderedItems)) {
        return NextResponse.json(
          { error: 'orderedItems array is required.' },
          { status: 400 }
        );
      }

      const normalized = orderedItems
        .map((item: any, index: number) => ({
          eventKey: normalizeEventName(item?.eventKey || item?.eventName),
          eventName: String(item?.eventName || item?.eventKey || '').trim(),
          visibleOnHome:
            item?.visibleOnHome !== undefined ? Boolean(item.visibleOnHome) : true,
          sortOrder:
            item?.sortOrder !== undefined && Number.isFinite(Number(item.sortOrder))
              ? Math.trunc(Number(item.sortOrder))
              : index,
        }))
        .filter((item) => Boolean(item.eventKey));

      await saveHomeShowcaseOrder(normalized, caller.email);

      const refreshed = await buildAdminPayload();
      return NextResponse.json({
        message: 'Home Screen box order saved successfully!',
        ...refreshed,
      });
    }

    if (action === 'RESET_ORDER') {
      const currentPayload = await buildAdminPayload();
      const sortedVisible = [...currentPayload.visibleItems].sort(compareShowcaseAutoOrder);
      const visiblePayload = sortedVisible.map((item, idx) => ({
        eventKey: item.eventKey || normalizeEventName(item.name),
        eventName: item.name,
        visibleOnHome: true,
        sortOrder: idx,
      }));
      const hiddenPayload = currentPayload.hiddenItems.map((item) => ({
        eventKey: item.eventKey || normalizeEventName(item.name),
        eventName: item.name,
        visibleOnHome: false,
        sortOrder: 9999,
      }));

      await saveHomeShowcaseOrder([...visiblePayload, ...hiddenPayload], caller.email);

      const refreshed = await buildAdminPayload();
      return NextResponse.json({
        message: 'Home Screen boxes reset to default automatic date order.',
        ...refreshed,
      });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (error) {
    console.error('Admin home-showcase POST error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
