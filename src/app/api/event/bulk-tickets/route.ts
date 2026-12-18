import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getAuthUserFromRequest } from '@/lib/auth';
import {
  createEventEnrollment,
  createUser,
  getAllEnrollmentsLightweight,
  getAllUsersLightweight,
  getEnrollmentsByUserId,
  getEventSocialLinksMap,
  getHomeShowcaseConfig,
  getUserByEmail,
  issueEnrollmentTicket,
  projectUserWithEnrollment,
  setEventSocialLinks,
  updateEventEnrollment,
  updateUser,
} from '@/lib/db';
import { buildHomeShowcaseCatalog } from '@/lib/homeShowcase';
import {
  inferEventType,
  isEventHostOrCoordinator,
  isSameEvent,
  isSuperAdminUser,
  normalizeEventName,
} from '@/lib/eventStatus';
import { BULK_TICKET_ROLES, normalizeSocialLink, resolveBulkTicketRole } from '@/lib/ticketBulkUtils';
import { EventEnrollment, TicketAttendanceMode, TicketTheme, User } from '@/lib/types';

export const dynamic = 'force-dynamic';

function parseOptionalSocialInput(
  platform: 'linkedin' | 'instagram',
  raw: unknown
): { provided: boolean; url?: string; error?: string } {
  if (raw === undefined) return { provided: false };
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return { provided: true, url: undefined };
  const normalized = normalizeSocialLink(platform, trimmed);
  if (!normalized) {
    return {
      provided: true,
      error: `Invalid ${platform === 'linkedin' ? 'LinkedIn' : 'Instagram'} URL or handle.`,
    };
  }
  return { provided: true, url: normalized.url };
}

function formatBulkRoleLabel(category?: string): string {
  const cat = category || 'PARTICIPANT';
  return BULK_TICKET_ROLES.find((r) => r.category === cat)?.label || 'Participant';
}

function buildPersistedIssuedTickets(
  allUsers: User[],
  allEnrollments: EventEnrollment[],
  isSuperAdmin: boolean,
  callerScope: string
) {
  const userById = new Map(allUsers.map((u) => [u.id, u]));
  const byTicketId = new Map<string, Record<string, unknown>>();

  const maybeAdd = (rec: User, enrollmentId?: string) => {
    const ticketId = (rec.ticketId || '').trim();
    if (!ticketId) return;
    if (rec.ticketStatus !== 'ISSUED' && rec.ticketStatus !== 'CHECKED_IN') return;
    if (isSuperAdminUser(rec)) return;
    const eventName = (rec.assignedEvent || rec.presentedOn || '').trim();
    if (!eventName) return;
    if (!isSuperAdmin && (!callerScope || !isSameEvent(callerScope, eventName))) return;

    const key = ticketId.toUpperCase();
    if (byTicketId.has(key)) return;
    const cat = rec.category || 'PARTICIPANT';
    byTicketId.set(key, {
      userId: rec.id,
      enrollmentId: enrollmentId || rec.id,
      name: rec.name,
      email: rec.email,
      organization: rec.organization || rec.college || 'Registered Institution',
      teamName: rec.teamName,
      contact: rec.contact || '',
      roleLabel: formatBulkRoleLabel(cat),
      category: cat,
      passType: rec.ticketPassType || 'PARTICIPANT PASS',
      ticketId,
      ticketStatus: rec.ticketStatus,
      eventName,
      eventType: inferEventType(rec.eventType, eventName),
      eventDate: rec.ticketEventDate || rec.eventDates || 'Upcoming Event Date',
      venue: rec.ticketVenue || 'Main Auditorium / Online Event Space',
      gate: rec.ticketGate || 'Gate A • Main Entry',
      attendanceMode: rec.ticketAttendanceMode,
      theme: rec.ticketTheme || 'riseup',
      isNewUser: false,
      issuedAt: rec.ticketIssuedAt || rec.createdAt || '',
    });
  };

  for (const enr of allEnrollments) {
    const parent = userById.get(enr.userId);
    if (!parent) continue;
    maybeAdd(projectUserWithEnrollment(parent, enr), enr.id);
  }
  for (const u of allUsers) {
    maybeAdd(u, u.id);
  }

  return Array.from(byTicketId.values()).sort((a, b) =>
    String(b.issuedAt || '').localeCompare(String(a.issuedAt || ''))
  );
}

