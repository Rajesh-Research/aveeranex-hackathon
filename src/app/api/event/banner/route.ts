import { NextRequest, NextResponse } from 'next/server';
import { getEventBannerByUserId } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const id = (request.nextUrl.searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Missing banner id' }, { status: 400 });
    }

    const bannerUrl = await getEventBannerByUserId(id);
    if (!bannerUrl) {
      return NextResponse.json({ error: 'Banner not found' }, { status: 404 });
    }

    if (/^https?:\/\//i.test(bannerUrl)) {
      return NextResponse.redirect(bannerUrl, {
        headers: {
          'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

    const match = bannerUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      return NextResponse.json({ error: 'Unsupported banner format' }, { status: 400 });
    }

    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (err: any) {
    console.error('Banner fetch error:', err);
    return NextResponse.json({ error: 'Failed to load banner' }, { status: 500 });
  }
}
