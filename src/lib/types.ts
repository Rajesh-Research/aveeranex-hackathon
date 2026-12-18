export type CertificateStatus = 'NOT_REQUESTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export type UserRole = 'user' | 'admin' | 'super_admin';

export type UserCategory =
  | 'PARTICIPANT'
  | 'MENTOR_JURY'
  | 'TECHNICAL_COORDINATOR'
  | 'EVENT_COORDINATOR'
  | 'ADMIN';

export type AwardLevel =
  | 'PARTICIPATION'
  | 'WINNER_1ST'
  | 'WINNER_2ND'
  | 'WINNER_3RD'
  | 'RUNNER_4TH'
  | 'RUNNER_5TH';

export type TicketStatus = 'NOT_ISSUED' | 'PENDING_APPROVAL' | 'ISSUED' | 'CHECKED_IN' | 'REVOKED';
export type TicketTheme = 'riseup' | 'royal' | 'light' | 'emerald';
export type TicketAttendanceMode = 'ONLINE' | 'OFFLINE';

export type EventType =
  | 'Event'
  | 'Hackathon'
  | 'Workshop'
  | 'Conference'
  | 'Summit'
  | 'Competition'
  | 'Symposium'
  | 'Bootcamp';

export const EVENT_TYPES: EventType[] = [
  'Event',
  'Hackathon',
  'Workshop',
  'Conference',
  'Summit',
  'Competition',
  'Symposium',
  'Bootcamp',
];

export type TicketFieldKey =
  | 'participantName'
  | 'organizationName'
  | 'eventType'
  | 'teamName'
  | 'email'
  | 'contact'
  | 'topicTitle'
  | 'topicDomain'
  | 'location'
  | 'ticketId'
  | 'qrCode';

export interface TicketConfigData {
  mode?: 'preset' | 'custom';
  customTemplateUrl?: string;
  overlayStyle?: 'dark-glass' | 'light-glass' | 'transparent';
  overlayX?: number;
  overlayY?: number;
  overlayTextColor?: string;
  qrPosition?: 'right' | 'bottom-right' | 'bottom-left' | 'hidden';
  selectedFields?: TicketFieldKey[];
  customNote?: string;
  eventType?: string;
  requestedStartDate?: string;
  requestedEndDate?: string;
  attendanceMode?: TicketAttendanceMode;
  socialLinkedinUrl?: string;
  socialInstagramUrl?: string;
  submissionDriveFolderUrl?: string;
  submissionDriveWebhookUrl?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  contact: string;
  passwordHash: string;
  role: UserRole;
  category: UserCategory;
  createdAt: string;

  // Participant specific
  teamName?: string;
  college?: string;
  location?: string;
  state?: string;
  country?: string;
  pincode?: string;
  topicTitle?: string;
  topicDomain?: string;
  presentedOn: string; // Event Name

  // Mentor / Jury / Coordinator / Admin specific
  organization?: string;
  designation?: string;
  specialization?: string;
  technicalResponsibility?: string;
  committeeRole?: string;
  linkedinUrl?: string;

  // Admin & Event Host specific
  canApproveCertificates?: boolean;
  assignedEvent?: string;
  eventType?: string;
  eventRounds?: string;
  eventDates?: string;
  eventPrizes?: string;
  eventBannerUrl?: string;
  eventDescription?: string;
  eventApproved?: boolean;

  // Custom Event Certificate Template Designer
  certOrientation?: 'landscape' | 'portrait';
  certBgStyle?: 'classic' | 'gold' | 'dark' | 'white';
  certFontStyle?: 'royal' | 'modern' | 'classic';
  certAccentColor?: string;
  certCustomTitle?: string;
  certHostSignatory?: string;
  certCustomLogoUrl?: string;
  certLogoPosition?: 'left' | 'center' | 'right';
  certCustomRibbonText?: string;
  certCustomBodyText?: string;
  certSignatures?: string; // JSON array of { name, title, imageUrl, position }

