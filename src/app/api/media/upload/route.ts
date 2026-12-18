import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { isVercelBlobConfigured, uploadBufferToVercelBlob } from '@/lib/blobStorage';
import path from 'path';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    if (!isVercelBlobConfigured()) {
      return NextResponse.json({
        configured: false,
        url: null,
      });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const category = ((formData.get('category') as string) || 'asset').replace(/[^a-z0-9_-]/gi, '');
    if (!file || file.size === 0) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: 'File exceeds 10 MB limit.' }, { status: 400 });
    }

    const ext = path.extname(file.name || '').toLowerCase() || '.bin';
    const base = path
      .basename(file.name || 'file', ext)
      .replace(/[^a-z0-9_-]/gi, '_')
      .slice(0, 48);
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const blobPath = `aveeranex/${category}/${caller.id.slice(0, 8)}_${base}_${Date.now().toString(36)}${ext}`;

    const url = await uploadBufferToVercelBlob(
      buffer,
      blobPath,
      file.type || 'application/octet-stream'
    );
    if (!url) {
      return NextResponse.json({ error: 'Failed to upload to Vercel Blob.' }, { status: 500 });
    }

    return NextResponse.json({
      configured: true,
      url,
      fileName: file.name,
      size: file.size,
    });
  } catch (err: any) {
    console.error('Media upload error:', err);
    return NextResponse.json({ error: err?.message || 'Internal server error.' }, { status: 500 });
  }
}
