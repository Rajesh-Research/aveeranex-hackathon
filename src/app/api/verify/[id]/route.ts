import { NextRequest, NextResponse } from 'next/server';
import { getUserByCertificateId, getUserByTicketId } from '@/lib/db';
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

    const user = await getUserByCertificateId(certId);

    if (user && user.certificateStatus === 'APPROVED') {
      const isParticipationLookup =
        user.participationCertificateId &&
        certId.trim().toUpperCase() === user.participationCertificateId.trim().toUpperCase();

      const verificationData: CertificateVerificationData = {
        recordType: 'CERTIFICATE',
        certificateId: isParticipationLookup ? user.participationCertificateId! : (user.certificateId || certId),
        participantName: user.name,
        category: user.category || 'PARTICIPANT',
        awardLevel: isParticipationLookup ? 'PARTICIPATION' : (user.awardLevel || 'PARTICIPATION'),
        teamName: user.teamName,
        topicTitle: user.topicTitle,
        topicDomain: user.topicDomain,
        presentedOn: user.assignedEvent || user.presentedOn,
        college: user.college,
        organization: user.organization,
        designation: user.designation,
        specialization: user.specialization,
        technicalResponsibility: user.technicalResponsibility,
        committeeRole: user.committeeRole,
        issueDate: user.certificateApprovedAt
          ? new Date(user.certificateApprovedAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : '22 November 2026',
        status: 'VALID',
        directorName: 'Dr. Rajesh Kumar',
        organizationName: 'AVEERANEX (OPC) PRIVATE LIMITED',
        verificationHash: `SHA256-${Buffer.from(`${user.certificateId}:${user.email}`).toString('hex').slice(0, 16)}`,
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
