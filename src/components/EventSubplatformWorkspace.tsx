'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Palette,
  Users,
  UserPlus,
  CheckCircle2,
  Award,
  Sparkles,
  Check,
  X,
  Eye,
  FileText,
  Trophy,
  RefreshCw,
  Medal,
  Sliders,
  ExternalLink,
  Download,
  Upload,
  Calendar,
  Gift,
  Search,
  Settings,
  ChevronRight,
  Send,
  AlertCircle,
  FileSpreadsheet,
  Plus,
  Trash2,
  Image as ImageIcon,
  RotateCcw,
  SlidersHorizontal,
  Move,
  Layers,
  Ticket,
  MapPin,
  QrCode,
  UserCheck,
  Ban,
  Copy,
  Clock,
  Linkedin,
  Instagram,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  PublicParticipantInfo,
  UserCategory,
  AwardLevel,
  TicketTheme,
  EVENT_TYPES,
  TicketConfigData,
  TicketFieldKey,
  CertificateTextStyleKey,
  CertificateTextBlockStyle,
  CertificateTextStylesMap,
  CertificateSectionKey,
  CertificateSectionsMap,
  CertificateLogoStripConfig,
  CertificateBorderConfig,
  CertificateOverlayFieldKey,
  CertificateOverlayFieldConfig,
  CertificateTargetSlotKey,
  CustomUploadedTemplateSlot,
  DEFAULT_CUSTOM_OVERLAY_FIELDS,
  CertificateOptionItem,
  CertificateRequestRecord,
  CERTIFICATE_OPTION_TYPES,
  SocialShareConfig,
} from '@/lib/types';
import {
  buildSmartDefaultCaptionTemplate,
  normalizeSocialShareConfig,
  resolveInitialSocialShareLinks,
} from '@/lib/socialShareUtils';
import { SocialShareStudioEditor } from '@/components/SocialShareEditor';
import {
  CERT_ROLE_TARGET_SLOTS,
  normalizeCertificateOptions,
  resolveOptionCertTemplate,
  resolveRecipientCertTemplate,
} from '@/lib/certTemplate';
import { convertCustomTemplateFileToDataUrl } from '@/lib/pdfToImage';

const OVERLAY_FIELD_META: Array<{
  key: CertificateOverlayFieldKey;
  label: string;
  shortLabel: string;
  sampleNote: string;
}> = [
  { key: 'participantName', label: 'Recipient Name', shortLabel: 'Name', sampleNote: 'Fetched automatically from approved user' },
  { key: 'teamName', label: 'Team Name (Optional)', shortLabel: 'Team Name (Opt.)', sampleNote: 'Fetched if participant has a team' },
  { key: 'organization', label: 'Organization / College', shortLabel: 'Org / Univ', sampleNote: 'Participant college or company' },
  { key: 'awardTitle', label: 'Award / Winner Position', shortLabel: 'Award / Rank', sampleNote: '1st, 2nd, 3rd, Runner, or Role title' },
  { key: 'optionLabel', label: 'Participation Type / Track', shortLabel: 'Track / Option', sampleNote: 'Hackathon, Workshop, Summit label' },
  { key: 'categoryLabel', label: 'Category / Role Badge', shortLabel: 'Role Category', sampleNote: 'Jury, Event Coordinator, Participant' },
  { key: 'topicTitle', label: 'Project / Topic Title', shortLabel: 'Project / Topic', sampleNote: 'Submitted topic if present' },
  { key: 'eventName', label: 'Event Name & Dates', shortLabel: 'Event & Dates', sampleNote: 'Event title + schedule dates' },
  { key: 'issueDate', label: 'Issued Date', shortLabel: 'Issued Date', sampleNote: 'Approval / event date' },
  { key: 'certificateId', label: 'Certificate ID', shortLabel: 'Cert ID', sampleNote: 'Unique cryptographic ID (AVX-...)' },
  { key: 'verifyUrl', label: 'Verification URL', shortLabel: 'Verify Link', sampleNote: 'Public verification link' },
  { key: 'qrCode', label: 'Verification QR Code', shortLabel: 'QR Code', sampleNote: 'Scannable QR verification square' },
];

const CERTIFICATE_SECTION_DEFS: Array<{
  key: CertificateSectionKey;
  label: string;
  group: 'Header' | 'Recipient' | 'Body' | 'Validation' | 'Footer';
  description: string;
}> = [
  { key: 'headerLogos', label: 'Header Logos Band', group: 'Header', description: 'Top primary, secondary & extra logos' },
  { key: 'title', label: 'Certificate Main Title', group: 'Header', description: 'e.g. CERTIFICATE OF PARTICIPATION' },
  { key: 'presentedTo', label: '"Presented To" Intro Line', group: 'Recipient', description: 'Introductory line above recipient name' },
  { key: 'name', label: 'Recipient Name', group: 'Recipient', description: 'Bold participant or winner full name' },
  { key: 'ribbon', label: 'Ribbon / Highlight Pill', group: 'Recipient', description: 'Award or track pill badge below name' },
  { key: 'organization', label: 'Org / University Line', group: 'Recipient', description: 'Organization, university or college name' },
  { key: 'body', label: 'Body Paragraph', group: 'Body', description: 'Multi-line participation or citation text' },
  { key: 'team', label: 'Team Name Line', group: 'Body', description: 'Participant team name below body' },
  { key: 'topic', label: 'Project / Topic Line', group: 'Body', description: 'Project title line when provided' },
  { key: 'issueDate', label: 'Issued Date Line', group: 'Body', description: '"Issued on ..." date below body paragraph' },
  { key: 'signatures', label: 'Authorized Signatures', group: 'Validation', description: 'Signatory signatures, names & titles' },
  { key: 'stamp', label: 'Official Seal / Stamp', group: 'Validation', description: 'Optional uploaded institutional seal' },
  { key: 'bottomLogos', label: 'Bottom Divider & Partner Logos', group: 'Footer', description: 'Divider line, label & collaborator logos' },
  { key: 'footer', label: 'Footer / Accreditation Note', group: 'Footer', description: 'Bottom accreditation or affiliation note' },
  { key: 'verificationMeta', label: 'Certificate ID & Verify URL', group: 'Footer', description: 'Bottom-left Certificate ID & verify link' },
  { key: 'qrCode', label: 'Verification QR Code', group: 'Footer', description: 'Bottom-right scannable QR code badge' },
];
import CertificateCanvas, {
  CertificateLogoItem,
  CertificateLogoPlacement,
  CertificateTemplateConfig,
  CertificateSignatureItem,
} from '@/components/CertificateCanvas';
import EventTicketCanvas, { DEFAULT_TICKET_FIELDS } from '@/components/EventTicketCanvas';
import BulkTicketGeneratorPanel from '@/components/BulkTicketGeneratorPanel';
import { isSuperAdminUser } from '@/lib/eventStatus';

interface EventSubplatformWorkspaceProps {
  hostUser: PublicParticipantInfo;
  onTemplateSaved?: (updatedUser: PublicParticipantInfo) => void;
}

