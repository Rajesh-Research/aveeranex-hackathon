import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import {
  DatabaseUnavailableError,
  getUserByEmail,
  createUser,
  createEventEnrollment,
  upsertCertificateRequest,
  getCertificatesEnabledMap,
} from '@/lib/db';
import { signToken, toPublicUser } from '@/lib/auth';
import { inferEventType, isCertGenerationEnabledForEvent, normalizeEventName } from '@/lib/eventStatus';
import { offloadDataUrlToVercelBlob } from '@/lib/blobStorage';
import {
  sendRegistrationEmailAlert,
  syncToGoogleSheets,
  sendParticipantWelcomeEmail,
} from '@/lib/notifications';
import { UserCategory, UserRole } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const category: UserCategory = body.category || 'PARTICIPANT';

    const {
      name,
      teamName,
      email,
      contact,
      college,
      location,
      state,
      country,
      pincode,
      topicTitle,
      topicDomain,
      presentedOn,
      organization,
      designation,
      specialization,
      technicalResponsibility,
      committeeRole,
      linkedinUrl,
      assignedEvent,
      eventType,
      eventRounds,
      eventDates,
      eventPrizes,
      eventBannerUrl,
      eventDescription,
      password,
    } = body;

    // Common validations
    if (!name?.trim() || !email?.trim() || !contact?.trim() || !password?.trim()) {
      return NextResponse.json(
        { error: 'Name, Email, Contact Number, and Password are required.' },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    // Role-specific validation
    if (category === 'PARTICIPANT') {
      if (!college?.trim() || !location?.trim() || !state?.trim()) {
        return NextResponse.json(
          {
            error: 'Institution / Organization, City / Location, and State are required.',
          },
          { status: 400 }
        );
      }
    } else if (category === 'MENTOR_JURY') {
      if (!organization?.trim() || !designation?.trim() || !specialization?.trim() || !presentedOn?.trim()) {
        return NextResponse.json(
          { error: 'Organization / Company, Designation, Specialization Domain, and Event Name are required for Mentors & Jury.' },
          { status: 400 }
        );
      }
    } else if (category === 'TECHNICAL_COORDINATOR') {
      if (!college?.trim() || !technicalResponsibility?.trim() || !presentedOn?.trim()) {
        return NextResponse.json(
          { error: 'Institution / College, Technical Domain / Responsibility, and Event Name are required.' },
          { status: 400 }
        );
      }
    } else if (category === 'EVENT_COORDINATOR') {
      if (!college?.trim() || !committeeRole?.trim() || (!assignedEvent?.trim() && !presentedOn?.trim())) {
        return NextResponse.json(
          { error: 'Institution / College, Organizing Role / Committee Scope, and Event Name are required.' },
          { status: 400 }
        );
      }
    } else if (category === 'ADMIN') {
      if (!organization?.trim() || !designation?.trim() || (!assignedEvent?.trim() && !presentedOn?.trim())) {
        return NextResponse.json(
          { error: 'Organization / Institution Name, Admin Designation, and Event Name to Host are required.' },
          { status: 400 }
        );
      }
    }

    // Check if user already exists
    const existing = await getUserByEmail(email.trim());
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email address already exists. Please sign in.' },
        { status: 409 }
      );
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    const userRole: UserRole = category === 'ADMIN' ? 'admin' : 'user';
    const isHostCategory = category === 'EVENT_COORDINATOR' || category === 'ADMIN';
    const participantChosenEvent = (presentedOn || assignedEvent || '').trim();
    const resolvedEventName =
      category === 'PARTICIPANT'
        ? participantChosenEvent
        : isHostCategory
        ? assignedEvent?.trim() || presentedOn?.trim() || "AVEERANEX INNOVATE - NOV'26"
        : presentedOn?.trim() || assignedEvent?.trim() || "AVEERANEX INNOVATE - NOV'26";

    const resolvedEventType =
      category === 'PARTICIPANT'
        ? participantChosenEvent
          ? inferEventType(eventType, participantChosenEvent)
          : undefined
        : eventType?.trim() || 'Hackathon';

    // Create user
    const newUser = await createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      contact: contact.trim(),
      passwordHash,
      role: userRole,
      category,
      presentedOn: resolvedEventName,

      // Participant
      teamName: teamName?.trim(),
      college: college?.trim(),
      location: location?.trim(),
      state: state?.trim(),
      country: country?.trim() || 'India',
      pincode: pincode?.trim(),
      topicTitle: topicTitle?.trim(),
      topicDomain: topicDomain?.trim(),
      awardLevel: 'PARTICIPATION',

      // Mentor / Coordinator / Admin
      organization: organization?.trim(),
      designation: designation?.trim(),
      specialization: specialization?.trim(),
      technicalResponsibility: technicalResponsibility?.trim(),
      committeeRole: committeeRole?.trim(),
      linkedinUrl: linkedinUrl?.trim(),
      assignedEvent: category === 'PARTICIPANT' ? participantChosenEvent || undefined : resolvedEventName,
      eventType: resolvedEventType,
      eventRounds: eventRounds?.trim(),
      eventDates: eventDates?.trim(),
      eventPrizes: eventPrizes?.trim(),
      eventBannerUrl:
        eventBannerUrl?.trim()?.startsWith('data:')
          ? await offloadDataUrlToVercelBlob(
              eventBannerUrl.trim(),
              `banners-${normalizeEventName(resolvedEventName || 'event')}`,
              'banner'
            )
          : eventBannerUrl?.trim(),
      eventDescription: eventDescription?.trim(),
      eventApproved: false,
      canApproveCertificates: false, // Must be granted by Super Admin!
    });

    if (category === 'PARTICIPANT' && participantChosenEvent) {
      await createEventEnrollment({
        userId: newUser.id,
        eventName: participantChosenEvent,
        eventType: resolvedEventType,
        teamName: teamName?.trim(),
        topicTitle: topicTitle?.trim(),
        topicDomain: topicDomain?.trim(),
        contact: contact.trim(),
      }).catch((err) => console.error('Initial enrollment creation note:', err));

      if (Array.isArray(body.requestedCertOptions) && body.requestedCertOptions.length > 0) {
        const enabledMap = await getCertificatesEnabledMap().catch(() => ({}));
        if (isCertGenerationEnabledForEvent(participantChosenEvent, enabledMap)) {
          for (const opt of body.requestedCertOptions) {
            if (!opt || (!opt.id && !opt.optionId && !opt.label)) continue;
            await upsertCertificateRequest({
              userId: newUser.id,
              eventName: participantChosenEvent,
              optionId: String(opt.id || opt.optionId || opt.label).trim(),
              optionType: String(opt.optionType || 'General').trim(),
              optionLabel: String(opt.label || opt.optionLabel || opt.optionType || 'Participation').trim(),
              teamName: teamName?.trim(),
              topicTitle: topicTitle?.trim(),
              college: college?.trim(),
              organization: organization?.trim() || college?.trim(),
              status: 'PENDING_APPROVAL',
            }).catch(() => {});
          }
        }
      }
    }

    // Dispatch background alerts
    await Promise.allSettled([
      sendParticipantWelcomeEmail(newUser),
      sendRegistrationEmailAlert(newUser),
      syncToGoogleSheets(newUser),
    ]).catch((e) => console.error('Notification dispatch error:', e));

    const token = signToken(newUser);
    const publicUser = toPublicUser(newUser);

    const response = NextResponse.json(
      {
        message: `Registration successful as ${category.replace(/_/g, ' ')}! Welcome to Aveeranex.`,
        user: publicUser,
        token,
      },
      { status: 201 }
    );

    response.cookies.set('avx_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error: any) {
    console.error('Signup error:', error);
    if (error instanceof DatabaseUnavailableError || error?.statusCode === 503) {
      return NextResponse.json(
        { error: 'Database is temporarily unavailable. Your account data is safe — please try again shortly.' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: error?.message || 'An error occurred during registration. Please try again.' },
      { status: 400 }
    );
  }
}
