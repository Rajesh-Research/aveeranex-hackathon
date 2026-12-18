import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getAuthUserFromRequest, toPublicUser } from '@/lib/auth';
import {
  getAllEnrollmentsLightweight,
  getAllUsersLightweight,
  getEnrollmentsByUserId,
  getEnrollmentById,
  getEventHostUsersLightweight,
  getHostCertTemplates,
  createUser,
  getUserByEmail,
  getUserById,
  updateUser,
  updateEventEnrollment,
  approveCertificate,
  approveEnrollmentCertificate,
  rejectCertificate,
  rejectEnrollmentCertificate,
  issueEventTicket,
  issueEnrollmentTicket,
  projectUserWithEnrollment,
  getCertificatesEnabledMap,
  getEventSocialLinksMap,
  getHomeShowcaseConfig,
  setEventSocialLinks,
  getAllCertificateRequests,
  getCertificateRequestById,
  approveCertificateRequestRecord,
  rejectCertificateRequestRecord,
} from '@/lib/db';
import { buildHostCertTemplate } from '@/lib/certTemplate';
import { buildHomeShowcaseCatalog } from '@/lib/homeShowcase';
import {
  User,
  EventEnrollment,
  UserCategory,
  AwardLevel,
  TicketTheme,
  TicketAttendanceMode,
} from '@/lib/types';
import {
  isSuperAdminUser,
  isEventHostOrCoordinator,
  isSameEvent,
  isCertGenerationEnabledForEvent,
  normalizeEventName,
} from '@/lib/eventStatus';
import { normalizeSocialLink, resolveEventSocialLinks } from '@/lib/ticketBulkUtils';
import { offloadDataUrlToVercelBlob, offloadTicketConfigMediaToBlob } from '@/lib/blobStorage';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const callerIsSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);
    const isEvaluator =
      caller.category === 'MENTOR_JURY' ||
      caller.category === 'TECHNICAL_COORDINATOR';

    if (!callerIsSuperAdmin && !isHostOrCoord && !isEvaluator) {
      return NextResponse.json({ error: 'Forbidden. Authorized evaluation or host privileges required.' }, { status: 403 });
    }

    const requestedEventParam = (request.nextUrl.searchParams.get('event') || '').trim();
    const isAllEventsScope =
      callerIsSuperAdmin && (!requestedEventParam || requestedEventParam === '__ALL__');
    const eventScope = callerIsSuperAdmin
      ? isAllEventsScope
        ? ''
        : requestedEventParam
      : (caller.assignedEvent || caller.presentedOn || '').trim();

    const [allUsers, allEnrollments, enabledMap, socialLinksMap, showcaseConfig, allCertRequests, hostCertRows] =
      await Promise.all([
        getAllUsersLightweight(),
        getAllEnrollmentsLightweight(),
        getCertificatesEnabledMap(),
        getEventSocialLinksMap(),
        getHomeShowcaseConfig(),
        getAllCertificateRequests().catch(() => []),
        getHostCertTemplates(eventScope ? [eventScope] : undefined),
      ]);
    const userById = new Map(allUsers.map((u) => [u.id, u]));

    const availableEvents = callerIsSuperAdmin
      ? buildHomeShowcaseCatalog(allUsers, allEnrollments, showcaseConfig).allItems.map(
          (item) => item.name
        )
      : undefined;

    // Event-wise isolation for Host/Coord; Super Admin can inspect All Events or filter to any event
    const eventUsersMap = new Map<string, ReturnType<typeof toPublicUser>>();

    for (const u of allUsers) {
      if (isSuperAdminUser(u) || u.id === caller.id) continue;
      if (!callerIsSuperAdmin && (u.role === 'admin' || u.category === 'ADMIN')) continue;
      if (!isAllEventsScope && (!eventScope || !isSameEvent(eventScope, u.assignedEvent || u.presentedOn))) {
        continue;
      }
      eventUsersMap.set(u.id, toPublicUser(u));
    }

    for (const enr of allEnrollments) {
      if (!isAllEventsScope && (!eventScope || !isSameEvent(eventScope, enr.eventName))) continue;
      const parentUser = userById.get(enr.userId);
      if (!parentUser || isSuperAdminUser(parentUser) || parentUser.id === caller.id) continue;
      if (!callerIsSuperAdmin && (parentUser.role === 'admin' || parentUser.category === 'ADMIN')) continue;

      const sameAsPrimary = isSameEvent(
        parentUser.assignedEvent || parentUser.presentedOn,
        enr.eventName
      );
      const mapKey = isAllEventsScope && !sameAsPrimary ? `${parentUser.id}__${enr.id}` : parentUser.id;
      eventUsersMap.set(mapKey, toPublicUser(projectUserWithEnrollment(parentUser, enr)));
    }

    const eventUsers = Array.from(eventUsersMap.values());

    const participants = eventUsers.filter((u) => (u.category || 'PARTICIPANT') === 'PARTICIPANT');
    const submissions = participants.filter((p) =>
      Boolean(p.submissionFileUrl || p.hasSubmissionFile || p.submissionGithubUrl || p.submittedAt)
    );
    
    // Leaderboard sorted by rank (if set) then by score descending
    const leaderboard = [...participants].sort((a, b) => {
      if (a.leaderboardRank && b.leaderboardRank) return a.leaderboardRank - b.leaderboardRank;
      if (a.leaderboardRank) return -1;
      if (b.leaderboardRank) return 1;
      return (b.leaderboardScore || 0) - (a.leaderboardScore || 0);
    });

    const hostMetaSource =
      callerIsSuperAdmin && eventScope
        ? allUsers.find(
            (u) =>
              isEventHostOrCoordinator(u) &&
              isSameEvent(u.assignedEvent || u.presentedOn, eventScope)
          ) || caller
        : caller;

    let parsedTicketConfig: Record<string, any> = {};
    if (hostMetaSource.ticketConfig) {
      try {
        parsedTicketConfig = JSON.parse(hostMetaSource.ticketConfig);
      } catch {}
    }

    const metaEventName = isAllEventsScope
      ? 'All Platform Events'
      : eventScope || hostMetaSource.assignedEvent || hostMetaSource.presentedOn || 'My Hosted Event';

    const sortedCertRows = [...hostCertRows].sort(
      (a, b) => (a.role === 'super_admin' ? 1 : 0) - (b.role === 'super_admin' ? 1 : 0)
    );
    const matchedCertSource = isAllEventsScope
      ? sortedCertRows.find((r) => isSuperAdminUser(r) || r.id === caller.id) || hostMetaSource
      : sortedCertRows.find((r) => isSameEvent(r.assignedEvent || r.presentedOn, eventScope)) ||
        hostMetaSource;

    const hostCertTemplate = buildHostCertTemplate(matchedCertSource) || null;
    const filteredCertRequests = allCertRequests
      .filter((cr) => isAllEventsScope || (eventScope && isSameEvent(eventScope, cr.eventName)))
      .map((cr) => {
        const u = userById.get(cr.userId);
        return {
          ...cr,
          userName: cr.userName || u?.name || 'Participant',
          userEmail: cr.userEmail || u?.email || '',
          userCategory: cr.userCategory || u?.category || 'PARTICIPANT',
          college: cr.college || u?.college || '',
          organization: cr.organization || u?.organization || '',
        };
      });

    return NextResponse.json({
      eventName: metaEventName,
      ...(availableEvents
        ? {
            availableEvents,
            activeScope: isAllEventsScope ? '__ALL__' : eventScope,
          }
        : {}),
      event: {
        name: metaEventName,
        eventType: hostMetaSource.eventType || parsedTicketConfig.eventType || 'Hackathon',
        rounds:
          hostMetaSource.eventRounds ||
          '3 Rounds (Round 1: Abstract & PPT, Round 2: Prototype, Round 3: Grand Finale)',
        dates: hostMetaSource.eventDates || 'Upcoming',
        prizes: hostMetaSource.eventPrizes || '1st: ₹50,000 | 2nd: ₹25,000 | 3rd: ₹10,000',
        bannerUrl: hostMetaSource.eventBannerUrl || '',
        description: hostMetaSource.eventDescription || '',
        approved: Boolean(hostMetaSource.eventApproved),
        isLeaderboardPublished: Boolean(hostMetaSource.isLeaderboardPublished),
        certificatesEnabled: eventScope
          ? isCertGenerationEnabledForEvent(eventScope, enabledMap)
          : false,
        socialLinks: eventScope
          ? resolveEventSocialLinks(eventScope, socialLinksMap, parsedTicketConfig)
          : {},
        certTemplate: hostCertTemplate,
        certOptions: hostCertTemplate?.certificateOptions || [],
        ticketConfig: {
          ...parsedTicketConfig,
          venue: hostMetaSource.ticketVenue || 'Main Auditorium / Online Event Space',
          eventDate: hostMetaSource.ticketEventDate || hostMetaSource.eventDates || 'Upcoming Event Date',
          passType: hostMetaSource.ticketPassType || 'PARTICIPANT PASS',
          gate: hostMetaSource.ticketGate || 'Gate A • Main Entry',
          theme: hostMetaSource.ticketTheme || 'riseup',
          eventType: hostMetaSource.eventType || parsedTicketConfig.eventType || 'Hackathon',
        },
      },
      users: eventUsers,
      participants,
      submissions,
      leaderboard,
      certificateRequests: filteredCertRequests,
    });
  } catch (error) {
    console.error('Event subplatform GET error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const callerIsSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);
    const isEvaluator =
      caller.category === 'MENTOR_JURY' ||
      caller.category === 'TECHNICAL_COORDINATOR';

    if (!callerIsSuperAdmin && !isHostOrCoord && !isEvaluator) {
      return NextResponse.json({ error: 'Forbidden. Authorized evaluation, host, or admin privileges required.' }, { status: 403 });
    }

    const body = await request.json();
    const { action } = body;

    // Evaluators (Jury & Technical Coordinators) can review submissions and score participants
    if (isEvaluator && !isHostOrCoord && !callerIsSuperAdmin) {
      if (action !== 'REVIEW_SUBMISSION' && action !== 'SCORE_PARTICIPANT') {
        return NextResponse.json(
          { error: 'Forbidden. Jury & Technical Coordinators are authorized to evaluate submissions and score participants.' },
          { status: 403 }
        );
      }
    }

    const requestedTargetEvent =
      typeof body.targetEventName === 'string' ? body.targetEventName.trim() : '';
    const isAllEventsScope =
      callerIsSuperAdmin && (!requestedTargetEvent || requestedTargetEvent === '__ALL__');
    const eventScope = callerIsSuperAdmin
      ? isAllEventsScope
        ? ''
        : requestedTargetEvent
      : (caller.assignedEvent || caller.presentedOn || '').trim();
    const isInHostEvent = (u: { assignedEvent?: string; presentedOn?: string }) =>
      isAllEventsScope || isSameEvent(eventScope, u.assignedEvent || u.presentedOn);
    const hostEventName =
      eventScope ||
      (caller.assignedEvent || caller.presentedOn || "AVEERANEX INNOVATE - NOV'26").trim();

    const resolveTargetForHostEvent = async (
      userId: string,
      enrollmentId?: string
    ): Promise<{
      ok: boolean;
      user?: User;
      enrollment?: EventEnrollment;
      status?: number;
      error?: string;
    }> => {
      const target = await getUserById(userId);
      if (!target) {
        return { ok: false, status: 404, error: 'Participant not found.' };
      }
      if (typeof enrollmentId === 'string' && enrollmentId.startsWith('enr_')) {
        const enr = await getEnrollmentById(enrollmentId);
        if (!enr || enr.userId !== target.id) {
          return { ok: false, status: 404, error: 'Enrollment record not found.' };
        }
        if (!callerIsSuperAdmin && !isSameEvent(eventScope, enr.eventName)) {
          return {
            ok: false,
            status: 403,
            error: 'Forbidden. Enrollment belongs to another hosted event.',
          };
        }
        return { ok: true, user: target, enrollment: enr };
      }
      if (callerIsSuperAdmin || isInHostEvent(target)) {
        return { ok: true, user: target };
      }
      const userEnrs = await getEnrollmentsByUserId(target.id);
      const matchingEnr = userEnrs.find((e) => isSameEvent(eventScope, e.eventName));
      if (matchingEnr) {
        return { ok: true, user: target, enrollment: matchingEnr };
      }
      return {
        ok: false,
        status: 403,
        error: 'Forbidden. Participant belongs to another hosted event.',
      };
    };

    // 1. UPDATE EVENT CONFIGURATION
    if (action === 'UPDATE_EVENT') {
      const {
        name,
        eventType,
        rounds,
        dates,
        prizes,
        bannerUrl,
        description,
        isLeaderboardPublished,
        submissionDriveFolderUrl,
        submissionDriveWebhookUrl,
      } = body;

      let targetHostUser = caller;
      if (callerIsSuperAdmin && eventScope) {
        const hostRows = await getEventHostUsersLightweight();
        const matchedId = hostRows.find(
          (r) => !isSuperAdminUser(r) && isSameEvent(r.assignedEvent || r.presentedOn, eventScope)
        )?.id;
        if (matchedId) {
          targetHostUser = (await getUserById(matchedId)) || caller;
        }
      }

      let nextTicketCfgStr = targetHostUser.ticketConfig;
      if (submissionDriveFolderUrl !== undefined || submissionDriveWebhookUrl !== undefined) {
        let parsedCfg: Record<string, any> = {};
        if (targetHostUser.ticketConfig) {
          try {
            const p = JSON.parse(targetHostUser.ticketConfig);
            if (p && typeof p === 'object') parsedCfg = p;
          } catch {}
        }
        nextTicketCfgStr = JSON.stringify({
          ...parsedCfg,
          submissionDriveFolderUrl:
            submissionDriveFolderUrl !== undefined
              ? String(submissionDriveFolderUrl).trim() || undefined
              : parsedCfg.submissionDriveFolderUrl,
          submissionDriveWebhookUrl:
            submissionDriveWebhookUrl !== undefined
              ? String(submissionDriveWebhookUrl).trim() || undefined
              : parsedCfg.submissionDriveWebhookUrl,
        });
      }

      const trimmedBanner = typeof bannerUrl === 'string' ? bannerUrl.trim() : '';
      let resolvedBannerUrl =
        trimmedBanner && !trimmedBanner.startsWith('/api/event/banner?')
          ? trimmedBanner
          : targetHostUser.eventBannerUrl;
      if (resolvedBannerUrl && resolvedBannerUrl.startsWith('data:')) {
        resolvedBannerUrl =
          (await offloadDataUrlToVercelBlob(
            resolvedBannerUrl,
            `banners-${normalizeEventName(name || hostEventName)}`,
            'banner'
          )) || resolvedBannerUrl;
      }

      const updatedCaller = await updateUser(targetHostUser.id, {
        assignedEvent: name?.trim() || hostEventName,
        presentedOn: name?.trim() || hostEventName,
        eventType: eventType?.trim() || targetHostUser.eventType || 'Hackathon',
        eventRounds: rounds?.trim(),
        eventDates: dates?.trim(),
        eventPrizes: prizes?.trim(),
        eventBannerUrl: resolvedBannerUrl,
        eventDescription: description?.trim(),
        isLeaderboardPublished:
          isLeaderboardPublished !== undefined
            ? Boolean(isLeaderboardPublished)
            : targetHostUser.isLeaderboardPublished,
        ticketConfig: nextTicketCfgStr,
      });

      return NextResponse.json({
        message: 'Event space configuration updated successfully!',
        user: updatedCaller ? toPublicUser(updatedCaller) : null,
      });
    }

    // 2. REVIEW & APPROVE PPT / ADVANCE SUBMISSION ROUND
    if (action === 'REVIEW_SUBMISSION') {
      const { userId, enrollmentId, submissionStatus, submissionRound, submissionFeedback } = body;
      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;

      const reviewUpdates = {
        submissionStatus: submissionStatus || 'ROUND_1_APPROVED',
        submissionRound:
          submissionRound ||
          enrollment?.submissionRound ||
          target.submissionRound ||
          'Round 2: Prototype & Code',
        submissionFeedback: submissionFeedback || 'Submission approved by Event Coordinator.',
      };

      if (enrollment) {
        const updatedEnr = await updateEventEnrollment(enrollment.id, reviewUpdates);
        let syncedUser = target;
        if (isSameEvent(target.assignedEvent || target.presentedOn, enrollment.eventName)) {
          syncedUser = (await updateUser(userId, reviewUpdates)) || target;
        }
        return NextResponse.json({
          message: `Submission status for ${target.name} updated to "${reviewUpdates.submissionStatus}"!`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(syncedUser, updatedEnr)) : toPublicUser(syncedUser),
        });
      }

      const updated = await updateUser(userId, reviewUpdates);

      return NextResponse.json({
        message: `Submission status for ${target.name} updated to "${reviewUpdates.submissionStatus}"!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    // 3. SCORE PARTICIPANT / EVALUATE FOR LEADERBOARD
    if (action === 'SCORE_PARTICIPANT') {
      const {
        userId,
        enrollmentId,
        scoreInnovation,
        scoreTechnical,
        scorePresentation,
        scoreImpact,
        leaderboardScore,
        leaderboardRank,
        isFinalist,
      } = body;

      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;

      const calcTotal =
        leaderboardScore !== undefined
          ? Number(leaderboardScore)
          : Number(scoreInnovation || 0) +
            Number(scoreTechnical || 0) +
            Number(scorePresentation || 0) +
            Number(scoreImpact || 0);

      const baseSource = enrollment || target;
      const scoreUpdates = {
        scoreInnovation: scoreInnovation !== undefined ? Number(scoreInnovation) : baseSource.scoreInnovation,
        scoreTechnical: scoreTechnical !== undefined ? Number(scoreTechnical) : baseSource.scoreTechnical,
        scorePresentation: scorePresentation !== undefined ? Number(scorePresentation) : baseSource.scorePresentation,
        scoreImpact: scoreImpact !== undefined ? Number(scoreImpact) : baseSource.scoreImpact,
        leaderboardScore: calcTotal,
        leaderboardRank: leaderboardRank !== undefined ? Number(leaderboardRank) : baseSource.leaderboardRank,
        isFinalist: isFinalist !== undefined ? Boolean(isFinalist) : baseSource.isFinalist,
        submissionStatus: isFinalist ? ('FINALIST' as const) : baseSource.submissionStatus,
      };

      if (enrollment) {
        const updatedEnr = await updateEventEnrollment(enrollment.id, scoreUpdates);
        let syncedUser = target;
        if (isSameEvent(target.assignedEvent || target.presentedOn, enrollment.eventName)) {
          syncedUser = (await updateUser(userId, scoreUpdates)) || target;
        }
        return NextResponse.json({
          message: `Evaluation score saved for ${target.name} (Total: ${calcTotal}/100, Rank: ${leaderboardRank || 'Unranked'})!`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(syncedUser, updatedEnr)) : toPublicUser(syncedUser),
        });
      }

      const updated = await updateUser(userId, scoreUpdates);

      return NextResponse.json({
        message: `Evaluation score saved for ${target.name} (Total: ${calcTotal}/100, Rank: ${leaderboardRank || 'Unranked'})!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    // 4. TOGGLE PUBLISH LIVE LEADERBOARD
    if (action === 'TOGGLE_LEADERBOARD') {
      const { publish } = body;
      const isPublished = Boolean(publish);
      await updateUser(caller.id, {
        isLeaderboardPublished: isPublished,
      });

      return NextResponse.json({
        message: isPublished
          ? 'Live Leaderboard has been published for all participants!'
          : 'Live Leaderboard has been set to private draft.',
        isLeaderboardPublished: isPublished,
      });
    }

    // 5. BULK ONBOARD PARTICIPANTS (CSV / MULTI-LINE)
    if (action === 'BULK_ONBOARD_PARTICIPANTS') {
      const { rawData } = body;
      if (!rawData || typeof rawData !== 'string') {
        return NextResponse.json({ error: 'Please provide CSV or multi-line participant data.' }, { status: 400 });
      }

      const lines = rawData
        .split('\n')
        .map((l: string) => l.trim())
        .filter((l: string) => l.length > 0);

      const defaultPassword = await bcrypt.hash('Aveeranex@2026', 10);
      const createdUsers = [];
      const skippedEmails = [];

      for (const line of lines) {
        // format: Name, Email, Contact, TeamName, TopicTitle
        const parts = line.split(/[,;\t|]+/).map((p: string) => p.trim());
        if (parts.length < 2) continue;

        const name = parts[0];
        const email = parts[1].toLowerCase();
        const contact = parts[2] || '+91 9876543210';
        const teamName = parts[3] || `${name}'s Team`;
        const topicTitle = parts[4] || 'AI & Cloud Hackathon Project';

        if (!email.includes('@')) continue;

        const existing = await getUserByEmail(email);
        if (existing) {
          skippedEmails.push(email);
          continue;
        }

        try {
          const user = await createUser({
            name,
            email,
            contact,
            teamName,
            topicTitle,
            topicDomain: 'AI / Machine Learning',
            college: caller.organization || caller.college || 'Enrolled Institution',
            location: 'India',
            state: 'India',
            country: 'India',
            presentedOn: hostEventName,
            assignedEvent: hostEventName,
            passwordHash: defaultPassword,
            role: 'user',
            category: 'PARTICIPANT',
            awardLevel: 'PARTICIPATION',
            submissionRound: 'Round 1: Abstract & PPT',
            submissionStatus: 'PENDING_REVIEW',
          });
          createdUsers.push(toPublicUser(user));
        } catch (e) {
          console.error('Error creating participant:', email, e);
        }
      }

      return NextResponse.json({
        message: `Successfully onboarded ${createdUsers.length} participants to "${hostEventName}"!${
          skippedEmails.length > 0 ? ` (${skippedEmails.length} existing emails skipped)` : ''
        }`,
        createdCount: createdUsers.length,
        skippedCount: skippedEmails.length,
      });
    }

    // 6. SINGLE ONBOARD MEMBER (Participant, Mentor, Coordinator)
    if (action === 'ONBOARD') {
      const { name, email, contact, category, organization, designation, specialization, technicalResponsibility, teamName, topicTitle } = body;
      if (!name?.trim() || !email?.trim() || !category) {
        return NextResponse.json({ error: 'Name, Email, and Role Category are required.' }, { status: 400 });
      }

      const existing = await getUserByEmail(email.trim());
      if (existing) {
        return NextResponse.json({ error: 'A user with this email already exists.' }, { status: 409 });
      }

      const defaultPassword = await bcrypt.hash('Aveeranex@2026', 10);
      const isParticipant = category === 'PARTICIPANT';

      const created = await createUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        contact: contact?.trim() || 'N/A',
        passwordHash: defaultPassword,
        role: 'user',
        category: category as UserCategory,
        presentedOn: hostEventName,
        assignedEvent: hostEventName,
        organization: organization?.trim() || caller.organization || caller.college,
        college: organization?.trim() || caller.college || caller.organization,
        designation: designation?.trim() || (isParticipant ? undefined : 'Event Evaluator'),
        specialization: specialization?.trim(),
        technicalResponsibility: technicalResponsibility?.trim(),
        teamName: isParticipant ? (teamName?.trim() || `${name.trim()}'s Team`) : undefined,
        topicTitle: isParticipant ? (topicTitle?.trim() || 'Hackathon Project Presentation') : undefined,
        topicDomain: isParticipant ? 'AI / Machine Learning' : undefined,
        awardLevel: 'PARTICIPATION',
        submissionRound: isParticipant ? 'Round 1: Abstract & PPT' : undefined,
        submissionStatus: isParticipant ? 'PENDING_REVIEW' : undefined,
      });

      return NextResponse.json({
        message: `${name} onboarded to "${hostEventName}" successfully!`,
        user: toPublicUser(created),
      });
    }

    // 7. APPROVE INDIVIDUAL CERTIFICATE WITH AWARD LEVEL
    if (action === 'APPROVE') {
      const { userId, enrollmentId, awardLevel, includeParticipationToo, awardOrientation, runnerTheme } = body;
      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;

      if (enrollment) {
        const updatedEnr = await approveEnrollmentCertificate(
          enrollment.id,
          caller.name,
          (awardLevel as AwardLevel) || 'PARTICIPATION',
          includeParticipationToo !== undefined ? Boolean(includeParticipationToo) : true,
          awardOrientation || caller.certOrientation || 'landscape',
          runnerTheme || caller.runnerTheme || 'white'
        );
        const refreshedParent = (await getUserById(userId)) || target;
        return NextResponse.json({
          message: `Verified certificate (${awardLevel || 'PARTICIPATION'}) approved for ${target.name}!`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(refreshedParent, updatedEnr)) : null,
        });
      }

      const updated = await approveCertificate(
        userId,
        caller.name,
        (awardLevel as AwardLevel) || 'PARTICIPATION',
        includeParticipationToo !== undefined ? Boolean(includeParticipationToo) : true,
        awardOrientation || caller.certOrientation || 'landscape',
        runnerTheme || caller.runnerTheme || 'white'
      );
      return NextResponse.json({
        message: `Verified certificate (${awardLevel || 'PARTICIPATION'}) approved for ${target.name}!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    // 8. BULK APPROVE ALL VERIFIED PARTICIPANTS
    if (action === 'BULK_APPROVE') {
      const { userIds, awardLevel } = body;
      const [allUsers, allEnrollments] = await Promise.all([
        getAllUsersLightweight(),
        getAllEnrollmentsLightweight(),
      ]);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const idFilter = Array.isArray(userIds) ? new Set<string>(userIds) : null;

      const enrTargets: Array<{ userId: string; enr: EventEnrollment }> = [];
      for (const enr of allEnrollments) {
        if (!isAllEventsScope && (!eventScope || !isSameEvent(eventScope, enr.eventName))) continue;
        const parent = userById.get(enr.userId);
        if (!parent || isSuperAdminUser(parent) || parent.id === caller.id) continue;
        if ((parent.category || 'PARTICIPANT') !== 'PARTICIPANT') continue;
        if (idFilter && !idFilter.has(parent.id)) continue;
        enrTargets.push({ userId: parent.id, enr });
      }

      let approvedCount = 0;
      const processedUserIds = new Set<string>();

      for (const { userId: uid, enr } of enrTargets) {
        try {
          await approveEnrollmentCertificate(
            enr.id,
            caller.name,
            (awardLevel as AwardLevel) || 'PARTICIPATION',
            true,
            caller.certOrientation || 'landscape',
            caller.runnerTheme || 'white'
          );
          const parent = userById.get(uid);
          if (parent && isSameEvent(parent.assignedEvent || parent.presentedOn, enr.eventName)) {
            processedUserIds.add(uid);
          }
          approvedCount++;
        } catch (e) {
          console.error('Error approving enrollment:', enr.id, e);
        }
      }

      const directTargetIds = allUsers
        .filter((u) => {
          if (processedUserIds.has(u.id)) return false;
          if (isSuperAdminUser(u) || u.id === caller.id) return false;
          if ((u.category || 'PARTICIPANT') !== 'PARTICIPANT') return false;
          if (!isInHostEvent(u)) return false;
          if (idFilter && !idFilter.has(u.id)) return false;
          return true;
        })
        .map((u) => u.id);

      for (const uid of directTargetIds) {
        try {
          await approveCertificate(
            uid,
            caller.name,
            (awardLevel as AwardLevel) || 'PARTICIPATION',
            true,
            caller.certOrientation || 'landscape',
            caller.runnerTheme || 'white'
          );
          approvedCount++;
        } catch (e) {
          console.error('Error approving user:', uid, e);
        }
      }

      return NextResponse.json({
        message: `Successfully approved certificates for ${approvedCount} participants!`,
        approvedCount,
      });
    }

    // 9. REJECT CERTIFICATE
    if (action === 'REJECT') {
      const { userId, enrollmentId, reason } = body;
      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;

      if (enrollment) {
        const updatedEnr = await rejectEnrollmentCertificate(
          enrollment.id,
          reason || 'Did not meet event evaluation criteria.'
        );
        const refreshedParent = (await getUserById(userId)) || target;
        return NextResponse.json({
          message: 'Certificate request declined with reviewer remarks.',
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(refreshedParent, updatedEnr)) : null,
        });
      }

      const updated = await rejectCertificate(userId, reason || 'Did not meet event evaluation criteria.');
      return NextResponse.json({
        message: 'Certificate request declined with reviewer remarks.',
        user: updated ? toPublicUser(updated) : null,
      });
    }

    // 9B. APPROVE SPECIFIC TRACK / OPTION CERTIFICATE REQUEST
    if (action === 'APPROVE_CERT_REQUEST') {
      const { requestId, awardLevel } = body;
      if (!requestId || typeof requestId !== 'string') {
        return NextResponse.json({ error: 'requestId is required.' }, { status: 400 });
      }
      const existingReq = await getCertificateRequestById(requestId);
      if (!existingReq) {
        return NextResponse.json({ error: 'Certificate request not found.' }, { status: 404 });
      }
      if (!callerIsSuperAdmin && !isSameEvent(eventScope, existingReq.eventName)) {
        return NextResponse.json({ error: 'Forbidden. Request belongs to another event.' }, { status: 403 });
      }
      const approved = await approveCertificateRequestRecord(
        requestId,
        caller.name,
        (awardLevel as AwardLevel) || existingReq.awardLevel || 'PARTICIPATION'
      );
      return NextResponse.json({
        message: `Issued "${approved?.optionLabel || 'Track Certificate'}" for ${existingReq.userName || 'participant'}!`,
        certificateRequest: approved,
      });
    }

    // 9C. REJECT SPECIFIC TRACK / OPTION CERTIFICATE REQUEST
    if (action === 'REJECT_CERT_REQUEST') {
      const { requestId, reason } = body;
      if (!requestId || typeof requestId !== 'string') {
        return NextResponse.json({ error: 'requestId is required.' }, { status: 400 });
      }
      const existingReq = await getCertificateRequestById(requestId);
      if (!existingReq) {
        return NextResponse.json({ error: 'Certificate request not found.' }, { status: 404 });
      }
      if (!callerIsSuperAdmin && !isSameEvent(eventScope, existingReq.eventName)) {
        return NextResponse.json({ error: 'Forbidden. Request belongs to another event.' }, { status: 403 });
      }
      const rejected = await rejectCertificateRequestRecord(
        requestId,
        reason || 'Did not meet track certificate criteria.'
      );
      return NextResponse.json({
        message: 'Track certificate request declined with remarks.',
        certificateRequest: rejected,
      });
    }

    // 9D. BULK APPROVE PENDING TRACK / OPTION CERTIFICATE REQUESTS
    if (action === 'BULK_APPROVE_CERT_REQUESTS') {
      const allReqs = await getAllCertificateRequests();
      const pending = allReqs.filter(
        (cr) =>
          cr.status === 'PENDING_APPROVAL' &&
          (isAllEventsScope || (eventScope && isSameEvent(eventScope, cr.eventName)))
      );
      let count = 0;
      for (const reqItem of pending) {
        await approveCertificateRequestRecord(
          reqItem.id,
          caller.name,
          reqItem.awardLevel || 'PARTICIPATION'
        ).catch(() => {});
        count++;
      }
      return NextResponse.json({
        message: `Approved ${count} pending track certificate request(s)!`,
        approvedCount: count,
      });
    }

    const mergeParticipantTicketConfig = (
      participantTicketCfgStr: string | undefined,
      targetTicketConfig: string | undefined,
      targetAttendanceMode: TicketAttendanceMode | undefined,
      targetEventType: string | undefined
    ): string | undefined => {
      if (!targetTicketConfig) return participantTicketCfgStr;
      let existingUserCfg: Record<string, unknown> = {};
      try {
        existingUserCfg = JSON.parse(targetTicketConfig);
      } catch {
        return participantTicketCfgStr;
      }
      let baseObj: Record<string, unknown> = {};
      if (participantTicketCfgStr) {
        try {
          baseObj = JSON.parse(participantTicketCfgStr);
        } catch {}
      }
      return JSON.stringify({
        ...baseObj,
        requestedStartDate: existingUserCfg.requestedStartDate ?? baseObj.requestedStartDate,
        requestedEndDate: existingUserCfg.requestedEndDate ?? baseObj.requestedEndDate,
        attendanceMode: targetAttendanceMode || existingUserCfg.attendanceMode || baseObj.attendanceMode,
        eventType: targetEventType || baseObj.eventType,
      });
    };

    const buildTicketConfigStrings = (
      rawTicketConfig: unknown,
      fallbackEventType?: string
    ): { hostTicketConfigStr?: string; participantTicketConfigStr?: string } => {
      if (!rawTicketConfig) return {};
      try {
        const obj =
          typeof rawTicketConfig === 'string'
            ? JSON.parse(rawTicketConfig)
            : { ...(rawTicketConfig as Record<string, unknown>) };
        const hostObj = {
          ...obj,
          eventType: fallbackEventType || obj.eventType || caller.eventType || 'Hackathon',
        };
        const { customTemplateUrl: _omit, ...liteObj } = hostObj;
        return {
          hostTicketConfigStr: JSON.stringify(hostObj),
          participantTicketConfigStr: JSON.stringify(liteObj),
        };
      } catch {
        return {};
      }
    };

    const syncEventSocialLinksFromTicketPayload = async (
      rawTicketConfig: unknown,
      explicitLi: unknown,
      explicitIg: unknown,
      allowClear: boolean = false
    ) => {
      let liRaw: unknown = explicitLi;
      let igRaw: unknown = explicitIg;
      if (rawTicketConfig) {
        try {
          const obj =
            typeof rawTicketConfig === 'string'
              ? JSON.parse(rawTicketConfig)
              : (rawTicketConfig as Record<string, unknown>);
          if (liRaw === undefined && obj && 'socialLinkedinUrl' in obj) {
            liRaw = obj.socialLinkedinUrl;
          }
          if (igRaw === undefined && obj && 'socialInstagramUrl' in obj) {
            igRaw = obj.socialInstagramUrl;
          }
        } catch {}
      }
      const hasAnyInput = liRaw !== undefined || igRaw !== undefined;
      if (!hasAnyInput) return;
      const liNorm =
        typeof liRaw === 'string' && liRaw.trim()
          ? normalizeSocialLink('linkedin', liRaw)?.url
          : undefined;
      const igNorm =
        typeof igRaw === 'string' && igRaw.trim()
          ? normalizeSocialLink('instagram', igRaw)?.url
          : undefined;
      if (!allowClear && !liNorm && !igNorm) return;

      const existingMap = await getEventSocialLinksMap();
      const existingLinks = resolveEventSocialLinks(hostEventName, existingMap);
      await setEventSocialLinks(
        normalizeEventName(hostEventName),
        hostEventName,
        liRaw !== undefined ? liNorm : existingLinks.linkedinUrl,
        igRaw !== undefined ? igNorm : existingLinks.instagramUrl,
        caller.email
      ).catch(() => {});
    };

    const saveCallerTicketDefaults = async (cfg: {
      passType?: string;
      venue?: string;
      eventDate?: string;
      gate?: string;
      theme?: TicketTheme;
      eventType?: string;
      hostTicketConfigStr?: string;
    }) => {
      if (cfg.hostTicketConfigStr) {
        await syncEventSocialLinksFromTicketPayload(cfg.hostTicketConfigStr, undefined, undefined, false);
      }
      if (
        cfg.passType ||
        cfg.venue ||
        cfg.eventDate ||
        cfg.gate ||
        cfg.theme ||
        cfg.eventType ||
        cfg.hostTicketConfigStr
      ) {
        return updateUser(caller.id, {
          ticketVenue: cfg.venue?.trim() || caller.ticketVenue,
          ticketEventDate: cfg.eventDate?.trim() || caller.ticketEventDate,
          ticketPassType: cfg.passType?.trim() || caller.ticketPassType,
          ticketGate: cfg.gate?.trim() || caller.ticketGate,
          ticketTheme: cfg.theme || caller.ticketTheme,
          eventType: cfg.eventType?.trim() || caller.eventType,
          ticketConfig:
            cfg.hostTicketConfigStr !== undefined ? cfg.hostTicketConfigStr : caller.ticketConfig,
        });
      }
      return null;
    };

    // 10. UPDATE DEFAULT EVENT TICKET CONFIGURATION
    if (action === 'UPDATE_TICKET_CONFIG') {
      const { venue, eventDate, passType, gate, theme, eventType, ticketConfig, socialLinkedinUrl, socialInstagramUrl } = body;
      const { hostTicketConfigStr } = buildTicketConfigStrings(ticketConfig, eventType);
      const offloadedHostTicket = await offloadTicketConfigMediaToBlob(
        hostTicketConfigStr,
        normalizeEventName(hostEventName) || 'master'
      );
      const updatedCaller = await updateUser(caller.id, {
        ticketVenue: venue?.trim() || caller.ticketVenue || 'Main Auditorium / Online Event Space',
        ticketEventDate: eventDate?.trim() || caller.ticketEventDate || caller.eventDates,
        ticketPassType: passType?.trim() || caller.ticketPassType || 'PARTICIPANT PASS',
        ticketGate: gate?.trim() || caller.ticketGate || 'Gate A • Main Entry',
        ticketTheme: (theme as TicketTheme) || caller.ticketTheme || 'riseup',
        eventType: eventType?.trim() || caller.eventType || 'Hackathon',
        ticketConfig:
          offloadedHostTicket.ticketConfig !== undefined
            ? offloadedHostTicket.ticketConfig
            : caller.ticketConfig,
      });
      await syncEventSocialLinksFromTicketPayload(
        ticketConfig,
        socialLinkedinUrl,
        socialInstagramUrl,
        true
      );
      return NextResponse.json({
        message: 'Event ticket settings and template saved successfully!',
        user: updatedCaller ? toPublicUser(updatedCaller) : null,
      });
    }

    // 11. ISSUE INDIVIDUAL EVENT ENTRY TICKET (Participant, Mentor/Jury, Tech Coordinator)
    if (action === 'ISSUE_TICKET') {
      const { userId, enrollmentId, passType, venue, eventDate, gate, theme, eventType, ticketConfig, remarks, attendanceMode } = body;
      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;

      const { hostTicketConfigStr, participantTicketConfigStr } = buildTicketConfigStrings(
        ticketConfig,
        eventType
      );
      await saveCallerTicketDefaults({
        passType,
        venue,
        eventDate,
        gate,
        theme,
        eventType,
        hostTicketConfigStr,
      });

      const baseSource = enrollment || target;
      const targetEventType = baseSource.eventType || eventType?.trim() || caller.eventType;
      const effectiveEventDate =
        baseSource.ticketEventDate?.trim() ||
        eventDate?.trim() ||
        caller.ticketEventDate ||
        caller.eventDates;
      const effectiveAttendanceMode = attendanceMode || baseSource.ticketAttendanceMode;
      const effectivePassType =
        baseSource.ticketAttendanceMode && baseSource.ticketPassType
          ? baseSource.ticketPassType
          : passType?.trim();
      const mergedTicketCfg = mergeParticipantTicketConfig(
        participantTicketConfigStr,
        baseSource.ticketConfig,
        baseSource.ticketAttendanceMode,
        targetEventType
      );

      if (enrollment) {
        const updatedEnr = await issueEnrollmentTicket(enrollment.id, {
          issuedBy: caller.name,
          passType: effectivePassType,
          venue: venue?.trim(),
          eventDate: effectiveEventDate,
          gate: gate?.trim(),
          theme: theme as TicketTheme,
          eventType: targetEventType,
          ticketConfig: mergedTicketCfg,
          attendanceMode: effectiveAttendanceMode,
          remarks: typeof remarks === 'string' ? remarks : undefined,
        });
        const refreshedParent = (await getUserById(userId)) || target;
        return NextResponse.json({
          message: `Event ticket (${updatedEnr?.ticketId}) approved & issued for ${target.name}!`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(refreshedParent, updatedEnr)) : null,
        });
      }

      const updated = await issueEventTicket(userId, {
        issuedBy: caller.name,
        passType: effectivePassType,
        venue: venue?.trim(),
        eventDate: effectiveEventDate,
        gate: gate?.trim(),
        theme: theme as TicketTheme,
        eventType: targetEventType,
        ticketConfig: mergedTicketCfg,
        attendanceMode: effectiveAttendanceMode,
        remarks: typeof remarks === 'string' ? remarks : undefined,
      });

      return NextResponse.json({
        message: `Event ticket (${updated?.ticketId}) approved & issued for ${target.name}!`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    // 12. BULK ISSUE EVENT ENTRY TICKETS (Participants, Mentors/Jury, Tech Coordinators)
    if (action === 'BULK_ISSUE_TICKETS') {
      const { userIds, includeCategories, passType, venue, eventDate, gate, theme, eventType, ticketConfig, overwriteExisting, remarks } = body;
      const { hostTicketConfigStr, participantTicketConfigStr } = buildTicketConfigStrings(
        ticketConfig,
        eventType
      );
      await saveCallerTicketDefaults({
        passType,
        venue,
        eventDate,
        gate,
        theme,
        eventType,
        hostTicketConfigStr,
      });

      const allowedCategories = new Set<UserCategory>(
        Array.isArray(includeCategories) && includeCategories.length > 0
          ? includeCategories
          : ['PARTICIPANT', 'MENTOR_JURY', 'TECHNICAL_COORDINATOR']
      );

      const [allUsers, allEnrollments] = await Promise.all([
        getAllUsersLightweight(),
        getAllEnrollmentsLightweight(),
      ]);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const idFilter = Array.isArray(userIds) ? new Set<string>(userIds) : null;

      type BulkTarget = { user: User; enrollment?: EventEnrollment };
      const targetsMap = new Map<string, BulkTarget>();

      for (const u of allUsers) {
        const cat = (u.category || 'PARTICIPANT') as UserCategory;
        if (!allowedCategories.has(cat)) continue;
        if (isSuperAdminUser(u) || u.id === caller.id) continue;
        if (!isInHostEvent(u)) continue;
        if (idFilter && !idFilter.has(u.id)) continue;
        targetsMap.set(u.id, { user: u });
      }

      for (const enr of allEnrollments) {
        if (!isAllEventsScope && (!eventScope || !isSameEvent(eventScope, enr.eventName))) continue;
        const parent = userById.get(enr.userId);
        if (!parent || isSuperAdminUser(parent) || parent.id === caller.id) continue;
        const cat = (parent.category || 'PARTICIPANT') as UserCategory;
        if (!allowedCategories.has(cat)) continue;
        if (idFilter && !idFilter.has(parent.id)) continue;
        const sameAsPrimary = isSameEvent(parent.assignedEvent || parent.presentedOn, enr.eventName);
        const targetKey = isAllEventsScope && !sameAsPrimary ? `${parent.id}__${enr.id}` : parent.id;
        targetsMap.set(targetKey, { user: parent, enrollment: enr });
      }

      let issuedCount = 0;
      for (const { user: target, enrollment } of Array.from(targetsMap.values())) {
        const currentStatus = enrollment ? enrollment.ticketStatus : target.ticketStatus;
        if (!overwriteExisting && (currentStatus === 'ISSUED' || currentStatus === 'CHECKED_IN')) {
          continue;
        }
        try {
          const baseSource = enrollment || target;
          const targetEventType = baseSource.eventType || eventType?.trim() || caller.eventType;
          const effectiveEventDate =
            baseSource.ticketEventDate?.trim() ||
            eventDate?.trim() ||
            caller.ticketEventDate ||
            caller.eventDates;
          const effectivePassType =
            baseSource.ticketAttendanceMode && baseSource.ticketPassType
              ? baseSource.ticketPassType
              : passType?.trim();
          const mergedTicketCfg = mergeParticipantTicketConfig(
            participantTicketConfigStr,
            baseSource.ticketConfig,
            baseSource.ticketAttendanceMode,
            targetEventType
          );

          const ticketOptions = {
            issuedBy: caller.name,
            passType: effectivePassType,
            venue: venue?.trim(),
            eventDate: effectiveEventDate,
            gate: gate?.trim(),
            theme: theme as TicketTheme,
            eventType: targetEventType,
            ticketConfig: mergedTicketCfg,
            attendanceMode: baseSource.ticketAttendanceMode,
            remarks: typeof remarks === 'string' ? remarks : undefined,
          };

          if (enrollment) {
            await issueEnrollmentTicket(enrollment.id, ticketOptions);
          } else {
            await issueEventTicket(target.id, ticketOptions);
          }
          issuedCount++;
        } catch (err) {
          console.error('Error issuing ticket for user:', target.id, err);
        }
      }

      return NextResponse.json({
        message: `Successfully issued event tickets for ${issuedCount} attendees!`,
        issuedCount,
      });
    }

    // 13. CHECK-IN / UNDO CHECK-IN ENTRY TICKET AT VENUE
    if (action === 'CHECK_IN_TICKET') {
      const { userId, enrollmentId, checkedIn } = body;
      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;
      const currentTicketId = enrollment?.ticketId || target.ticketId;

      if (!currentTicketId) {
        return NextResponse.json({ error: 'No ticket has been issued for this attendee yet.' }, { status: 400 });
      }

      const nextStatus = checkedIn ? ('CHECKED_IN' as const) : ('ISSUED' as const);
      if (enrollment) {
        const updatedEnr = await updateEventEnrollment(enrollment.id, { ticketStatus: nextStatus });
        let syncedUser = target;
        if (isSameEvent(target.assignedEvent || target.presentedOn, enrollment.eventName)) {
          syncedUser = (await updateUser(userId, { ticketStatus: nextStatus })) || target;
        }
        return NextResponse.json({
          message: checkedIn ? `${target.name} marked as Checked In!` : `Check-in reverted for ${target.name}.`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(syncedUser, updatedEnr)) : null,
        });
      }

      const updated = await updateUser(userId, { ticketStatus: nextStatus });

      return NextResponse.json({
        message: checkedIn ? `${target.name} marked as Checked In!` : `Check-in reverted for ${target.name}.`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    // 14. REVOKE / DECLINE EVENT TICKET
    if (action === 'REVOKE_TICKET') {
      const { userId, enrollmentId, remarks } = body;
      const resolved = await resolveTargetForHostEvent(userId, enrollmentId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      const { user: target, enrollment } = resolved;

      const revokeUpdates = {
        ticketStatus: 'REVOKED' as const,
        ticketRemarks:
          typeof remarks === 'string' && remarks.trim()
            ? remarks.trim()
            : 'Ticket request was declined or revoked by the event host.',
      };

      if (enrollment) {
        const updatedEnr = await updateEventEnrollment(enrollment.id, revokeUpdates);
        let syncedUser = target;
        if (isSameEvent(target.assignedEvent || target.presentedOn, enrollment.eventName)) {
          syncedUser = (await updateUser(userId, revokeUpdates)) || target;
        }
        return NextResponse.json({
          message: `Event ticket declined/revoked for ${target.name}.`,
          user: updatedEnr ? toPublicUser(projectUserWithEnrollment(syncedUser, updatedEnr)) : null,
        });
      }

      const updated = await updateUser(userId, revokeUpdates);

      return NextResponse.json({
        message: `Event ticket declined/revoked for ${target.name}.`,
        user: updated ? toPublicUser(updated) : null,
      });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (error: any) {
    console.error('Event subplatform POST error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error.' }, { status: 500 });
  }
}