export async function GET(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);
    if (!isSuperAdmin && !isHostOrCoord) {
      return NextResponse.json(
        {
          error:
            'Forbidden. Only Event Host Admins, Event Coordinators, or Super Admins can access Bulk Tickets.',
        },
        { status: 403 }
      );
    }

    const [allUsers, allEnrollments, showcaseConfig, socialLinksByEvent] = await Promise.all([
      getAllUsersLightweight(),
      getAllEnrollmentsLightweight(),
      getHomeShowcaseConfig(),
      getEventSocialLinksMap(),
    ]);

    const events = isSuperAdmin
      ? buildHomeShowcaseCatalog(allUsers, allEnrollments, showcaseConfig).allItems.map((item) => ({
          eventKey: item.eventKey || normalizeEventName(item.name),
          name: item.name,
          eventType: item.eventType,
          dates: item.dates || 'Upcoming Event Date',
          organization: item.organization || 'AVEERANEX',
          status: item.status,
          visibleOnHome: item.visibleOnHome !== false,
        }))
      : (() => {
          const scope = (caller.assignedEvent || caller.presentedOn || '').trim();
          if (!scope) return [];
          return [
            {
              eventKey: normalizeEventName(scope),
              name: scope,
              eventType: inferEventType(caller.eventType, scope),
              dates: caller.ticketEventDate || caller.eventDates || 'Upcoming Event Date',
              organization: caller.organization || caller.college || 'Host Institution',
              status: 'LIVE' as const,
              visibleOnHome: true,
            },
          ];
        })();

    const callerScope = (caller.assignedEvent || caller.presentedOn || '').trim();
    const issuedTickets = buildPersistedIssuedTickets(
      allUsers,
      allEnrollments,
      isSuperAdmin,
      callerScope
    );

    return NextResponse.json(
      {
        events,
        socialLinksByEvent,
        issuedTickets,
        callerRole: isSuperAdmin ? 'SUPER_ADMIN' : 'HOST',
        defaults: {
          venue: caller.ticketVenue || 'Main Auditorium / Online Event Space',
          eventDate: caller.ticketEventDate || caller.eventDates || 'Upcoming Event Date',
          gate: caller.ticketGate || 'Gate A • Main Entry',
          theme: caller.ticketTheme || 'riseup',
          passType: caller.ticketPassType || 'PARTICIPANT PASS',
          eventType: caller.eventType || 'Hackathon',
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Bulk tickets GET error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const caller = await getAuthUserFromRequest(request, { lite: true });
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const isSuperAdmin = isSuperAdminUser(caller);
    const isHostOrCoord = isEventHostOrCoordinator(caller);
    if (!isSuperAdmin && !isHostOrCoord) {
      return NextResponse.json(
        {
          error:
            'Forbidden. Only Event Host Admins, Event Coordinators, or Super Admins can perform this action.',
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { action } = body;

    const resolveScopedEventName = (rawEventName: unknown): { name?: string; status?: number; error?: string } => {
      const requestedName = typeof rawEventName === 'string' ? rawEventName.trim() : '';
      if (isSuperAdmin) {
        if (!requestedName) {
          return { status: 400, error: 'Target event name is required.' };
        }
        return { name: requestedName };
      }

      const callerScope = (caller.assignedEvent || caller.presentedOn || '').trim();
      if (!callerScope) {
        return { status: 400, error: 'Your host account does not have an assigned event.' };
      }
      const target = requestedName || callerScope;
      if (!isSameEvent(callerScope, target)) {
        return {
          status: 403,
          error:
            'Forbidden. Event Host Admins and Coordinators can only manage tickets and social handles for their own assigned event.',
        };
      }
      return { name: target };
    };

    // ACTION 1: SAVE OPTIONAL SOCIAL MEDIA HANDLES (LINKEDIN / INSTAGRAM)
    if (action === 'SAVE_SOCIAL_LINKS') {
      const scopeRes = resolveScopedEventName(body.eventName);
      if (!scopeRes.name) {
        return NextResponse.json({ error: scopeRes.error }, { status: scopeRes.status || 400 });
      }
      const targetEventName = scopeRes.name;
      const eventKey = normalizeEventName(body.eventKey || targetEventName);

      const li = parseOptionalSocialInput('linkedin', body.socialLinkedinUrl);
      if (li.error) {
        return NextResponse.json({ error: li.error }, { status: 400 });
      }
      const ig = parseOptionalSocialInput('instagram', body.socialInstagramUrl);
      if (ig.error) {
        return NextResponse.json({ error: ig.error }, { status: 400 });
      }

      const currentMap = await getEventSocialLinksMap();
      const existing = currentMap[eventKey] || {};
      const nextLinkedin = li.provided ? li.url : existing.linkedinUrl;
      const nextInstagram = ig.provided ? ig.url : existing.instagramUrl;

      await setEventSocialLinks(eventKey, targetEventName, nextLinkedin, nextInstagram, caller.email);
      const socialLinksByEvent = await getEventSocialLinksMap();

      return NextResponse.json({
        message:
          nextLinkedin || nextInstagram
            ? `Saved social media handles for "${targetEventName}". Attendees can now share along with their tickets.`
            : `Cleared optional social media handles for "${targetEventName}".`,
        eventName: targetEventName,
        socialLinks: {
          linkedinUrl: nextLinkedin,
          instagramUrl: nextInstagram,
        },
        socialLinksByEvent,
      });
    }

    // ACTION 2: GENERATE BULK TICKETS FROM EXCEL / CSV UPLOAD
    if (action === 'GENERATE_BULK_TICKETS') {
      const scopeRes = resolveScopedEventName(body.eventName);
      if (!scopeRes.name) {
        return NextResponse.json({ error: scopeRes.error }, { status: scopeRes.status || 400 });
      }
      const targetEventName = scopeRes.name;
      const eventKey = normalizeEventName(body.eventKey || targetEventName);
      const targetEventType = inferEventType(
        typeof body.eventType === 'string' ? body.eventType.trim() : undefined,
        targetEventName
      );

      const rows = body.rows;
      if (!Array.isArray(rows) || rows.length === 0) {
        return NextResponse.json(
          { error: 'Please upload an Excel/CSV file or add at least one attendee row.' },
          { status: 400 }
        );
      }
      if (rows.length > 500) {
        return NextResponse.json(
          { error: 'A maximum of 500 ticket rows can be processed per batch.' },
          { status: 400 }
        );
      }

      const li = parseOptionalSocialInput('linkedin', body.socialLinkedinUrl);
      if (li.error) {
        return NextResponse.json({ error: li.error }, { status: 400 });
      }
      const ig = parseOptionalSocialInput('instagram', body.socialInstagramUrl);
      if (ig.error) {
        return NextResponse.json({ error: ig.error }, { status: 400 });
      }

      const existingSocialMap = await getEventSocialLinksMap();
      const existingSocial = existingSocialMap[eventKey] || {};
      const shouldPersistSocial =
        Boolean(body.saveSocialLinks) || typeof body.socialLinkedinUrl === 'string' || typeof body.socialInstagramUrl === 'string';

      const effectiveLinkedin = li.provided ? li.url : existingSocial.linkedinUrl;
      const effectiveInstagram = ig.provided ? ig.url : existingSocial.instagramUrl;

      let updatedSocialLinksByEvent = existingSocialMap;
      if (shouldPersistSocial) {
        await setEventSocialLinks(
          eventKey,
          targetEventName,
          effectiveLinkedin,
          effectiveInstagram,
          caller.email
        );
        updatedSocialLinksByEvent = await getEventSocialLinksMap();
      }

      const defaultRoleKey =
        typeof body.defaultRoleKey === 'string' && body.defaultRoleKey.trim()
          ? body.defaultRoleKey.trim()
          : 'PARTICIPANT';
      const customPassType =
        typeof body.customPassType === 'string' ? body.customPassType.trim() : '';
      const overrideRowRoles = Boolean(body.overrideRowRoles);
      const defaultAttendanceMode: TicketAttendanceMode | undefined =
        body.attendanceMode === 'ONLINE' || body.attendanceMode === 'OFFLINE'
          ? body.attendanceMode
          : undefined;
      const defaultEventDate =
        (typeof body.eventDate === 'string' && body.eventDate.trim()) ||
        caller.ticketEventDate ||
        caller.eventDates ||
        'Scheduled Event Date';
      const defaultVenue =
        (typeof body.venue === 'string' && body.venue.trim()) ||
        caller.ticketVenue ||
        'Main Auditorium / Online Event Space';
      const defaultGate =
        (typeof body.gate === 'string' && body.gate.trim()) ||
        caller.ticketGate ||
        'Gate A • Main Entry';
      const defaultTheme: TicketTheme =
        body.theme === 'royal' ||
        body.theme === 'light' ||
        body.theme === 'emerald' ||
        body.theme === 'riseup'
          ? body.theme
          : (caller.ticketTheme as TicketTheme) || 'riseup';
      const remarks =
        typeof body.remarks === 'string' && body.remarks.trim() ? body.remarks.trim() : undefined;

      // Preserve caller's layout fields if host uploaded a custom ticket configuration, without embedding oversized base64
      let callerLiteConfig: Record<string, unknown> = {};
      if (caller.ticketConfig) {
        try {
          const parsed = JSON.parse(caller.ticketConfig);
          if (parsed && typeof parsed === 'object') {
            const { customTemplateUrl: _omit, ...rest } = parsed;
            callerLiteConfig = rest;
          }
        } catch {}
      }

      const rowTicketConfigStr = JSON.stringify({
        ...callerLiteConfig,
        eventType: targetEventType,
        ...(effectiveLinkedin ? { socialLinkedinUrl: effectiveLinkedin } : {}),
        ...(effectiveInstagram ? { socialInstagramUrl: effectiveInstagram } : {}),
      });

      const defaultPasswordHash = await bcrypt.hash('Aveeranex@2026', 10);

      let issuedCount = 0;
      let createdUsersCount = 0;
      let updatedUsersCount = 0;

      const generatedTickets: Array<{
        userId: string;
        enrollmentId: string;
        name: string;
        email: string;
        organization: string;
        teamName?: string;
        contact: string;
        roleLabel: string;
        category: string;
        passType: string;
        ticketId: string;
        eventName: string;
        eventType: string;
        eventDate: string;
        venue: string;
        gate: string;
        attendanceMode?: TicketAttendanceMode;
        theme: TicketTheme;
        isNewUser: boolean;
      }> = [];

      const errors: Array<{ rowNumber: number; name?: string; email?: string; error: string }> = [];

      for (let i = 0; i < rows.length; i++) {
        const rawRow = rows[i] || {};
        const rowNumber = Number(rawRow.rowNumber) || i + 1;
        const name = String(rawRow.name || '').trim();
        const email = String(rawRow.email || '').trim().toLowerCase();

        if (!name) {
          errors.push({ rowNumber, email, error: 'Missing attendee name.' });
          continue;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push({ rowNumber, name, email, error: 'Invalid or missing email address.' });
          continue;
        }

        const resolvedRole = resolveBulkTicketRole(
          overrideRowRoles ? undefined : rawRow.role,
          defaultRoleKey,
          customPassType
        );

        const rowModeRaw = String(rawRow.attendanceMode || '').trim().toUpperCase();
        const rowMode: TicketAttendanceMode | undefined =
          rowModeRaw === 'ONLINE' || rowModeRaw === 'OFFLINE'
            ? (rowModeRaw as TicketAttendanceMode)
            : defaultAttendanceMode;

        const rowDate = String(rawRow.eventDate || '').trim() || defaultEventDate;
        const rowVenue = String(rawRow.venue || '').trim() || defaultVenue;
        const rowGate = String(rawRow.gate || '').trim() || defaultGate;
        const rowOrg =
          String(rawRow.organization || '').trim() ||
          caller.organization ||
          caller.college ||
          'AVEERANEX';
        const rowContact = String(rawRow.contact || '').trim() || '+91 9876543210';
        const rowTeam = String(rawRow.teamName || '').trim() || undefined;
        const rowDesignation =
          String(rawRow.designation || '').trim() || resolvedRole.designation;
        const rowTopic = String(rawRow.topicTitle || '').trim() || undefined;

        try {
          let user = await getUserByEmail(email);
          let isNewUser = false;

          if (!user) {
            isNewUser = true;
            user = await createUser({
              name,
              email,
              contact: rowContact,
              passwordHash: defaultPasswordHash,
              role: 'user',
              category: resolvedRole.category,
              presentedOn: targetEventName,
              assignedEvent: targetEventName,
              eventType: targetEventType,
              organization: rowOrg,
              college: rowOrg,
              designation: rowDesignation,
              teamName: rowTeam,
              topicTitle: rowTopic,
              awardLevel: 'PARTICIPATION',
              submissionRound:
                resolvedRole.category === 'PARTICIPANT' ? 'Round 1: Abstract & PPT' : undefined,
              submissionStatus:
                resolvedRole.category === 'PARTICIPANT' ? 'PENDING_REVIEW' : undefined,
            });
            createdUsersCount++;
          } else {
            updatedUsersCount++;
          }

          const existingEnrollments = await getEnrollmentsByUserId(user.id);
          let enrollment = existingEnrollments.find((e) =>
            isSameEvent(e.eventName, targetEventName)
          );

          if (!enrollment) {
            enrollment = await createEventEnrollment({
              userId: user.id,
              eventName: targetEventName,
              eventType: targetEventType,
              teamName: rowTeam || user.teamName,
              topicTitle: rowTopic || user.topicTitle,
              contact: rowContact,
            });
          } else {
            await updateEventEnrollment(enrollment.id, {
              eventType: targetEventType,
              ...(rowTeam ? { teamName: rowTeam } : {}),
              ...(rowTopic ? { topicTitle: rowTopic } : {}),
              ...(rowContact ? { contact: rowContact } : {}),
            });
          }

          // Preserve attendee pass badge; avoid forcing non-selected attendance mode onto pass type
          let finalPassType = resolvedRole.passType;
          if (rowMode === 'ONLINE' && !finalPassType.toUpperCase().includes('ONLINE')) {
            finalPassType = `ONLINE ${finalPassType}`;
          }

          const rowConfigStr = JSON.stringify({
            ...JSON.parse(rowTicketConfigStr),
            ...(rowMode ? { attendanceMode: rowMode } : {}),
          });

          const issuedEnrollment = await issueEnrollmentTicket(enrollment.id, {
            issuedBy: caller.name,
            passType: finalPassType,
            venue: rowVenue,
            eventDate: rowDate,
            gate: rowGate,
            theme: defaultTheme,
            eventType: targetEventType,
            ticketConfig: rowConfigStr,
            attendanceMode: rowMode,
            remarks,
          });

          if (!issuedEnrollment || !issuedEnrollment.ticketId) {
            errors.push({ rowNumber, name, email, error: 'Failed to persist generated ticket.' });
            continue;
          }

          // For existing non-PARTICIPANT accounts (e.g. Speaker/Jury/Coordinator) whose primary dashboard uses user.*
          // mirror the ticket onto the primary record when they have no issued primary pass or match this event.
          if (
            !isNewUser &&
            !isSuperAdminUser(user) &&
            (user.category !== 'PARTICIPANT') &&
            (!user.ticketId || isSameEvent(user.assignedEvent || user.presentedOn, targetEventName))
          ) {
            await updateUser(user.id, {
              assignedEvent: user.assignedEvent || targetEventName,
              presentedOn: user.presentedOn || targetEventName,
              eventType: targetEventType,
              ticketId: issuedEnrollment.ticketId,
              ticketStatus: 'ISSUED',
              ticketIssuedAt: issuedEnrollment.ticketIssuedAt,
              ticketIssuedBy: issuedEnrollment.ticketIssuedBy,
              ticketPassType: issuedEnrollment.ticketPassType,
              ticketVenue: issuedEnrollment.ticketVenue,
              ticketEventDate: issuedEnrollment.ticketEventDate,
              ticketGate: issuedEnrollment.ticketGate,
              ticketTheme: issuedEnrollment.ticketTheme,
              ticketConfig: issuedEnrollment.ticketConfig,
              ticketAttendanceMode: issuedEnrollment.ticketAttendanceMode,
              ticketRemarks: issuedEnrollment.ticketRemarks,
            }).catch(() => {});
          }

          issuedCount++;
          generatedTickets.push({
            userId: user.id,
            enrollmentId: issuedEnrollment.id,
            name: user.name || name,
            email: user.email || email,
            organization: rowOrg,
            teamName: issuedEnrollment.teamName || rowTeam,
            contact: rowContact,
            roleLabel: resolvedRole.roleLabel,
            category: resolvedRole.category,
            passType: issuedEnrollment.ticketPassType || finalPassType,
            ticketId: issuedEnrollment.ticketId,
            eventName: targetEventName,
            eventType: issuedEnrollment.eventType || targetEventType,
            eventDate: issuedEnrollment.ticketEventDate || rowDate,
            venue: issuedEnrollment.ticketVenue || rowVenue,
            gate: issuedEnrollment.ticketGate || rowGate,
            attendanceMode: issuedEnrollment.ticketAttendanceMode || rowMode,
            theme: issuedEnrollment.ticketTheme || defaultTheme,
            isNewUser,
          });
        } catch (rowErr: any) {
          errors.push({
            rowNumber,
            name,
            email,
            error: rowErr?.message || 'Error processing attendee row.',
          });
        }
      }

      return NextResponse.json({
        message: `Generated & issued ${issuedCount} bulk ticket${issuedCount === 1 ? '' : 's'} for "${targetEventName}"!`,
        summary: {
          totalRows: rows.length,
          issuedCount,
          createdUsersCount,
          updatedUsersCount,
          errorCount: errors.length,
        },
        generatedTickets,
        errors,
        socialLinks: {
          linkedinUrl: effectiveLinkedin,
          instagramUrl: effectiveInstagram,
        },
        socialLinksByEvent: updatedSocialLinksByEvent,
      });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (error: any) {
    console.error('Bulk tickets POST error:', error);
    return NextResponse.json({ error: error?.message || 'Internal server error.' }, { status: 500 });
  }
}