  // Submission details (Phase 1 evaluation)
  submissionFileUrl?: string;
  hasSubmissionFile?: boolean;
  submissionFileName?: string;
  submissionFileSize?: string;
  submissionFileType?: string;
  submissionGithubUrl?: string;
  submissionNotes?: string;
  submittedAt?: string;

  // Submissions review, rounds & leaderboard
  submissionRound?: string;
  submissionStatus?: 'PENDING_REVIEW' | 'ROUND_1_APPROVED' | 'ROUND_2_APPROVED' | 'FINALIST' | 'NEEDS_REVISION' | 'REJECTED';
  submissionFeedback?: string;
  scoreInnovation?: number;
  scoreTechnical?: number;
  scorePresentation?: number;
  scoreImpact?: number;
  leaderboardScore?: number;
  leaderboardRank?: number;
  isFinalist?: boolean;
  isLeaderboardPublished?: boolean;

  // Certificate details
  certificateStatus: CertificateStatus;
  certificateId?: string;
  participationCertificateId?: string;
  certificateApprovedAt?: string;
  certificateApprovedBy?: string;
  rejectionReason?: string;
  awardLevel?: AwardLevel;
  awardOrientation?: 'landscape' | 'portrait';
  runnerTheme?: 'white' | 'black';

  // Event Entry Ticket details
  ticketId?: string;
  ticketStatus?: TicketStatus;
  ticketIssuedAt?: string;
  ticketIssuedBy?: string;
  ticketPassType?: string;
  ticketVenue?: string;
  ticketEventDate?: string;
  ticketGate?: string;
  ticketTheme?: TicketTheme;
  ticketConfig?: string;
  ticketAttendanceMode?: TicketAttendanceMode;
  ticketRemarks?: string;

  // Password reset
  resetPasswordToken?: string;
  resetPasswordExpires?: string;
}

export interface EventEnrollment {
  id: string;
  userId: string;
  eventName: string;
  eventType: string;
  teamName?: string;
  topicTitle?: string;
  topicDomain?: string;
  contact?: string;

  // Entry Ticket
  ticketId?: string;
  ticketStatus: TicketStatus;
  ticketIssuedAt?: string;
  ticketIssuedBy?: string;
  ticketPassType?: string;
  ticketVenue?: string;
  ticketEventDate?: string;
  ticketGate?: string;
  ticketTheme?: TicketTheme;
  ticketConfig?: string;
  ticketAttendanceMode?: TicketAttendanceMode;
  ticketRemarks?: string;

  // Submission & Evaluation
  submissionFileUrl?: string;
  hasSubmissionFile?: boolean;
  submissionFileName?: string;
  submissionFileSize?: string;
  submissionFileType?: string;
  submissionGithubUrl?: string;
  submissionNotes?: string;
  submissionRound?: string;
  submissionStatus?: 'PENDING_REVIEW' | 'ROUND_1_APPROVED' | 'ROUND_2_APPROVED' | 'FINALIST' | 'NEEDS_REVISION' | 'REJECTED';
  submissionFeedback?: string;
  submittedAt?: string;
  scoreInnovation?: number;
  scoreTechnical?: number;
  scorePresentation?: number;
  scoreImpact?: number;
  leaderboardScore?: number;
  leaderboardRank?: number;
  isFinalist?: boolean;

  // Certificate
  certificateStatus: CertificateStatus;
  certificateId?: string;
  participationCertificateId?: string;
  certificateApprovedAt?: string;
  certificateApprovedBy?: string;
  rejectionReason?: string;
  awardLevel?: AwardLevel;
  awardOrientation?: 'landscape' | 'portrait';
  runnerTheme?: 'white' | 'black';

  createdAt: string;
  updatedAt?: string;
}

export interface PublicParticipantInfo {
  id: string;
  name: string;
  email: string;
  contact: string;
  role: UserRole;
  category: UserCategory;
  createdAt: string;

  teamName?: string;
  college?: string;
  location?: string;
  state?: string;
  country?: string;
  pincode?: string;
  topicTitle?: string;
  topicDomain?: string;
  presentedOn: string;