export default function EventSubplatformWorkspace({
  hostUser,
  onTemplateSaved,
}: EventSubplatformWorkspaceProps) {
  // Navigation Tabs: LEADERBOARD | SUBMISSIONS | ONBOARD | TICKETS | CERTIFICATES | EVENT_INFO
  const [activeTab, setActiveTab] = useState<
    'LEADERBOARD' | 'SUBMISSIONS' | 'ONBOARD' | 'TICKETS' | 'CERTIFICATES' | 'EVENT_INFO'
  >('LEADERBOARD');

  const isSuperAdmin = isSuperAdminUser(hostUser);
  const isEvaluator =
    !isSuperAdmin &&
    (hostUser.category === 'MENTOR_JURY' || hostUser.category === 'TECHNICAL_COORDINATOR');

  const [superAdminEventScope, setSuperAdminEventScope] = useState<string>('__ALL__');
  const [availableEvents, setAvailableEvents] = useState<string[]>([]);
  const [eventUsers, setEventUsers] = useState<PublicParticipantInfo[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Event Configuration State
  const [eventTitle, setEventTitle] = useState(
    hostUser.assignedEvent || hostUser.presentedOn || "AVEERANEX INNOVATE - NOV'26"
  );
  const [eventType, setEventType] = useState(
    hostUser.eventType || 'Hackathon'
  );
  const [eventRounds, setEventRounds] = useState(
    hostUser.eventRounds || '3 Rounds (Round 1: Abstract & PPT, Round 2: Prototype, Round 3: Grand Finale)'
  );
  const [eventDates, setEventDates] = useState(hostUser.eventDates || '15 Dec 2026 - 17 Dec 2026');
  const [eventPrizes, setEventPrizes] = useState(
    hostUser.eventPrizes || '1st: ₹50,000 | 2nd: ₹25,000 | 3rd: ₹10,000'
  );
  const [eventBannerUrl, setEventBannerUrl] = useState(hostUser.eventBannerUrl || '');
  const [eventDescription, setEventDescription] = useState(hostUser.eventDescription || '');
  const [isLeaderboardPublished, setIsLeaderboardPublished] = useState(
    Boolean(hostUser.isLeaderboardPublished)
  );
  const [certificatesEnabled, setCertificatesEnabled] = useState(false);
  const [submissionDriveFolderUrl, setSubmissionDriveFolderUrl] = useState(() => {
    try {
      return hostUser.ticketConfig ? JSON.parse(hostUser.ticketConfig)?.submissionDriveFolderUrl || '' : '';
    } catch {
      return '';
    }
  });
  const [submissionDriveWebhookUrl, setSubmissionDriveWebhookUrl] = useState(() => {
    try {
      return hostUser.ticketConfig ? JSON.parse(hostUser.ticketConfig)?.submissionDriveWebhookUrl || '' : '';
    } catch {
      return '';
    }
  });
  const [showDriveScriptHelper, setShowDriveScriptHelper] = useState(false);
  const [togglingCerts, setTogglingCerts] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);

  // Extended Template Studio State (Clean Draft Default)
  let savedConfig: any = {};
  if (hostUser.certSignatures) {
    try {
      const parsed = JSON.parse(hostUser.certSignatures);
      if (Array.isArray(parsed)) {
        savedConfig = { signatures: parsed };
      } else if (typeof parsed === 'object' && parsed !== null) {
        savedConfig = parsed;
      }
    } catch {}
  }

  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>(
    hostUser.certOrientation || savedConfig.orientation || 'landscape'
  );
  const [bgStyle, setBgStyle] = useState<'classic' | 'gold' | 'silver' | 'bronze' | 'dark' | 'white' | 'custom'>(
    (hostUser.certBgStyle as any) || savedConfig.bgStyle || 'classic'
  );
  const [customBgColor, setCustomBgColor] = useState<string>(
    savedConfig.customBgColor || '#FFFFFF'
  );
  const [fontStyle, setFontStyle] = useState<'royal' | 'modern' | 'classic'>(
    hostUser.certFontStyle || savedConfig.fontStyle || 'modern'
  );
  const [accentColor, setAccentColor] = useState(
    hostUser.certAccentColor || savedConfig.accentColor || '#067F92'
  );
  const [titleColor, setTitleColor] = useState<string>(
    savedConfig.titleColor || ''
  );
  const [bodyTextColor, setBodyTextColor] = useState<string>(
    savedConfig.bodyTextColor || ''
  );
  const [customTitle, setCustomTitle] = useState(
    hostUser.certCustomTitle || savedConfig.customTitle || 'CERTIFICATE OF ACHIEVEMENT'
  );
  const [presentedToLabel, setPresentedToLabel] = useState<string>(
    savedConfig.presentedToLabel ?? 'This certificate is presented to'
  );
  const [showTeamLine, setShowTeamLine] = useState<boolean>(
    savedConfig.showTeamLine ?? true
  );
  const [hostSignatory, setHostSignatory] = useState(
    hostUser.certHostSignatory || savedConfig.hostSignatory || ''
  );
  const [customRibbonText, setCustomRibbonText] = useState(
    hostUser.certCustomRibbonText || savedConfig.customRibbonText || ''
  );
  const [customBodyText, setCustomBodyText] = useState(
    hostUser.certCustomBodyText || savedConfig.customBodyText || ''
  );
  const [customFooterText, setCustomFooterText] = useState(
    savedConfig.customFooterText || ''
  );
  const [textOffsetY, setTextOffsetY] = useState<number>(
    savedConfig.textOffsetY || 0
  );
  const [textStyles, setTextStyles] = useState<CertificateTextStylesMap>(
    () => (savedConfig.textStyles && typeof savedConfig.textStyles === 'object' ? savedConfig.textStyles : {})
  );
  const [sections, setSections] = useState<CertificateSectionsMap>(
    () => (savedConfig.sections && typeof savedConfig.sections === 'object' ? savedConfig.sections : {})
  );
  const [topLogoStrip, setTopLogoStrip] = useState<CertificateLogoStripConfig>(
    () => (savedConfig.topLogoStrip && typeof savedConfig.topLogoStrip === 'object' ? savedConfig.topLogoStrip : {})
  );
  const [bottomLogoStrip, setBottomLogoStrip] = useState<CertificateLogoStripConfig>(
    () => (savedConfig.bottomLogoStrip && typeof savedConfig.bottomLogoStrip === 'object' ? savedConfig.bottomLogoStrip : {})
  );
  const [borderConfig, setBorderConfig] = useState<CertificateBorderConfig>(
    () => (savedConfig.borderConfig && typeof savedConfig.borderConfig === 'object' ? savedConfig.borderConfig : {})
  );
  const [customUploadedTemplate, setCustomUploadedTemplate] = useState<CustomUploadedTemplateSlot>(
    () =>
      savedConfig.customUploadedTemplate && typeof savedConfig.customUploadedTemplate === 'object'
        ? savedConfig.customUploadedTemplate
        : {}
  );
  const [roleTemplates, setRoleTemplates] = useState<
    Partial<Record<Exclude<CertificateTargetSlotKey, '__MASTER__'>, CustomUploadedTemplateSlot>>
  >(() =>
    savedConfig.roleTemplates && typeof savedConfig.roleTemplates === 'object'
      ? savedConfig.roleTemplates
      : {}
  );
  const [activeRoleSlot, setActiveRoleSlot] = useState<CertificateTargetSlotKey>('__MASTER__');
  const [activeOverlayField, setActiveOverlayField] =
    useState<CertificateOverlayFieldKey>('participantName');
  const [uploadingCustomTemplate, setUploadingCustomTemplate] = useState(false);
  const [reqAwardChoice, setReqAwardChoice] = useState<Record<string, AwardLevel>>({});
  const [activeTextBlock, setActiveTextBlock] = useState<CertificateTextStyleKey>('title');
  const [signatureYOffset, setSignatureYOffset] = useState<number>(
    savedConfig.signatureYOffset || 0
  );
  const [bottomLogosYOffset, setBottomLogosYOffset] = useState<number>(
    savedConfig.bottomLogosYOffset || 0
  );
  const [certificateOptions, setCertificateOptions] = useState<CertificateOptionItem[]>(
    () => normalizeCertificateOptions(savedConfig.certificateOptions)
  );
  const [activeOptionId, setActiveOptionId] = useState<string>('__MASTER__');
  const [eventCertRequests, setEventCertRequests] = useState<CertificateRequestRecord[]>([]);
  const [newOptionCustomLabel, setNewOptionCustomLabel] = useState<string>('');
  const [newOptionCustomType, setNewOptionCustomType] = useState<string>('Workshop');

  // Primary Logo State (Clean Draft: Empty by default)
  const [customLogoUrl, setCustomLogoUrl] = useState<string>(
    hostUser.certCustomLogoUrl || savedConfig.customLogoUrl || ''
  );
  const [logoPosition, setLogoPosition] = useState<CertificateLogoPlacement>(
    (hostUser.certLogoPosition as CertificateLogoPlacement) || savedConfig.logoPosition || 'top-center'
  );
  const [logoXOffset, setLogoXOffset] = useState<number>(
    savedConfig.logoXOffset || 0
  );
  const [logoYOffset, setLogoYOffset] = useState<number>(
    savedConfig.logoYOffset || 0
  );
  const [logoScale, setLogoScale] = useState<number>(
    savedConfig.logoScale || 1.0
  );

  // Secondary Logo State (Sponsors / Partners)
  const [secondaryLogoUrl, setSecondaryLogoUrl] = useState<string>(
    savedConfig.secondaryLogoUrl || ''
  );
  const [secondaryLogoPosition, setSecondaryLogoPosition] = useState<CertificateLogoPlacement>(
    savedConfig.secondaryLogoPosition || 'top-right'
  );
  const [secondaryLogoXOffset, setSecondaryLogoXOffset] = useState<number>(
    savedConfig.secondaryLogoXOffset || 0
  );
  const [secondaryLogoYOffset, setSecondaryLogoYOffset] = useState<number>(
    savedConfig.secondaryLogoYOffset || 0
  );
  const [secondaryLogoScale, setSecondaryLogoScale] = useState<number>(
    savedConfig.secondaryLogoScale || 1.0
  );

  // Additional Header & Bottom Partner Logos State
  const MAX_EXTRA_LOGOS = 6;
  const MAX_BOTTOM_LOGOS = 8;
  const [extraLogos, setExtraLogos] = useState<CertificateLogoItem[]>(() =>
    Array.isArray(savedConfig.extraLogos) ? savedConfig.extraLogos : []
  );
  const [bottomLogos, setBottomLogos] = useState<CertificateLogoItem[]>(() =>
    Array.isArray(savedConfig.bottomLogos) ? savedConfig.bottomLogos : []
  );
  const [bottomLogosLabel, setBottomLogosLabel] = useState<string>(
    savedConfig.bottomLogosLabel ?? 'COLLABORATORS & PARTNERS'
  );
  const [showBottomLogoDivider, setShowBottomLogoDivider] = useState<boolean>(
    Boolean(savedConfig.showBottomLogoDivider)
  );
  const [customStampUrl, setCustomStampUrl] = useState<string>(
    savedConfig.customStampUrl || ''
  );
  const [stampPosition, setStampPosition] = useState<'beside-sig' | 'left' | 'center' | 'right'>(
    savedConfig.stampPosition || 'beside-sig'
  );
  const [stampXOffset, setStampXOffset] = useState<number>(
    savedConfig.stampXOffset || 0
  );
  const [stampYOffset, setStampYOffset] = useState<number>(
    savedConfig.stampYOffset || 0
  );
  const [stampScale, setStampScale] = useState<number>(
    savedConfig.stampScale || 1.0
  );

  // Clean Draft Signatures: Default to empty array! No pre-set director names!
  const [signatures, setSignatures] = useState<CertificateSignatureItem[]>(() => {
    if (savedConfig.signatures && Array.isArray(savedConfig.signatures)) {
      return savedConfig.signatures;
    }
    return []; // Clean empty draft by default!
  });
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [socialShareConfig, setSocialShareConfig] = useState<SocialShareConfig>(
    () => normalizeSocialShareConfig(savedConfig.socialShareConfig) || {}
  );
  const [studioSubTab, setStudioSubTab] = useState<'THEME' | 'LOGOS' | 'SIGNATURES' | 'TEXTS' | 'CUSTOM_PDF' | 'SECTIONS' | 'SOCIALS'>('THEME');
  const [previewAward, setPreviewAward] = useState<AwardLevel>('PARTICIPATION');
  const [previewRecipientId, setPreviewRecipientId] = useState<string>('__AUTO__');
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Scoring & Evaluation Modal State
  const [scoringUser, setScoringUser] = useState<PublicParticipantInfo | null>(null);
  const [scoreInnovation, setScoreInnovation] = useState<number>(20);
  const [scoreTechnical, setScoreTechnical] = useState<number>(20);
  const [scorePresentation, setScorePresentation] = useState<number>(20);
  const [scoreImpact, setScoreImpact] = useState<number>(20);
  const [customRank, setCustomRank] = useState<string>('');
  const [isFinalistCheck, setIsFinalistCheck] = useState<boolean>(false);
  const [savingScore, setSavingScore] = useState(false);

  // Review & Remarks Modal
  const [reviewUser, setReviewUser] = useState<PublicParticipantInfo | null>(null);
  const [reviewRound, setReviewRound] = useState('Round 2: Prototype & Code');
  const [reviewStatus, setReviewStatus] = useState<string>('ROUND_1_APPROVED');
  const [reviewFeedback, setReviewFeedback] = useState('Excellent PPT presentation. Approved for Round 2!');
  const [savingReview, setSavingReview] = useState(false);

  // Onboard State (Single & Bulk)
  const [onboardMode, setOnboardMode] = useState<'SINGLE' | 'BULK'>('SINGLE');
  const [onboardName, setOnboardName] = useState('');
  const [onboardEmail, setOnboardEmail] = useState('');
  const [onboardContact, setOnboardContact] = useState('');
  const [onboardRole, setOnboardRole] = useState<UserCategory>('PARTICIPANT');
  const [onboardTeamName, setOnboardTeamName] = useState('');
  const [onboardTopic, setOnboardTopic] = useState('');
  const [onboardOrg, setOnboardOrg] = useState(hostUser.organization || hostUser.college || '');
  const [onboardSpec, setOnboardSpec] = useState('');
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [onboarding, setOnboarding] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [roundFilter, setRoundFilter] = useState('ALL');
  const [leaderboardFilter, setLeaderboardFilter] = useState<'ALL' | 'CERT_REQUESTED' | 'APPROVED'>('ALL');

  // Certificate Approval & Decline Modals
  const [awardingId, setAwardingId] = useState<string | null>(null);
  const [certModalUser, setCertModalUser] = useState<PublicParticipantInfo | null>(null);
  const [certModalAward, setCertModalAward] = useState<AwardLevel>('PARTICIPATION');
  const [certModalIncludeParticipation, setCertModalIncludeParticipation] = useState(true);
  const [certRejectUser, setCertRejectUser] = useState<PublicParticipantInfo | null>(null);
  const [certRejectReason, setCertRejectReason] = useState(
    'Project submission or participation criteria incomplete.'
  );

  // Event Entry Ticket Studio State
  let savedTicketCfg: TicketConfigData = {};
  if (hostUser.ticketConfig) {
    try {
      const parsed = JSON.parse(hostUser.ticketConfig);
      if (parsed && typeof parsed === 'object') savedTicketCfg = parsed;
    } catch {}
  }

  const [ticketVenue, setTicketVenue] = useState(
    hostUser.ticketVenue || 'Main Auditorium / Online Event Space'
  );
  const [ticketEventDate, setTicketEventDate] = useState(
    hostUser.ticketEventDate || hostUser.eventDates || '15 Dec 2026 • 09:00 AM'
  );
  const [ticketPassType, setTicketPassType] = useState(
    hostUser.ticketPassType || 'PARTICIPANT PASS'
  );
  const [ticketGate, setTicketGate] = useState(
    hostUser.ticketGate || 'Gate A • Main Entry'
  );
  const [ticketTheme, setTicketTheme] = useState<TicketTheme>(
    hostUser.ticketTheme || 'riseup'
  );
  const [ticketMode, setTicketMode] = useState<'preset' | 'custom'>(
    savedTicketCfg.mode || 'preset'
  );
  const [customTicketTemplateUrl, setCustomTicketTemplateUrl] = useState<string>(
    savedTicketCfg.customTemplateUrl || ''
  );
  const [ticketOverlayStyle, setTicketOverlayStyle] = useState<'dark-glass' | 'light-glass' | 'transparent'>(
    savedTicketCfg.overlayStyle || 'dark-glass'
  );
  const [ticketOverlayX, setTicketOverlayX] = useState<number>(
    savedTicketCfg.overlayX || 0
  );
  const [ticketOverlayY, setTicketOverlayY] = useState<number>(
    savedTicketCfg.overlayY || 0
  );
  const [ticketOverlayTextColor, setTicketOverlayTextColor] = useState<string>(
    savedTicketCfg.overlayTextColor || '#FFFFFF'
  );
  const [ticketQrPosition, setTicketQrPosition] = useState<'right' | 'bottom-right' | 'bottom-left' | 'hidden'>(
    savedTicketCfg.qrPosition || 'right'
  );
  const [ticketSelectedFields, setTicketSelectedFields] = useState<TicketFieldKey[]>(
    savedTicketCfg.selectedFields && savedTicketCfg.selectedFields.length > 0
      ? savedTicketCfg.selectedFields
      : DEFAULT_TICKET_FIELDS
  );
  const [ticketCustomNote, setTicketCustomNote] = useState<string>(
    savedTicketCfg.customNote || ''
  );
  const [ticketStudioSubTab, setTicketStudioSubTab] = useState<'TEMPLATE' | 'FIELDS' | 'DETAILS'>('TEMPLATE');
  const [copiedRegLink, setCopiedRegLink] = useState(false);

  const [includeHostLogoOnTicket, setIncludeHostLogoOnTicket] = useState<boolean>(
    Boolean(hostUser.certCustomLogoUrl)
  );
  const [selectedTicketUserId, setSelectedTicketUserId] = useState<string | null>(null);
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'REQUESTED' | 'ISSUED' | 'PENDING' | 'CHECKED_IN'>('ALL');
  const [ticketRoleFilter, setTicketRoleFilter] = useState<'ALL' | 'PARTICIPANT' | 'MENTOR_JURY' | 'TECHNICAL_COORDINATOR'>('ALL');
  const [ticketApprovalRemarks, setTicketApprovalRemarks] = useState('');
  const [ticketActionId, setTicketActionId] = useState<string | null>(null);
  const [savingTicketConfig, setSavingTicketConfig] = useState(false);
  const [useCustomGuestTicket, setUseCustomGuestTicket] = useState(false);
  const [guestTicketName, setGuestTicketName] = useState('Aarav Mehta');
  const [guestTicketOrg, setGuestTicketOrg] = useState(
    hostUser.organization || hostUser.college || 'National Institute of Technology'
  );
  const [guestTicketTeam, setGuestTicketTeam] = useState('Team Innovators');
  const [ticketSocialLinkedin, setTicketSocialLinkedin] = useState<string>(
    savedTicketCfg.socialLinkedinUrl || ''
  );
  const [ticketSocialInstagram, setTicketSocialInstagram] = useState<string>(
    savedTicketCfg.socialInstagramUrl || ''
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && !isEvaluator) {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'TICKETS') {
        setActiveTab('TICKETS');
      }
    }
  }, [isEvaluator]);

  const fetchEventData = async (scopeOverride?: string) => {
    setLoadingUsers(true);
    try {
      const activeScope = scopeOverride !== undefined ? scopeOverride : superAdminEventScope;
      const qs = isSuperAdmin && activeScope ? `?event=${encodeURIComponent(activeScope)}` : '';
      const res = await fetch(`/api/event/subplatform${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setEventUsers(data.users || []);
        setEventCertRequests(Array.isArray(data.certificateRequests) ? data.certificateRequests : []);
        if (Array.isArray(data.availableEvents)) {
          setAvailableEvents(data.availableEvents);
        }
        if (data.event) {
          if (data.event.name) setEventTitle(data.event.name);
          if (data.event.eventType) setEventType(data.event.eventType);
          if (data.event.rounds) setEventRounds(data.event.rounds);
          if (data.event.dates) setEventDates(data.event.dates);
          if (data.event.prizes) setEventPrizes(data.event.prizes);
          if (data.event.bannerUrl) setEventBannerUrl(data.event.bannerUrl);
          if (data.event.description) setEventDescription(data.event.description);
          setIsLeaderboardPublished(Boolean(data.event.isLeaderboardPublished));
          setCertificatesEnabled(Boolean(data.event.certificatesEnabled));
          const evLi =
            data.event.socialLinks?.linkedinUrl ||
            data.event.ticketConfig?.socialLinkedinUrl ||
            '';
          const evIg =
            data.event.socialLinks?.instagramUrl ||
            data.event.ticketConfig?.socialInstagramUrl ||
            '';
          setTicketSocialLinkedin(evLi);
          setTicketSocialInstagram(evIg);
          if (data.event.ticketConfig) {
            const tc = data.event.ticketConfig;
            if (tc.venue) setTicketVenue(tc.venue);
            if (tc.eventDate) setTicketEventDate(tc.eventDate);
            if (tc.passType) setTicketPassType(tc.passType);
            if (tc.gate) setTicketGate(tc.gate);
            if (tc.theme) setTicketTheme(tc.theme);
            if (tc.mode) setTicketMode(tc.mode);
            if (tc.customTemplateUrl !== undefined) setCustomTicketTemplateUrl(tc.customTemplateUrl || '');
            if (tc.overlayStyle) setTicketOverlayStyle(tc.overlayStyle);
            if (tc.overlayX !== undefined) setTicketOverlayX(tc.overlayX);
            if (tc.overlayY !== undefined) setTicketOverlayY(tc.overlayY);
            if (tc.overlayTextColor) setTicketOverlayTextColor(tc.overlayTextColor);
            if (tc.qrPosition) setTicketQrPosition(tc.qrPosition);
            if (Array.isArray(tc.selectedFields) && tc.selectedFields.length > 0) {
              setTicketSelectedFields(tc.selectedFields);
            }
            if (tc.customNote !== undefined) setTicketCustomNote(tc.customNote || '');
            if (tc.eventType) setEventType(tc.eventType);
            setSubmissionDriveFolderUrl(tc.submissionDriveFolderUrl || '');
            setSubmissionDriveWebhookUrl(tc.submissionDriveWebhookUrl || '');
          }
          if (scopeOverride !== undefined && data.event.certTemplate) {
            const ct = data.event.certTemplate as CertificateTemplateConfig;
            setOrientation(ct.orientation || 'landscape');
            setBgStyle((ct.bgStyle as any) || 'classic');
            setCustomBgColor(ct.customBgColor || '#FFFFFF');
            setFontStyle(ct.fontStyle || 'modern');
            setAccentColor(ct.accentColor || '#067F92');
            setTitleColor(ct.titleColor || '');
            setBodyTextColor(ct.bodyTextColor || '');
            setCustomTitle(ct.customTitle || 'CERTIFICATE OF ACHIEVEMENT');
            setPresentedToLabel(ct.presentedToLabel ?? 'This certificate is presented to');
            setShowTeamLine(ct.showTeamLine ?? true);
            setHostSignatory(ct.hostSignatory || '');
            setCustomRibbonText(ct.customRibbonText || '');
            setCustomBodyText(ct.customBodyText || '');
            setCustomFooterText(ct.customFooterText || '');
            setTextOffsetY(ct.textOffsetY || 0);
            setCustomLogoUrl(ct.customLogoUrl || '');
            setLogoPosition((ct.logoPosition as any) || 'top-center');
            setLogoXOffset(ct.logoXOffset || 0);
            setLogoYOffset(ct.logoYOffset || 0);
            setLogoScale(ct.logoScale || 1.0);
            setSecondaryLogoUrl(ct.secondaryLogoUrl || '');
            setSecondaryLogoPosition(ct.secondaryLogoPosition || 'top-right');
            setSecondaryLogoXOffset(ct.secondaryLogoXOffset || 0);
            setSecondaryLogoYOffset(ct.secondaryLogoYOffset || 0);
            setSecondaryLogoScale(ct.secondaryLogoScale || 1.0);
            setExtraLogos(Array.isArray(ct.extraLogos) ? ct.extraLogos : []);
            setBottomLogos(Array.isArray(ct.bottomLogos) ? ct.bottomLogos : []);
            setBottomLogosLabel(ct.bottomLogosLabel ?? 'COLLABORATORS & PARTNERS');
            setShowBottomLogoDivider(Boolean(ct.showBottomLogoDivider));
            setCustomStampUrl(ct.customStampUrl || '');
            setStampPosition(ct.stampPosition || 'beside-sig');
            setStampXOffset(ct.stampXOffset || 0);
            setStampYOffset(ct.stampYOffset || 0);
            setStampScale(ct.stampScale || 1.0);
            setTextStyles(ct.textStyles && typeof ct.textStyles === 'object' ? ct.textStyles : {});
            setSections(ct.sections && typeof ct.sections === 'object' ? ct.sections : {});
            setTopLogoStrip(ct.topLogoStrip && typeof ct.topLogoStrip === 'object' ? ct.topLogoStrip : {});
            setBottomLogoStrip(ct.bottomLogoStrip && typeof ct.bottomLogoStrip === 'object' ? ct.bottomLogoStrip : {});
            setBorderConfig(ct.borderConfig && typeof ct.borderConfig === 'object' ? ct.borderConfig : {});
            setCustomUploadedTemplate(
              ct.customUploadedTemplate && typeof ct.customUploadedTemplate === 'object'
                ? ct.customUploadedTemplate
                : {}
            );
            setRoleTemplates(
              ct.roleTemplates && typeof ct.roleTemplates === 'object' ? ct.roleTemplates : {}
            );
            setActiveRoleSlot('__MASTER__');
            setSignatureYOffset(ct.signatureYOffset || 0);
            setBottomLogosYOffset(ct.bottomLogosYOffset || 0);
            setCertificateOptions(normalizeCertificateOptions(ct.certificateOptions));
            setActiveOptionId('__MASTER__');
            setSignatures(Array.isArray(ct.signatures) ? ct.signatures : []);
            setSocialShareConfig(normalizeSocialShareConfig(ct.socialShareConfig) || {});
          }
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchEventData();
  }, [hostUser.id]);

  const handleToggleCertificateVisibility = async () => {
    const targetEventName = (eventTitle || hostUser.assignedEvent || '').trim();
    if (!targetEventName) {
      setStatusMsg('Event name is required before toggling certificate visibility.');
      return;
    }
    const nextEnabled = !certificatesEnabled;
    setTogglingCerts(true);
    try {
      const res = await fetch('/api/event/certificate-visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventName: targetEventName,
          certificatesEnabled: nextEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || 'Failed to update certificate visibility.');
        return;
      }
      setCertificatesEnabled(Boolean(data.certificatesEnabled));
      setStatusMsg(
        data.message ||
          (nextEnabled
            ? 'Participant certificate generation & previews enabled.'
            : 'Participant certificate generation & previews disabled.')
      );
    } catch (err: any) {
      setStatusMsg(err?.message || 'Error toggling certificate visibility.');
    } finally {
      setTogglingCerts(false);
    }
  };

  // Save Event Info
  const handleSaveEventInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEvent(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'UPDATE_EVENT',
          name: eventTitle,
          eventType,
          rounds: eventRounds,
          dates: eventDates,
          prizes: eventPrizes,
          bannerUrl: eventBannerUrl,
          description: eventDescription,
          isLeaderboardPublished,
          submissionDriveFolderUrl,
          submissionDriveWebhookUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update event.');
      setStatusMsg('Event space configuration saved successfully!');
      if (onTemplateSaved && data.user) onTemplateSaved(data.user);
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setSavingEvent(false);
    }
  };

  // Toggle Publish Leaderboard
  const handleToggleLeaderboard = async () => {
    const nextState = !isLeaderboardPublished;
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'TOGGLE_LEADERBOARD',
          publish: nextState,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsLeaderboardPublished(nextState);
        setStatusMsg(data.message);
        if (nextState) {
          confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
        }
      }
    } catch (e: any) {
      setStatusMsg(e.message);
    }
  };

  // Open Score Modal
  const openScoringModal = (user: PublicParticipantInfo) => {
    setScoringUser(user);
    setScoreInnovation(user.scoreInnovation || 20);
    setScoreTechnical(user.scoreTechnical || 20);
    setScorePresentation(user.scorePresentation || 20);
    setScoreImpact(user.scoreImpact || 20);
    setCustomRank(user.leaderboardRank ? String(user.leaderboardRank) : '');
    setIsFinalistCheck(Boolean(user.isFinalist));
  };

  // Save Score
  const handleSaveScore = async () => {
    if (!scoringUser) return;
    setSavingScore(true);
    try {
      const total = Number(scoreInnovation) + Number(scoreTechnical) + Number(scorePresentation) + Number(scoreImpact);
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'SCORE_PARTICIPANT',
          userId: scoringUser.id,
          ...(scoringUser.enrollmentId?.startsWith('enr_')
            ? { enrollmentId: scoringUser.enrollmentId }
            : {}),
          scoreInnovation,
          scoreTechnical,
          scorePresentation,
          scoreImpact,
          leaderboardScore: total,
          leaderboardRank: customRank ? Number(customRank) : undefined,
          isFinalist: isFinalistCheck,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save score.');
      setStatusMsg(data.message);
      setScoringUser(null);
      await fetchEventData();
    } catch (e: any) {
      setStatusMsg(e.message);
    } finally {
      setSavingScore(false);
    }
  };

  // Open Review Submission Modal
  const openReviewModal = (user: PublicParticipantInfo) => {
    setReviewUser(user);
    setReviewRound(user.submissionRound || 'Round 2: Prototype & Code');
    setReviewStatus(user.submissionStatus || 'ROUND_1_APPROVED');
    setReviewFeedback(user.submissionFeedback || 'PPT presentation reviewed and approved.');
  };

  // Save Review Submission
  const handleSaveReview = async () => {
    if (!reviewUser) return;
    setSavingReview(true);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'REVIEW_SUBMISSION',
          userId: reviewUser.id,
          ...(reviewUser.enrollmentId?.startsWith('enr_')
            ? { enrollmentId: reviewUser.enrollmentId }
            : {}),
          submissionRound: reviewRound,
          submissionStatus: reviewStatus,
          submissionFeedback: reviewFeedback,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to review submission.');
      setStatusMsg(data.message);
      setReviewUser(null);
      await fetchEventData();
    } catch (e: any) {
      setStatusMsg(e.message);
    } finally {
      setSavingReview(false);
    }
  };

  // Onboard Submit (Single)
  const handleOnboardSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboarding(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'ONBOARD',
          name: onboardName,
          email: onboardEmail,
          contact: onboardContact,
          category: onboardRole,
          teamName: onboardTeamName,
          topicTitle: onboardTopic,
          organization: onboardOrg,
          specialization: onboardSpec,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to onboard member.');
      setStatusMsg(data.message);
      setOnboardName('');
      setOnboardEmail('');
      setOnboardContact('');
      setOnboardTeamName('');
      setOnboardTopic('');
      setOnboardSpec('');
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setOnboarding(false);
    }
  };

  // Bulk Onboard Submit
  const handleOnboardBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkCsvText.trim()) return;
    setOnboarding(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'BULK_ONBOARD_PARTICIPANTS',
          rawData: bulkCsvText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed bulk onboarding.');
      setStatusMsg(data.message);
      setBulkCsvText('');
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setOnboarding(false);
    }
  };

  // Approve Certificate with Award Level
  const handleApproveParticipant = async (
    userId: string,
    award: AwardLevel,
    includeParticipationToo: boolean = true,
    enrollmentId?: string
  ) => {
    setAwardingId(userId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'APPROVE',
          userId,
          ...(enrollmentId?.startsWith('enr_') ? { enrollmentId } : {}),
          awardLevel: award,
          includeParticipationToo,
          awardOrientation: orientation,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Approval failed.');
      setStatusMsg(data.message);
      setCertModalUser(null);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setAwardingId(null);
    }
  };

  // Decline Certificate Request with Host Remarks
  const handleRejectCertificate = async (
    userId: string,
    reason: string,
    enrollmentId?: string
  ) => {
    setAwardingId(userId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'REJECT',
          userId,
          ...(enrollmentId?.startsWith('enr_') ? { enrollmentId } : {}),
          reason: reason.trim() || 'Did not meet event evaluation criteria.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to decline certificate request.');
      setStatusMsg(data.message);
      setCertRejectUser(null);
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setAwardingId(null);
    }
  };

  // Bulk Approve Certificates
  const handleBulkApprove = async () => {
    if (!confirm('Approve verified certificates for all participants in this event?')) return;
    setAwardingId('bulk');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'BULK_APPROVE',
          awardLevel: 'PARTICIPATION',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk approval failed.');
      setStatusMsg(data.message);
      confetti({ particleCount: 80, spread: 90, origin: { y: 0.5 } });
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setAwardingId(null);
    }
  };

  // Event Entry Ticket Handlers
  const currentTicketConfig: TicketConfigData = {
    mode: ticketMode,
    customTemplateUrl: customTicketTemplateUrl || undefined,
    overlayStyle: ticketOverlayStyle,
    overlayX: ticketOverlayX,
    overlayY: ticketOverlayY,
    overlayTextColor: ticketOverlayTextColor,
    qrPosition: ticketQrPosition,
    selectedFields: ticketSelectedFields,
    customNote: ticketCustomNote || undefined,
    eventType,
    socialLinkedinUrl: ticketSocialLinkedin.trim() || undefined,
    socialInstagramUrl: ticketSocialInstagram.trim() || undefined,
    submissionDriveFolderUrl: submissionDriveFolderUrl.trim() || undefined,
    submissionDriveWebhookUrl: submissionDriveWebhookUrl.trim() || undefined,
  };

  const toggleTicketField = (fieldKey: TicketFieldKey) => {
    setTicketSelectedFields((prev) =>
      prev.includes(fieldKey) ? prev.filter((k) => k !== fieldKey) : [...prev, fieldKey]
    );
  };

  const handleCopyRegistrationLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/signup?role=PARTICIPANT&event=${encodeURIComponent(
      eventTitle
    )}&type=${encodeURIComponent(eventType)}`;
    navigator.clipboard?.writeText(url);
    setCopiedRegLink(true);
    setStatusMsg(`Registration link copied! Participants registering via this link are tagged as "${eventType}".`);
    setTimeout(() => setCopiedRegLink(false), 3000);
  };

  const handleSaveTicketConfig = async () => {
    setSavingTicketConfig(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'UPDATE_TICKET_CONFIG',
          venue: ticketVenue,
          eventDate: ticketEventDate,
          passType: ticketPassType,
          gate: ticketGate,
          theme: ticketTheme,
          eventType,
          ticketConfig: JSON.stringify(currentTicketConfig),
          socialLinkedinUrl: ticketSocialLinkedin.trim(),
          socialInstagramUrl: ticketSocialInstagram.trim(),
          remarks: ticketApprovalRemarks.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save ticket configuration.');
      setStatusMsg('Event Ticket template, registration fields & settings saved!');
      if (onTemplateSaved && data.user) onTemplateSaved(data.user);
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setSavingTicketConfig(false);
    }
  };

  const getDefaultPassTypeForCategory = (cat?: string) => {
    if (cat === 'MENTOR_JURY') return 'MENTOR / JURY PASS';
    if (cat === 'TECHNICAL_COORDINATOR') return 'TECHNICAL COORDINATOR PASS';
    return ticketPassType;
  };

  const handleIssueTicket = async (userId: string, enrollmentId?: string) => {
    setTicketActionId(userId);
    setStatusMsg(null);
    try {
      const target = eventUsers.find(
        (u) =>
          ['PARTICIPANT', 'MENTOR_JURY', 'TECHNICAL_COORDINATOR'].includes(
            u.category || 'PARTICIPANT'
          ) &&
          u.id === userId &&
          (!enrollmentId || u.enrollmentId === enrollmentId)
      );
      const resolvedPassType =
        target?.ticketPassType || getDefaultPassTypeForCategory(target?.category);
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'ISSUE_TICKET',
          userId,
          ...(enrollmentId?.startsWith('enr_') ? { enrollmentId } : {}),
          passType: resolvedPassType,
          venue: ticketVenue,
          eventDate: target?.ticketEventDate || ticketEventDate,
          gate: ticketGate,
          theme: ticketTheme,
          eventType,
          attendanceMode: target?.ticketAttendanceMode,
          ticketConfig: JSON.stringify(currentTicketConfig),
          remarks: ticketApprovalRemarks.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ticket creation failed.');
      setSelectedTicketUserId(enrollmentId || userId);
      setUseCustomGuestTicket(false);
      setStatusMsg(data.message);
      confetti({ particleCount: 45, spread: 60, origin: { y: 0.6 } });
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setTicketActionId(null);
    }
  };

  const handleBulkIssueTickets = async (overwriteExisting: boolean) => {
    const confirmText = overwriteExisting
      ? 'Re-issue & update Event Tickets for matching Attendees (Participants / Jury / Tech Coordinators) using current settings?'
      : 'Create Event Entry Tickets for all matching Attendees (Participants / Jury / Tech Coordinators) who do not have a ticket yet?';
    if (!confirm(confirmText)) return;
    setTicketActionId('bulk');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'BULK_ISSUE_TICKETS',
          includeCategories:
            ticketRoleFilter === 'ALL'
              ? ['PARTICIPANT', 'MENTOR_JURY', 'TECHNICAL_COORDINATOR']
              : [ticketRoleFilter],
          passType: ticketPassType,
          venue: ticketVenue,
          eventDate: ticketEventDate,
          gate: ticketGate,
          theme: ticketTheme,
          eventType,
          ticketConfig: JSON.stringify(currentTicketConfig),
          overwriteExisting,
          remarks: ticketApprovalRemarks.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk ticket creation failed.');
      setStatusMsg(data.message);
      confetti({ particleCount: 80, spread: 90, origin: { y: 0.5 } });
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setTicketActionId(null);
    }
  };

  const handleCheckInTicket = async (
    userId: string,
    checkedIn: boolean,
    enrollmentId?: string
  ) => {
    setTicketActionId(userId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'CHECK_IN_TICKET',
          userId,
          ...(enrollmentId?.startsWith('enr_') ? { enrollmentId } : {}),
          checkedIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check-in update failed.');
      setStatusMsg(data.message);
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setTicketActionId(null);
    }
  };

  const handleRevokeTicket = async (userId: string, enrollmentId?: string) => {
    const promptRemarks = window.prompt(
      'Enter host remarks for declining / revoking this ticket (visible to attendee):',
      ticketApprovalRemarks.trim() || 'Entry ticket request declined by event host.'
    );
    if (promptRemarks === null) return;
    setTicketActionId(userId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'REVOKE_TICKET',
          userId,
          ...(enrollmentId?.startsWith('enr_') ? { enrollmentId } : {}),
          remarks: promptRemarks.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Revoke failed.');
      setStatusMsg(data.message);
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setTicketActionId(null);
    }
  };

  // Helpers for Studio Image Resizing & Signatories
  const compressImageToDataUrl = (
    file: File,
    maxDim: number = 800,
    mimeType: 'image/png' | 'image/jpeg' = 'image/png'
  ): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        if (!dataUrl) return resolve('');
        const img = new window.Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            resolve(
              mimeType === 'image/jpeg'
                ? canvas.toDataURL('image/jpeg', 0.86)
                : canvas.toDataURL('image/png')
            );
          } else {
            resolve(dataUrl);
          }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const handleAddSignatory = () => {
    if (signatures.length >= 3) {
      alert('You can add up to 3 authorized signatories.');
      return;
    }
    const nextPos: 'left' | 'center' | 'right' =
      signatures.length === 0 ? 'left' : signatures.length === 1 ? 'right' : 'center';
    setSignatures([
      ...signatures,
      {
        name: hostUser.name || 'Authorized Signatory',
        title: hostUser.designation || 'Director / Dean',
        position: nextPos,
        imageUrl: '',
      },
    ]);
  };

  const handleAddDirectorSignatoryPreset = () => {
    if (signatures.length >= 3) {
      setStatusMsg('Maximum 3 signatories reached.');
      return;
    }
    const nextPos: 'left' | 'center' | 'right' =
      signatures.length === 0 ? 'left' : signatures.length === 1 ? 'right' : 'center';
    setSignatures((prev) => [
      ...prev,
      {
        name: 'Dr. Rajesh Kumar K V',
        title: `Director - ${eventTitle || "Future Tech Summit'26"}`,
        position: nextPos,
        imageUrl: '/assets/signature.png',
      },
    ]);
    setStatusMsg('Added Dr. Rajesh Kumar K V signatory preset with official signature.');
  };

  const handleUpdateSignatory = (index: number, updates: Partial<CertificateSignatureItem>) => {
    setSignatures((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, ...updates } : s))
    );
  };

  const handleRemoveSignatory = (index: number) => {
    setSignatures((prev) => prev.filter((_, idx) => idx !== index));
  };

  const suggestExtraLogoLayout = (index: number): Pick<CertificateLogoItem, 'position' | 'xOffset'> => {
    const presets: Array<Pick<CertificateLogoItem, 'position' | 'xOffset'>> = [
      { position: 'top-left', xOffset: 0 },
      { position: 'top-center', xOffset: 0 },
      { position: 'top-right', xOffset: 0 },
      { position: 'top-left', xOffset: 360 },
      { position: 'top-right', xOffset: -360 },
      { position: 'top-center', xOffset: 240 },
    ];
    return presets[index % presets.length];
  };

  const handleAddLogoEntry = (target: 'extra' | 'bottom') => {
    const isBottom = target === 'bottom';
    const currentList = isBottom ? bottomLogos : extraLogos;
    const maxCount = isBottom ? MAX_BOTTOM_LOGOS : MAX_EXTRA_LOGOS;
    if (currentList.length >= maxCount) {
      setStatusMsg(
        isBottom
          ? `You can add up to ${maxCount} collaborator / partner bottom logos.`
          : `You can add up to ${maxCount} additional header logos (${maxCount + 2} total).`
      );
      return;
    }
    const preset = isBottom
      ? { position: 'bottom-center' as CertificateLogoPlacement, xOffset: 0 }
      : suggestExtraLogoLayout(currentList.length);
    const nextItem: CertificateLogoItem = {
      id: `${isBottom ? 'bot' : 'logo'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: isBottom ? `Collaborator / Partner #${currentList.length + 1}` : `Partner / Sponsor #${currentList.length + 3}`,
      imageUrl: '',
      position: preset.position,
      xOffset: preset.xOffset,
      yOffset: 0,
      scale: isBottom ? 1.0 : 0.9,
    };
    if (isBottom) {
      setBottomLogos((prev) => [...prev, nextItem]);
      setShowBottomLogoDivider(true);
    } else {
      setExtraLogos((prev) => [...prev, nextItem]);
    }
  };

  const handleUploadMultipleLogoEntries = async (
    target: 'extra' | 'bottom',
    fileList: FileList | null
  ) => {
    if (!fileList || fileList.length === 0) return;
    const isBottom = target === 'bottom';
    const currentList = isBottom ? bottomLogos : extraLogos;
    const maxCount = isBottom ? MAX_BOTTOM_LOGOS : MAX_EXTRA_LOGOS;
    const remaining = maxCount - currentList.length;
    if (remaining <= 0) {
      setStatusMsg(`Maximum ${maxCount} ${isBottom ? 'bottom collaborator' : 'additional header'} logos reached.`);
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    const compressedUrls = await Promise.all(
      files.map((f) => compressImageToDataUrl(f, isBottom ? 440 : 600))
    );
    const startIndex = currentList.length;
    const nextItems: CertificateLogoItem[] = compressedUrls
      .filter(Boolean)
      .map((imageUrl, idx) => {
        const preset = isBottom
          ? { position: 'bottom-center' as CertificateLogoPlacement, xOffset: 0 }
          : suggestExtraLogoLayout(startIndex + idx);
        return {
          id: `${isBottom ? 'bot' : 'logo'}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          label:
            files[idx]?.name?.replace(/\.[^.]+$/, '') ||
            (isBottom ? `Collaborator #${startIndex + idx + 1}` : `Partner / Sponsor #${startIndex + idx + 3}`),
          imageUrl,
          position: preset.position,
          xOffset: preset.xOffset,
          yOffset: 0,
          scale: isBottom ? 1.0 : 0.9,
        };
      });
    if (nextItems.length > 0) {
      if (isBottom) {
        setBottomLogos((prev) => [...prev, ...nextItems]);
        setShowBottomLogoDivider(true);
      } else {
        setExtraLogos((prev) => [...prev, ...nextItems]);
      }
    }
  };

  const updateLogoInState = (
    setter: React.Dispatch<React.SetStateAction<CertificateLogoItem[]>>,
    index: number,
    updates: Partial<CertificateLogoItem>
  ) => {
    setter((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...updates } : item)));
  };

  const removeLogoInState = (
    setter: React.Dispatch<React.SetStateAction<CertificateLogoItem[]>>,
    index: number
  ) => {
    setter((prev) => prev.filter((_, idx) => idx !== index));
  };

  const insertBodyToken = (token: string) => {
    const el = bodyTextareaRef.current;
    const baseBody = studioDesign.customBodyText || '';
    if (!el) {
      updateStudioFields({ customBodyText: baseBody ? `${baseBody} ${token}` : token });
      return;
    }
    const start = el.selectionStart ?? baseBody.length;
    const end = el.selectionEnd ?? baseBody.length;
    const updated = baseBody.slice(0, start) + token + baseBody.slice(end);
    updateStudioFields({ customBodyText: updated });
    requestAnimationFrame(() => {
      el.focus();
      const nextPos = start + token.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleResetToCleanDraft = () => {
    if (!confirm('Reset template to clean draft? All custom logos, signatures, and custom styling will be cleared.')) return;
    setOrientation('landscape');
    setBgStyle('classic');
    setCustomBgColor('#FFFFFF');
    setFontStyle('modern');
    setAccentColor('#067F92');
    setTitleColor('');
    setBodyTextColor('');
    setCustomTitle('CERTIFICATE OF ACHIEVEMENT');
    setPresentedToLabel('This certificate is presented to');
    setShowTeamLine(true);
    setHostSignatory('');
    setCustomRibbonText('');
    setCustomBodyText('');
    setCustomFooterText('');
    setTextOffsetY(0);
    setTextStyles({});
    setSections({});
    setTopLogoStrip({});
    setBottomLogoStrip({});
    setBorderConfig({});
    setCustomUploadedTemplate({});
    setRoleTemplates({});
    setActiveRoleSlot('__MASTER__');
    setSignatureYOffset(0);
    setBottomLogosYOffset(0);
    setCustomLogoUrl('');
    setLogoPosition('top-center');
    setLogoXOffset(0);
    setLogoYOffset(0);
    setLogoScale(1.0);
    setSecondaryLogoUrl('');
    setSecondaryLogoPosition('top-right');
    setSecondaryLogoXOffset(0);
    setSecondaryLogoYOffset(0);
    setSecondaryLogoScale(1.0);
    setExtraLogos([]);
    setBottomLogos([]);
    setBottomLogosLabel('COLLABORATORS & PARTNERS');
    setShowBottomLogoDivider(false);
    setCustomStampUrl('');
    setStampPosition('beside-sig');
    setStampXOffset(0);
    setStampYOffset(0);
    setStampScale(1.0);
    setSignatures([]);
    setActiveOptionId('__MASTER__');
    setStatusMsg('Template reset to clean empty draft.');
  };

  const DEFAULT_OPTION_PRESETS: Record<
    string,
    { label: string; title: string; ribbon: string; body: string }
  > = {
    Hackathon: {
      label: 'Hackathon Participation',
      title: 'CERTIFICATE OF PARTICIPATION',
      ribbon: 'HACKATHON PARTICIPANT',
      body: `for actively participating in the Hackathon segment of {event}, building and presenting an innovative solution from {dates}.`,
    },
    Summit: {
      label: 'Summit Participation',
      title: 'CERTIFICATE OF PARTICIPATION',
      ribbon: '',
      body: `for participating in {event}, held at Woxsen University on {dates}.\n\nAs part of the summit, the participant attended keynotes, technical sessions, and innovation showcases.`,
    },
    Workshop: {
      label: 'Hands-On Workshop',
      title: 'CERTIFICATE OF PARTICIPATION',
      ribbon: 'HANDS-ON WORKSHOP',
      body: `for successfully participating in the hands-on workshop as part of {event} on {dates}.`,
    },
    Conference: {
      label: 'Conference Track',
      title: 'CERTIFICATE OF PARTICIPATION',
      ribbon: 'CONFERENCE DELEGATE',
      body: `for participating and presenting in the Conference track at {event} held on {dates}.`,
    },
    'Tech Talks': {
      label: 'Tech Talks Session',
      title: 'CERTIFICATE OF PARTICIPATION',
      ribbon: 'TECH TALKS SERIES',
      body: `for attending the expert Tech Talks & Industry Keynote sessions during {event} on {dates}.`,
    },
  };

  const handleAddCertificateOption = (optionType: string, customLabel?: string) => {
    const cleanType = (optionType || 'General').trim();
    const preset = DEFAULT_OPTION_PRESETS[cleanType];
    const resolvedLabel = (
      (customLabel ? customLabel.trim() : '') ||
      preset?.label ||
      `${cleanType} Certificate`
    ).trim();
    const normKey = resolvedLabel.replace(/\s+/g, ' ').toLowerCase();
    const existing = certificateOptions.find(
      (opt) => (opt.label || '').trim().replace(/\s+/g, ' ').toLowerCase() === normKey
    );
    if (existing) {
      setActiveOptionId(existing.id);
      setStudioSubTab('TEXTS');
      setNewOptionCustomLabel('');
      setStatusMsg(`Selected existing "${existing.label}" option (duplicate prevented).`);
      return;
    }

    const id = `opt_${cleanType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36).slice(-4)}`;
    const nextOption: CertificateOptionItem = {
      id,
      optionType: cleanType,
      label: resolvedLabel,
      enabled: true,
      inheritLogosFromBase: true,
      template: {
        customTitle: preset?.title || customTitle || 'CERTIFICATE OF PARTICIPATION',
        presentedToLabel: presentedToLabel || 'This certificate is presented to',
        customRibbonText: preset?.ribbon ?? '',
        customBodyText: preset?.body || customBodyText || '',
      },
    };
    setCertificateOptions((prev) => [...prev, nextOption]);
    setActiveOptionId(id);
    setStudioSubTab('TEXTS');
    setNewOptionCustomLabel('');
    setStatusMsg(`Added "${resolvedLabel}" certificate option — customize its texts/fonts and click Save.`);
  };

  const handleUpdateCertificateOption = (
    optionId: string,
    updates: Partial<CertificateOptionItem>
  ) => {
    setCertificateOptions((prev) =>
      prev.map((opt) => (opt.id === optionId ? { ...opt, ...updates } : opt))
    );
  };

  const handleRemoveCertificateOption = (optionId: string) => {
    setCertificateOptions((prev) => prev.filter((opt) => opt.id !== optionId));
    if (activeOptionId === optionId) setActiveOptionId('__MASTER__');
  };

  const handleKeepOnlyOption = (optionId: string) => {
    const target = certificateOptions.find((opt) => opt.id === optionId);
    if (!target) return;
    const cleanTarget: CertificateOptionItem = {
      ...target,
      label: target.label.trim() || `${target.optionType || 'Summit'} Participation`,
      enabled: true,
    };
    setCertificateOptions([cleanTarget]);
    setActiveOptionId(cleanTarget.id);
    setStatusMsg(
      `Kept only "${cleanTarget.label}" along with its saved certificate model — click Save Certificate Template to persist.`
    );
  };

  const handleApproveCertRequest = async (
    requestId: string,
    award: AwardLevel = 'PARTICIPATION'
  ) => {
    setAwardingId(requestId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'APPROVE_CERT_REQUEST',
          requestId,
          awardLevel: award,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to approve certificate request.');
      setStatusMsg(data.message);
      confetti({ particleCount: 55, spread: 70, origin: { y: 0.6 } });
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setAwardingId(null);
    }
  };

  const handleRejectCertRequest = async (requestId: string, reason: string) => {
    setAwardingId(requestId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'REJECT_CERT_REQUEST',
          requestId,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to decline request.');
      setStatusMsg(data.message);
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setAwardingId(null);
    }
  };

  const handleBulkApproveCertRequests = async () => {
    if (!confirm('Approve all pending multi-track / option certificate requests for this event?')) return;
    setAwardingId('bulk_requests');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/event/subplatform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin ? { targetEventName: superAdminEventScope } : {}),
          action: 'BULK_APPROVE_CERT_REQUESTS',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk track approval failed.');
      setStatusMsg(data.message);
      confetti({ particleCount: 70, spread: 80, origin: { y: 0.55 } });
      await fetchEventData();
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setAwardingId(null);
    }
  };

  // Save Certificate Template Design
  const handleSaveTemplate = async () => {
    setSavingTemplate(true);
    setStatusMsg(null);
    try {
      const persistedExtraLogos = extraLogos.filter((l) => Boolean(l.imageUrl));
      const persistedBottomLogos = bottomLogos.filter((l) => Boolean(l.imageUrl));
      const persistedCertificateOptions = normalizeCertificateOptions(certificateOptions);
      const persistedSocialShareConfig = normalizeSocialShareConfig(socialShareConfig);
      const extendedPayload = {
        signatures,
        secondaryLogoUrl,
        secondaryLogoPosition,
        secondaryLogoXOffset,
        secondaryLogoYOffset,
        secondaryLogoScale,
        extraLogos: persistedExtraLogos,
        bottomLogos: persistedBottomLogos,
        bottomLogosLabel,
        showBottomLogoDivider,
        customStampUrl,
        stampPosition,
        stampXOffset,
        stampYOffset,
        stampScale,
        logoXOffset,
        logoYOffset,
        logoScale,
        titleColor,
        bodyTextColor,
        customBgColor,
        presentedToLabel,
        showTeamLine,
        customFooterText,
        textOffsetY,
        textStyles,
        sections,
        topLogoStrip,
        bottomLogoStrip,
        borderConfig,
        customUploadedTemplate,
        roleTemplates,
        signatureYOffset,
        bottomLogosYOffset,
        certificateOptions: persistedCertificateOptions,
        socialShareConfig: persistedSocialShareConfig,
        isCleanDraft: true,
      };

      const res = await fetch('/api/event/template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isSuperAdmin && superAdminEventScope !== '__ALL__'
            ? { targetEventName: superAdminEventScope }
            : {}),
          certOrientation: orientation,
          certBgStyle: bgStyle,
          certFontStyle: fontStyle,
          certAccentColor: accentColor,
          certCustomTitle: customTitle,
          certHostSignatory: hostSignatory,
          certCustomLogoUrl: customLogoUrl,
          certLogoPosition: logoPosition,
          certCustomRibbonText: customRibbonText,
          certCustomBodyText: customBodyText,
          certSignatures: JSON.stringify(extendedPayload),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save template.');
      setCertificateOptions(persistedCertificateOptions);
      setStatusMsg('Certificate template design & track options saved successfully!');
      if (onTemplateSaved && data.user) onTemplateSaved(data.user);
    } catch (err: any) {
      setStatusMsg(err.message);
    } finally {
      setSavingTemplate(false);
    }
  };

  const templateConfig: CertificateTemplateConfig = {
    orientation,
    bgStyle,
    fontStyle,
    accentColor,
    customTitle,
    presentedToLabel,
    showTeamLine,
    hostSignatory,
    customLogoUrl: customLogoUrl || undefined,
    logoPosition,
    logoXOffset,
    logoYOffset,
    logoScale,
    secondaryLogoUrl: secondaryLogoUrl || undefined,
    secondaryLogoPosition,
    secondaryLogoXOffset,
    secondaryLogoYOffset,
    secondaryLogoScale,
    extraLogos: extraLogos.filter((l) => Boolean(l.imageUrl)),
    bottomLogos: bottomLogos.filter((l) => Boolean(l.imageUrl)),
    bottomLogosLabel,
    showBottomLogoDivider,
    customStampUrl: customStampUrl || undefined,
    stampPosition,
    stampXOffset,
    stampYOffset,
    stampScale,
    customRibbonText: customRibbonText || undefined,
    customBodyText: customBodyText || undefined,
    customFooterText: customFooterText || undefined,
    titleColor: titleColor || undefined,
    bodyTextColor: bodyTextColor || undefined,
    customBgColor: customBgColor || undefined,
    textOffsetY,
    textStyles,
    sections,
    topLogoStrip,
    bottomLogoStrip,
    borderConfig,
    customUploadedTemplate,
    roleTemplates,
    signatureYOffset,
    bottomLogosYOffset,
    certificateOptions,
    signatures,
    socialShareConfig,
    isCleanDraft: true,
  };

  const activeOptionObj =
    activeOptionId === '__MASTER__'
      ? null
      : certificateOptions.find((o) => o.id === activeOptionId) || null;
  const studioDesign: CertificateTemplateConfig = activeOptionObj
    ? resolveOptionCertTemplate(templateConfig, activeOptionObj) || templateConfig
    : templateConfig;

  const updateStudioFields = (patch: Partial<CertificateTemplateConfig>) => {
    if (activeOptionObj) {
      handleUpdateCertificateOption(activeOptionObj.id, {
        template: {
          ...(activeOptionObj.template || {}),
          ...patch,
        },
      });
      return;
    }
    if (patch.orientation !== undefined) setOrientation(patch.orientation);
    if (patch.bgStyle !== undefined) setBgStyle(patch.bgStyle as any);
    if (patch.fontStyle !== undefined) setFontStyle(patch.fontStyle);
    if (patch.accentColor !== undefined) setAccentColor(patch.accentColor);
    if (patch.customBgColor !== undefined) setCustomBgColor(patch.customBgColor);
    if (patch.titleColor !== undefined) setTitleColor(patch.titleColor);
    if (patch.bodyTextColor !== undefined) setBodyTextColor(patch.bodyTextColor);
    if (patch.customTitle !== undefined) setCustomTitle(patch.customTitle);
    if (patch.presentedToLabel !== undefined) setPresentedToLabel(patch.presentedToLabel);
    if (patch.showTeamLine !== undefined) setShowTeamLine(patch.showTeamLine);
    if (patch.customRibbonText !== undefined) setCustomRibbonText(patch.customRibbonText);
    if (patch.customBodyText !== undefined) setCustomBodyText(patch.customBodyText);
    if (patch.customFooterText !== undefined) setCustomFooterText(patch.customFooterText);
    if (patch.textOffsetY !== undefined) setTextOffsetY(patch.textOffsetY);
    if (patch.textStyles !== undefined) setTextStyles(patch.textStyles);
    if (patch.sections !== undefined) setSections(patch.sections);
    if (patch.topLogoStrip !== undefined) setTopLogoStrip(patch.topLogoStrip);
    if (patch.bottomLogoStrip !== undefined) setBottomLogoStrip(patch.bottomLogoStrip);
    if (patch.borderConfig !== undefined) setBorderConfig(patch.borderConfig);
    if (patch.customUploadedTemplate !== undefined) setCustomUploadedTemplate(patch.customUploadedTemplate);
    if (patch.roleTemplates !== undefined) setRoleTemplates(patch.roleTemplates);
    if (patch.signatureYOffset !== undefined) setSignatureYOffset(patch.signatureYOffset);
    if (patch.bottomLogosYOffset !== undefined) setBottomLogosYOffset(patch.bottomLogosYOffset);
  };

  const getActiveCustomSlot = (): CustomUploadedTemplateSlot => {
    if (activeOptionObj) {
      const optOwn = activeOptionObj.template?.customUploadedTemplate as
        | CustomUploadedTemplateSlot
        | undefined;
      if (optOwn !== undefined) return optOwn;
      const inherited = resolveRecipientCertTemplate(studioDesign, {
        category: 'PARTICIPANT',
        awardLevel: previewAward,
        optionItem: activeOptionObj,
      })?.customUploadedTemplate;
      return inherited || {};
    }
    if (activeRoleSlot === '__MASTER__') {
      return customUploadedTemplate || {};
    }
    return roleTemplates[activeRoleSlot] || {};
  };

  const resolveVisibleOverlayTarget = (): {
    kind: 'option' | 'master' | 'role';
    roleKey?: Exclude<CertificateTargetSlotKey, '__MASTER__'>;
    slot: CustomUploadedTemplateSlot;
    label: string;
  } => {
    if (activeOptionObj) {
      const optOwn = activeOptionObj.template?.customUploadedTemplate as
        | CustomUploadedTemplateSlot
        | undefined;
      if (optOwn?.enabled && optOwn?.bgImageUrl) {
        return {
          kind: 'option',
          slot: optOwn,
          label: `Track Option: ${activeOptionObj.label}`,
        };
      }
      const fallbackRoleKey: Exclude<CertificateTargetSlotKey, '__MASTER__'> | null =
        previewAward !== 'PARTICIPATION'
          ? roleTemplates[previewAward]?.enabled && roleTemplates[previewAward]?.bgImageUrl
            ? previewAward
            : roleTemplates.WINNER_ANY?.enabled && roleTemplates.WINNER_ANY?.bgImageUrl
            ? 'WINNER_ANY'
            : null
          : roleTemplates.PARTICIPATION?.enabled && roleTemplates.PARTICIPATION?.bgImageUrl
          ? 'PARTICIPATION'
          : null;
      if (activeOptionObj.inheritLogosFromBase !== false) {
        if (fallbackRoleKey) {
          return {
            kind: 'option',
            slot: roleTemplates[fallbackRoleKey]!,
            label: `${activeOptionObj.label} (inherited PDF)`,
          };
        }
        if (customUploadedTemplate?.enabled && customUploadedTemplate?.bgImageUrl) {
          return {
            kind: 'option',
            slot: customUploadedTemplate,
            label: `${activeOptionObj.label} (inherited Master PDF)`,
          };
        }
      }
      return {
        kind: 'option',
        slot: optOwn || {},
        label: `Track Option: ${activeOptionObj.label}`,
      };
    }

    if (studioSubTab === 'CUSTOM_PDF' && activeRoleSlot !== '__MASTER__') {
      return {
        kind: 'role',
        roleKey: activeRoleSlot,
        slot: roleTemplates[activeRoleSlot] || {},
        label: CERT_ROLE_TARGET_SLOTS.find((s) => s.key === activeRoleSlot)?.label || activeRoleSlot,
      };
    }

    if (activeRoleSlot === '__MASTER__') {
      if (customUploadedTemplate?.enabled && customUploadedTemplate?.bgImageUrl) {
        return { kind: 'master', slot: customUploadedTemplate, label: 'Master PDF Template' };
      }
      const matchedKey: Exclude<CertificateTargetSlotKey, '__MASTER__'> | null =
        previewAward !== 'PARTICIPATION'
          ? roleTemplates[previewAward]?.enabled && roleTemplates[previewAward]?.bgImageUrl
            ? previewAward
            : roleTemplates.WINNER_ANY?.enabled && roleTemplates.WINNER_ANY?.bgImageUrl
            ? 'WINNER_ANY'
            : null
          : roleTemplates.PARTICIPATION?.enabled && roleTemplates.PARTICIPATION?.bgImageUrl
          ? 'PARTICIPATION'
          : null;
      if (matchedKey) {
        return {
          kind: 'role',
          roleKey: matchedKey,
          slot: roleTemplates[matchedKey]!,
          label: CERT_ROLE_TARGET_SLOTS.find((s) => s.key === matchedKey)?.label || matchedKey,
        };
      }
      return { kind: 'master', slot: customUploadedTemplate || {}, label: 'Master PDF Template' };
    }

    return {
      kind: 'role',
      roleKey: activeRoleSlot,
      slot: roleTemplates[activeRoleSlot] || {},
      label: CERT_ROLE_TARGET_SLOTS.find((s) => s.key === activeRoleSlot)?.label || activeRoleSlot,
    };
  };

  const updateActiveCustomSlot = (
    updater:
      | Partial<CustomUploadedTemplateSlot>
      | ((prev: CustomUploadedTemplateSlot) => CustomUploadedTemplateSlot)
  ) => {
    const prev = getActiveCustomSlot();
    const next: CustomUploadedTemplateSlot =
      typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };

    if (activeOptionObj) {
      handleUpdateCertificateOption(activeOptionObj.id, {
        template: {
          ...(activeOptionObj.template || {}),
          customUploadedTemplate: next,
        },
      });
      return;
    }
    if (activeRoleSlot === '__MASTER__') {
      setCustomUploadedTemplate(next);
      return;
    }
    setRoleTemplates((curr) => ({
      ...curr,
      [activeRoleSlot]: next,
    }));
  };

  const updateActiveOverlayField = (
    fieldKey: CertificateOverlayFieldKey,
    patch: Partial<CertificateOverlayFieldConfig>
  ) => {
    const target = resolveVisibleOverlayTarget();
    const prevSlot = target.slot || {};
    const baseFields = prevSlot.overlayFields || { ...DEFAULT_CUSTOM_OVERLAY_FIELDS };
    const currFld: CertificateOverlayFieldConfig = {
      ...DEFAULT_CUSTOM_OVERLAY_FIELDS[fieldKey],
      ...(baseFields[fieldKey] || {}),
    };
    const updatedSlot: CustomUploadedTemplateSlot = {
      ...prevSlot,
      enabled: prevSlot.enabled !== false,
      overlayFields: {
        ...baseFields,
        [fieldKey]: { ...currFld, ...patch },
      },
    };

    if (target.kind === 'option' && activeOptionObj) {
      handleUpdateCertificateOption(activeOptionObj.id, {
        template: {
          ...(activeOptionObj.template || {}),
          customUploadedTemplate: updatedSlot,
        },
      });
      return;
    }
    if (target.kind === 'role' && target.roleKey) {
      const rKey = target.roleKey;
      setRoleTemplates((curr) => ({
        ...curr,
        [rKey]: updatedSlot,
      }));
      return;
    }
    setCustomUploadedTemplate(updatedSlot);
  };

  const handleResetOverlayPositions = () => {
    const target = resolveVisibleOverlayTarget();
    const updatedSlot: CustomUploadedTemplateSlot = {
      ...target.slot,
      overlayFields: { ...DEFAULT_CUSTOM_OVERLAY_FIELDS },
    };
    if (target.kind === 'option' && activeOptionObj) {
      handleUpdateCertificateOption(activeOptionObj.id, {
        template: {
          ...(activeOptionObj.template || {}),
          customUploadedTemplate: updatedSlot,
        },
      });
      return;
    }
    if (target.kind === 'role' && target.roleKey) {
      const rKey = target.roleKey;
      setRoleTemplates((curr) => ({
        ...curr,
        [rKey]: updatedSlot,
      }));
      return;
    }
    setCustomUploadedTemplate(updatedSlot);
  };

  const renderCustomOverlayFieldsEditor = (slot: CustomUploadedTemplateSlot, sourceLabel?: string) => {
    const mergedFields = {
      ...DEFAULT_CUSTOM_OVERLAY_FIELDS,
      ...(slot.overlayFields || {}),
    };
    const activeFieldCfg: CertificateOverlayFieldConfig = {
      ...DEFAULT_CUSTOM_OVERLAY_FIELDS[activeOverlayField],
      ...(mergedFields[activeOverlayField] || {}),
    };
    const activeFieldMeta = OVERLAY_FIELD_META.find((m) => m.key === activeOverlayField);

    const clampPct = (v: number) => Math.max(2, Math.min(98, Math.round(v * 10) / 10));

    return (
      <div className="p-3 rounded-xl bg-slate-950 border border-cyan-500/35 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-cyan-300 block">
              Fields to Fetch &amp; Move on Uploaded Template
            </span>
            {sourceLabel && (
              <span className="text-[10px] text-emerald-300 font-mono">{sourceLabel}</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleResetOverlayPositions}
            className="text-[10px] text-slate-400 hover:text-cyan-300 shrink-0"
          >
            Reset Positions
          </button>
        </div>

        <p className="text-[10px] text-slate-400">
          Select any field below, then <strong className="text-white">click directly on the certificate preview</strong> or use the{' '}
          <strong className="text-cyan-300">↑ Up / ↓ Down</strong> buttons &amp; sliders.
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          {OVERLAY_FIELD_META.map((item) => {
            const cfg = mergedFields[item.key] || DEFAULT_CUSTOM_OVERLAY_FIELDS[item.key];
            const isSel = activeOverlayField === item.key;
            return (
              <div
                key={item.key}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[10px] transition-all ${
                  isSel
                    ? 'bg-cyan-950/70 border-cyan-400 text-white'
                    : cfg.enabled
                    ? 'bg-slate-900 border-emerald-700/50 text-slate-200'
                    : 'bg-slate-900/40 border-slate-800 text-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(cfg.enabled)}
                  onChange={(e) => {
                    updateActiveOverlayField(item.key, { enabled: e.target.checked });
                    if (e.target.checked) setActiveOverlayField(item.key);
                  }}
                  className="accent-cyan-400 rounded shrink-0 cursor-pointer"
                  title={`Toggle ${item.label}`}
                />
                <button
                  type="button"
                  onClick={() => setActiveOverlayField(item.key)}
                  className="min-w-0 flex-1 text-left font-bold truncate"
                  title={item.sampleNote}
                >
                  {item.shortLabel}
                </button>
              </div>
            );
          })}
        </div>

        {/* Active Overlay Field Position & Typography Controls */}
        <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2.5 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-white">
              Moving: <span className="text-cyan-300">{activeFieldMeta?.label}</span>
            </span>
            <span className="text-[10px] font-mono text-purple-300">
              X {activeFieldCfg.xPct.toFixed(1)}% &bull; Y {activeFieldCfg.yPct.toFixed(1)}%
            </span>
          </div>

          {/* Dedicated Precision Move Up / Down (Y%) Bar */}
          <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Move Up / Down (Y Position %)</span>
              <span className="font-mono text-cyan-300 font-bold">{activeFieldCfg.yPct.toFixed(1)}%</span>
            </div>
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() =>
                  updateActiveOverlayField(activeOverlayField, {
                    yPct: clampPct(activeFieldCfg.yPct - 1.5),
                    enabled: true,
                  })
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-purple-700 text-white font-bold border border-slate-700 shrink-0"
                title="Move Up Faster (-1.5%)"
              >
                ↑↑ Up
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveOverlayField(activeOverlayField, {
                    yPct: clampPct(activeFieldCfg.yPct - 0.5),
                    enabled: true,
                  })
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-purple-700 text-white font-bold border border-slate-700 shrink-0"
                title="Move Up Fine (-0.5%)"
              >
                ↑
              </button>
              <input
                type="range"
                min="2"
                max="98"
                step="0.2"
                value={activeFieldCfg.yPct}
                onChange={(e) =>
                  updateActiveOverlayField(activeOverlayField, {
                    yPct: Number(e.target.value),
                    enabled: true,
                  })
                }
                className="min-w-0 flex-1 w-full accent-purple-400"
              />
              <button
                type="button"
                onClick={() =>
                  updateActiveOverlayField(activeOverlayField, {
                    yPct: clampPct(activeFieldCfg.yPct + 0.5),
                    enabled: true,
                  })
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-purple-700 text-white font-bold border border-slate-700 shrink-0"
                title="Move Down Fine (+0.5%)"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveOverlayField(activeOverlayField, {
                    yPct: clampPct(activeFieldCfg.yPct + 1.5),
                    enabled: true,
                  })
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-purple-700 text-white font-bold border border-slate-700 shrink-0"
                title="Move Down Faster (+1.5%)"
              >
                ↓↓ Down
              </button>
            </div>
          </div>

          {/* Horizontal X Position Bar */}
          <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1 text-[10px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Move Left / Right (X Position %)</span>
              <span className="font-mono text-cyan-300 font-bold">{activeFieldCfg.xPct.toFixed(1)}%</span>
            </div>
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() =>
                  updateActiveOverlayField(activeOverlayField, {
                    xPct: clampPct(activeFieldCfg.xPct - 1.0),
                    enabled: true,
                  })
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-cyan-700 text-white font-bold border border-slate-700 shrink-0"
              >
                ←
              </button>
              <input
                type="range"
                min="2"
                max="98"
                step="0.2"
                value={activeFieldCfg.xPct}
                onChange={(e) =>
                  updateActiveOverlayField(activeOverlayField, {
                    xPct: Number(e.target.value),
                    enabled: true,
                  })
                }
                className="min-w-0 flex-1 w-full accent-cyan-400"
              />
              <button
                type="button"
                onClick={() =>
                  updateActiveOverlayField(activeOverlayField, {
                    xPct: clampPct(activeFieldCfg.xPct + 1.0),
                    enabled: true,
                  })
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-cyan-700 text-white font-bold border border-slate-700 shrink-0"
              >
                →
              </button>
            </div>
          </div>

          {activeOverlayField === 'qrCode' ? (
            <div className="text-[10px] text-slate-300">
              <div className="flex justify-between mb-0.5">
                <span>QR Size</span>
                <span className="font-mono text-cyan-300">{activeFieldCfg.qrSize || 155}px</span>
              </div>
              <input
                type="range"
                min="80"
                max="280"
                step="5"
                value={activeFieldCfg.qrSize || 155}
                onChange={(e) =>
                  updateActiveOverlayField('qrCode', {
                    qrSize: Number(e.target.value),
                  })
                }
                className="w-full accent-purple-400"
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-300">
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Font Size</span>
                    <span className="font-mono text-cyan-300">
                      {activeFieldCfg.fontSize || 48}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="18"
                    max="180"
                    step="2"
                    value={activeFieldCfg.fontSize || 48}
                    onChange={(e) =>
                      updateActiveOverlayField(activeOverlayField, {
                        fontSize: Number(e.target.value),
                      })
                    }
                    className="w-full accent-purple-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Max Width %</span>
                    <span className="font-mono text-cyan-300">
                      {activeFieldCfg.maxWidthPct || 74}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="95"
                    step="1"
                    value={activeFieldCfg.maxWidthPct || 74}
                    onChange={(e) =>
                      updateActiveOverlayField(activeOverlayField, {
                        maxWidthPct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-purple-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <select
                  value={activeFieldCfg.fontStyle || 'royal'}
                  onChange={(e) =>
                    updateActiveOverlayField(activeOverlayField, {
                      fontStyle: e.target.value as any,
                    })
                  }
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white outline-none"
                >
                  <option value="royal">Royal Serif (Playfair / Cinzel)</option>
                  <option value="modern">Modern Sans (Outfit)</option>
                  <option value="classic">Classic Editorial (Georgia)</option>
                </select>
                <select
                  value={activeFieldCfg.fontWeight || 'bold'}
                  onChange={(e) =>
                    updateActiveOverlayField(activeOverlayField, {
                      fontWeight: e.target.value as any,
                    })
                  }
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white outline-none"
                >
                  <option value="normal">Regular (400)</option>
                  <option value="medium">Medium (500)</option>
                  <option value="semibold">Semi-Bold (600)</option>
                  <option value="bold">Bold (700)</option>
                  <option value="extrabold">Extra Bold (800)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1">
                  {(['left', 'center', 'right'] as const).map((al) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() =>
                        updateActiveOverlayField(activeOverlayField, { align: al })
                      }
                      className={`px-2 py-0.5 rounded border font-bold uppercase ${
                        (activeFieldCfg.align || 'center') === al
                          ? 'bg-cyan-600 border-cyan-400 text-white'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      {al[0]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveOverlayField(activeOverlayField, {
                        italic: !activeFieldCfg.italic,
                      })
                    }
                    className={`px-2 py-0.5 rounded border italic font-serif ${
                      activeFieldCfg.italic
                        ? 'bg-purple-600 border-purple-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveOverlayField(activeOverlayField, {
                        uppercase: !activeFieldCfg.uppercase,
                      })
                    }
                    className={`px-2 py-0.5 rounded border font-bold ${
                      activeFieldCfg.uppercase
                        ? 'bg-purple-600 border-purple-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    AA
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {['#2B161B', '#09090B', '#1E3A8A', '#854D0E', '#FFFFFF'].map(
                    (col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          updateActiveOverlayField(activeOverlayField, { color: col })
                        }
                        style={{ backgroundColor: col }}
                        className="w-4 h-4 rounded border border-slate-600"
                        title={col}
                      />
                    )
                  )}
                  <input
                    type="color"
                    value={activeFieldCfg.color || '#2B161B'}
                    onChange={(e) =>
                      updateActiveOverlayField(activeOverlayField, {
                        color: e.target.value,
                      })
                    }
                    className="w-5 h-5 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center text-[10px]">
                <input
                  type="text"
                  value={activeFieldCfg.prefix ?? ''}
                  onChange={(e) =>
                    updateActiveOverlayField(activeOverlayField, {
                      prefix: e.target.value,
                    })
                  }
                  placeholder='Optional prefix (e.g. "Team: ")'
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white outline-none focus:border-cyan-400"
                />
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeFieldCfg.optionalHideWhenEmpty !== false}
                    onChange={(e) =>
                      updateActiveOverlayField(activeOverlayField, {
                        optionalHideWhenEmpty: e.target.checked,
                      })
                    }
                    className="accent-cyan-400 rounded"
                  />
                  <span>Hide automatically if empty</span>
                </label>
              </div>

              <label className="flex items-center gap-1.5 text-[10px] text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(activeFieldCfg.maskBehind)}
                  onChange={(e) =>
                    updateActiveOverlayField(activeOverlayField, {
                      maskBehind: e.target.checked,
                    })
                  }
                  className="accent-amber-400 rounded"
                />
                <span>
                  Cover placeholder text printed in PDF (auto-samples paper color behind field)
                </span>
              </label>
            </>
          )}
        </div>
      </div>
    );
  };

  const handleCustomTemplateFileUpload = async (file: File) => {
    setUploadingCustomTemplate(true);
    setStatusMsg(null);
    try {
      const converted = await convertCustomTemplateFileToDataUrl(file);
      updateActiveCustomSlot((prev) => ({
        ...prev,
        enabled: true,
        bgImageUrl: converted.dataUrl,
        fileName: converted.fileName,
        aspectRatio: converted.aspectRatio,
        orientation: converted.orientation,
        overlayFields:
          prev.overlayFields && Object.keys(prev.overlayFields).length > 0
            ? prev.overlayFields
            : { ...DEFAULT_CUSTOM_OVERLAY_FIELDS },
      }));
      setStatusMsg(
        `Uploaded custom template "${converted.fileName}" (${converted.width}×${converted.height}, ${converted.orientation}). Click on the preview to position Name & Team Name!`
      );
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to load custom certificate PDF or image.');
    } finally {
      setUploadingCustomTemplate(false);
    }
  };

  const renderLogoStripControls = (target: 'top' | 'bottom') => {
    const isTop = target === 'top';
    const current: CertificateLogoStripConfig =
      (isTop ? studioDesign.topLogoStrip : studioDesign.bottomLogoStrip) || {};
    const enabled = Boolean(current.enabled);
    const defaultFill = '#09090B';
    const defaultBorder = isTop ? studioDesign.accentColor || '#FFFFFF' : studioDesign.accentColor || '#09090B';

    const updateStrip = (patch: Partial<CertificateLogoStripConfig>) => {
      const next: CertificateLogoStripConfig = {
        fillColor: current.fillColor || defaultFill,
        borderColor: current.borderColor || defaultBorder,
        borderWidth: current.borderWidth ?? 8,
        span: current.span || 'inside',
        height: current.height || (isTop ? 265 : 210),
        yOffset: current.yOffset || 0,
        cornerRadius: current.cornerRadius ?? 0,
        ...current,
        ...patch,
      };
      updateStudioFields(isTop ? { topLogoStrip: next } : { bottomLogoStrip: next });
    };

    return (
      <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-700/80 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold text-white block">
              {isTop ? 'Top Header Filled Border Strip' : 'Bottom Partner Filled Border Strip'}
            </span>
            <span className="text-[10px] text-slate-400">
              {enabled
                ? 'Bold black, white, or custom colored strip behind logos.'
                : 'Optional filled strip behind logos — click + Add Strip to insert.'}
            </span>
          </div>
          {enabled ? (
            <button
              type="button"
              onClick={() => updateStrip({ enabled: false })}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/80 inline-flex items-center gap-1 transition-all"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete Strip</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateStrip({ enabled: true })}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-950/75 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/80 inline-flex items-center gap-1 transition-all"
            >
              <Plus className="w-3 h-3" />
              <span>Add Strip</span>
            </button>
          )}
        </div>

        {enabled && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-slate-400 mr-0.5">Presets:</span>
              <button
                type="button"
                onClick={() =>
                  updateStrip({
                    enabled: true,
                    fillColor: '#09090B',
                    borderColor: '#D4AF37',
                    borderWidth: 8,
                    labelColor: '',
                    brightenDarkLogos: true,
                  })
                }
                className="px-2 py-0.5 rounded bg-zinc-950 border border-amber-400/70 text-amber-200 text-[10px] font-bold hover:brightness-125"
              >
                Black + Gold Border
              </button>
              <button
                type="button"
                onClick={() =>
                  updateStrip({
                    enabled: true,
                    fillColor: '#09090B',
                    borderColor: '#FFFFFF',
                    borderWidth: 8,
                    labelColor: '',
                    brightenDarkLogos: true,
                  })
                }
                className="px-2 py-0.5 rounded bg-zinc-950 border border-white/80 text-white text-[10px] font-bold hover:brightness-125"
              >
                Bold Black + White
              </button>
              <button
                type="button"
                onClick={() =>
                  updateStrip({
                    enabled: true,
                    fillColor: '#FFFFFF',
                    borderColor: '#09090B',
                    borderWidth: 8,
                    labelColor: '',
                    brightenDarkLogos: false,
                  })
                }
                className="px-2 py-0.5 rounded bg-white border-2 border-zinc-950 text-zinc-950 text-[10px] font-extrabold hover:opacity-90"
              >
                White + Bold Black
              </button>
              <button
                type="button"
                onClick={() =>
                  updateStrip({
                    enabled: true,
                    fillColor: studioDesign.accentColor || '#067F92',
                    borderColor: '#09090B',
                    borderWidth: 8,
                    labelColor: '',
                    brightenDarkLogos: false,
                  })
                }
                className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/70 text-cyan-200 text-[10px] font-bold hover:brightness-110"
              >
                Theme Accent
              </button>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-800 overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between text-[10px] text-slate-300 mb-1">
                  <span>Strip Fill Color</span>
                  <span className="font-mono text-slate-400">{current.fillColor || defaultFill}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['#09090B', '#FFFFFF', '#0F172A', '#5C0A28', '#D4AF37', studioDesign.accentColor || '#067F92'].map(
                    (c, idx) => (
                      <button
                        key={`${c}-${idx}`}
                        type="button"
                        onClick={() => updateStrip({ fillColor: c })}
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 rounded-md border ${
                          (current.fillColor || defaultFill).toLowerCase() === c.toLowerCase()
                            ? 'ring-2 ring-cyan-400 border-white'
                            : 'border-slate-600'
                        }`}
                        title={c}
                      />
                    )
                  )}
                  <input
                    type="color"
                    value={current.fillColor || defaultFill}
                    onChange={(e) => updateStrip({ fillColor: e.target.value })}
                    className="w-6 h-5 rounded border border-slate-700 bg-transparent cursor-pointer"
                    title="Custom fill color"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] text-slate-300 mb-1">
                  <span>Strip Border Color</span>
                  <span className="font-mono text-slate-400">{current.borderColor || defaultBorder}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['#09090B', '#FFFFFF', '#D4AF37', studioDesign.accentColor || '#067F92', '#94A3B8'].map(
                    (c, idx) => (
                      <button
                        key={`${c}-${idx}`}
                        type="button"
                        onClick={() => updateStrip({ borderColor: c })}
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 rounded-md border ${
                          (current.borderColor || defaultBorder).toLowerCase() === c.toLowerCase()
                            ? 'ring-2 ring-cyan-400 border-white'
                            : 'border-slate-600'
                        }`}
                        title={c}
                      />
                    )
                  )}
                  <input
                    type="color"
                    value={current.borderColor || defaultBorder}
                    onChange={(e) => updateStrip({ borderColor: e.target.value })}
                    className="w-6 h-5 rounded border border-slate-700 bg-transparent cursor-pointer"
                    title="Custom border color"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <span className="block text-[10px] text-slate-400 mb-1">Strip Width Span</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'inside', label: 'Inside Frame' },
                      { id: 'full', label: 'Full Width' },
                      { id: 'band', label: 'Center Band' },
                    ] as const
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => updateStrip({ span: sp.id })}
                      className={`py-1 px-1 rounded text-[10px] font-bold border ${
                        (current.span || 'inside') === sp.id
                          ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                  <span>Bold Border Width</span>
                  <span className="font-mono text-cyan-300">{current.borderWidth ?? 8}px</span>
                </div>
                <div className="flex items-center gap-1 min-w-0">
                  {[0, 4, 8, 14].map((bw) => (
                    <button
                      key={bw}
                      type="button"
                      onClick={() => updateStrip({ borderWidth: bw })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                        (current.borderWidth ?? 8) === bw
                          ? 'bg-purple-600 border-purple-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {bw === 0 ? 'None' : bw === 8 ? 'Bold' : `${bw}px`}
                    </button>
                  ))}
                  <input
                    type="range"
                    min="0"
                    max="20"
                    step="2"
                    value={current.borderWidth ?? 8}
                    onChange={(e) => updateStrip({ borderWidth: Number(e.target.value) })}
                    className="min-w-0 flex-1 w-full accent-purple-400"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[10px] text-slate-300 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={Boolean(current.brightenDarkLogos)}
                onChange={(e) => updateStrip({ brightenDarkLogos: e.target.checked })}
                className="accent-cyan-400 rounded"
              />
              <span>Auto-lighten black logo ink (keeps colored marks intact on dark strips)</span>
            </label>

            <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>Strip Height</span>
                  <span className="font-mono text-cyan-300">{current.height || (isTop ? 265 : 210)}px</span>
                </div>
                <input
                  type="range"
                  min="130"
                  max={isTop ? 440 : 340}
                  step="5"
                  value={current.height || (isTop ? 265 : 210)}
                  onChange={(e) => updateStrip({ height: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>Up / Down Y</span>
                  <span className="font-mono text-cyan-300">{current.yOffset || 0}px</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  step="5"
                  value={current.yOffset || 0}
                  onChange={(e) => updateStrip({ yOffset: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>Radius</span>
                  <span className="font-mono text-cyan-300">{current.cornerRadius ?? 0}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="36"
                  step="2"
                  value={current.cornerRadius ?? 0}
                  onChange={(e) => updateStrip({ cornerRadius: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>

            {!isTop && (
              <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Logo Gap Spacing</span>
                    <span className="font-mono text-cyan-300">{current.logoGap ?? 44}px</span>
                  </div>
                  <input
                    type="range"
                    min="14"
                    max="100"
                    step="2"
                    value={current.logoGap ?? 44}
                    onChange={(e) => updateStrip({ logoGap: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Label Color</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={current.labelColor || '#F8FAFC'}
                      onChange={(e) => updateStrip({ labelColor: e.target.value })}
                      className="w-6 h-5 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    {current.labelColor && (
                      <button
                        type="button"
                        onClick={() => updateStrip({ labelColor: '' })}
                        className="text-[10px] text-slate-400 hover:text-white"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
          </>
        )}
      </div>
    );
  };

  const isSectionEnabled = (key: CertificateSectionKey) => {
    if (key === 'team' && studioDesign.showTeamLine === false) return false;
    return studioDesign.sections?.[key] !== false;
  };

  const setSectionEnabled = (key: CertificateSectionKey, enabled: boolean) => {
    const nextSections: CertificateSectionsMap = { ...(studioDesign.sections || {}) };
    if (enabled) {
      delete nextSections[key];
    } else {
      nextSections[key] = false;
    }
    if (key === 'team') {
      updateStudioFields({ sections: nextSections, showTeamLine: enabled });
      return;
    }
    updateStudioFields({ sections: nextSections });
  };

  const updateActiveTextStyleBlock = (
    blockKey: CertificateTextStyleKey,
    patch: Partial<CertificateTextBlockStyle>
  ) => {
    const baseMap = studioDesign.textStyles || {};
    const prevBlock = baseMap[blockKey] || {};
    updateStudioFields({
      textStyles: {
        ...baseMap,
        [blockKey]: { ...prevBlock, ...patch },
      },
    });
  };

  const renderLogoPositionControls = ({
    position,
    onPositionChange,
    xOffset,
    onXOffsetChange,
    yOffset,
    onYOffsetChange,
    scale,
    onScaleChange,
    accentClass = 'cyan',
  }: {
    position: CertificateLogoPlacement;
    onPositionChange: (pos: CertificateLogoPlacement) => void;
    xOffset: number;
    onXOffsetChange: (val: number) => void;
    yOffset: number;
    onYOffsetChange: (val: number) => void;
    scale: number;
    onScaleChange: (val: number) => void;
    accentClass?: 'cyan' | 'purple';
  }) => {
    const activeBtnCls =
      accentClass === 'purple'
        ? 'bg-purple-600/30 border-purple-400 text-white'
        : 'bg-cyan-600/30 border-cyan-400 text-white';
    const rangeCls = accentClass === 'purple' ? 'w-32 accent-purple-400' : 'w-32 accent-cyan-400';

    return (
      <div className="space-y-2 pt-1 text-xs">
        <div>
          <span className="text-[11px] text-slate-400 block mb-1">Logo Placement Alignment</span>
          <div className="grid grid-cols-3 gap-1">
            {(['top-left', 'top-center', 'top-right'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => onPositionChange(pos)}
                className={`py-1 rounded text-[10px] font-bold capitalize border ${
                  position === pos || position === pos.replace('top-', '')
                    ? activeBtnCls
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {pos.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-slate-400 text-[11px]">
          <span>X-Offset ({xOffset}px)</span>
          <input
            type="range"
            min="-600"
            max="600"
            step="10"
            value={xOffset}
            onChange={(e) => onXOffsetChange(Number(e.target.value))}
            className={rangeCls}
          />
        </div>

        <div className="flex items-center justify-between text-slate-400 text-[11px]">
          <span>Y-Offset ({yOffset}px)</span>
          <input
            type="range"
            min="-80"
            max="160"
            step="5"
            value={yOffset}
            onChange={(e) => onYOffsetChange(Number(e.target.value))}
            className={rangeCls}
          />
        </div>

        <div className="flex items-center justify-between text-slate-400 text-[11px]">
          <span>Scale ({scale.toFixed(1)}x)</span>
          <input
            type="range"
            min="0.4"
            max="1.8"
            step="0.1"
            value={scale}
            onChange={(e) => onScaleChange(Number(e.target.value))}
            className={rangeCls}
          />
        </div>
      </div>
    );
  };

  // Filtered participants, stakeholders & submissions
  const allParticipants = eventUsers.filter((u) => (u.category || 'PARTICIPANT') === 'PARTICIPANT');
  const allTeamStaff = eventUsers.filter((u) => u.category && u.category !== 'PARTICIPANT');
  const ticketEligibleUsers = eventUsers.filter((u) =>
    ['PARTICIPANT', 'MENTOR_JURY', 'TECHNICAL_COORDINATOR'].includes(u.category || 'PARTICIPANT')
  );

  // Event Ticket Metrics & Filtered List (Participants, Mentors/Jury & Tech Coordinators)
  const issuedTicketsCount = ticketEligibleUsers.filter(
    (p) => p.ticketStatus === 'ISSUED' || p.ticketStatus === 'CHECKED_IN'
  ).length;
  const requestedTicketsCount = ticketEligibleUsers.filter(
    (p) => p.ticketStatus === 'PENDING_APPROVAL'
  ).length;
  const checkedInCount = ticketEligibleUsers.filter((p) => p.ticketStatus === 'CHECKED_IN').length;
  const pendingTicketsCount = ticketEligibleUsers.length - issuedTicketsCount;
  const pendingSubmissionsCount = allParticipants.filter(
    (p) =>
      Boolean(p.submissionFileUrl || p.hasSubmissionFile || p.submissionGithubUrl || p.submittedAt) &&
      (!p.submissionStatus || p.submissionStatus === 'PENDING_REVIEW')
  ).length;
  const pendingTrackCertRequestsCount = eventCertRequests.filter(
    (cr) => cr.status === 'PENDING_APPROVAL'
  ).length;
  const pendingCertRequestsCount =
    allParticipants.filter((p) => p.certificateStatus === 'PENDING_APPROVAL').length +
    pendingTrackCertRequestsCount;
  const activeTicketUser =
    ticketEligibleUsers.find(
      (p) => (p.enrollmentId || p.id) === selectedTicketUserId || p.id === selectedTicketUserId
    ) ||
    ticketEligibleUsers[0] ||
    null;

  const ticketParticipants = ticketEligibleUsers
    .filter((p) => {
      const cat = p.category || 'PARTICIPANT';
      if (ticketRoleFilter !== 'ALL' && cat !== ticketRoleFilter) {
        return false;
      }

      const q = ticketSearch.trim().toLowerCase();
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.college && p.college.toLowerCase().includes(q)) ||
        (p.organization && p.organization.toLowerCase().includes(q)) ||
        (p.teamName && p.teamName.toLowerCase().includes(q)) ||
        p.email.toLowerCase().includes(q) ||
        (p.contact && p.contact.toLowerCase().includes(q)) ||
        (p.ticketId && p.ticketId.toLowerCase().includes(q));

      const isIssued = p.ticketStatus === 'ISSUED' || p.ticketStatus === 'CHECKED_IN';
      const matchF =
        ticketFilter === 'ALL' ||
        (ticketFilter === 'REQUESTED' && p.ticketStatus === 'PENDING_APPROVAL') ||
        (ticketFilter === 'ISSUED' && isIssued) ||
        (ticketFilter === 'CHECKED_IN' && p.ticketStatus === 'CHECKED_IN') ||
        (ticketFilter === 'PENDING' && !isIssued);

      return matchQ && matchF;
    })
    .sort((a, b) => {
      const rank = (st?: string) =>
        st === 'PENDING_APPROVAL' ? 0 : st === 'NOT_ISSUED' || !st ? 1 : st === 'REVOKED' ? 2 : 3;
      return rank(a.ticketStatus) - rank(b.ticketStatus);
    });

  const filteredParticipants = allParticipants.filter((p) => {
    const matchQuery =
      searchQuery === '' ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.teamName && p.teamName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.topicTitle && p.topicTitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
      p.email.toLowerCase().includes(searchQuery.toLowerCase());

    const matchRound =
      roundFilter === 'ALL' ||
      (roundFilter === 'SUBMITTED' && (p.submissionFileUrl || p.hasSubmissionFile || p.submissionGithubUrl)) ||
      (roundFilter === 'FINALIST' && p.isFinalist) ||
      (roundFilter === 'APPROVED' && p.certificateStatus === 'APPROVED');

    return matchQuery && matchRound;
  });

  // Leaderboard sorting: Rank (ascending) then Total Score (descending)
  const leaderboardUsers = [...allParticipants].sort((a, b) => {
    if (a.leaderboardRank && b.leaderboardRank) return a.leaderboardRank - b.leaderboardRank;
    if (a.leaderboardRank) return -1;
    if (b.leaderboardRank) return 1;
    return (b.leaderboardScore || 0) - (a.leaderboardScore || 0);
  });

  const filteredLeaderboardUsers = leaderboardUsers.filter((p) =>
    leaderboardFilter === 'CERT_REQUESTED'
      ? p.certificateStatus === 'PENDING_APPROVAL'
      : leaderboardFilter === 'APPROVED'
      ? p.certificateStatus === 'APPROVED'
      : true
  );

  const podiumFirst = leaderboardUsers[0];
  const podiumSecond = leaderboardUsers[1];
  const podiumThird = leaderboardUsers[2];

  return (
    <div className="bg-slate-950 border border-cyan-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-700 text-cyan-300 text-xs font-mono font-bold uppercase">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            {isSuperAdmin
              ? 'AVEERANEX SUPER ADMIN FULL COMMAND PORTAL'
              : isEvaluator
              ? 'AVEERANEX JURY & EVALUATOR PORTAL'
              : 'AVEERANEX EVENT HOST & COORDINATION PORTAL'}
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
            <span>{eventTitle}</span>
            {isLeaderboardPublished && (
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
                LIVE LEADERBOARD ACTIVE
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400">
            Dedicated Event Space: review PPT submissions, evaluate rounds of evaluation, manage live leaderboards, onboard participants, create event entry tickets, and issue verified certificates.
          </p>
          {isSuperAdmin && (
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <label
                htmlFor="super-admin-event-scope"
                className="text-[11px] font-mono font-bold uppercase text-amber-300"
              >
                Super Admin Event Scope:
              </label>
              <select
                id="super-admin-event-scope"
                value={superAdminEventScope}
                onChange={(e) => {
                  const val = e.target.value;
                  setSuperAdminEventScope(val);
                  fetchEventData(val);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-amber-500/40 text-xs font-semibold text-white focus:outline-none focus:border-amber-400"
              >
                <option value="__ALL__">All Platform Events</option>
                {availableEvents.map((ev) => (
                  <option key={ev} value={ev}>
                    {ev}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* WORKSPACE NAVIGATION TABS */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('LEADERBOARD')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'LEADERBOARD'
                ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-lg font-extrabold'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4 text-amber-950" />
            <span>Leaderboard</span>
          </button>

          <button
            onClick={() => setActiveTab('SUBMISSIONS')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'SUBMISSIONS'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>PPT Submissions &amp; Rounds</span>
          </button>

          {!isEvaluator && (
            <>
              <button
                onClick={() => setActiveTab('ONBOARD')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'ONBOARD'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Onboard ({allParticipants.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('TICKETS')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'TICKETS'
                    ? 'bg-gradient-to-r from-orange-500 to-rose-600 text-white shadow-lg'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
                }`}
              >
                <Ticket className="w-4 h-4" />
                <span>Event Tickets ({issuedTicketsCount}/{ticketEligibleUsers.length})</span>
                {requestedTicketsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-mono font-extrabold">
                    {requestedTicketsCount} Req
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('CERTIFICATES')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'CERTIFICATES'
                    ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span>Certificate Studio</span>
              </button>

              <button
                onClick={() => setActiveTab('EVENT_INFO')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'EVENT_INFO'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Event Space Setup</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* PARTICIPANT CERTIFICATE GENERATION & PREVIEW VISIBILITY CONTROL */}
      {!isEvaluator && (
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white">
                <Award className="w-4 h-4 text-purple-400" />
                Participant Certificate Generation &amp; Preview
              </span>
              {certificatesEnabled ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold uppercase">
                  ENABLED (Open for Participants)
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold uppercase">
                  DISABLED (Hidden from Participants)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {certificatesEnabled
                ? 'Participants in this event can currently preview and submit certificate generation requests.'
                : 'Certificate generation requests and certificate previews are hidden from Participants until you enable them.'}
            </p>
          </div>
          <button
            type="button"
            disabled={togglingCerts}
            onClick={handleToggleCertificateVisibility}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 whitespace-nowrap transition-all disabled:opacity-50 ${
              certificatesEnabled
                ? 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300'
                : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 shadow-lg shadow-emerald-950/30'
            }`}
          >
            {certificatesEnabled ? (
              <>
                <Ban className="w-4 h-4" />
                <span>{togglingCerts ? 'Updating...' : 'Disable Participant Certificates'}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{togglingCerts ? 'Updating...' : 'Enable Participant Certificates'}</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* PENDING PARTICIPANT APPROVALS OVERVIEW BAR (Host Admins & Event Coordinators) */}
      {!isEvaluator && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('TICKETS');
              setTicketFilter('REQUESTED');
            }}
            className={`p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
              requestedTicketsCount > 0
                ? 'bg-orange-950/25 border-orange-500/45 hover:border-orange-400'
                : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 text-[#FF5722] flex items-center justify-center shrink-0">
                <Ticket className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase text-orange-300">
                  Block 1 Queue
                </div>
                <div className="text-xs font-bold text-white truncate">
                  Entry Ticket Requests
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-mono font-extrabold shrink-0 ${
                requestedTicketsCount > 0
                  ? 'bg-amber-500 text-slate-950 animate-pulse'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {requestedTicketsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('SUBMISSIONS');
              setRoundFilter('SUBMITTED');
            }}
            className={`p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
              pendingSubmissionsCount > 0
                ? 'bg-cyan-950/25 border-cyan-500/45 hover:border-cyan-400'
                : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase text-cyan-300">
                  Block 2 Queue
                </div>
                <div className="text-xs font-bold text-white truncate">
                  Submissions to Review
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-mono font-extrabold shrink-0 ${
                pendingSubmissionsCount > 0
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {pendingSubmissionsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('LEADERBOARD');
              setLeaderboardFilter('CERT_REQUESTED');
            }}
            className={`p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
              pendingCertRequestsCount > 0
                ? 'bg-emerald-950/25 border-emerald-500/45 hover:border-emerald-400'
                : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase text-emerald-300">
                  Block 3 Queue
                </div>
                <div className="text-xs font-bold text-white truncate">
                  Certificate Requests
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-mono font-extrabold shrink-0 ${
                pendingCertRequestsCount > 0
                  ? 'bg-emerald-500 text-slate-950 animate-pulse'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {pendingCertRequestsCount}
            </span>
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-cyan-950/70 border border-cyan-700 text-cyan-200 text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: LEADERBOARD & SCORING MATRIX                     */}
      {/* ======================================================== */}
      {activeTab === 'LEADERBOARD' && (
        <div className="space-y-6">
          {/* Action bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Live Event Leaderboard &amp; Grand Finals Standings</span>
              </h3>
              <p className="text-xs text-slate-400">
                Scores: Innovation (25) + Technical Prototype (25) + PPT / Pitch (25) + Impact (25) = Total (100).
              </p>
            </div>

            <div className="flex items-center gap-3">
              {!isEvaluator ? (
                <>
                  <button
                    onClick={handleToggleLeaderboard}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                      isLeaderboardPublished
                        ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300'
                        : 'bg-amber-500 text-slate-950 shadow-md font-extrabold hover:bg-amber-400'
                    }`}
                  >
                    <Trophy className="w-4 h-4" />
                    <span>{isLeaderboardPublished ? '✓ Leaderboard Published (Live)' : 'Publish Leaderboard to Participants'}</span>
                  </button>

                  <button
                    onClick={handleBulkApprove}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow flex items-center gap-1.5"
                  >
                    <Award className="w-4 h-4" />
                    <span>Bulk Issue Certificates</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300">
                  <span className={`w-2 h-2 rounded-full ${isLeaderboardPublished ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>{isLeaderboardPublished ? 'Leaderboard Live for Participants' : 'Draft Mode (Scoring in progress)'}</span>
                </div>
              )}
            </div>
          </div>

          {/* TOP 3 PODIUM DISPLAY */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 2nd Place Silver */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-700/80 text-center space-y-2 relative order-2 md:order-1">
              <div className="w-12 h-12 mx-auto rounded-full bg-slate-800 border-2 border-slate-400 flex items-center justify-center text-slate-300 font-extrabold text-lg shadow-lg">
                🥈
              </div>
              <span className="text-[11px] font-mono text-slate-400 uppercase font-bold tracking-wider">
                Rank 2 &bull; Silver Winner
              </span>
              <div className="font-extrabold text-white text-base truncate">
                {podiumSecond ? podiumSecond.teamName || podiumSecond.name : 'Awaiting Finalist'}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {podiumSecond ? podiumSecond.topicTitle || 'No project title' : 'Score Pending'}
              </div>
              <div className="text-xs font-mono font-bold text-cyan-300">
                Score: {podiumSecond?.leaderboardScore ? `${podiumSecond.leaderboardScore}/100` : 'Not evaluated'}
              </div>
              {!isEvaluator && podiumSecond && (
                <button
                  onClick={() =>
                    handleApproveParticipant(
                      podiumSecond.id,
                      'WINNER_2ND',
                      true,
                      podiumSecond.enrollmentId
                    )
                  }
                  className="w-full mt-2 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold border border-slate-600"
                >
                  Issue Silver Winner Certificate
                </button>
              )}
            </div>

            {/* 1st Place Gold (Center / Prominent) */}
            <div className="p-6 rounded-2xl bg-gradient-to-b from-amber-950/40 via-slate-900 to-slate-950 border-2 border-amber-500/80 text-center space-y-2 relative shadow-2xl shadow-amber-950/50 order-1 md:order-2 -translate-y-1">
              <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-b from-amber-400 to-yellow-600 border-2 border-yellow-200 flex items-center justify-center text-slate-950 font-extrabold text-xl shadow-xl">
                🥇
              </div>
              <span className="text-xs font-mono text-amber-400 uppercase font-extrabold tracking-wider">
                Champion &bull; 1st Place Gold Winner
              </span>
              <div className="font-black text-white text-lg truncate">
                {podiumFirst ? podiumFirst.teamName || podiumFirst.name : 'Awaiting Champion'}
              </div>
              <div className="text-xs text-slate-300 truncate">
                {podiumFirst ? podiumFirst.topicTitle || 'No project title' : 'Score Pending'}
              </div>
              <div className="text-sm font-mono font-black text-amber-400">
                Score: {podiumFirst?.leaderboardScore ? `${podiumFirst.leaderboardScore}/100` : 'Not evaluated'}
              </div>
              {!isEvaluator && podiumFirst && (
                <button
                  onClick={() =>
                    handleApproveParticipant(
                      podiumFirst.id,
                      'WINNER_1ST',
                      true,
                      podiumFirst.enrollmentId
                    )
                  }
                  className="w-full mt-2 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-extrabold shadow-lg"
                >
                  Issue Champion Gold Certificate
                </button>
              )}
            </div>

            {/* 3rd Place Bronze */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-amber-800/60 text-center space-y-2 relative order-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-amber-950/80 border-2 border-amber-700 flex items-center justify-center text-amber-400 font-extrabold text-lg shadow-lg">
                🥉
              </div>
              <span className="text-[11px] font-mono text-amber-500 uppercase font-bold tracking-wider">
                Rank 3 &bull; Bronze Winner
              </span>
              <div className="font-extrabold text-white text-base truncate">
                {podiumThird ? podiumThird.teamName || podiumThird.name : 'Awaiting Finalist'}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {podiumThird ? podiumThird.topicTitle || 'No project title' : 'Score Pending'}
              </div>
              <div className="text-xs font-mono font-bold text-amber-400">
                Score: {podiumThird?.leaderboardScore ? `${podiumThird.leaderboardScore}/100` : 'Not evaluated'}
              </div>
              {!isEvaluator && podiumThird && (
                <button
                  onClick={() =>
                    handleApproveParticipant(
                      podiumThird.id,
                      'WINNER_3RD',
                      true,
                      podiumThird.enrollmentId
                    )
                  }
                  className="w-full mt-2 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold border border-amber-800/80"
                >
                  Issue Bronze Winner Certificate
                </button>
              )}
            </div>
          </div>

          {/* MULTI-TRACK / OPTION CERTIFICATE REQUESTS QUEUE */}
          {!isEvaluator && (
            <div className="rounded-2xl bg-slate-900/70 border border-emerald-500/30 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-emerald-950/20">
                <div>
                  <h4 className="text-xs font-mono uppercase font-bold text-emerald-300 flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-400" />
                    <span>
                      Track &amp; Option Certificate Requests ({eventCertRequests.length})
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Requests submitted by participants for Hackathon, Summit, Workshop, Conference, or custom event tracks.
                  </p>
                </div>
                {pendingTrackCertRequestsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkApproveCertRequests}
                    disabled={awardingId === 'bulk_requests'}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve All {pendingTrackCertRequestsCount} Track Requests</span>
                  </button>
                )}
              </div>

              {eventCertRequests.length === 0 ? (
                <div className="p-4 text-[11px] text-slate-400">
                  No separate track certificate requests yet. Create Certificate Options (Hackathon, Summit, Workshop, Conference) in{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('CERTIFICATES')}
                    className="text-purple-300 underline font-semibold"
                  >
                    Certificate Studio
                  </button>{' '}
                  so participants can request multiple certificates.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950/80 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                      <tr>
                        <th className="p-3">Participant</th>
                        <th className="p-3">Certificate Option / Track</th>
                        <th className="p-3">Affiliation &amp; Team</th>
                        <th className="p-3 text-center">Status / ID</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {eventCertRequests.map((cr) => (
                        <tr key={cr.id} className="hover:bg-slate-800/35">
                          <td className="p-3">
                            <div className="font-bold text-white">{cr.userName || 'Participant'}</div>
                            <div className="text-[10px] text-slate-400">{cr.userEmail}</div>
                          </td>
                          <td className="p-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/30 text-purple-200 font-bold text-[10px] mb-0.5">
                              {cr.optionType}
                            </span>
                            <div className="text-slate-200 font-semibold text-xs">{cr.optionLabel}</div>
                          </td>
                          <td className="p-3 text-[11px] text-slate-300">
                            <div>{cr.college || cr.organization || '—'}</div>
                            {cr.teamName && (
                              <div className="text-[10px] text-cyan-300 font-mono">Team: {cr.teamName}</div>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            {cr.status === 'APPROVED' ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                  APPROVED
                                </span>
                                {cr.certificateId && (
                                  <div className="text-[10px] font-mono text-cyan-300">{cr.certificateId}</div>
                                )}
                              </div>
                            ) : cr.status === 'REJECTED' ? (
                              <span className="inline-flex px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                                DECLINED
                              </span>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold animate-pulse">
                                PENDING APPROVAL
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {cr.status !== 'APPROVED' ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                <select
                                  value={reqAwardChoice[cr.id] || cr.awardLevel || 'PARTICIPATION'}
                                  onChange={(e) =>
                                    setReqAwardChoice((prev) => ({
                                      ...prev,
                                      [cr.id]: e.target.value as AwardLevel,
                                    }))
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-[10px] font-semibold outline-none"
                                  title="Assign award / position for this track request"
                                >
                                  <option value="PARTICIPATION">Participant</option>
                                  <option value="WINNER_1ST">1st Winner</option>
                                  <option value="WINNER_2ND">2nd Winner</option>
                                  <option value="WINNER_3RD">3rd Winner</option>
                                  <option value="RUNNER_4TH">4th Runner</option>
                                  <option value="RUNNER_5TH">5th Runner</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={awardingId === cr.id}
                                  onClick={() =>
                                    handleApproveCertRequest(
                                      cr.id,
                                      reqAwardChoice[cr.id] || cr.awardLevel || 'PARTICIPATION'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold disabled:opacity-50"
                                >
                                  Approve &amp; Issue
                                </button>
                                <button
                                  type="button"
                                  disabled={awardingId === cr.id}
                                  onClick={() =>
                                    handleRejectCertRequest(cr.id, 'Track participation could not be verified.')
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/60 text-rose-300 border border-slate-700 text-[10px] font-bold"
                                >
                                  Decline
                                </button>
                              </div>
                            ) : (
                              <a
                                href={`/verify/${cr.certificateId}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Verify ID</span>
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* LEADERBOARD TABLE */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-mono text-slate-400 uppercase font-bold">
                Complete Leaderboard Standings ({filteredLeaderboardUsers.length}/{leaderboardUsers.length} Teams)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL' as const, label: 'All' },
                  { id: 'CERT_REQUESTED' as const, label: `Cert Requested (${pendingCertRequestsCount})` },
                  { id: 'APPROVED' as const, label: 'Approved' },
                ].map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setLeaderboardFilter(flt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                      leaderboardFilter === flt.id
                        ? flt.id === 'CERT_REQUESTED'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 text-slate-400 font-mono text-[11px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Rank</th>
                    <th className="p-3.5">Team &amp; Leader</th>
                    <th className="p-3.5">Project Topic</th>
                    <th className="p-3.5">Round Reached</th>
                    <th className="p-3.5 text-center">Score (out of 100)</th>
                    <th className="p-3.5 text-center">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredLeaderboardUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No participants match this filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredLeaderboardUsers.map((p) => {
                      const idx = leaderboardUsers.findIndex(
                        (u) => (u.enrollmentId || u.id) === (p.enrollmentId || p.id)
                      );
                      const rankNum = p.leaderboardRank || (idx >= 0 ? idx + 1 : 1);
                      const suggestedAward: AwardLevel =
                        p.awardLevel && p.awardLevel !== 'PARTICIPATION'
                          ? p.awardLevel
                          : rankNum === 1
                          ? 'WINNER_1ST'
                          : rankNum === 2
                          ? 'WINNER_2ND'
                          : rankNum === 3
                          ? 'WINNER_3RD'
                          : 'PARTICIPATION';
                      return (
                        <tr key={p.enrollmentId || p.id} className="hover:bg-slate-800/40 transition-colors">
                          <td className="p-3.5 font-bold font-mono">
                            {rankNum === 1 ? (
                              <span className="inline-flex items-center gap-1 text-amber-400 font-extrabold">
                                🥇 #1
                              </span>
                            ) : rankNum === 2 ? (
                              <span className="inline-flex items-center gap-1 text-slate-300 font-extrabold">
                                🥈 #2
                              </span>
                            ) : rankNum === 3 ? (
                              <span className="inline-flex items-center gap-1 text-amber-600 font-extrabold">
                                🥉 #3
                              </span>
                            ) : (
                              <span className="text-slate-400">#{rankNum}</span>
                            )}
                          </td>

                          <td className="p-3.5">
                            <div className="font-bold text-white">{p.teamName || p.name}</div>
                            <div className="text-[11px] text-slate-400">{p.name} &bull; {p.college || 'Institution'}</div>
                            {(p.ticketStatus === 'CHECKED_IN' ||
                              p.ticketStatus === 'ISSUED' ||
                              p.ticketStatus === 'PENDING_APPROVAL') && (
                              <div className="mt-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                                    p.ticketStatus === 'CHECKED_IN'
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                      : p.ticketStatus === 'ISSUED'
                                      ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  }`}
                                >
                                  <Ticket className="w-2.5 h-2.5" />
                                  {p.ticketStatus === 'CHECKED_IN'
                                    ? 'Checked In'
                                    : p.ticketStatus === 'ISSUED'
                                    ? 'Ticket Approved'
                                    : 'Ticket Pending'}
                                </span>
                              </div>
                            )}
                          </td>

                          <td className="p-3.5 max-w-xs truncate text-slate-300">
                            {p.topicTitle || 'Topic submission pending'}
                          </td>

                          <td className="p-3.5">
                            <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-cyan-950/60 text-cyan-300 border border-cyan-800">
                              {p.submissionRound || 'Round 1: PPT'}
                            </span>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-amber-300">
                            {p.leaderboardScore !== undefined ? `${p.leaderboardScore}` : '-'}
                          </td>

                          <td className="p-3.5 text-center">
                            {p.certificateStatus === 'APPROVED' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" />
                                {p.awardLevel || 'APPROVED'}
                              </span>
                            ) : p.certificateStatus === 'PENDING_APPROVAL' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse">
                                Cert Requested
                              </span>
                            ) : p.certificateStatus === 'REJECTED' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                Declined
                              </span>
                            ) : (
                              <span className="text-slate-500 text-[11px]">Not Requested</span>
                            )}
                          </td>

                          <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={() => openScoringModal(p)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-cyan-900/60 text-cyan-300 border border-slate-700 text-[11px] font-semibold"
                            >
                              Score / Evaluate
                            </button>

                            {!isEvaluator && (
                              <>
                                <button
                                  type="button"
                                  disabled={awardingId === p.id}
                                  onClick={() => {
                                    setCertModalUser(p);
                                    setCertModalAward(suggestedAward);
                                    setCertModalIncludeParticipation(true);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  {awardingId === p.id
                                    ? 'Processing...'
                                    : p.certificateStatus === 'APPROVED'
                                    ? 'Change Award'
                                    : 'Award & Approve'}
                                </button>

                                {p.certificateStatus === 'PENDING_APPROVAL' && (
                                  <button
                                    type="button"
                                    disabled={awardingId === p.id}
                                    onClick={() => {
                                      setCertRejectUser(p);
                                      setCertRejectReason(
                                        p.rejectionReason ||
                                          'Project submission or participation criteria incomplete.'
                                      );
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/60 text-[11px] font-bold disabled:opacity-50"
                                  >
                                    Decline
                                  </button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: PPT SUBMISSIONS & ROUNDS REVIEW                   */}
      {/* ======================================================== */}
      {activeTab === 'SUBMISSIONS' && (
        <div className="space-y-6">
          {/* Header Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span>Participant Project &amp; PPT Submissions</span>
              </h3>
              <p className="text-xs text-slate-400">
                Review slide decks, evaluate round criteria, approve advancement to subsequent rounds or Grand Finale.
              </p>
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-mono">Filter:</span>
              {['ALL', 'SUBMITTED', 'FINALIST', 'APPROVED'].map((flt) => (
                <button
                  key={flt}
                  onClick={() => setRoundFilter(flt)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                    roundFilter === flt
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {flt}
                </button>
              ))}
            </div>
          </div>

          {/* Submissions List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredParticipants.map((p) => {
              const hasFile = Boolean(p.submissionFileUrl || p.hasSubmissionFile);
              const hasGithub = Boolean(p.submissionGithubUrl);
              const isDriveSubmission = Boolean(
                p.submissionFileUrl &&
                  /drive\.google\.com|docs\.google\.com/i.test(p.submissionFileUrl)
              );
              const resolvedDownloadUrl =
                p.submissionFileUrl ||
                `/api/submission/download?userId=${encodeURIComponent(p.id)}${
                  p.enrollmentId?.startsWith('enr_')
                    ? `&enrollmentId=${encodeURIComponent(p.enrollmentId)}`
                    : ''
                }`;

              return (
                <div
                  key={p.enrollmentId || p.id}
                  className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 transition-all space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-400 font-bold">
                        {p.submissionRound || 'Round 1: Abstract & PPT'}
                      </span>
                      <h4 className="text-base font-bold text-white mt-1.5">{p.teamName || p.name}</h4>
                      <p className="text-xs text-slate-400">{p.name} &bull; {p.college || 'Institution'}</p>
                    </div>

                    <div className="shrink-0 text-right space-y-1">
                      <div>
                        {p.submissionStatus === 'ROUND_1_APPROVED' ? (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-[10px] font-bold">
                            ✓ PPT Approved
                          </span>
                        ) : p.submissionStatus === 'FINALIST' ? (
                          <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                            🏆 Grand Finalist
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-[10px] font-bold">
                            Under Evaluation
                          </span>
                        )}
                      </div>
                      {(p.ticketStatus === 'CHECKED_IN' ||
                        p.ticketStatus === 'ISSUED' ||
                        p.ticketStatus === 'PENDING_APPROVAL') && (
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${
                              p.ticketStatus === 'CHECKED_IN'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : p.ticketStatus === 'ISSUED'
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            <Ticket className="w-2.5 h-2.5" />
                            {p.ticketStatus === 'CHECKED_IN'
                              ? 'Checked In'
                              : p.ticketStatus === 'ISSUED'
                              ? 'Ticket Approved'
                              : 'Ticket Pending'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Topic Synopsis */}
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs space-y-1">
                    <div className="font-semibold text-white">{p.topicTitle || 'No project title specified'}</div>
                    <div className="text-slate-400 line-clamp-2">{p.submissionNotes || 'No submission synopsis provided.'}</div>
                  </div>

                  {/* Submission Files & Links */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {hasFile ? (
                      <a
                        href={resolvedDownloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                      >
                        {isDriveSubmission ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isDriveSubmission
                            ? `Open in Google Drive (${p.submissionFileType || 'PDF/PPT'})`
                            : `Download Presentation (${p.submissionFileType || 'PPT'})`}
                        </span>
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-500 italic">No presentation file uploaded yet</span>
                    )}

                    {hasGithub && (
                      <a
                        href={p.submissionGithubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>GitHub / Demo</span>
                      </a>
                    )}
                  </div>

                  {p.submissionFeedback && (
                    <div className="p-2.5 rounded-lg bg-slate-950 text-[11px] text-slate-300 border-l-2 border-cyan-500">
                      <span className="font-mono text-cyan-400 font-bold">Jury Remarks: </span>
                      {p.submissionFeedback}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                    <button
                      onClick={() => openReviewModal(p)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <span>Review / Feedback</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openScoringModal(p)}
                        className="px-3 py-1.5 rounded-xl bg-cyan-900/40 hover:bg-cyan-900/70 border border-cyan-700 text-cyan-300 text-xs font-bold"
                      >
                        Score (/100)
                      </button>

                      {!isEvaluator && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setCertModalUser(p);
                              setCertModalAward(p.awardLevel || 'PARTICIPATION');
                              setCertModalIncludeParticipation(true);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                          >
                            {p.certificateStatus === 'APPROVED' ? 'Change Award' : 'Award & Approve'}
                          </button>
                          {p.certificateStatus === 'PENDING_APPROVAL' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCertRejectUser(p);
                                setCertRejectReason(
                                  p.rejectionReason ||
                                    'Project submission or participation criteria incomplete.'
                                );
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/60 text-xs font-bold"
                            >
                              Decline Cert
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: PARTICIPANT & TEAM ONBOARDING                    */}
      {/* ======================================================== */}
      {activeTab === 'ONBOARD' && (
        <div className="space-y-6">
          {/* Sub Switcher */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white">Participant &amp; Team Onboarding Space</h3>
              <p className="text-xs text-slate-400">
                Enroll participants into &ldquo;{eventTitle}&rdquo; via single registration or bulk CSV paste.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setOnboardMode('SINGLE')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  onboardMode === 'SINGLE' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                Single Form
              </button>
              <button
                onClick={() => setOnboardMode('BULK')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  onboardMode === 'BULK' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                Bulk CSV Paste
              </button>
            </div>
          </div>

          {/* SINGLE ONBOARDING FORM */}
          {onboardMode === 'SINGLE' && (
            <form onSubmit={handleOnboardSingle} className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
              <h4 className="text-xs font-mono font-bold text-cyan-400 uppercase">Single Member Onboarding</h4>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={onboardName}
                    onChange={(e) => setOnboardName(e.target.value)}
                    placeholder="e.g. Anand Kumar"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">E-mail ID *</label>
                  <input
                    type="email"
                    required
                    value={onboardEmail}
                    onChange={(e) => setOnboardEmail(e.target.value)}
                    placeholder="anand@college.edu"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Role in Event *</label>
                  <select
                    value={onboardRole}
                    onChange={(e) => setOnboardRole(e.target.value as UserCategory)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  >
                    <option value="PARTICIPANT">Participant (Contestant)</option>
                    <option value="MENTOR_JURY">Mentor / Jury Evaluator</option>
                    <option value="TECHNICAL_COORDINATOR">Technical Coordinator</option>
                    <option value="EVENT_COORDINATOR">Event Coordinator</option>
                  </select>
                </div>

                {onboardRole === 'PARTICIPANT' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Team Name</label>
                      <input
                        type="text"
                        value={onboardTeamName}
                        onChange={(e) => setOnboardTeamName(e.target.value)}
                        placeholder="e.g. Code Knights"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Project Topic</label>
                      <input
                        type="text"
                        value={onboardTopic}
                        onChange={(e) => setOnboardTopic(e.target.value)}
                        placeholder="e.g. AI Powered Energy Optimization"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={onboardContact}
                    onChange={(e) => setOnboardContact(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">College / Organization</label>
                  <input
                    type="text"
                    value={onboardOrg}
                    onChange={(e) => setOnboardOrg(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Specialization / Domain</label>
                  <input
                    type="text"
                    value={onboardSpec}
                    onChange={(e) => setOnboardSpec(e.target.value)}
                    placeholder="AI / Web3 / Cloud"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={onboarding}
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow disabled:opacity-50"
                >
                  {onboarding ? 'Onboarding...' : 'Onboard Member to Event'}
                </button>
              </div>
            </form>
          )}

          {/* BULK CSV ONBOARDING FORM */}
          {onboardMode === 'BULK' && (
            <form onSubmit={handleOnboardBulk} className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
              <div>
                <h4 className="text-xs font-mono font-bold text-emerald-400 uppercase">Bulk Participant CSV Onboarding</h4>
                <p className="text-xs text-slate-400 mt-1">
                  Paste multi-line participant data. Format per line: <code className="text-cyan-300">Name, Email, Contact, TeamName, ProjectTopic</code>
                </p>
              </div>

              <textarea
                rows={6}
                required
                value={bulkCsvText}
                onChange={(e) => setBulkCsvText(e.target.value)}
                placeholder={`Rohan Verma, rohan@test.com, +91 9876543210, Alpha Coders, Autonomous Robotics\nPooja Sharma, pooja@test.com, +91 9123456780, Cyber Shields, Quantum Cryptography`}
                className="w-full p-4 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs outline-none focus:border-emerald-400"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={onboarding}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-bold text-xs shadow-lg disabled:opacity-50"
                >
                  {onboarding ? 'Processing Bulk Import...' : 'Import & Onboard All Participants'}
                </button>
              </div>
            </form>
          )}

          {/* ENROLLED ROSTER TABLE */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-white">
                Enrolled Participants &amp; Team Roster ({allParticipants.length} Participants, {allTeamStaff.length} Evaluators)
              </span>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search participants..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 font-mono text-[11px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Participant / Member</th>
                    <th className="p-3.5">Role</th>
                    <th className="p-3.5">Team Name</th>
                    <th className="p-3.5">Topic / Responsibility</th>
                    <th className="p-3.5">Contact</th>
                    <th className="p-3.5 text-right">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredParticipants.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/40">
                      <td className="p-3.5">
                        <div className="font-bold text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-400">{p.email}</div>
                      </td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-cyan-300">
                          {p.category}
                        </span>
                      </td>
                      <td className="p-3.5 font-semibold text-slate-300">{p.teamName || 'Individual'}</td>
                      <td className="p-3.5 max-w-xs truncate text-slate-400">{p.topicTitle || 'N/A'}</td>
                      <td className="p-3.5 font-mono text-slate-400">{p.contact || 'N/A'}</td>
                      <td className="p-3.5 text-right font-mono space-x-1.5">
                        {p.certificateStatus === 'APPROVED' ? (
                          <span className="text-emerald-400 font-bold">{p.certificateId}</span>
                        ) : (
                          <>
                            {p.certificateStatus === 'PENDING_APPROVAL' && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                                Cert Requested
                              </span>
                            )}
                            <button
                              onClick={() => handleApproveParticipant(p.id, 'PARTICIPATION')}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold border border-slate-700"
                            >
                              Approve
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB: EVENT ENTRY TICKETS STUDIO & PASS GENERATOR         */}
      {/* ======================================================== */}
      {activeTab === 'TICKETS' && !isEvaluator && (
        <div className="space-y-6">
          {/* Header & Bulk Ticket Actions Bar */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-orange-950/40 via-slate-900 to-rose-950/30 border border-orange-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#FF5722]" />
                <span>Event Entry Ticket Studio &amp; Attendee Passes</span>
              </h3>
              <p className="text-xs text-slate-300">
                Create and issue pre-designed event tickets placing each participant&apos;s <strong className="text-white">Registered Name</strong> and <strong className="text-cyan-300">Organization / Institution Name</strong> automatically.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Issued: {issuedTicketsCount}
                </span>
                {requestedTicketsCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold animate-pulse">
                    Requested: {requestedTicketsCount}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  Pending Issuance: {pendingTicketsCount}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Checked In: {checkedInCount}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyRegistrationLink}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedRegLink ? 'Copied Reg Link!' : `Copy ${eventType} Reg Link`}</span>
              </button>

              <a
                href="#bulk-ticket-generator-section"
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-orange-300 border border-orange-500/35 text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Bulk Upload Excel / CSV</span>
              </a>

              <button
                type="button"
                disabled={ticketActionId === 'bulk' || pendingTicketsCount === 0}
                onClick={() => handleBulkIssueTickets(false)}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF5722] to-amber-500 hover:brightness-110 text-white text-xs font-bold shadow-lg flex items-center gap-1.5 disabled:opacity-40 transition-all"
              >
                <Ticket className="w-4 h-4" />
                <span>
                  {ticketActionId === 'bulk'
                    ? 'Issuing Tickets...'
                    : `Issue All Pending Tickets (${pendingTicketsCount})`}
                </span>
              </button>

              {issuedTicketsCount > 0 && (
                <button
                  type="button"
                  disabled={ticketActionId === 'bulk'}
                  onClick={() => handleBulkIssueTickets(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all disabled:opacity-40"
                >
                  Update All Issued Tickets
                </button>
              )}
            </div>
          </div>

          {/* 12-Column Ticket Studio Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Controls Panel (4 cols) */}
            <div className="lg:col-span-4 space-y-4 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl">
              <div className="border-b border-slate-800 pb-2.5 flex items-center justify-between">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-orange-400" />
                  <span>Ticket Studio Controls</span>
                </h4>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-500/15 text-orange-300 border border-orange-500/30">
                  {eventType}
                </span>
              </div>

              {/* 3 Studio Sub-Tabs: Template | Fetch Fields | Details */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-bold">
                {(
                  [
                    { id: 'TEMPLATE', label: 'Template' },
                    { id: 'FIELDS', label: 'Fetch Fields' },
                    { id: 'DETAILS', label: 'Details' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setTicketStudioSubTab(st.id)}
                    className={`py-1.5 rounded-lg transition-all ${
                      ticketStudioSubTab === st.id
                        ? 'bg-gradient-to-r from-[#FF5722] to-amber-500 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* SUBTAB 1: TEMPLATE MODE (PRE-DESIGNED OR UPLOAD CUSTOM TEMPLATE) */}
              {ticketStudioSubTab === 'TEMPLATE' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Event Category / Format Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Event Category / Format
                    </label>
                    <select
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400 cursor-pointer"
                    >
                      {EVENT_TYPES.map((et) => (
                        <option key={et} value={et}>
                          {et}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Ticket Mode Switcher */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Ticket Template Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setTicketMode('preset')}
                        className={`p-2 rounded-xl text-xs font-bold border transition-all ${
                          ticketMode === 'preset'
                            ? 'bg-orange-500/20 border-orange-400 text-white shadow'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        Pre-Designed
                      </button>
                      <button
                        type="button"
                        onClick={() => setTicketMode('custom')}
                        className={`p-2 rounded-xl text-xs font-bold border transition-all ${
                          ticketMode === 'custom'
                            ? 'bg-cyan-500/20 border-cyan-400 text-white shadow'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        Upload Custom
                      </button>
                    </div>
                  </div>

                  {ticketMode === 'preset' ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Pre-Designed Ticket Style
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'riseup', label: 'RISEUP Dark' },
                            { id: 'royal', label: 'Royal Gold' },
                            { id: 'light', label: 'Clean Light' },
                            { id: 'emerald', label: 'Tech Emerald' },
                          ].map((th) => (
                            <button
                              key={th.id}
                              type="button"
                              onClick={() => setTicketTheme(th.id as TicketTheme)}
                              className={`p-2 rounded-xl text-xs font-bold border transition-all ${
                                ticketTheme === th.id
                                  ? 'bg-orange-500/20 border-orange-400 text-white shadow'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {th.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {customLogoUrl && (
                        <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs">
                          <span className="text-slate-300 font-semibold">Show Host Logo on Ticket</span>
                          <input
                            type="checkbox"
                            checked={includeHostLogoOnTicket}
                            onChange={(e) => setIncludeHostLogoOnTicket(e.target.checked)}
                            className="accent-orange-500 w-4 h-4"
                          />
                        </label>
                      )}
                    </>
                  ) : (
                    <div className="space-y-3 p-3 rounded-xl bg-slate-950 border border-cyan-500/30">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Host Custom Template</span>
                        </span>
                        {customTicketTemplateUrl && (
                          <button
                            type="button"
                            onClick={() => setCustomTicketTemplateUrl('')}
                            className="text-[10px] text-rose-400 hover:text-rose-300 font-semibold"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <input
                          type="file"
                          id="customTicketBgFile"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = await compressImageToDataUrl(file, 1600, 'image/jpeg');
                              setCustomTicketTemplateUrl(url);
                            }
                          }}
                        />
                        <label
                          htmlFor="customTicketBgFile"
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{customTicketTemplateUrl ? 'Change Artwork' : 'Upload Artwork'}</span>
                        </label>
                        {customTicketTemplateUrl && (
                          <span className="text-[11px] text-emerald-400 font-mono font-bold">✓ Loaded</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Recommended size: 2200 &times; 860 px (~2.5:1 ratio, PNG/JPG/WebP). Fetched participant details &amp; QR overlay cleanly on top.
                      </p>

                      {/* Overlay Card Style */}
                      <div>
                        <label className="block text-[11px] text-slate-300 font-semibold mb-1">
                          Attendee Overlay Style
                        </label>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'dark-glass', label: 'Dark Glass' },
                            { id: 'light-glass', label: 'Light Frost' },
                            { id: 'transparent', label: 'Text Only' },
                          ].map((ov) => (
                            <button
                              key={ov.id}
                              type="button"
                              onClick={() => setTicketOverlayStyle(ov.id as any)}
                              className={`py-1.5 rounded-lg text-[10px] font-bold border ${
                                ticketOverlayStyle === ov.id
                                  ? 'bg-cyan-600/30 border-cyan-400 text-white'
                                  : 'bg-slate-900 border-slate-800 text-slate-400'
                              }`}
                            >
                              {ov.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {ticketOverlayStyle === 'transparent' && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400 text-[11px]">Overlay Text Color</span>
                          <input
                            type="color"
                            value={ticketOverlayTextColor}
                            onChange={(e) => setTicketOverlayTextColor(e.target.value)}
                            className="w-7 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                          />
                        </div>
                      )}

                      {/* Overlay Positioning Sliders */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Overlay X ({ticketOverlayX}px)</span>
                          <input
                            type="range"
                            min="-60"
                            max="350"
                            step="10"
                            value={ticketOverlayX}
                            onChange={(e) => setTicketOverlayX(Number(e.target.value))}
                            className="w-32 accent-cyan-400"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Overlay Y ({ticketOverlayY}px)</span>
                          <input
                            type="range"
                            min="-110"
                            max="140"
                            step="10"
                            value={ticketOverlayY}
                            onChange={(e) => setTicketOverlayY(Number(e.target.value))}
                            className="w-32 accent-cyan-400"
                          />
                        </div>
                      </div>

                      {/* QR Code Position */}
                      <div>
                        <label className="block text-[11px] text-slate-300 font-semibold mb-1">
                          QR Code Placement
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          {[
                            { id: 'right', label: 'Right Panel' },
                            { id: 'bottom-right', label: 'Bottom Right' },
                            { id: 'bottom-left', label: 'Bottom Left' },
                            { id: 'hidden', label: 'Hidden' },
                          ].map((qp) => (
                            <button
                              key={qp.id}
                              type="button"
                              onClick={() => setTicketQrPosition(qp.id as any)}
                              className={`py-1 rounded-lg text-[10px] font-bold border ${
                                ticketQrPosition === qp.id
                                  ? 'bg-cyan-600/30 border-cyan-400 text-white'
                                  : 'bg-slate-900 border-slate-800 text-slate-400'
                              }`}
                            >
                              {qp.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SUBTAB 2: SYSTEMATIC PARTICIPANT REGISTRATION FIELD FETCHER */}
              {ticketStudioSubTab === 'FIELDS' && (
                <div className="space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-300 font-semibold">
                      Systematic Field Mapping ({ticketSelectedFields.length} active)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTicketSelectedFields(DEFAULT_TICKET_FIELDS)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-cyan-300"
                      >
                        Essential
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTicketSelectedFields([
                            'participantName',
                            'organizationName',
                            'eventType',
                            'teamName',
                            'email',
                            'contact',
                            'topicTitle',
                            'topicDomain',
                            'location',
                            'ticketId',
                            'qrCode',
                          ])
                        }
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-emerald-300"
                      >
                        Full Profile
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTicketSelectedFields(['participantName', 'organizationName', 'ticketId', 'qrCode'])
                        }
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300"
                      >
                        Minimal
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                    {(
                      [
                        {
                          key: 'participantName' as TicketFieldKey,
                          label: 'Registered Full Name',
                          sample: activeTicketUser?.name || guestTicketName || 'Pooja Sharma',
                        },
                        {
                          key: 'organizationName' as TicketFieldKey,
                          label: 'Organization / Institution',
                          sample:
                            activeTicketUser?.college ||
                            activeTicketUser?.organization ||
                            guestTicketOrg ||
                            'Vel Tech University',
                        },
                        {
                          key: 'eventType' as TicketFieldKey,
                          label: 'Event Format Badge',
                          sample: eventType,
                        },
                        {
                          key: 'teamName' as TicketFieldKey,
                          label: 'Team Name',
                          sample: activeTicketUser?.teamName || 'Neural Nexians',
                        },
                        {
                          key: 'email' as TicketFieldKey,
                          label: 'Email ID',
                          sample: activeTicketUser?.email || 'participant@example.com',
                        },
                        {
                          key: 'contact' as TicketFieldKey,
                          label: 'Contact Phone',
                          sample: activeTicketUser?.contact || '+91 9876543210',
                        },
                        {
                          key: 'topicTitle' as TicketFieldKey,
                          label: 'Project / Session Topic',
                          sample: activeTicketUser?.topicTitle || 'Edge AI Diagnostics',
                        },
                        {
                          key: 'topicDomain' as TicketFieldKey,
                          label: 'Domain / Track',
                          sample: activeTicketUser?.topicDomain || 'AI / Machine Learning',
                        },
                        {
                          key: 'location' as TicketFieldKey,
                          label: 'City / State',
                          sample:
                            [activeTicketUser?.location, activeTicketUser?.state]
                              .filter(Boolean)
                              .join(', ') || 'Bengaluru, Karnataka',
                        },
                        {
                          key: 'ticketId' as TicketFieldKey,
                          label: 'Unique Ticket ID',
                          sample: activeTicketUser?.ticketId || 'AVX-TKT-2026-4821A',
                        },
                        {
                          key: 'qrCode' as TicketFieldKey,
                          label: 'Scannable Entry QR Code',
                          sample: 'Public Verification Link',
                        },
                      ]
                    ).map((item) => {
                      const checked = ticketSelectedFields.includes(item.key);
                      return (
                        <label
                          key={item.key}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all text-xs ${
                            checked
                              ? 'bg-orange-500/10 border-orange-500/40 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTicketField(item.key)}
                            className="accent-orange-500 mt-0.5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[11px]">{item.label}</div>
                            <div className="text-[10px] text-cyan-300/80 font-mono truncate">
                              Fetched: {item.sample}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SUBTAB 3: EVENT TICKET DETAILS & WALK-IN PASS */}
              {ticketStudioSubTab === 'DETAILS' && (
                <div className="space-y-3 animate-in fade-in duration-150">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Pass Type / Access Badge
                    </label>
                    <div className="flex flex-wrap gap-1 mb-1.5">
                      {[
                        'PARTICIPANT PASS',
                        'WORKSHOP PASS',
                        'DELEGATE PASS',
                        'SUMMIT PASS',
                        'FINALIST PASS',
                        'VIP PASS',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setTicketPassType(preset)}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                            ticketPassType === preset
                              ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={ticketPassType}
                      onChange={(e) => setTicketPassType(e.target.value)}
                      placeholder="PARTICIPANT PASS"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Event Date &amp; Reporting Time
                    </label>
                    <input
                      type="text"
                      value={ticketEventDate}
                      onChange={(e) => setTicketEventDate(e.target.value)}
                      placeholder="15 Dec 2026 • 09:00 AM"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Event Venue / Mode
                    </label>
                    <input
                      type="text"
                      value={ticketVenue}
                      onChange={(e) => setTicketVenue(e.target.value)}
                      placeholder="Main Auditorium / Online Event Space"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Entry Gate / Zone
                    </label>
                    <input
                      type="text"
                      value={ticketGate}
                      onChange={(e) => setTicketGate(e.target.value)}
                      placeholder="Gate A • Main Entry"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Custom Entry Note / Instructions
                    </label>
                    <input
                      type="text"
                      value={ticketCustomNote}
                      onChange={(e) => setTicketCustomNote(e.target.value)}
                      placeholder="e.g. Carry College / Employee ID Card"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>

                  {/* Quick Custom / Walk-in Guest Pass Section */}
                  <div className="pt-2 border-t border-slate-800 space-y-2.5">
                    <label className="flex items-center justify-between cursor-pointer text-xs">
                      <span className="font-semibold text-slate-300">Quick Custom / Walk-in Pass</span>
                      <input
                        type="checkbox"
                        checked={useCustomGuestTicket}
                        onChange={(e) => setUseCustomGuestTicket(e.target.checked)}
                        className="accent-orange-500 w-4 h-4"
                      />
                    </label>

                    {useCustomGuestTicket && (
                      <div className="space-y-2 p-3 rounded-xl bg-slate-950 border border-slate-800 animate-in fade-in duration-150">
                        <input
                          type="text"
                          value={guestTicketName}
                          onChange={(e) => setGuestTicketName(e.target.value)}
                          placeholder="Attendee Full Name"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                        />
                        <input
                          type="text"
                          value={guestTicketOrg}
                          onChange={(e) => setGuestTicketOrg(e.target.value)}
                          placeholder="Organization / Institution Name"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                        />
                        <input
                          type="text"
                          value={guestTicketTeam}
                          onChange={(e) => setGuestTicketTeam(e.target.value)}
                          placeholder="Team Name (Optional)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider font-mono">
                  Event Social Handles (Optional — Shared with Tickets)
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                    <Linkedin className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>LinkedIn Page URL or @handle (Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={ticketSocialLinkedin}
                    onChange={(e) => setTicketSocialLinkedin(e.target.value)}
                    placeholder="e.g. https://linkedin.com/company/aveeranex or @aveeranex"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                    <Instagram className="w-3.5 h-3.5 text-[#fb7185]" />
                    <span>Instagram Handle or URL (Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={ticketSocialInstagram}
                    onChange={(e) => setTicketSocialInstagram(e.target.value)}
                    placeholder="e.g. @aveeranex or https://instagram.com/aveeranex"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-[#fb7185]"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-800">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Host Approval / Entry Remarks <span className="text-slate-500">(Optional — sent to participant)</span>
                </label>
                <input
                  type="text"
                  value={ticketApprovalRemarks}
                  onChange={(e) => setTicketApprovalRemarks(e.target.value)}
                  placeholder="e.g. Approved for Hall A • Bring Institution ID Card"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveTicketConfig}
                disabled={savingTicketConfig}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-bold transition-all disabled:opacity-50"
              >
                {savingTicketConfig ? 'Saving Settings...' : 'Save Ticket Template & Settings'}
              </button>
            </div>

            {/* Right Live Ticket Preview (8 cols) */}
            <div
              id="ticket-preview-anchor"
              className="lg:col-span-8 p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <span className="text-xs font-mono text-orange-400 uppercase font-bold flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Live Ticket Canvas Preview</span>
                  </span>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {useCustomGuestTicket ? (
                      <span>
                        Custom Walk-in Pass: <strong className="text-white">{guestTicketName || 'Attendee'}</strong> &bull;{' '}
                        <span className="text-cyan-300">{guestTicketOrg || 'Institution'}</span>
                      </span>
                    ) : activeTicketUser ? (
                      <span>
                        Attendee: <strong className="text-white">{activeTicketUser.name}</strong> &bull;{' '}
                        <span className="text-cyan-300">
                          {activeTicketUser.college || activeTicketUser.organization || 'Registered Institution'}
                        </span>
                      </span>
                    ) : (
                      <span>Sample Pre-Designed Ticket (Onboard participants to issue individual passes)</span>
                    )}
                  </div>
                </div>

                {!useCustomGuestTicket &&
                  activeTicketUser &&
                  activeTicketUser.ticketStatus !== 'ISSUED' &&
                  activeTicketUser.ticketStatus !== 'CHECKED_IN' && (
                    <button
                      type="button"
                      disabled={ticketActionId === activeTicketUser.id}
                      onClick={() =>
                        handleIssueTicket(activeTicketUser.id, activeTicketUser.enrollmentId)
                      }
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF5722] to-amber-500 hover:brightness-110 text-white text-xs font-bold shadow flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>
                        {ticketActionId === activeTicketUser.id
                          ? 'Issuing...'
                          : `Issue Ticket for ${activeTicketUser.name}`}
                      </span>
                    </button>
                  )}
              </div>

              <EventTicketCanvas
                participantName={
                  useCustomGuestTicket
                    ? guestTicketName || 'Walk-in Attendee'
                    : activeTicketUser?.name || 'Aarav Mehta'
                }
                organizationName={
                  useCustomGuestTicket
                    ? guestTicketOrg || 'Partner Institution'
                    : activeTicketUser?.college ||
                      activeTicketUser?.organization ||
                      hostUser.organization ||
                      hostUser.college ||
                      'Registered Institution'
                }
                eventName={eventTitle}
                ticketId={
                  useCustomGuestTicket
                    ? 'AVX-TKT-WALKIN-2026'
                    : activeTicketUser?.ticketId || 'AVX-TKT-PREVIEW'
                }
                ticketStatus={
                  useCustomGuestTicket
                    ? 'ISSUED'
                    : activeTicketUser?.ticketStatus || 'NOT_ISSUED'
                }
                passType={
                  useCustomGuestTicket
                    ? ticketPassType
                    : activeTicketUser?.ticketPassType ||
                      getDefaultPassTypeForCategory(activeTicketUser?.category)
                }
                eventDate={
                  useCustomGuestTicket
                    ? ticketEventDate
                    : activeTicketUser?.ticketEventDate || ticketEventDate
                }
                venue={ticketVenue}
                gate={ticketGate}
                attendanceMode={
                  useCustomGuestTicket ? undefined : activeTicketUser?.ticketAttendanceMode
                }
                teamName={
                  useCustomGuestTicket
                    ? guestTicketTeam || undefined
                    : activeTicketUser?.teamName
                }
                eventType={eventType}
                email={
                  useCustomGuestTicket
                    ? 'guest@aveeranex.com'
                    : activeTicketUser?.email
                }
                contact={
                  useCustomGuestTicket
                    ? '+91 9876543210'
                    : activeTicketUser?.contact
                }
                topicTitle={
                  useCustomGuestTicket
                    ? undefined
                    : activeTicketUser?.topicTitle
                }
                topicDomain={
                  useCustomGuestTicket
                    ? undefined
                    : activeTicketUser?.topicDomain
                }
                location={
                  useCustomGuestTicket
                    ? undefined
                    : [activeTicketUser?.location, activeTicketUser?.state]
                        .filter(Boolean)
                        .join(', ') || undefined
                }
                theme={ticketTheme}
                hostLogoUrl={includeHostLogoOnTicket && customLogoUrl ? customLogoUrl : undefined}
                ticketConfig={currentTicketConfig}
                isPreviewDraft={!useCustomGuestTicket && (!activeTicketUser || !activeTicketUser.ticketId)}
                onDownloadSuccess={() => {
                  confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
                }}
              />
            </div>
          </div>

          {/* Registered Attendees Ticket Registry Table */}
          <div className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search registered name, organization, email or Ticket ID..."
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'ALL' as const, label: 'All Roles' },
                      { id: 'PARTICIPANT' as const, label: 'Participants' },
                      { id: 'MENTOR_JURY' as const, label: 'Mentors / Jury' },
                      { id: 'TECHNICAL_COORDINATOR' as const, label: 'Tech Coordinators' },
                    ] as const
                  ).map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setTicketRoleFilter(rf.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                        ticketRoleFilter === rf.id
                          ? 'bg-cyan-600 text-white shadow'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', 'REQUESTED', 'PENDING', 'ISSUED', 'CHECKED_IN'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTicketFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                        ticketFilter === f
                          ? f === 'REQUESTED'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-orange-500 text-white'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {f === 'ALL'
                        ? 'All'
                        : f === 'REQUESTED'
                        ? `Requested (${requestedTicketsCount})`
                        : f === 'PENDING'
                        ? 'Pending Ticket'
                        : f === 'ISSUED'
                        ? 'Issued'
                        : 'Checked In'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 border-b border-slate-800 text-[11px] font-mono uppercase text-slate-400">
                    <tr>
                      <th className="p-3.5">Attendee &amp; Role</th>
                      <th className="p-3.5">Organization / Institution</th>
                      <th className="p-3.5 text-center">Ticket Status &amp; ID</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {ticketParticipants.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-500">
                          No registered attendees match your filter. Use the Onboard tab to add participants or staff.
                        </td>
                      </tr>
                    ) : (
                      ticketParticipants.map((p) => {
                        const isIssued = p.ticketStatus === 'ISSUED' || p.ticketStatus === 'CHECKED_IN';
                        const isRequested = p.ticketStatus === 'PENDING_APPROVAL';
                        const isCheckedIn = p.ticketStatus === 'CHECKED_IN';
                        const isSelected =
                          (activeTicketUser?.enrollmentId || activeTicketUser?.id) ===
                            (p.enrollmentId || p.id) && !useCustomGuestTicket;
                        const roleCat = p.category || 'PARTICIPANT';

                        return (
                          <tr
                            key={p.enrollmentId || p.id}
                            className={`hover:bg-slate-800/40 ${
                              isRequested ? 'bg-amber-950/15' : isSelected ? 'bg-orange-950/20' : ''
                            }`}
                          >
                            <td className="p-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-white">{p.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border ${
                                    roleCat === 'MENTOR_JURY'
                                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                      : roleCat === 'TECHNICAL_COORDINATOR'
                                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35'
                                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                  }`}
                                >
                                  {roleCat === 'MENTOR_JURY'
                                    ? 'Mentor / Jury'
                                    : roleCat === 'TECHNICAL_COORDINATOR'
                                    ? 'Tech Coord'
                                    : 'Participant'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[10px] border border-slate-700">
                                  {p.eventType || eventType}
                                </span>
                                {p.ticketAttendanceMode && (
                                  <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 font-mono text-[10px] border border-orange-500/30">
                                    {p.ticketAttendanceMode}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {p.teamName ? `${p.teamName} • ` : ''}
                                {p.email}
                                {p.contact ? ` • ${p.contact}` : ''}
                              </div>
                              {p.ticketEventDate && (
                                <div className="text-[10px] text-amber-300/90 font-mono mt-0.5">
                                  Dates: {p.ticketEventDate}
                                </div>
                              )}
                            </td>
                            <td className="p-3.5 text-slate-200 font-medium">
                              {p.college || p.organization || 'Registered Institution'}
                            </td>
                            <td className="p-3.5 text-center">
                              {isCheckedIn ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                  <UserCheck className="w-3 h-3" />
                                  {p.ticketId} (Checked In)
                                </span>
                              ) : isIssued ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                  <Ticket className="w-3 h-3" />
                                  {p.ticketId}
                                </span>
                              ) : isRequested ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                                  <Clock className="w-3 h-3" />
                                  Approval Requested
                                </span>
                              ) : p.ticketStatus === 'REVOKED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
                                  Declined / Revoked
                                </span>
                              ) : (
                                <span className="text-slate-500 text-[11px]">Not Issued</span>
                              )}
                            </td>
                            <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setUseCustomGuestTicket(false);
                                  setSelectedTicketUserId(p.enrollmentId || p.id);
                                  document.getElementById('ticket-preview-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold"
                              >
                                Preview &amp; Download
                              </button>

                              {isRequested ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={ticketActionId === p.id}
                                    onClick={() => handleIssueTicket(p.id, p.enrollmentId)}
                                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-[11px] font-bold disabled:opacity-50"
                                  >
                                    {ticketActionId === p.id ? 'Approving...' : 'Approve Ticket'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={ticketActionId === p.id}
                                    onClick={() => handleRevokeTicket(p.id, p.enrollmentId)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-700/60 text-[11px] font-bold disabled:opacity-50"
                                  >
                                    Decline
                                  </button>
                                </>
                              ) : !isIssued ? (
                                <button
                                  type="button"
                                  disabled={ticketActionId === p.id}
                                  onClick={() => handleIssueTicket(p.id, p.enrollmentId)}
                                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#FF5722] to-amber-500 hover:brightness-110 text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  {ticketActionId === p.id ? 'Creating...' : 'Create Ticket'}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={ticketActionId === p.id}
                                    onClick={() =>
                                      handleCheckInTicket(p.id, !isCheckedIn, p.enrollmentId)
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border disabled:opacity-50 ${
                                      isCheckedIn
                                        ? 'bg-slate-800 text-amber-300 border-slate-700 hover:bg-slate-700'
                                        : 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                                    }`}
                                  >
                                    {isCheckedIn ? 'Undo Check-In' : 'Check In'}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={ticketActionId === p.id}
                                    onClick={() => handleRevokeTicket(p.id, p.enrollmentId)}
                                    title="Revoke Ticket"
                                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-700/50 inline-flex items-center align-middle disabled:opacity-50"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <BulkTicketGeneratorPanel
            mode={isSuperAdmin ? 'SUPER_ADMIN' : 'HOST'}
            fixedEventName={isSuperAdmin ? undefined : (eventTitle || hostUser.assignedEvent)}
            fixedEventType={isSuperAdmin ? undefined : eventType}
            defaultVenue={ticketVenue}
            defaultEventDate={ticketEventDate}
            defaultGate={ticketGate}
            defaultTheme={ticketTheme}
            onGenerated={() => fetchEventData()}
          />
        </div>
      )}

      {/* ======================================================== */}
        {/* TAB 4: CERTIFICATE STUDIO & DESIGNER (CLEAN DRAFT)       */}
        {/* ======================================================== */}
        {activeTab === 'CERTIFICATES' && (
          <div className="space-y-5">
            {/* Participant Certificate Generation & Preview Switch inside Studio */}
            {!isEvaluator && (
              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Award className="w-4 h-4 text-purple-400 shrink-0" />
                  <span className="font-bold text-white">Participant Certificate View:</span>
                  {certificatesEnabled ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold uppercase">
                      ENABLED (Open for Participants)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold uppercase">
                      DISABLED (Hidden from Participants)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={togglingCerts}
                  onClick={handleToggleCertificateVisibility}
                  className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-all disabled:opacity-50 ${
                    certificatesEnabled
                      ? 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950'
                  }`}
                >
                  {certificatesEnabled ? (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      <span>{togglingCerts ? 'Updating...' : 'Disable Participant Certificates'}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{togglingCerts ? 'Updating...' : 'Enable Participant Certificates'}</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Clean Draft Instruction Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-950/70 via-slate-900 to-indigo-950/70 border border-purple-500/30 text-xs text-slate-300 space-y-1.5 shadow-xl">
              <div className="flex items-center gap-2 text-purple-300 font-bold font-mono uppercase tracking-wide">
                <Sparkles className="w-4 h-4 text-purple-400 animate-pulse" />
                <span>Clean Draft Mode Active &bull; Host &amp; Admin Customization Studio</span>
              </div>
              <p className="text-slate-300 leading-relaxed text-[11px]">
                This certificate begins as a <strong>neat and clean empty draft</strong> without pre-printed logos or hardcoded director signatures. You have complete flexibility to upload your institution/sponsor logos, move them anywhere, configure authorized signatories (Directors, Deans, HODs, Conveners) with transparent signatures, add custom free texts with vertical spacing control, and choose background and font color schemes. All event certificates maintain official platform attribution <span className="text-cyan-300 font-semibold font-mono">&quot;Powered by AVEERANEX (OPC) PRIVATE LIMITED&quot;</span> at the bottom.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Studio Controls Sidebar (5 cols) */}
              <div className="lg:col-span-5 space-y-4 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
                    <Palette className="w-4 h-4 text-purple-400" />
                    <span>Template Studio Controls</span>
                  </h3>
                  <button
                    type="button"
                    onClick={handleResetToCleanDraft}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-300 border border-slate-700 hover:border-rose-700/50 text-[10px] font-bold transition-all"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Draft</span>
                  </button>
                </div>

                {/* Participation & Track Certificate Options Designer */}
                <div className="p-3 rounded-xl bg-slate-950/90 border border-purple-500/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase text-purple-300">
                      Participation &amp; Track Options ({certificateOptions.length})
                    </span>
                    <div className="flex items-center gap-2">
                      {certificateOptions.length > 1 && (() => {
                        const targetToKeep =
                          activeOptionObj ||
                          [...certificateOptions].reverse().find((o) => o.enabled !== false && o.label.trim());
                        if (!targetToKeep) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => handleKeepOnlyOption(targetToKeep.id)}
                            title={`Remove all other options and keep only "${targetToKeep.label}"`}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"
                          >
                            {activeOptionObj ? 'Keep Only Selected' : 'Keep Last Enabled'}
                          </button>
                        );
                      })()}
                      <span className="text-[10px] text-slate-400 hidden sm:inline">
                        Master logos auto-sync
                      </span>
                    </div>
                  </div>

                  {/* Option / Track Pill Selector */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveOptionId('__MASTER__')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                        activeOptionId === '__MASTER__'
                          ? 'bg-cyan-600 text-white border-cyan-400 shadow'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                      }`}
                    >
                      Master Event Template
                    </button>
                    {certificateOptions.map((opt) => (
                      <div
                        key={opt.id}
                        className={`inline-flex items-center rounded-lg border text-[10px] font-bold transition-all ${
                          activeOptionId === opt.id
                            ? 'bg-purple-600 text-white border-purple-400 shadow'
                            : opt.enabled
                            ? 'bg-slate-900 text-purple-200 border-slate-700 hover:border-purple-500/50'
                            : 'bg-slate-900/50 text-slate-500 border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveOptionId(opt.id)}
                          className={`px-2.5 py-1 text-left ${!opt.enabled ? 'line-through' : ''}`}
                        >
                          <span>{opt.label.trim() || `${opt.optionType || 'Track'} Option`}</span>
                        </button>
                        <button
                          type="button"
                          title={`Delete "${opt.label.trim() || 'Option'}"`}
                          aria-label={`Delete ${opt.label.trim() || 'option'}`}
                          onClick={() => handleRemoveCertificateOption(opt.id)}
                          className="pr-1.5 pl-0.5 py-1 opacity-70 hover:opacity-100 hover:text-rose-300 transition-all"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Quick Add Track Presets */}
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-800/80">
                    <span className="text-[10px] text-slate-500 mr-0.5">+ Option:</span>
                    {(['Hackathon', 'Summit', 'Workshop', 'Conference', 'Tech Talks'] as const).map((presetType) => (
                      <button
                        key={presetType}
                        type="button"
                        onClick={() => handleAddCertificateOption(presetType)}
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-purple-950/60 border border-slate-700 hover:border-purple-500/50 text-[10px] font-semibold text-cyan-300"
                      >
                        +{presetType}
                      </button>
                    ))}
                  </div>

                  {/* Custom Option Builder */}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={newOptionCustomType}
                      onChange={(e) => setNewOptionCustomType(e.target.value)}
                      className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[10px] outline-none"
                    >
                      {CERTIFICATE_OPTION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newOptionCustomLabel}
                      onChange={(e) => setNewOptionCustomLabel(e.target.value)}
                      placeholder="Custom option label..."
                      className="min-w-0 flex-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[10px] outline-none focus:border-purple-400"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCertificateOption(newOptionCustomType, newOptionCustomLabel)}
                      className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold shrink-0"
                    >
                      Add
                    </button>
                  </div>

                  {/* Active Option Properties Bar */}
                  {activeOptionObj && (
                    <div className="p-2.5 rounded-lg bg-purple-950/35 border border-purple-500/30 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-purple-200 truncate">
                          Editing Option: {activeOptionObj.label}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {certificateOptions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleKeepOnlyOption(activeOptionObj.id)}
                              title="Remove all other track options and keep only this active option with its saved certificate model"
                              className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"
                            >
                              Keep Only This
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveCertificateOption(activeOptionObj.id)}
                            className="text-rose-400 hover:text-rose-300 text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={activeOptionObj.label}
                          onChange={(e) =>
                            handleUpdateCertificateOption(activeOptionObj.id, { label: e.target.value })
                          }
                          placeholder="Track / Certificate Name"
                          className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[11px] outline-none"
                        />
                        <select
                          value={activeOptionObj.optionType}
                          onChange={(e) =>
                            handleUpdateCertificateOption(activeOptionObj.id, { optionType: e.target.value })
                          }
                          className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[11px] outline-none"
                        >
                          {CERTIFICATE_OPTION_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeOptionObj.enabled !== false}
                            onChange={(e) =>
                              handleUpdateCertificateOption(activeOptionObj.id, { enabled: e.target.checked })
                            }
                            className="accent-emerald-400"
                          />
                          <span>Open for participant requests</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeOptionObj.inheritLogosFromBase !== false}
                            onChange={(e) =>
                              handleUpdateCertificateOption(activeOptionObj.id, {
                                inheritLogosFromBase: e.target.checked,
                              })
                            }
                            className="accent-purple-400"
                          />
                          <span>Inherit Master Logos &amp; Signatures</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sub-tab Navigation */}
                {(() => {
                  const hiddenSectionCount = CERTIFICATE_SECTION_DEFS.filter(
                    (s) => !isSectionEnabled(s.key)
                  ).length;
                  const customPdfCount =
                    (customUploadedTemplate?.enabled && customUploadedTemplate?.bgImageUrl ? 1 : 0) +
                    Object.values(roleTemplates || {}).filter(
                      (rt) => rt?.enabled && rt?.bgImageUrl
                    ).length +
                    certificateOptions.filter(
                      (o) => o.template?.customUploadedTemplate?.enabled && o.template?.customUploadedTemplate?.bgImageUrl
                    ).length;
                  return (
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('THEME')}
                        className={`py-1.5 rounded-lg transition-all ${
                          studioSubTab === 'THEME'
                            ? 'bg-purple-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Theme
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('LOGOS')}
                        className={`py-1.5 rounded-lg transition-all ${
                          studioSubTab === 'LOGOS'
                            ? 'bg-purple-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Logos
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('SIGNATURES')}
                        className={`py-1.5 rounded-lg transition-all ${
                          studioSubTab === 'SIGNATURES'
                            ? 'bg-purple-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Signatures
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('TEXTS')}
                        className={`py-1.5 rounded-lg transition-all ${
                          studioSubTab === 'TEXTS'
                            ? 'bg-purple-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Texts
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('CUSTOM_PDF')}
                        className={`py-1.5 rounded-lg transition-all flex items-center justify-center gap-1 ${
                          studioSubTab === 'CUSTOM_PDF'
                            ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white shadow'
                            : 'text-cyan-300 hover:text-white bg-cyan-950/30'
                        }`}
                      >
                        <span>Custom PDF</span>
                        {customPdfCount > 0 && (
                          <span className="px-1 rounded bg-emerald-500/25 text-emerald-300 text-[9px] font-mono">
                            {customPdfCount}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('SECTIONS')}
                        className={`py-1.5 rounded-lg transition-all flex items-center justify-center gap-1 ${
                          studioSubTab === 'SECTIONS'
                            ? 'bg-purple-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>Sections</span>
                        {hiddenSectionCount > 0 && (
                          <span className="px-1 rounded bg-amber-500/20 text-amber-300 text-[9px] font-mono">
                            -{hiddenSectionCount}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioSubTab('SOCIALS')}
                        className={`col-span-3 py-1.5 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                          studioSubTab === 'SOCIALS'
                            ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow'
                            : 'text-cyan-300 hover:text-white bg-slate-900/70'
                        }`}
                      >
                        <span>Social Media Links &amp; Share Caption</span>
                        {(socialShareConfig.links?.length || 0) > 0 && (
                          <span className="px-1.5 rounded bg-cyan-500/25 text-cyan-200 text-[9px] font-mono">
                            {socialShareConfig.links?.length}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })()}

                {/* SUBTAB 1: THEME & COLORS */}
                {studioSubTab === 'THEME' && (
                  <div className="space-y-4 animate-in fade-in duration-150">
                    {/* Orientation */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Certificate Orientation
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateStudioFields({ orientation: 'landscape' })}
                          className={`p-2.5 rounded-xl text-xs font-bold border transition-all ${
                            (studioDesign.orientation || 'landscape') === 'landscape'
                              ? 'bg-purple-600/30 border-purple-400 text-white shadow'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          Landscape (Horizontal)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStudioFields({ orientation: 'portrait' })}
                          className={`p-2.5 rounded-xl text-xs font-bold border transition-all ${
                            studioDesign.orientation === 'portrait'
                              ? 'bg-purple-600/30 border-purple-400 text-white shadow'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          Portrait (Vertical)
                        </button>
                      </div>
                    </div>

                    {/* Global Typography Font Family */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Certificate Typography Style
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { id: 'modern', label: 'Modern Sans' },
                          { id: 'royal', label: 'Royal Serif' },
                          { id: 'classic', label: 'Classic Editorial' },
                        ] as const).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => updateStudioFields({ fontStyle: f.id })}
                            className={`p-2 rounded-xl text-[11px] font-bold border transition-all ${
                              (studioDesign.fontStyle || 'modern') === f.id
                                ? 'bg-cyan-600/30 border-cyan-400 text-white shadow'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Background Theme */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Background Canvas Theme
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['classic', 'gold', 'silver', 'bronze', 'dark', 'white'] as const).map((bg) => (
                          <button
                            key={bg}
                            type="button"
                            onClick={() => updateStudioFields({ bgStyle: bg })}
                            className={`p-2 rounded-xl text-xs font-bold capitalize border transition-all ${
                              (studioDesign.bgStyle || 'classic') === bg
                                ? 'bg-purple-600/30 border-purple-400 text-white shadow'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {bg}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Background Color Picker */}
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">Custom Background Color</span>
                        <input
                          type="color"
                          value={studioDesign.customBgColor || '#FFFFFF'}
                          onChange={(e) => updateStudioFields({ customBgColor: e.target.value })}
                          className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {['#FFFFFF', '#0F172A', '#F8FAFC', '#1E1B4B', '#022C22', '#18181B'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateStudioFields({ customBgColor: c })}
                            style={{ backgroundColor: c }}
                            className="w-5 h-5 rounded-full border border-slate-600 hover:scale-110 transition-transform"
                            title={c}
                          />
                        ))}
                        {studioDesign.customBgColor && (
                          <button
                            type="button"
                            onClick={() => updateStudioFields({ customBgColor: '' })}
                            className="text-[10px] text-slate-500 hover:text-slate-300 ml-auto"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Typography Font Colors */}
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <span className="text-xs font-semibold text-slate-300 block">Typography Font Colors</span>
                      
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Title Font Color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={studioDesign.titleColor || (studioDesign.bgStyle === 'dark' ? '#FFFFFF' : '#0F172A')}
                            onChange={(e) => updateStudioFields({ titleColor: e.target.value })}
                            className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                          />
                          {studioDesign.titleColor && (
                            <button
                              type="button"
                              onClick={() => updateStudioFields({ titleColor: '' })}
                              className="text-[10px] text-slate-500 hover:text-slate-300"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Body Text Font Color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={studioDesign.bodyTextColor || (studioDesign.bgStyle === 'dark' ? '#CBD5E1' : '#334155')}
                            onChange={(e) => updateStudioFields({ bodyTextColor: e.target.value })}
                            className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                          />
                          {studioDesign.bodyTextColor && (
                            <button
                              type="button"
                              onClick={() => updateStudioFields({ bodyTextColor: '' })}
                              className="text-[10px] text-slate-500 hover:text-slate-300"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Accent / Ribbon Color</span>
                        <input
                          type="color"
                          value={studioDesign.accentColor || '#067F92'}
                          onChange={(e) => updateStudioFields({ accentColor: e.target.value })}
                          className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Certificate Frame Border Styling */}
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">
                          Certificate Frame Border Style
                        </span>
                        <button
                          type="button"
                          onClick={() => updateStudioFields({ borderConfig: {} })}
                          className="text-[10px] text-slate-400 hover:text-cyan-300"
                        >
                          Default
                        </button>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Outer Border Thickness</span>
                          <span className="font-mono text-cyan-300">
                            {studioDesign.borderConfig?.outerWidth ?? 14}px
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[0, 8, 14, 24, 34].map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() =>
                                updateStudioFields({
                                  borderConfig: {
                                    ...(studioDesign.borderConfig || {}),
                                    outerWidth: w,
                                  },
                                })
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                (studioDesign.borderConfig?.outerWidth ?? 14) === w
                                  ? 'bg-purple-600 border-purple-400 text-white'
                                  : 'bg-slate-900 border-slate-800 text-slate-400'
                              }`}
                            >
                              {w === 0 ? 'None' : w === 14 ? 'Std' : w === 24 ? 'Bold' : w === 34 ? 'Extra' : `${w}px`}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                        <div className="flex items-center justify-between">
                          <span>Outer Color</span>
                          <input
                            type="color"
                            value={studioDesign.borderConfig?.outerColor || studioDesign.accentColor || '#09090B'}
                            onChange={(e) =>
                              updateStudioFields({
                                borderConfig: {
                                  ...(studioDesign.borderConfig || {}),
                                  outerColor: e.target.value,
                                },
                              })
                            }
                            className="w-6 h-5 rounded border border-slate-700 bg-transparent cursor-pointer"
                          />
                        </div>
                        <label className="flex items-center gap-1.5 justify-end cursor-pointer">
                          <input
                            type="checkbox"
                            checked={studioDesign.borderConfig?.showInnerBorder !== false}
                            onChange={(e) =>
                              updateStudioFields({
                                borderConfig: {
                                  ...(studioDesign.borderConfig || {}),
                                  showInnerBorder: e.target.checked,
                                },
                              })
                            }
                            className="accent-purple-400 rounded"
                          />
                          <span>Show Inner Line</span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* SUBTAB 2: LOGO MANAGEMENT & POSITIONING */}
                {studioSubTab === 'LOGOS' && (
                  <div className="space-y-4 animate-in fade-in duration-150">
                    {/* Top Header Filled Strip Option */}
                    {renderLogoStripControls('top')}

                    {/* Primary Logo */}
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Primary Logo (Institution / Host)</span>
                        </span>
                        {customLogoUrl && (
                          <button
                            type="button"
                            onClick={() => setCustomLogoUrl('')}
                            className="text-[10px] text-rose-400 hover:text-rose-300"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          id="primaryLogoFile"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = await compressImageToDataUrl(file);
                              setCustomLogoUrl(url);
                            }
                          }}
                        />
                        <label
                          htmlFor="primaryLogoFile"
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{customLogoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                        </label>
                        {customLogoUrl && (
                          <span className="text-[11px] text-emerald-400 font-mono font-bold">✓ Loaded</span>
                        )}
                      </div>

                      {renderLogoPositionControls({
                        position: logoPosition,
                        onPositionChange: setLogoPosition,
                        xOffset: logoXOffset,
                        onXOffsetChange: setLogoXOffset,
                        yOffset: logoYOffset,
                        onYOffsetChange: setLogoYOffset,
                        scale: logoScale,
                        onScaleChange: setLogoScale,
                        accentClass: 'cyan',
                      })}
                    </div>

                    {/* Secondary Logo (Sponsors / Partners) */}
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-purple-400" />
                          <span>Secondary Logo (Sponsor / Partner)</span>
                        </span>
                        {secondaryLogoUrl && (
                          <button
                            type="button"
                            onClick={() => setSecondaryLogoUrl('')}
                            className="text-[10px] text-rose-400 hover:text-rose-300"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          id="secondaryLogoFile"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = await compressImageToDataUrl(file);
                              setSecondaryLogoUrl(url);
                            }
                          }}
                        />
                        <label
                          htmlFor="secondaryLogoFile"
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{secondaryLogoUrl ? 'Change Sponsor Logo' : 'Upload Sponsor Logo'}</span>
                        </label>
                        {secondaryLogoUrl && (
                          <span className="text-[11px] text-emerald-400 font-mono font-bold">✓ Loaded</span>
                        )}
                      </div>

                      {secondaryLogoUrl &&
                        renderLogoPositionControls({
                          position: secondaryLogoPosition,
                          onPositionChange: setSecondaryLogoPosition,
                          xOffset: secondaryLogoXOffset,
                          onXOffsetChange: setSecondaryLogoXOffset,
                          yOffset: secondaryLogoYOffset,
                          onYOffsetChange: setSecondaryLogoYOffset,
                          scale: secondaryLogoScale,
                          onScaleChange: setSecondaryLogoScale,
                          accentClass: 'purple',
                        })}
                    </div>

                    {/* Additional Logos (Co-Hosts / Sponsors / Departments) */}
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-cyan-400" />
                            <span>More Logos ({extraLogos.length}/{MAX_EXTRA_LOGOS})</span>
                          </span>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Add extra partner, department, club, or sponsor logos.
                          </p>
                        </div>

                        {extraLogos.length < MAX_EXTRA_LOGOS && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="file"
                              id="multiExtraLogoInput"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={async (e) => {
                                await handleUploadMultipleLogoEntries('extra', e.target.files);
                                e.target.value = '';
                              }}
                            />
                            <label
                              htmlFor="multiExtraLogoInput"
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                              title="Select multiple logo image files at once"
                            >
                              <Upload className="w-3 h-3" />
                              <span>Upload Multiple</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleAddLogoEntry('extra')}
                              className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Logo</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {extraLogos.length === 0 ? (
                        <div className="p-3 rounded-lg bg-slate-900/60 border border-dashed border-slate-800 text-center text-[11px] text-slate-400">
                          Need 3+ logos? Click <strong className="text-purple-300">+ Add Logo</strong> or{' '}
                          <strong className="text-cyan-300">Upload Multiple</strong> to place co-host, IEEE/club, or sponsor logos anywhere along the certificate header.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {extraLogos.map((logoItem, idx) => (
                            <div
                              key={logoItem.id}
                              className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800 shrink-0">
                                    Logo #{idx + 3}
                                  </span>
                                  <input
                                    type="text"
                                    value={logoItem.label || ''}
                                    onChange={(e) =>
                                      updateLogoInState(setExtraLogos, idx, { label: e.target.value })
                                    }
                                    placeholder={`Partner / Sponsor #${idx + 3}`}
                                    className="min-w-0 flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-white text-[11px] outline-none focus:border-purple-400"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeLogoInState(setExtraLogos, idx)}
                                  className="text-slate-500 hover:text-rose-400 p-1 shrink-0"
                                  title="Remove logo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <input
                                    type="file"
                                    id={`extraLogoFile_${logoItem.id}`}
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        const url = await compressImageToDataUrl(file, 600);
                                        updateLogoInState(setExtraLogos, idx, { imageUrl: url });
                                      }
                                    }}
                                  />
                                  <label
                                    htmlFor={`extraLogoFile_${logoItem.id}`}
                                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Upload className="w-3 h-3" />
                                    <span>{logoItem.imageUrl ? 'Change Image' : 'Upload Image'}</span>
                                  </label>
                                  {logoItem.imageUrl && (
                                    <span className="text-[10px] text-emerald-400 font-mono font-bold">
                                      ✓ Loaded
                                    </span>
                                  )}
                                </div>

                                {logoItem.imageUrl && (
                                  <img
                                    src={logoItem.imageUrl}
                                    alt={logoItem.label || `Logo ${idx + 3}`}
                                    className="h-7 max-w-[72px] object-contain rounded bg-white/95 px-1 py-0.5 border border-slate-700"
                                  />
                                )}
                              </div>

                              {logoItem.imageUrl &&
                                renderLogoPositionControls({
                                  position: logoItem.position || 'top-center',
                                  onPositionChange: (pos) =>
                                    updateLogoInState(setExtraLogos, idx, { position: pos }),
                                  xOffset: logoItem.xOffset || 0,
                                  onXOffsetChange: (val) =>
                                    updateLogoInState(setExtraLogos, idx, { xOffset: val }),
                                  yOffset: logoItem.yOffset || 0,
                                  onYOffsetChange: (val) =>
                                    updateLogoInState(setExtraLogos, idx, { yOffset: val }),
                                  scale: logoItem.scale ?? 0.9,
                                  onScaleChange: (val) =>
                                    updateLogoInState(setExtraLogos, idx, { scale: val }),
                                  accentClass: 'purple',
                                })}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Collaborators / Partners Bottom Logos Strip Below Signature Line */}
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-slate-200 block">
                            Bottom Partner Logos (Below Signature Line)
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {bottomLogos.length} / {MAX_BOTTOM_LOGOS} collaborators &amp; partners
                          </span>
                        </div>
                        {bottomLogos.length < MAX_BOTTOM_LOGOS && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="file"
                              id="multiBottomLogoInput"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={async (e) => {
                                await handleUploadMultipleLogoEntries('bottom', e.target.files);
                                e.target.value = '';
                              }}
                            />
                            <label
                              htmlFor="multiBottomLogoInput"
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                              title="Select multiple bottom collaborator logos at once"
                            >
                              <Upload className="w-3 h-3" />
                              <span>Upload Multiple</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleAddLogoEntry('bottom')}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Bottom Logo</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                        <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showBottomLogoDivider || bottomLogos.length > 0}
                            onChange={(e) => setShowBottomLogoDivider(e.target.checked)}
                            className="accent-cyan-400 rounded"
                          />
                          <span>Draw Divider Line Below Signature</span>
                        </label>
                        <input
                          type="text"
                          value={bottomLogosLabel}
                          onChange={(e) => setBottomLogosLabel(e.target.value)}
                          placeholder="Section title (e.g. COLLABORATORS & PARTNERS)"
                          className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] outline-none focus:border-cyan-400"
                        />
                      </div>

                      {/* Bottom Filled Strip Option */}
                      {renderLogoStripControls('bottom')}

                      {bottomLogos.length === 0 ? (
                        <div className="p-3 rounded-lg bg-slate-900/60 border border-dashed border-slate-800 text-center text-[11px] text-slate-400">
                          Draws a clean horizontal rule right below signatures with a dedicated strip for Collaborators, Technical Sponsors, &amp; Industry Partners.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {bottomLogos.map((logoItem, idx) => (
                            <div
                              key={logoItem.id}
                              className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 shrink-0">
                                    Bottom #{idx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={logoItem.label || ''}
                                    onChange={(e) =>
                                      updateLogoInState(setBottomLogos, idx, { label: e.target.value })
                                    }
                                    placeholder={`Collaborator #${idx + 1}`}
                                    className="min-w-0 flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-white text-[11px] outline-none focus:border-cyan-400"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeLogoInState(setBottomLogos, idx)}
                                  className="text-slate-500 hover:text-rose-400 p-1 shrink-0"
                                  title="Remove bottom logo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <input
                                    type="file"
                                    id={`bottomLogoFile_${logoItem.id}`}
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        const url = await compressImageToDataUrl(file, 440);
                                        updateLogoInState(setBottomLogos, idx, { imageUrl: url });
                                      }
                                    }}
                                  />
                                  <label
                                    htmlFor={`bottomLogoFile_${logoItem.id}`}
                                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Upload className="w-3 h-3" />
                                    <span>{logoItem.imageUrl ? 'Change Image' : 'Upload Image'}</span>
                                  </label>
                                  {logoItem.imageUrl && (
                                    <span className="text-[10px] text-emerald-400 font-mono font-bold">
                                      ✓ Loaded
                                    </span>
                                  )}
                                </div>
                                {logoItem.imageUrl && (
                                  <img
                                    src={logoItem.imageUrl}
                                    alt={logoItem.label || `Bottom Logo ${idx + 1}`}
                                    className="h-7 max-w-[72px] object-contain rounded bg-white/95 px-1 py-0.5 border border-slate-700"
                                  />
                                )}
                              </div>

                              {logoItem.imageUrl && (
                                <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
                                  <div>
                                    <div className="flex justify-between mb-0.5">
                                      <span>Scale</span>
                                      <span className="text-cyan-300 font-mono">{(logoItem.scale ?? 1.0).toFixed(1)}x</span>
                                    </div>
                                    <input
                                      type="range"
                                      min="0.5"
                                      max="1.6"
                                      step="0.1"
                                      value={logoItem.scale ?? 1.0}
                                      onChange={(e) =>
                                        updateLogoInState(setBottomLogos, idx, { scale: Number(e.target.value) })
                                      }
                                      className="w-full accent-cyan-400"
                                    />
                                  </div>
                                  <div>
                                    <div className="flex justify-between mb-0.5">
                                      <span>X-Pos</span>
                                      <span className="text-cyan-300 font-mono">{logoItem.xOffset || 0}</span>
                                    </div>
                                    <input
                                      type="range"
                                      min="-120"
                                      max="120"
                                      step="5"
                                      value={logoItem.xOffset || 0}
                                      onChange={(e) =>
                                        updateLogoInState(setBottomLogos, idx, { xOffset: Number(e.target.value) })
                                      }
                                      className="w-full accent-cyan-400"
                                    />
                                  </div>
                                  <div>
                                    <div className="flex justify-between mb-0.5">
                                      <span>Y-Pos</span>
                                      <span className="text-cyan-300 font-mono">{logoItem.yOffset || 0}</span>
                                    </div>
                                    <input
                                      type="range"
                                      min="-50"
                                      max="50"
                                      step="5"
                                      value={logoItem.yOffset || 0}
                                      onChange={(e) =>
                                        updateLogoInState(setBottomLogos, idx, { yOffset: Number(e.target.value) })
                                      }
                                      className="w-full accent-cyan-400"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUBTAB 3: AUTHORIZED SIGNATURES */}
                {studioSubTab === 'SIGNATURES' && (
                  <div className="space-y-3 animate-in fade-in duration-150">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">Authorized Signatories</span>
                      {signatures.length < 3 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleAddDirectorSignatoryPreset}
                            className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold inline-flex items-center gap-1"
                            title="Add Dr. Rajesh Kumar K V (Director) with signature"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>+ Director Preset</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddSignatory}
                            className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Signatory</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {signatures.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-950/80 border border-dashed border-slate-800 text-center space-y-2">
                        <span className="text-xs font-semibold text-slate-400 block">No signatories added yet</span>
                        <p className="text-[11px] text-slate-500">
                          Click <strong className="text-cyan-300">+ Director Preset</strong> for Dr. Rajesh Kumar K V or <strong className="text-purple-300">+ Add Signatory</strong> for custom Deans &amp; Conveners.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {signatures.map((sig, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 relative">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold font-mono text-purple-300">
                                Signatory #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSignatory(idx)}
                                className="text-slate-500 hover:text-rose-400 p-1"
                                title="Remove signatory"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <input
                              type="text"
                              placeholder="Full Name (e.g., Dr. Rajesh Kumar K V)"
                              value={sig.name}
                              onChange={(e) => handleUpdateSignatory(idx, { name: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                            />

                            <input
                              type="text"
                              placeholder="Designation / Title (e.g., Director - Future Tech Summit'26)"
                              value={sig.title}
                              onChange={(e) => handleUpdateSignatory(idx, { title: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="flex items-center gap-1">
                                {(['left', 'center', 'right'] as const).map((p) => (
                                  <button
                                    key={p}
                                    type="button"
                                    onClick={() => handleUpdateSignatory(idx, { position: p })}
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize border ${
                                      (sig.position || (idx === 0 ? 'left' : idx === 1 ? 'right' : 'center')) === p
                                        ? 'bg-purple-600/30 border-purple-400 text-white'
                                        : 'bg-slate-900 border-slate-800 text-slate-500'
                                    }`}
                                  >
                                    {p}
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {sig.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateSignatory(idx, {
                                        imageUrl: '',
                                      })
                                    }
                                    className="px-2 py-1 rounded bg-slate-900 hover:bg-rose-950/50 text-rose-300 border border-slate-700 text-[10px] font-semibold"
                                    title="Remove handwritten signature image (text only)"
                                  >
                                    Clear Sign
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateSignatory(idx, {
                                      imageUrl: '/assets/signature.png',
                                    })
                                  }
                                  className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-semibold"
                                  title="Use official Director transparent signature"
                                >
                                  Director Sign
                                </button>
                                <input
                                  type="file"
                                  id={`sigFile_${idx}`}
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      const url = await compressImageToDataUrl(file, 500);
                                      handleUpdateSignatory(idx, { imageUrl: url });
                                    }
                                    e.target.value = '';
                                  }}
                                />
                                <label
                                  htmlFor={`sigFile_${idx}`}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Upload className="w-2.5 h-2.5" />
                                  <span>{sig.imageUrl ? 'Change Sign' : 'Upload Sign (Optional)'}</span>
                                </label>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Official Stamp / Seal (Optional - Hidden Unless Explicitly Uploaded) */}
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-slate-200 block">
                            Official Seal / Stamp (Optional)
                          </span>
                          <span className="text-[10px] text-slate-400">
                            No automatic stamp is shown unless you upload one here.
                          </span>
                        </div>
                        {customStampUrl && (
                          <button
                            type="button"
                            onClick={() => setCustomStampUrl('')}
                            className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold"
                          >
                            Remove Stamp
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          id="customStampFile"
                          accept="image/*"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = await compressImageToDataUrl(file, 440);
                              if (url) setCustomStampUrl(url);
                            }
                            e.target.value = '';
                          }}
                        />
                        <label
                          htmlFor="customStampFile"
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{customStampUrl ? 'Change Stamp' : 'Upload Stamp / Seal'}</span>
                        </label>
                        {!customStampUrl && (
                          <button
                            type="button"
                            onClick={() => setCustomStampUrl('/assets/seal.png')}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 text-[11px] font-semibold"
                          >
                            Use Platform Seal
                          </button>
                        )}
                        {customStampUrl && (
                          <div className="flex items-center gap-2 ml-auto">
                            <span className="text-[11px] text-emerald-400 font-mono">✓ Stamp Active</span>
                            <img
                              src={customStampUrl}
                              alt="Uploaded stamp preview"
                              className="h-8 w-8 object-contain rounded bg-white/95 p-0.5 border border-slate-700"
                            />
                          </div>
                        )}
                      </div>

                      {customStampUrl && (
                        <div className="space-y-2 pt-2 border-t border-slate-800/80 text-[10px] text-slate-400">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="mr-1 font-semibold text-slate-300">Stamp Placement:</span>
                            {([
                              { id: 'beside-sig', label: 'Beside Sig #1' },
                              { id: 'left', label: 'Left' },
                              { id: 'center', label: 'Center' },
                              { id: 'right', label: 'Right' },
                            ] as const).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setStampPosition(opt.id)}
                                className={`px-2 py-0.5 rounded font-bold border ${
                                  stampPosition === opt.id
                                    ? 'bg-cyan-600/30 border-cyan-400 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <div className="flex justify-between mb-0.5">
                                <span>Scale</span>
                                <span className="text-cyan-300 font-mono">{stampScale.toFixed(1)}x</span>
                              </div>
                              <input
                                type="range"
                                min="0.5"
                                max="1.6"
                                step="0.1"
                                value={stampScale}
                                onChange={(e) => setStampScale(Number(e.target.value))}
                                className="w-full accent-cyan-400"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between mb-0.5">
                                <span>X-Offset</span>
                                <span className="text-cyan-300 font-mono">{stampXOffset}</span>
                              </div>
                              <input
                                type="range"
                                min="-250"
                                max="250"
                                step="10"
                                value={stampXOffset}
                                onChange={(e) => setStampXOffset(Number(e.target.value))}
                                className="w-full accent-cyan-400"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between mb-0.5">
                                <span>Y-Offset</span>
                                <span className="text-cyan-300 font-mono">{stampYOffset}</span>
                              </div>
                              <input
                                type="range"
                                min="-120"
                                max="120"
                                step="5"
                                value={stampYOffset}
                                onChange={(e) => setStampYOffset(Number(e.target.value))}
                                className="w-full accent-cyan-400"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUBTAB 4: FREE TEXTS, FONT SIZES, STYLES, POSITIONS & SPACING */}
                {studioSubTab === 'TEXTS' && (() => {
                  const visibleCustomTarget = resolveVisibleOverlayTarget();
                  const hasVisibleCustomPdf = Boolean(
                    visibleCustomTarget.slot?.enabled && visibleCustomTarget.slot?.bgImageUrl
                  );

                  const builtInTextControls = (
                    <div className="space-y-3">
                    {(() => {
                      const textSectionKeys: Array<{ key: CertificateSectionKey; shortLabel: string }> = [
                        { key: 'title', shortLabel: 'Main Title' },
                        { key: 'presentedTo', shortLabel: 'Intro Line' },
                        { key: 'name', shortLabel: 'Recipient Name' },
                        { key: 'ribbon', shortLabel: 'Ribbon Pill' },
                        { key: 'organization', shortLabel: 'Org / Univ' },
                        { key: 'body', shortLabel: 'Body Paragraph' },
                        { key: 'team', shortLabel: 'Team Line' },
                        { key: 'topic', shortLabel: 'Project Line' },
                        { key: 'issueDate', shortLabel: 'Issued Date' },
                        { key: 'footer', shortLabel: 'Footer Note' },
                      ];
                      const removedTextParts = textSectionKeys.filter((item) => !isSectionEnabled(item.key));
                      if (removedTextParts.length === 0) return null;
                      return (
                        <div className="p-2.5 rounded-xl bg-amber-950/25 border border-dashed border-amber-500/40 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-amber-300">
                              Deleted Parts ({removedTextParts.length}) — Click + Add to restore:
                            </span>
                            <button
                              type="button"
                              onClick={() => setStudioSubTab('SECTIONS')}
                              className="text-cyan-300 hover:underline font-semibold"
                            >
                              All Sections →
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {removedTextParts.map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => setSectionEnabled(item.key, true)}
                                className="px-2 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/70 text-[10px] font-bold flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add {item.shortLabel}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {isSectionEnabled('title') && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-slate-300">
                            Certificate Main Title
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-500">Enter = new line</span>
                            <button
                              type="button"
                              onClick={() => setSectionEnabled('title', false)}
                              title="Delete Main Title section"
                              className="px-1.5 py-0.5 rounded bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border border-rose-800/60 text-[10px] font-semibold flex items-center gap-1"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={studioDesign.customTitle || ''}
                          onChange={(e) => updateStudioFields({ customTitle: e.target.value })}
                          placeholder="CERTIFICATE OF PARTICIPATION"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs leading-relaxed outline-none focus:border-purple-400 resize-y"
                        />
                      </div>
                    )}

                    {(isSectionEnabled('presentedTo') || isSectionEnabled('ribbon')) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {isSectionEnabled('presentedTo') && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-semibold text-slate-300">
                                &quot;Presented To&quot; Intro Line
                              </label>
                              <button
                                type="button"
                                onClick={() => setSectionEnabled('presentedTo', false)}
                                title="Delete Intro Line"
                                className="px-1.5 py-0.5 rounded bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border border-rose-800/60 text-[10px] font-semibold flex items-center gap-0.5"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={studioDesign.presentedToLabel ?? 'This certificate is presented to'}
                              onChange={(e) => updateStudioFields({ presentedToLabel: e.target.value })}
                              placeholder="This certificate is presented to"
                              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                            />
                          </div>
                        )}

                        {isSectionEnabled('ribbon') && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-semibold text-slate-300">
                                Ribbon / Highlight Badge
                              </label>
                              <button
                                type="button"
                                onClick={() => setSectionEnabled('ribbon', false)}
                                title="Delete Ribbon Pill section"
                                className="px-1.5 py-0.5 rounded bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border border-rose-800/60 text-[10px] font-semibold flex items-center gap-0.5"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={studioDesign.customRibbonText || ''}
                              onChange={(e) => updateStudioFields({ customRibbonText: e.target.value })}
                              placeholder="Optional pill text (blank = none)"
                              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {isSectionEnabled('body') && (
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                          <label className="text-xs font-semibold text-slate-300">
                            Body Paragraph (Multi-Line Supported)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                updateStudioFields({
                                  customTitle: 'CERTIFICATE OF PARTICIPATION',
                                  presentedToLabel: 'This certificate is presented to',
                                  customRibbonText: '',
                                  customBodyText: `for participating in ${eventTitle || "Future Tech Summit ’26"}, held at ${
                                    hostUser.college || hostUser.organization || 'Woxsen University'
                                  } on ${eventDates && eventDates !== 'Upcoming' ? eventDates : '8–9 December 2026'}.\n\nAs part of the summit, the participant attended the Tech Talks and the hands-on workshop Agentic AI Using n8n, and participated in the Agentic X 2.0 Hackathon.`,
                                });
                              }}
                              className="px-2 py-0.5 rounded bg-cyan-950/70 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-800/80 text-[10px] font-semibold"
                            >
                              Load Multi-Line Workshop Layout
                            </button>
                            <button
                              type="button"
                              onClick={() => setSectionEnabled('body', false)}
                              title="Delete Body Paragraph section"
                              className="px-1.5 py-0.5 rounded bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border border-rose-800/60 text-[10px] font-semibold flex items-center gap-1"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                        <textarea
                          ref={bodyTextareaRef}
                          rows={5}
                          value={studioDesign.customBodyText || ''}
                          onChange={(e) => updateStudioFields({ customBodyText: e.target.value })}
                          placeholder={`Press Enter for separate lines and paragraphs.\nExample:\nfor participating in {event}, held on {dates}.\n\nAttended Tech Talks and hands-on Agentic AI Using n8n workshop.`}
                          className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs leading-relaxed outline-none focus:border-purple-400 resize-y whitespace-pre-wrap"
                        />
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          <span className="text-[10px] text-slate-500 mr-1">Insert Field:</span>
                          {[
                            { label: 'Name', token: '{name}' },
                            { label: 'Org / Univ', token: '{organization}' },
                            { label: 'Team', token: '{team}' },
                            { label: 'Event', token: '{event}' },
                            { label: 'Dates', token: '{dates}' },
                          ].map((chip) => (
                            <button
                              key={chip.token}
                              type="button"
                              onClick={() => insertBodyToken(chip.token)}
                              className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-cyan-300"
                            >
                              +{chip.token}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 px-1">
                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSectionEnabled('team')}
                          onChange={(e) => setSectionEnabled('team', e.target.checked)}
                          className="accent-purple-400 rounded"
                        />
                        <span>Show Team line (if exists)</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSectionEnabled('issueDate')}
                          onChange={(e) => setSectionEnabled('issueDate', e.target.checked)}
                          className="accent-purple-400 rounded"
                        />
                        <span>Show Issued Date line</span>
                      </label>
                    </div>

                    {isSectionEnabled('footer') && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-slate-300">
                            Footer / Accreditation Note (Multi-Line Supported)
                          </label>
                          <button
                            type="button"
                            onClick={() => setSectionEnabled('footer', false)}
                            title="Delete Footer Note section"
                            className="px-1.5 py-0.5 rounded bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border border-rose-800/60 text-[10px] font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={studioDesign.customFooterText || ''}
                          onChange={(e) => updateStudioFields({ customFooterText: e.target.value })}
                          placeholder="e.g. Approved by AICTE • Affiliated to University"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs leading-relaxed outline-none focus:border-purple-400 resize-y"
                        />
                      </div>
                    )}

                    {/* Per-Text Element Font Size, Style, Position (Up/Down) & Spacing Tuner */}
                    {(() => {
                      const BLOCK_META: Record<
                        CertificateTextStyleKey,
                        { label: string; minSz: number; maxSz: number; defaultSz: number; defaultMult: number }
                      > = {
                        title: { label: 'Main Title', minSz: 54, maxSz: 140, defaultSz: 102, defaultMult: 1.18 },
                        presentedTo: { label: 'Intro Line', minSz: 24, maxSz: 70, defaultSz: 44, defaultMult: 1.25 },
                        name: { label: 'Recipient Name', minSz: 72, maxSz: 180, defaultSz: 144, defaultMult: 1.15 },
                        ribbon: { label: 'Ribbon Pill', minSz: 28, maxSz: 72, defaultSz: 48, defaultMult: 1.28 },
                        organization: { label: 'Org / Univ', minSz: 32, maxSz: 84, defaultSz: 56, defaultMult: 1.28 },
                        body: { label: 'Body Text', minSz: 30, maxSz: 76, defaultSz: 54, defaultMult: 1.38 },
                        footer: { label: 'Footer Note', minSz: 20, maxSz: 56, defaultSz: 32, defaultMult: 1.38 },
                      };
                      const meta = BLOCK_META[activeTextBlock];
                      const activeBlk = studioDesign.textStyles?.[activeTextBlock] || {};

                      return (
                        <div className="p-3 rounded-xl bg-slate-950 border border-purple-500/30 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
                              <span>Font Size, Style, Up/Down &amp; Spacing</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateStudioFields({
                                  textStyles: {},
                                  textOffsetY: 0,
                                  signatureYOffset: 0,
                                  bottomLogosYOffset: 0,
                                })
                              }
                              className="text-[10px] text-slate-400 hover:text-cyan-300"
                            >
                              Reset All
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {(Object.keys(BLOCK_META) as CertificateTextStyleKey[]).map((key) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setActiveTextBlock(key)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                  activeTextBlock === key
                                    ? 'bg-cyan-600 border-cyan-400 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                }`}
                              >
                                {BLOCK_META[key].label}
                              </button>
                            ))}
                          </div>

                          {/* Style & Case Controls */}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[10px] text-slate-400 block mb-0.5">Font Style</span>
                              <select
                                value={activeBlk.fontStyle || 'inherit'}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, {
                                    fontStyle: e.target.value as any,
                                  })
                                }
                                className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] outline-none"
                              >
                                <option value="inherit">Theme Default</option>
                                <option value="modern">Modern Sans</option>
                                <option value="royal">Royal Serif</option>
                                <option value="classic">Classic Editorial</option>
                              </select>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block mb-0.5">Weight</span>
                              <select
                                value={activeBlk.fontWeight || ''}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, {
                                    fontWeight: (e.target.value || undefined) as any,
                                  })
                                }
                                className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] outline-none"
                              >
                                <option value="">Auto Weight</option>
                                <option value="normal">Regular (400)</option>
                                <option value="medium">Medium (500)</option>
                                <option value="semibold">SemiBold (600)</option>
                                <option value="bold">Bold (700)</option>
                                <option value="extrabold">ExtraBold (800)</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-slate-300">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(activeBlk.italic)}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, { italic: e.target.checked })
                                }
                                className="accent-cyan-400"
                              />
                              <span className="italic font-serif">Italic</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(activeBlk.uppercase)}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, { uppercase: e.target.checked })
                                }
                                className="accent-purple-400"
                              />
                              <span className="uppercase text-[10px] font-bold">ALL CAPS</span>
                            </label>
                          </div>

                          {/* Font Size, Up/Down Y-Offset, Line Spacing, Gap Below */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                            <div>
                              <div className="flex justify-between text-slate-300 mb-0.5">
                                <span>Font Size</span>
                                <span className="font-mono text-cyan-300">
                                  {activeBlk.fontSize || meta.defaultSz}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={meta.minSz}
                                max={meta.maxSz}
                                step="2"
                                value={activeBlk.fontSize || meta.defaultSz}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, {
                                    fontSize: Number(e.target.value),
                                  })
                                }
                                className="w-full accent-cyan-400"
                              />
                            </div>

                            <div>
                              <div className="flex justify-between text-slate-300 mb-0.5">
                                <span>Move Up / Down</span>
                                <span className="font-mono text-purple-300">{activeBlk.yOffset || 0}px</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActiveTextStyleBlock(activeTextBlock, {
                                      yOffset: Math.max(-150, (activeBlk.yOffset || 0) - 5),
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300 hover:text-white"
                                >
                                  ↑
                                </button>
                                <input
                                  type="range"
                                  min="-150"
                                  max="150"
                                  step="5"
                                  value={activeBlk.yOffset || 0}
                                  onChange={(e) =>
                                    updateActiveTextStyleBlock(activeTextBlock, {
                                      yOffset: Number(e.target.value),
                                    })
                                  }
                                  className="min-w-0 flex-1 accent-purple-400"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActiveTextStyleBlock(activeTextBlock, {
                                      yOffset: Math.min(150, (activeBlk.yOffset || 0) + 5),
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300 hover:text-white"
                                >
                                  ↓
                                </button>
                              </div>
                            </div>

                            <div>
                              <div className="flex justify-between text-slate-300 mb-0.5">
                                <span>Line Height</span>
                                <span className="font-mono text-cyan-300">
                                  {(activeBlk.lineHeightMult || meta.defaultMult).toFixed(2)}x
                                </span>
                              </div>
                              <input
                                type="range"
                                min="1.05"
                                max="2.1"
                                step="0.05"
                                value={activeBlk.lineHeightMult || meta.defaultMult}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, {
                                    lineHeightMult: Number(e.target.value),
                                  })
                                }
                                className="w-full accent-cyan-400"
                              />
                            </div>

                            <div>
                              <div className="flex justify-between text-slate-300 mb-0.5">
                                <span>Spacing Below</span>
                                <span className="font-mono text-purple-300">{activeBlk.gapBelow || 0}px</span>
                              </div>
                              <input
                                type="range"
                                min="-40"
                                max="120"
                                step="5"
                                value={activeBlk.gapBelow || 0}
                                onChange={(e) =>
                                  updateActiveTextStyleBlock(activeTextBlock, {
                                    gapBelow: Number(e.target.value),
                                  })
                                }
                                className="w-full accent-purple-400"
                              />
                            </div>
                          </div>

                          {/* Global & Lower Section Up / Down */}
                          <div className="pt-2 border-t border-slate-800 space-y-2 text-[11px]">
                            <div>
                              <div className="flex justify-between text-slate-300">
                                <span>Whole Text Block Offset (Up/Down)</span>
                                <span className="font-mono text-cyan-300">{studioDesign.textOffsetY || 0}px</span>
                              </div>
                              <input
                                type="range"
                                min="-120"
                                max="120"
                                step="5"
                                value={studioDesign.textOffsetY || 0}
                                onChange={(e) => updateStudioFields({ textOffsetY: Number(e.target.value) })}
                                className="w-full accent-cyan-400"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <div className="flex justify-between text-slate-300">
                                  <span>Signatures Y</span>
                                  <span className="font-mono text-purple-300">{studioDesign.signatureYOffset || 0}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="-120"
                                  max="120"
                                  step="5"
                                  value={studioDesign.signatureYOffset || 0}
                                  onChange={(e) => updateStudioFields({ signatureYOffset: Number(e.target.value) })}
                                  className="w-full accent-purple-400"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-slate-300">
                                  <span>Bottom Logos Y</span>
                                  <span className="font-mono text-cyan-300">{studioDesign.bottomLogosYOffset || 0}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="-80"
                                  max="80"
                                  step="5"
                                  value={studioDesign.bottomLogosYOffset || 0}
                                  onChange={(e) => updateStudioFields({ bottomLogosYOffset: Number(e.target.value) })}
                                  className="w-full accent-cyan-400"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    </div>
                  );

                  return (
                    <div className="space-y-3 animate-in fade-in duration-150">
                      {hasVisibleCustomPdf ? (
                        <>
                          <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/60 to-purple-950/50 border border-cyan-500/40 flex items-center justify-between gap-2 text-[11px]">
                            <div>
                              <div className="font-bold text-white">
                                Uploaded PDF Active ({visibleCustomTarget.label})
                              </div>
                              <div className="text-[10px] text-cyan-200">
                                Use the controls below to move &amp; style Recipient Name, Team Name, Org, etc. directly on your uploaded PDF!
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setStudioSubTab('CUSTOM_PDF')}
                              className="px-2 py-1 rounded-lg bg-slate-900 text-cyan-300 border border-cyan-700 text-[10px] font-bold shrink-0"
                            >
                              Custom PDF →
                            </button>
                          </div>

                          {renderCustomOverlayFieldsEditor(
                            visibleCustomTarget.slot,
                            `Editing: ${visibleCustomTarget.label}`
                          )}

                          <details className="rounded-xl border border-slate-800 bg-slate-950/50 p-2.5">
                            <summary className="cursor-pointer text-[11px] font-semibold text-slate-400 hover:text-slate-200">
                              Standard Built-In Certificate Text Controls (for non-PDF templates)
                            </summary>
                            <div className="pt-3">{builtInTextControls}</div>
                          </details>
                        </>
                      ) : (
                        builtInTextControls
                      )}
                    </div>
                  );
                })()}

                {/* SUBTAB 5: CUSTOM UPLOADED PDF / IMAGE TEMPLATE + FETCHED FIELD OVERLAYS */}
                {studioSubTab === 'CUSTOM_PDF' && (() => {
                  const slot = getActiveCustomSlot();
                  const isActiveUploaded = Boolean(slot?.bgImageUrl);
                  const activeSlotMeta = CERT_ROLE_TARGET_SLOTS.find((s) => s.key === activeRoleSlot);

                  return (
                    <div className="space-y-3 animate-in fade-in duration-150">
                      {/* Target Slot Selector: Winners, Roles, or Selected Track Option */}
                      {activeOptionObj ? (
                        <div className="p-3 rounded-xl bg-purple-950/35 border border-purple-500/40 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-purple-200">
                              Target Track Option: {activeOptionObj.label} ({activeOptionObj.optionType})
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveOptionId('__MASTER__')}
                              className="text-[10px] text-cyan-300 hover:underline font-semibold"
                            >
                              Switch to Roles / Winners →
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            Uploaded PDF/Image here applies automatically whenever a participant&apos;s request for{' '}
                            <strong className="text-white">{activeOptionObj.label}</strong> is approved.
                          </p>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-cyan-300">
                              Assign Uploaded Template To Role / Winner Position
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {CERT_ROLE_TARGET_SLOTS.map((s) => {
                              const hasTpl =
                                s.key === '__MASTER__'
                                  ? Boolean(customUploadedTemplate?.enabled && customUploadedTemplate?.bgImageUrl)
                                  : Boolean(roleTemplates[s.key]?.enabled && roleTemplates[s.key]?.bgImageUrl);
                              const isSel = activeRoleSlot === s.key;
                              return (
                                <button
                                  key={s.key}
                                  type="button"
                                  onClick={() => {
                                    setActiveRoleSlot(s.key);
                                    if (
                                      s.key === 'WINNER_1ST' ||
                                      s.key === 'WINNER_2ND' ||
                                      s.key === 'WINNER_3RD' ||
                                      s.key === 'RUNNER_4TH' ||
                                      s.key === 'RUNNER_5TH' ||
                                      s.key === 'PARTICIPATION'
                                    ) {
                                      setPreviewAward(s.key);
                                    } else if (s.key === 'WINNER_ANY') {
                                      setPreviewAward('WINNER_1ST');
                                    }
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 transition-all ${
                                    isSel
                                      ? 'bg-cyan-600 border-cyan-400 text-white shadow'
                                      : hasTpl
                                      ? 'bg-emerald-950/40 border-emerald-600/60 text-emerald-200 hover:border-emerald-400'
                                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {hasTpl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                                  <span>{s.shortLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[10px] text-slate-400 leading-snug">
                            <strong className="text-slate-200">{activeSlotMeta?.label}:</strong>{' '}
                            {activeSlotMeta?.description}
                          </p>
                        </div>
                      )}

                      {/* PDF / Image Upload Box */}
                      <div className="p-3 rounded-xl bg-slate-950 border border-purple-500/35 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-white flex items-center gap-1.5">
                              <Upload className="w-3.5 h-3.5 text-cyan-400" />
                              <span>Upload Custom Certificate (PDF / Image)</span>
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              Page 1 of your PDF (or PNG/JPG) renders crisp as the base template.
                            </span>
                          </div>
                          {isActiveUploaded && (
                            <button
                              type="button"
                              onClick={() => updateActiveCustomSlot({ enabled: !slot.enabled })}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                                slot.enabled !== false
                                  ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {slot.enabled !== false ? 'Custom Active ✓' : 'Paused (Enable)'}
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="file"
                            id="customTemplateUploadInput"
                            accept="application/pdf,image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) {
                                await handleCustomTemplateFileUpload(file);
                              }
                            }}
                          />
                          <label
                            htmlFor="customTemplateUploadInput"
                            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-purple-600 hover:brightness-110 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingCustomTemplate
                                ? 'Processing PDF / Image...'
                                : isActiveUploaded
                                ? 'Replace PDF / Image'
                                : 'Upload PDF or Image'}
                            </span>
                          </label>

                          {!isActiveUploaded &&
                            activeRoleSlot !== '__MASTER__' &&
                            !activeOptionObj &&
                            customUploadedTemplate?.bgImageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveCustomSlot({
                                    ...customUploadedTemplate,
                                    enabled: true,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[10px] font-bold"
                              >
                                Copy From Master
                              </button>
                            )}

                          {isActiveUploaded && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveCustomSlot({
                                  enabled: false,
                                  bgImageUrl: undefined,
                                  fileName: undefined,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/80 text-[10px] font-bold inline-flex items-center gap-1 ml-auto"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete Template</span>
                            </button>
                          )}
                        </div>

                        {isActiveUploaded && (
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[10px]">
                            <span className="text-emerald-300 font-mono truncate">
                              ✓ {slot.fileName || 'Custom Certificate Template'}
                            </span>
                            <span className="text-slate-400 shrink-0 uppercase">
                              {slot.orientation || 'landscape'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Dynamic Fetched Fields & Overlay Menu Items */}
                      {isActiveUploaded &&
                        renderCustomOverlayFieldsEditor(
                          slot,
                          activeOptionObj
                            ? `Track Option: ${activeOptionObj.label}`
                            : `Slot: ${activeSlotMeta?.label || activeRoleSlot}`
                        )}
                    </div>
                  );
                })()}

                {/* SUBTAB 6: SECTIONS (ADD / DELETE ANY CERTIFICATE PART) */}
                {studioSubTab === 'SECTIONS' && (() => {
                  const activeSecs = CERTIFICATE_SECTION_DEFS.filter((s) => isSectionEnabled(s.key));
                  const deletedSecs = CERTIFICATE_SECTION_DEFS.filter((s) => !isSectionEnabled(s.key));
                  return (
                    <div className="space-y-3 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-purple-400" />
                            <span>Certificate Sections ({activeSecs.length}/{CERTIFICATE_SECTION_DEFS.length})</span>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Delete any unwanted part or add removed sections back in one click.
                          </p>
                        </div>
                        {deletedSecs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => updateStudioFields({ sections: {}, showTeamLine: true })}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 text-[10px] font-bold flex items-center gap-1 shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore All</span>
                          </button>
                        )}
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                        <div className="text-[11px] font-bold text-cyan-300 flex items-center justify-between">
                          <span>Bordered Filled Logo Strips (Top &amp; Bottom)</span>
                          <button
                            type="button"
                            onClick={() => setStudioSubTab('LOGOS')}
                            className="text-[10px] text-purple-300 hover:underline font-semibold"
                          >
                            Customize in Logos →
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {(
                            [
                              {
                                key: 'top' as const,
                                label: 'Top Header Filled Strip',
                                desc: 'Bold black, white, or custom color bar behind top header logos',
                                cfg: studioDesign.topLogoStrip,
                              },
                              {
                                key: 'bottom' as const,
                                label: 'Bottom Partner Filled Strip',
                                desc: 'Bold filled strip behind Collaborators & Partners logos',
                                cfg: studioDesign.bottomLogoStrip,
                              },
                            ]
                          ).map((row) => {
                            const active = Boolean(row.cfg?.enabled);
                            const nextCfg: CertificateLogoStripConfig = {
                              fillColor: row.cfg?.fillColor || '#09090B',
                              borderColor:
                                row.cfg?.borderColor ||
                                (row.key === 'top' ? '#FFFFFF' : studioDesign.accentColor || '#D4AF37'),
                              borderWidth: row.cfg?.borderWidth ?? 8,
                              span: row.cfg?.span || 'inside',
                              height: row.cfg?.height || (row.key === 'top' ? 265 : 210),
                              yOffset: row.cfg?.yOffset || 0,
                              cornerRadius: row.cfg?.cornerRadius ?? 0,
                              brightenDarkLogos: row.cfg?.brightenDarkLogos ?? true,
                              ...row.cfg,
                              enabled: !active,
                            };
                            return (
                              <div
                                key={row.key}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">{row.label}</div>
                                  <div className="text-[10px] text-slate-400 truncate">{row.desc}</div>
                                </div>
                                {active ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateStudioFields(
                                        row.key === 'top'
                                          ? { topLogoStrip: nextCfg }
                                          : { bottomLogoStrip: nextCfg }
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/80 text-[10px] font-bold flex items-center gap-1 shrink-0"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Delete</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateStudioFields(
                                        row.key === 'top'
                                          ? { topLogoStrip: nextCfg }
                                          : { bottomLogoStrip: nextCfg }
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/80 text-[10px] font-bold flex items-center gap-1 shrink-0"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Add Strip</span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {deletedSecs.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-amber-950/20 border border-dashed border-amber-500/40 space-y-2">
                          <div className="text-[11px] font-bold text-amber-300">
                            Deleted Sections — Click + Add to place back on certificate:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {deletedSecs.map((sec) => (
                              <button
                                key={sec.key}
                                type="button"
                                onClick={() => setSectionEnabled(sec.key, true)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/80 text-[11px] font-semibold flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add {sec.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5 max-h-[430px] overflow-y-auto pr-1">
                        {activeSecs.map((sec) => (
                          <div
                            key={sec.key}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-white truncate">{sec.label}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[9px] font-bold text-slate-400">
                                  {sec.group}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">{sec.description}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSectionEnabled(sec.key, false)}
                              className="px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/80 text-[10px] font-bold flex items-center gap-1 shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* SUBTAB 7: SOCIAL MEDIA LINKS & SHARE CAPTION */}
                {studioSubTab === 'SOCIALS' && (
                  <div className="space-y-3 animate-in fade-in duration-150">
                    <div className="p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/30 text-[11px] text-cyan-200">
                      Configure multiple social media links (LinkedIn, Instagram, YouTube, X, Facebook, GitHub, Discord, WhatsApp, Website, Custom) and edit the heading/caption text displayed under approved participant certificates.
                    </div>
                    <SocialShareStudioEditor
                      config={socialShareConfig}
                      activeLinks={resolveInitialSocialShareLinks(socialShareConfig, {
                        linkedinUrl: ticketSocialLinkedin || undefined,
                        instagramUrl: ticketSocialInstagram || undefined,
                      })}
                      defaultCaptionTemplate={buildSmartDefaultCaptionTemplate({
                        eventName: eventTitle,
                      })}
                      onUpdateConfig={setSocialShareConfig}
                      compact
                    />
                  </div>
                )}

                {/* Save Button */}
                <div className="pt-2 border-t border-slate-800">
                  <button
                    onClick={handleSaveTemplate}
                    disabled={savingTemplate}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-600 hover:brightness-110 text-white text-xs font-bold shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{savingTemplate ? 'Saving Template...' : 'Save Certificate Template'}</span>
                  </button>
                </div>
              </div>

              {/* Live Preview Canvas (7 cols) */}
              {(() => {
                const cleanStr = (v?: string | null) => {
                  const s = (v || '').trim();
                  return !s || /^(n\s*\/?\s*a|none|null|undefined|-+|_+|\.+)$/i.test(s) ? '' : s;
                };
                const realPool = eventUsers.filter((u) => u.role !== 'super_admin');
                const slotPreviewCat: UserCategory =
                  !activeOptionObj &&
                  (activeRoleSlot === 'MENTOR_JURY' ||
                    activeRoleSlot === 'EVENT_COORDINATOR' ||
                    activeRoleSlot === 'TECHNICAL_COORDINATOR')
                    ? activeRoleSlot
                    : !activeOptionObj && activeRoleSlot === 'PARTICIPATION'
                    ? 'PARTICIPANT'
                    : 'PARTICIPANT';
                const participantPool = realPool.filter(
                  (u) => (u.category || 'PARTICIPANT') === slotPreviewCat
                );
                const firstReal = participantPool[0] || realPool[0] || null;
                const activePreviewUser =
                  previewRecipientId === '__SAMPLE__'
                    ? null
                    : previewRecipientId === '__AUTO__'
                    ? firstReal
                    : realPool.find((u) => u.id === previewRecipientId) || firstReal;

                const effectivePreviewCat: UserCategory =
                  previewRecipientId === '__SAMPLE__'
                    ? slotPreviewCat
                    : activePreviewUser?.category || slotPreviewCat;

                const previewTemplateForCanvas = (() => {
                  if (activeOptionObj) {
                    return resolveRecipientCertTemplate(studioDesign, {
                      category: effectivePreviewCat,
                      awardLevel: previewAward,
                      optionItem: activeOptionObj,
                    });
                  }
                  if (studioSubTab === 'CUSTOM_PDF' && activeRoleSlot !== '__MASTER__') {
                    const directSlot = roleTemplates[activeRoleSlot];
                    if (directSlot?.enabled && directSlot?.bgImageUrl) {
                      return {
                        ...studioDesign,
                        orientation: directSlot.orientation || studioDesign.orientation,
                        customUploadedTemplate: directSlot,
                      };
                    }
                  }
                  return resolveRecipientCertTemplate(studioDesign, {
                    category: effectivePreviewCat,
                    awardLevel: previewAward,
                  });
                })();

                const customModeActiveOnPreview = Boolean(
                  (studioSubTab === 'CUSTOM_PDF' || studioSubTab === 'TEXTS') &&
                    previewTemplateForCanvas?.customUploadedTemplate?.enabled &&
                    previewTemplateForCanvas?.customUploadedTemplate?.bgImageUrl
                );

                const previewName = activePreviewUser?.name || 'Pooja Sharma';
                const previewCollege =
                  cleanStr(activePreviewUser?.college) ||
                  cleanStr(activePreviewUser?.organization) ||
                  (!activePreviewUser
                    ? cleanStr(hostUser.college) || cleanStr(hostUser.organization) || 'Technology Institute'
                    : '');
                const previewOrg =
                  cleanStr(activePreviewUser?.organization) || cleanStr(activePreviewUser?.college);
                const previewTeam = activePreviewUser
                  ? cleanStr(activePreviewUser.teamName)
                  : 'Cyber Shields';
                const previewTopic = activePreviewUser
                  ? cleanStr(activePreviewUser.topicTitle)
                  : 'Quantum Cryptography in Edge Networks';
                const previewCertId = activePreviewUser?.certificateId || 'AVX-PREVIEW-2026';
                const resolvedDates =
                  eventDates && eventDates !== 'Upcoming' ? eventDates : '8–9 December 2026';
                const activePreviewOri =
                  previewTemplateForCanvas?.orientation || studioDesign.orientation || orientation;

                return (
                  <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                    <div className="flex flex-col gap-2.5 border-b border-slate-800 pb-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-mono text-purple-300 uppercase font-bold flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              Live Canvas Preview ({activePreviewOri}
                              {activeOptionObj ? ` • ${activeOptionObj.optionType}` : ''}
                              {previewTemplateForCanvas?.customUploadedTemplate?.enabled ? ' • Custom PDF' : ''})
                            </span>
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Showing {activePreviewUser ? `live attendee: ${previewName}${previewCollege ? ` • ${previewCollege}` : ''}` : 'sample placeholder recipient'}
                          </span>
                        </div>

                        {/* Award Level Switcher */}
                        <div className="flex items-center gap-1">
                          {(['WINNER_1ST', 'WINNER_2ND', 'WINNER_3RD', 'RUNNER_4TH', 'PARTICIPATION'] as const).map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setPreviewAward(lvl)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                previewAward === lvl
                                  ? 'bg-purple-600 border-purple-400 text-white'
                                  : 'bg-slate-950 border-slate-800 text-slate-400'
                              }`}
                            >
                              {lvl === 'WINNER_1ST' ? '1st' : lvl === 'WINNER_2ND' ? '2nd' : lvl === 'WINNER_3RD' ? '3rd' : lvl === 'RUNNER_4TH' ? 'Runner' : 'Part.'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Real Attendee Data Fetching Switcher */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2">
                        <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Preview Attendee (Fetched Live):</span>
                        </span>
                        <select
                          aria-label="Preview Attendee"
                          value={previewRecipientId}
                          onChange={(e) => setPreviewRecipientId(e.target.value)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] font-medium outline-none focus:border-cyan-400 max-w-full sm:max-w-[320px]"
                        >
                          <option value="__AUTO__">
                            {firstReal
                              ? `Auto: ${firstReal.name}${cleanStr(firstReal.college) || cleanStr(firstReal.organization) ? ` (${cleanStr(firstReal.college) || cleanStr(firstReal.organization)})` : ''}`
                              : 'Auto: Sample Attendee (No registrations yet)'}
                          </option>
                          {realPool.map((u) => {
                            const orgTxt = cleanStr(u.college) || cleanStr(u.organization);
                            return (
                              <option key={u.id} value={u.id}>
                                {u.name}
                                {orgTxt ? ` — ${orgTxt}` : ''}
                                {u.category && u.category !== 'PARTICIPANT' ? ` [${u.category}]` : ''}
                              </option>
                            );
                          })}
                          <option value="__SAMPLE__">Sample Placeholder (Pooja Sharma)</option>
                        </select>
                      </div>
                    </div>

                    {customModeActiveOnPreview && (
                      <div className="px-3 py-2 rounded-xl bg-cyan-950/40 border border-cyan-500/40 text-[11px] text-cyan-200 flex items-center justify-between gap-2">
                        <span>
                          Click anywhere on the certificate below to position:{' '}
                          <strong className="text-white">
                            {OVERLAY_FIELD_META.find((m) => m.key === activeOverlayField)?.label}
                          </strong>
                        </span>
                        <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                          Click-to-Place Active
                        </span>
                      </div>
                    )}

                    <div className="w-full flex justify-center overflow-x-auto py-2">
                      <CertificateCanvas
                        participantName={previewName}
                        teamName={previewTeam}
                        certificateId={previewCertId}
                        topicTitle={previewTopic}
                        college={previewCollege}
                        organization={previewOrg}
                        designation={cleanStr(activePreviewUser?.designation)}
                        specialization={cleanStr(activePreviewUser?.specialization)}
                        category={effectivePreviewCat}
                        awardLevel={previewAward}
                        awardOrientation={activePreviewOri}
                        runnerTheme="white"
                        issueDate={resolvedDates}
                        eventDates={resolvedDates}
                        presentedOn={eventTitle}
                        optionLabel={activeOptionObj?.label}
                        optionType={activeOptionObj?.optionType}
                        template={previewTemplateForCanvas}
                        activeOverlayFieldKey={customModeActiveOnPreview ? activeOverlayField : null}
                        onCanvasClickPct={
                          customModeActiveOnPreview
                            ? (xPct, yPct) =>
                                updateActiveOverlayField(activeOverlayField, {
                                  xPct,
                                  yPct,
                                  enabled: true,
                                })
                            : undefined
                        }
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 5: EVENT SPACE SETUP                                 */}
      {/* ======================================================== */}
      {activeTab === 'EVENT_INFO' && (
        <form onSubmit={handleSaveEventInfo} className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">Event Space Configuration &amp; Rounds Setup</h3>
            <p className="text-xs text-slate-400">
              Customize event scope, dates, prize pools, and presentation rules for participants.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Event / Program Name *</label>
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Event Format / Type</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400 cursor-pointer"
              >
                {EVENT_TYPES.map((et) => (
                  <option key={et} value={et}>
                    {et}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Rounds Workflow</label>
              <input
                type="text"
                value={eventRounds}
                onChange={(e) => setEventRounds(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Event Timeline / Dates</label>
              <input
                type="text"
                value={eventDates}
                onChange={(e) => setEventDates(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">Winning Prizes</label>
              <input
                type="text"
                value={eventPrizes}
                onChange={(e) => setEventPrizes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">Banner Image URL</label>
              <input
                type="text"
                value={eventBannerUrl}
                onChange={(e) => setEventBannerUrl(e.target.value)}
                placeholder="https://aveeranex.com/banners/hackathon.png"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">Event Description &amp; Rules</label>
              <textarea
                rows={4}
                value={eventDescription}
                onChange={(e) => setEventDescription(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
              />
            </div>

            {/* Direct Host Google Drive Connections for PDF / PPT Submissions & Approvals */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-slate-950/90 border border-emerald-500/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider font-mono">
                    Google Drive Submissions (Zero DB Storage &amp; Direct Host Control)
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Connect your own Event Google Drive folder or Apps Script webhook so PDF/PPT submissions stay directly in your Drive while approvals stay here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDriveScriptHelper((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"
                >
                  {showDriveScriptHelper ? 'Hide Apps Script Guide' : '2-Min Drive Webhook Guide'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Host Google Drive Submission Folder URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={submissionDriveFolderUrl}
                    onChange={(e) => setSubmissionDriveFolderUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Host Google Apps Script Drive Upload Webhook (Optional)
                  </label>
                  <input
                    type="url"
                    value={submissionDriveWebhookUrl}
                    onChange={(e) => setSubmissionDriveWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              {showDriveScriptHelper && (
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2 text-[11px] text-slate-300">
                  <div className="font-semibold text-cyan-300">
                    Open script.google.com in your Host Google account, create a Web App (`Execute as: Me`, `Who has access: Anyone`), and paste:
                  </div>
                  <pre className="p-2.5 rounded-lg bg-black/80 text-[10px] font-mono text-emerald-300 overflow-x-auto select-all">{`function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var folderId = 'YOUR_DRIVE_FOLDER_ID';
  var folder = DriveApp.getFolderById(folderId);
  var bytes = Utilities.base64Decode(body.fileBase64);
  var blob = Utilities.newBlob(bytes, body.mimeType, (body.teamName || body.participantName) + '_' + body.originalFileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return ContentService.createTextOutput(JSON.stringify({ url: file.getUrl() })).setMimeType(ContentService.MimeType.JSON);
}`}</pre>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingEvent}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:brightness-110 text-white font-bold text-xs shadow-lg disabled:opacity-50"
            >
              {savingEvent ? 'Saving Event Space...' : 'Save Event Space Configuration'}
            </button>
          </div>
        </form>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: SCORING & EVALUATION MODAL                      */}
      {/* ======================================================== */}
      {scoringUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-slate-950 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-cyan-400" />
                  <span>Evaluate &amp; Score Team</span>
                </h3>
                <p className="text-xs text-slate-400">{scoringUser.teamName || scoringUser.name} &bull; {scoringUser.topicTitle}</p>
              </div>
              <button onClick={() => setScoringUser(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold text-slate-300 mb-1">
                  <span>💡 Innovation &amp; Creativity:</span>
                  <span className="font-mono text-cyan-300">{scoreInnovation} / 25</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={scoreInnovation}
                  onChange={(e) => setScoreInnovation(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-300 mb-1">
                  <span>⚙️ Technical Feasibility &amp; Prototype:</span>
                  <span className="font-mono text-cyan-300">{scoreTechnical} / 25</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={scoreTechnical}
                  onChange={(e) => setScoreTechnical(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-300 mb-1">
                  <span>📊 Presentation &amp; PPT Quality:</span>
                  <span className="font-mono text-cyan-300">{scorePresentation} / 25</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={scorePresentation}
                  onChange={(e) => setScorePresentation(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-300 mb-1">
                  <span>🌍 Impact &amp; Practical Viability:</span>
                  <span className="font-mono text-cyan-300">{scoreImpact} / 25</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={scoreImpact}
                  onChange={(e) => setScoreImpact(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                <span className="font-bold text-white text-sm">Total Evaluated Score:</span>
                <span className="text-base font-black font-mono text-amber-400">
                  {Number(scoreInnovation) + Number(scoreTechnical) + Number(scorePresentation) + Number(scoreImpact)} / 100
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Assign Leaderboard Rank</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 1"
                    value={customRank}
                    onChange={(e) => setCustomRank(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={isFinalistCheck}
                      onChange={(e) => setIsFinalistCheck(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <span className="font-bold text-[11px]">Mark as Grand Finalist</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => setScoringUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveScore}
                disabled={savingScore}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 text-white font-bold text-xs shadow disabled:opacity-50"
              >
                {savingScore ? 'Saving Score...' : 'Save Evaluation & Update Leaderboard'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: REVIEW & REMARKS MODAL                          */}
      {/* ======================================================== */}
      {reviewUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-slate-950 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Review Submission &amp; Advance Round</span>
                </h3>
                <p className="text-xs text-slate-400">{reviewUser.teamName || reviewUser.name}</p>
              </div>
              <button onClick={() => setReviewUser(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Advance / Target Round</label>
                <select
                  value={reviewRound}
                  onChange={(e) => setReviewRound(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                >
                  <option value="Round 1: Abstract &amp; PPT">Round 1: Abstract &amp; PPT</option>
                  <option value="Round 2: Prototype &amp; Code">Round 2: Working Prototype &amp; Code</option>
                  <option value="Round 3: Grand Finale Pitch">Round 3: Grand Finale Pitch</option>
                  <option value="Winner / Finished">Winner / Finished</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Evaluation Decision</label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                >
                  <option value="ROUND_1_APPROVED">✓ Approve PPT &amp; Advance to Round 2</option>
                  <option value="ROUND_2_APPROVED">✓ Approve Prototype &amp; Advance</option>
                  <option value="FINALIST">🏆 Promote to Grand Finalist</option>
                  <option value="NEEDS_REVISION">⚠️ Request Resubmission / Changes</option>
                  <option value="REJECTED">❌ Disqualify / Reject</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Reviewer Remarks &amp; Feedback</label>
                <textarea
                  rows={3}
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value)}
                  placeholder="Enter constructive remarks for the participant team..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => setReviewUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveReview}
                disabled={savingReview}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-bold text-xs shadow disabled:opacity-50"
              >
                {savingReview ? 'Saving Decision...' : 'Save Decision & Notify Team'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: AWARD & CERTIFICATE APPROVAL MODAL              */}
      {/* ======================================================== */}
      {certModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-slate-950 border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <span>Award &amp; Certificate Issuance</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {certModalUser.name} &bull; {certModalUser.teamName || certModalUser.college || 'Participant'}
                </p>
              </div>
              <button onClick={() => setCertModalUser(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-slate-300">
                Select Award Level / Certificate Category
              </label>
              {[
                { id: 'PARTICIPATION', label: 'Certificate of Participation', badge: 'Standard Teal' },
                { id: 'WINNER_1ST', label: '1st Prize - Grand Winner', badge: '🥇 Gold Foil' },
                { id: 'WINNER_2ND', label: '2nd Prize - 1st Runner-Up', badge: '🥈 Silver' },
                { id: 'WINNER_3RD', label: '3rd Prize - 2nd Runner-Up', badge: '🥉 Bronze' },
                { id: 'RUNNER_4TH', label: '4th Level Runner-Up', badge: '🏅 Sapphire' },
                { id: 'RUNNER_5TH', label: '5th Level Runner-Up', badge: '🎖️ Emerald' },
              ].map((tier) => (
                <label
                  key={tier.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all ${
                    certModalAward === tier.id
                      ? 'border-emerald-400 bg-emerald-950/30 ring-1 ring-emerald-400/60'
                      : 'border-slate-800 bg-slate-900/60 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="hostAwardLevel"
                      value={tier.id}
                      checked={certModalAward === tier.id}
                      onChange={() => setCertModalAward(tier.id as AwardLevel)}
                      className="accent-emerald-400"
                    />
                    <span className="font-bold text-white">{tier.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-300">{tier.badge}</span>
                </label>
              ))}

              {certModalAward !== 'PARTICIPATION' && (
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 cursor-pointer mt-2">
                  <input
                    type="checkbox"
                    checked={certModalIncludeParticipation}
                    onChange={(e) => setCertModalIncludeParticipation(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span className="text-[11px] font-semibold text-emerald-300">
                    Also issue Certificate of Participation alongside Award
                  </span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCertModalUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={awardingId === certModalUser.id}
                onClick={() =>
                  handleApproveParticipant(
                    certModalUser.id,
                    certModalAward,
                    certModalIncludeParticipation,
                    certModalUser.enrollmentId
                  )
                }
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-bold text-xs shadow disabled:opacity-50"
              >
                {awardingId === certModalUser.id ? 'Issuing...' : 'Approve & Issue Certificate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: DECLINE CERTIFICATE REQUEST MODAL               */}
      {/* ======================================================== */}
      {certRejectUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-950 border border-rose-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                  <span>Decline Certificate Request</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {certRejectUser.name} &bull; {certRejectUser.email}
                </p>
              </div>
              <button onClick={() => setCertRejectUser(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="block font-semibold text-slate-300">
                Host / Coordinator Remarks (shown to participant)
              </label>
              <textarea
                rows={3}
                value={certRejectReason}
                onChange={(e) => setCertRejectReason(e.target.value)}
                placeholder="Explain what needs to be completed before certificate approval..."
                className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-rose-400"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCertRejectUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={awardingId === certRejectUser.id}
                onClick={() =>
                  handleRejectCertificate(
                    certRejectUser.id,
                    certRejectReason,
                    certRejectUser.enrollmentId
                  )
                }
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow disabled:opacity-50"
              >
                {awardingId === certRejectUser.id ? 'Updating...' : 'Confirm Decline'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
