import { NextResponse } from 'next/server';
import { getApprovedUsersPublic } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const approvedList = await getApprovedUsersPublic();
    return NextResponse.json({ approved: approvedList });
  } catch (error) {
    console.error('Error fetching approved list:', error);
    return NextResponse.json({ approved: [] }, { status: 500 });
  }
}