  organization?: string;
  designation?: string;
  specialization?: string;
  technicalResponsibility?: string;
  committeeRole?: string;
  linkedinUrl?: string;

  canApproveCertificates?: boolean;
  assignedEvent?: string;
  eventType?: string;
  eventRounds?: string;
  eventDates?: string;
  eventPrizes?: string;
  eventBannerUrl?: string;
  eventDescription?: string;
  eventApproved?: boolean;

  // Custom Event Certificate Template Designer
  certOrientation?: 'landscape' | 'portrait';
  certBgStyle?: 'classic' | 'gold' | 'dark' | 'white';
  certFontStyle?: 'royal' | 'modern' | 'classic';
  certAccentColor?: string;
  certCustomTitle?: string;
  certHostSignatory?: string;
  certCustomLogoUrl?: string;
  certLogoPosition?: 'left' | 'center' | 'right';
  certCustomRibbonText?: string;
  certCustomBodyText?: string;
  certSignatures?: string; // JSON array of { name, title, imageUrl, position }

  submissionFileUrl?: string;
  hasSubmissionFile?: boolean;
  submissionFileName?: string;
  submissionFileSize?: string;
  submissionFileType?: string;
  submissionGithubUrl?: string;
  submissionNotes?: string;
  submittedAt?: string;

  // Submissions review, rounds & leaderboard
  submissionRound?: string;
  submissionStatus?: 'PENDING_REVIEW' | 'ROUND_1_APPROVED' | 'ROUND_2_APPROVED' | 'FINALIST' | 'NEEDS_REVISION' | 'REJECTED';
  submissionFeedback?: string;
  scoreInnovation?: number;
  scoreTechnical?: number;
  scorePresentation?: number;
  scoreImpact?: number;
  leaderboardScore?: number;
  leaderboardRank?: number;
  isFinalist?: boolean;
  isLeaderboardPublished?: boolean;

  certificateStatus: CertificateStatus;
  certificateId?: string;
  participationCertificateId?: string;
  certificateApprovedAt?: string;
  rejectionReason?: string;
  awardLevel?: AwardLevel;
  awardOrientation?: 'landscape' | 'portrait';
  runnerTheme?: 'white' | 'black';

  // Event Entry Ticket details
  ticketId?: string;
  ticketStatus?: TicketStatus;
  ticketIssuedAt?: string;
  ticketIssuedBy?: string;
  ticketPassType?: string;
  ticketVenue?: string;
  ticketEventDate?: string;
  ticketGate?: string;
  ticketTheme?: TicketTheme;
  ticketConfig?: string;
  ticketAttendanceMode?: TicketAttendanceMode;
  ticketRemarks?: string;

  // Multi-event enrollment projection / registry
  enrollmentId?: string;
  enrollments?: EventEnrollment[];
}

export interface EventSocialLinks {
  linkedinUrl?: string;
  instagramUrl?: string;
}

export type SocialLinkPlatform =
  | 'linkedin'
  | 'instagram'
  | 'youtube'
  | 'x'
  | 'facebook'
  | 'github'
  | 'discord'
  | 'whatsapp'
  | 'website'
  | 'learn'
  | 'custom';

export interface SocialShareLinkItem {
  id: string;
  platform: SocialLinkPlatform;
  name: string;
  handle: string;
  url: string;
  badge?: string;
  enabled?: boolean;
}

export interface SocialShareConfig {
  badgeLabel?: string;
  heading?: string;
  subtitle?: string;
  links?: SocialShareLinkItem[];
  captionTemplate?: string;
}

