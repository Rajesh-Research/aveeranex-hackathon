import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest, signToken, toPublicUser } from '@/lib/auth';
import {
  getEnrollmentById,
  getUserByEmail,
  updateEventEnrollment,
  updateUser,
} from '@/lib/db';
import { isSuperAdminUser } from '@/lib/eventStatus';
import { User } from '@/lib/types';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const optStr = (val: unknown): string | undefined => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const body = await request.json();
    const isSuperAdmin = isSuperAdminUser(caller);
    const category = caller.category || 'PARTICIPANT';

    const cleanName = typeof body.name === 'string' ? body.name.trim() : caller.name;
    const cleanContact =
      typeof body.contact === 'string' ? body.contact.trim() : caller.contact;

    if (!cleanName || !cleanContact) {
      return NextResponse.json(
        { error: 'Full Name and Contact Number are required.' },
        { status: 400 }
      );
    }

    const allowedUpdates: Partial<User> = {
      name: cleanName,
      contact: cleanContact,
      college: body.college !== undefined ? optStr(body.college) : caller.college,
      organization:
        body.organization !== undefined ? optStr(body.organization) : caller.organization,
      location: body.location !== undefined ? optStr(body.location) : caller.location,
      state: body.state !== undefined ? optStr(body.state) : caller.state,
      country: body.country !== undefined ? optStr(body.country) || 'India' : caller.country,
      pincode: body.pincode !== undefined ? optStr(body.pincode) : caller.pincode,
      linkedinUrl:
        body.linkedinUrl !== undefined ? optStr(body.linkedinUrl) : caller.linkedinUrl,
    };

    // Email updates (protected for Super Admin accounts, duplicate-checked for all others)
    if (typeof body.email === 'string') {
      const candidateEmail = body.email.trim().toLowerCase();
      if (candidateEmail && candidateEmail !== caller.email.toLowerCase()) {
        if (isSuperAdmin) {
          return NextResponse.json(
            { error: 'Super Admin login email cannot be changed from profile settings.' },
            { status: 403 }
          );
        }
        if (!EMAIL_REGEX.test(candidateEmail)) {
          return NextResponse.json(
            { error: 'Please provide a valid email address.' },
            { status: 400 }
          );
        }
        const existingWithEmail = await getUserByEmail(candidateEmail);
        if (existingWithEmail && existingWithEmail.id !== caller.id) {
          return NextResponse.json(
            { error: 'Another account is already registered with that email address.' },
            { status: 409 }
          );
        }
        allowedUpdates.email = candidateEmail;
      }
    }

    // Role-specific allowlisted fields (never allow role/category/status/score escalation)
    if (isSuperAdmin) {
      allowedUpdates.designation =
        body.designation !== undefined ? optStr(body.designation) : caller.designation;
    } else if (category === 'PARTICIPANT') {
      allowedUpdates.teamName =
        body.teamName !== undefined ? optStr(body.teamName) : caller.teamName;
      allowedUpdates.topicTitle =
        body.topicTitle !== undefined ? optStr(body.topicTitle) : caller.topicTitle;
      allowedUpdates.topicDomain =
        body.topicDomain !== undefined ? optStr(body.topicDomain) : caller.topicDomain;
    } else if (category === 'MENTOR_JURY') {
      allowedUpdates.designation =
        body.designation !== undefined ? optStr(body.designation) : caller.designation;
      allowedUpdates.specialization =
        body.specialization !== undefined ? optStr(body.specialization) : caller.specialization;
      if (typeof body.assignedEvent === 'string' && body.assignedEvent.trim()) {
        const cleanEv = body.assignedEvent.trim();
        allowedUpdates.assignedEvent = cleanEv;
        allowedUpdates.presentedOn = cleanEv;
      }
    } else if (category === 'TECHNICAL_COORDINATOR') {
      allowedUpdates.technicalResponsibility =
        body.technicalResponsibility !== undefined
          ? optStr(body.technicalResponsibility)
          : caller.technicalResponsibility;
      allowedUpdates.topicDomain =
        body.topicDomain !== undefined ? optStr(body.topicDomain) : caller.topicDomain;
      if (typeof body.assignedEvent === 'string' && body.assignedEvent.trim()) {
        const cleanEv = body.assignedEvent.trim();
        allowedUpdates.assignedEvent = cleanEv;
        allowedUpdates.presentedOn = cleanEv;
      }
    } else if (category === 'EVENT_COORDINATOR' || category === 'ADMIN') {
      allowedUpdates.committeeRole =
        body.committeeRole !== undefined ? optStr(body.committeeRole) : caller.committeeRole;
      allowedUpdates.designation =
        body.designation !== undefined ? optStr(body.designation) : caller.designation;
      if (typeof body.assignedEvent === 'string' && body.assignedEvent.trim()) {
        const cleanEv = body.assignedEvent.trim();
        allowedUpdates.assignedEvent = cleanEv;
        allowedUpdates.presentedOn = cleanEv;
      }
      if (typeof body.eventType === 'string' && body.eventType.trim()) {
        allowedUpdates.eventType = body.eventType.trim();
      }
      if (body.eventRounds !== undefined) {
        allowedUpdates.eventRounds = optStr(body.eventRounds);
      }
      if (body.eventDates !== undefined) {
        allowedUpdates.eventDates = optStr(body.eventDates);
      }
      if (body.eventPrizes !== undefined) {
        allowedUpdates.eventPrizes = optStr(body.eventPrizes);
      }
      if (body.eventDescription !== undefined) {
        allowedUpdates.eventDescription = optStr(body.eventDescription);
      }
    }

    const updated = await updateUser(caller.id, allowedUpdates);
    if (!updated) {
      return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
    }

    // If participant is editing while viewing a multi-event enrollment, keep that enrollment synced
    if (
      !isSuperAdmin &&
      category === 'PARTICIPANT' &&
      typeof body.enrollmentId === 'string' &&
      body.enrollmentId.startsWith('enr_')
    ) {
      const enr = await getEnrollmentById(body.enrollmentId);
      if (enr && enr.userId === caller.id) {
        await updateEventEnrollment(enr.id, {
          teamName: allowedUpdates.teamName,
          topicTitle: allowedUpdates.topicTitle,
          topicDomain: allowedUpdates.topicDomain,
          contact: cleanContact,
        }).catch(() => {});
      }
    }

    const token = signToken(updated);
    const response = NextResponse.json({
      message: 'Your profile details have been updated successfully!',
      user: toPublicUser(updated),
    });

    response.cookies.set('avx_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error: any) {
    console.error('Profile update error:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error.' },
      { status: 500 }
    );
  }
}
