import { NextRequest, NextResponse } from 'next/server';
import { getCertificateVerificationRecord, getUserByTicketId } from '@/lib/db';
import { CertificateVerificationData } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const certId = params.id;
    if (!certId) {
      return NextResponse.json({ error: 'Certificate ID is required' }, { status: 400 });
    }

    const found = await getCertificateVerificationRecord(certId);
    const user = found?.user;
    const certRequest = found?.certRequest;

    if (user && (certRequest || user.certificateStatus === 'APPROVED')) {
      const isParticipationLookup =
        !certRequest &&
        user.participationCertificateId &&
        certId.trim().toUpperCase() === user.participationCertificateId.trim().toUpperCase();

      const resolvedCertId = certRequest
        ? certRequest.certificateId || certId
        : isParticipationLookup
        ? user.participationCertificateId!
        : user.certificateId || certId;
      const resolvedEventName = certRequest?.eventName || user.assignedEvent || user.presentedOn;
      const resolvedAward = certRequest
        ? certRequest.awardLevel || 'PARTICIPATION'
        : isParticipationLookup
        ? 'PARTICIPATION'
        : user.awardLevel || 'PARTICIPATION';
      const approvedAtIso = certRequest?.approvedAt || user.certificateApprovedAt;

      const verificationData: CertificateVerificationData = {
        recordType: 'CERTIFICATE',
        certificateId: resolvedCertId,
        participantName: user.name,
        category: user.category || 'PARTICIPANT',
        awardLevel: resolvedAward,
        optionType: certRequest?.optionType,
        optionLabel: certRequest?.optionLabel,
        teamName: certRequest?.teamName || user.teamName,
        topicTitle: certRequest?.topicTitle || user.topicTitle,
        topicDomain: user.topicDomain,
        presentedOn: resolvedEventName,
        college: certRequest?.college || user.college,
        organization: certRequest?.organization || user.organization,
        designation: user.designation,
        specialization: user.specialization,
        technicalResponsibility: user.technicalResponsibility,
        committeeRole: user.committeeRole,
        issueDate: approvedAtIso
          ? new Date(approvedAtIso).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : '22 November 2026',
        status: 'VALID',
        directorName: certRequest?.approvedBy || user.certificateApprovedBy || 'Dr. Rajesh Kumar',
        organizationName: 'AVEERANEX (OPC) PRIVATE LIMITED',
        verificationHash: `SHA256-${Buffer.from(`${resolvedCertId}:${user.email}`).toString('hex').slice(0, 16)}`,
      };

      return NextResponse.json(verificationData);
    }

    // Fallback: Check if ID matches an issued Event Entry Ticket
    const ticketUser = await getUserByTicketId(certId);
    if (
      ticketUser &&
      (ticketUser.ticketStatus === 'ISSUED' || ticketUser.ticketStatus === 'CHECKED_IN')
    ) {
      const ticketData: CertificateVerificationData = {
        recordType: 'TICKET',
        certificateId: ticketUser.ticketId || certId,
        participantName: ticketUser.name,
        category: ticketUser.category || 'PARTICIPANT',
        teamName: ticketUser.teamName,
        presentedOn: ticketUser.assignedEvent || ticketUser.presentedOn,
        eventType: ticketUser.eventType || 'Event',
        college: ticketUser.college,
        organization: ticketUser.organization,
        ticketPassType: ticketUser.ticketPassType || 'PARTICIPANT PASS',
        ticketVenue: ticketUser.ticketVenue || 'Official Event Venue',
        ticketEventDate: ticketUser.ticketEventDate || ticketUser.eventDates || 'Scheduled Event Date',
        ticketGate: ticketUser.ticketGate || 'Gate A • Main Entry',
        ticketStatus: ticketUser.ticketStatus,
        ticketAttendanceMode: ticketUser.ticketAttendanceMode,
        issueDate: ticketUser.ticketIssuedAt
          ? new Date(ticketUser.ticketIssuedAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : new Date().toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }),
        status: 'VALID',
        directorName: ticketUser.ticketIssuedBy || 'Event Host',
        organizationName: 'AVEERANEX RISEUP',
        verificationHash: `SHA256-${Buffer.from(`${ticketUser.ticketId}:${ticketUser.email}`).toString('hex').slice(0, 16)}`,
      };

      return NextResponse.json(ticketData);
    }

    return NextResponse.json(
      {
        status: 'NOT_FOUND',
        message: 'Certificate or Event Ticket not found or not yet issued.',
      },
      { status: 404 }
    );
  } catch (error) {
    console.error('Verify error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