export interface HomeShowcaseItem {
  eventKey: string;
  eventName: string;
  visibleOnHome: boolean;
  sortOrder: number;
  certificatesEnabled?: boolean;
  socialLinkedinUrl?: string;
  socialInstagramUrl?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export type CertificateTextStyleKey =
  | 'title'
  | 'presentedTo'
  | 'ribbon'
  | 'name'
  | 'organization'
  | 'body'
  | 'footer';

export interface CertificateTextBlockStyle {
  fontStyle?: 'inherit' | 'modern' | 'royal' | 'classic';
  fontSize?: number;
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  italic?: boolean;
  uppercase?: boolean;
  lineHeightMult?: number;
  yOffset?: number;
  gapBelow?: number;
}

export type CertificateTextStylesMap = Partial<Record<CertificateTextStyleKey, CertificateTextBlockStyle>>;

export type CertificateSectionKey =
  | 'headerLogos'
  | 'title'
  | 'presentedTo'
  | 'name'
  | 'ribbon'
  | 'organization'
  | 'body'
  | 'team'
  | 'topic'
  | 'issueDate'
  | 'signatures'
  | 'stamp'
  | 'bottomLogos'
  | 'footer'
  | 'verificationMeta'
  | 'qrCode';

export type CertificateSectionsMap = Partial<Record<CertificateSectionKey, boolean>>;

export interface CertificateLogoStripConfig {
  enabled?: boolean;
  fillColor?: string;
  borderColor?: string;
  borderWidth?: number;
  span?: 'inside' | 'full' | 'band';
  height?: number;
  yOffset?: number;
  cornerRadius?: number;
  labelColor?: string;
  logoGap?: number;
  brightenDarkLogos?: boolean;
}

export type CertificateOverlayFieldKey =
  | 'participantName'
  | 'teamName'
  | 'organization'
  | 'awardTitle'
  | 'optionLabel'
  | 'categoryLabel'
  | 'topicTitle'
  | 'eventName'
  | 'issueDate'
  | 'certificateId'
  | 'verifyUrl'
  | 'qrCode';

export interface CertificateOverlayFieldConfig {
  enabled: boolean;
  optionalHideWhenEmpty?: boolean;
  xPct: number;
  yPct: number;
  maxWidthPct?: number;
  fontSize?: number;
  fontStyle?: 'modern' | 'royal' | 'classic';
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  italic?: boolean;
  uppercase?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right';
  prefix?: string;
  maskBehind?: boolean;
  maskColor?: string;
  qrSize?: number;
}

export type CertificateOverlayFieldsMap = Partial<
  Record<CertificateOverlayFieldKey, CertificateOverlayFieldConfig>
>;

export type CertificateTargetSlotKey =
  | '__MASTER__'
  | 'WINNER_ANY'
  | 'WINNER_1ST'
  | 'WINNER_2ND'
  | 'WINNER_3RD'
  | 'RUNNER_4TH'
  | 'RUNNER_5TH'
  | 'PARTICIPATION'
  | 'MENTOR_JURY'
  | 'EVENT_COORDINATOR'
  | 'TECHNICAL_COORDINATOR';

export interface CustomUploadedTemplateSlot {
  enabled?: boolean;
  bgImageUrl?: string;
  fileName?: string;
  aspectRatio?: number;
  orientation?: 'landscape' | 'portrait';
  overlayFields?: CertificateOverlayFieldsMap;
}

export const DEFAULT_CUSTOM_OVERLAY_FIELDS: Record<
  CertificateOverlayFieldKey,
  CertificateOverlayFieldConfig
> = {
  participantName: {
    enabled: true,
    optionalHideWhenEmpty: false,
    xPct: 50,
    yPct: 39.4,
    maxWidthPct: 76,
    fontSize: 118,
    fontStyle: 'royal',
    fontWeight: 'bold',
    color: '#2B161B',
    align: 'center',
  },
  teamName: {
    enabled: true,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 49.4,
    maxWidthPct: 68,
    fontSize: 44,
    fontStyle: 'modern',
    fontWeight: 'bold',
    color: '#3B282C',
    align: 'center',
    prefix: 'Team: ',
    maskBehind: true,
  },
  organization: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 50.8,
    maxWidthPct: 74,
    fontSize: 40,
    fontStyle: 'modern',
    fontWeight: 'semibold',
    color: '#475569',
    align: 'center',
    maskBehind: true,
  },
  awardTitle: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 31.5,
    maxWidthPct: 70,
    fontSize: 46,
    fontStyle: 'modern',
    fontWeight: 'bold',
    uppercase: true,
    color: '#854D0E',
    align: 'center',
  },
  optionLabel: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 60.5,
    maxWidthPct: 76,
    fontSize: 44,
    fontStyle: 'royal',
    fontWeight: 'bold',
    color: '#1E293B',
    align: 'center',
  },
  categoryLabel: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 57,
    maxWidthPct: 65,
    fontSize: 38,
    fontStyle: 'modern',
    fontWeight: 'bold',
    uppercase: true,
    color: '#0F172A',
    align: 'center',
  },
  topicTitle: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 64.5,
    maxWidthPct: 76,
    fontSize: 36,
    fontStyle: 'modern',
    fontWeight: 'medium',
    color: '#334155',
    align: 'center',
    prefix: 'Project: ',
  },
  eventName: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 68,
    maxWidthPct: 78,
    fontSize: 40,
    fontStyle: 'modern',
    fontWeight: 'bold',
    color: '#0F172A',
    align: 'center',
  },
  issueDate: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 50,
    yPct: 72,
    maxWidthPct: 55,
    fontSize: 32,
    fontStyle: 'modern',
    fontWeight: 'semibold',
    color: '#475569',
    align: 'center',
    prefix: 'Issued on ',
  },
  certificateId: {
    enabled: true,
    optionalHideWhenEmpty: true,
    xPct: 7,
    yPct: 95.8,
    maxWidthPct: 40,
    fontSize: 24,
    fontStyle: 'modern',
    fontWeight: 'semibold',
    color: '#94A3B8',
    align: 'left',
    prefix: 'ID: ',
  },
  verifyUrl: {
    enabled: false,
    optionalHideWhenEmpty: true,
    xPct: 7,
    yPct: 97.6,
    maxWidthPct: 55,
    fontSize: 22,
    fontStyle: 'modern',
    fontWeight: 'normal',
    color: '#94A3B8',
    align: 'left',
    prefix: 'Verify: ',
  },
  qrCode: {
    enabled: false,
    optionalHideWhenEmpty: false,
    xPct: 91,
    yPct: 82,
    qrSize: 155,
  },
};

export interface CertificateBorderConfig {
  outerWidth?: number;
  outerColor?: string;
  innerWidth?: number;
  innerColor?: string;
  showInnerBorder?: boolean;
}

export const CERTIFICATE_OPTION_TYPES = [
  'Hackathon',
  'Summit',
  'Workshop',
  'Conference',
  'Tech Talks',
  'Bootcamp',
  'Competition',
  'Symposium',
  'General',
] as const;

export interface CertificateOptionItem {
  id: string;
  optionType: string;
  label: string;
  description?: string;
  enabled: boolean;
  inheritLogosFromBase?: boolean;
  template?: Record<string, any>;
}

export interface CertificateRequestRecord {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  userCategory?: UserCategory;
  eventName: string;
  optionId: string;
  optionType: string;
  optionLabel: string;
  status: CertificateStatus;
  certificateId?: string;
  awardLevel?: AwardLevel;
  teamName?: string;
  topicTitle?: string;
  college?: string;
  organization?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CertificateVerificationData {
  recordType?: 'CERTIFICATE' | 'TICKET';
  certificateId: string;
  participantName: string;
  category: UserCategory;
  awardLevel?: AwardLevel;
  optionType?: string;
  optionLabel?: string;
  teamName?: string;
  topicTitle?: string;
  topicDomain?: string;
  presentedOn: string;
  eventType?: string;
  college?: string;
  organization?: string;
  designation?: string;
  specialization?: string;
  technicalResponsibility?: string;
  committeeRole?: string;
  ticketPassType?: string;
  ticketVenue?: string;
  ticketEventDate?: string;
  ticketGate?: string;
  ticketStatus?: TicketStatus;
  ticketAttendanceMode?: TicketAttendanceMode;
  issueDate: string;
  status: 'VALID' | 'REVOKED' | 'NOT_FOUND';
  directorName: string;
  organizationName: string;
  verificationHash: string;
}
