'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import {
  Award,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  User,
  Users,
  School,
  ExternalLink,
  RefreshCw,
  Check,
  Send,
  Upload,
  FileText,
  Briefcase,
  Trophy,
  Github,
  Ticket,
  Calendar,
  MapPin,
  Globe,
  Phone,
  Mail,
  Building2,
  Edit3,
} from 'lucide-react';
import {
  PublicParticipantInfo,
  EventEnrollment,
  UserCategory,
  AwardLevel,
  EVENT_TYPES,
  EventType,
  TicketConfigData,
  TicketAttendanceMode,
  EventSocialLinks,
  CertificateOptionItem,
  CertificateRequestRecord,
} from '@/lib/types';
import { resolveOptionCertTemplate, resolveRecipientCertTemplate } from '@/lib/certTemplate';
import {
  PublicEventOption,
  inferEventType,
  isEventDatePassed,
  formatCalendarDateRange,
  isSuperAdminUser,
  isSameEvent,
  normalizeEventName,
  isCertGenerationEnabledForEvent,
  hasConcreteEventSchedule,
  parseEventDateRangeIso,
} from '@/lib/eventStatus';
import { resolveEventSocialLinks } from '@/lib/ticketBulkUtils';
import CertificateCanvas, { CertificateTemplateConfig } from '@/components/CertificateCanvas';
import SocialShareCard from '@/components/SocialShareCard';
import type { SocialShareConfig } from '@/lib/types';
import EventSubplatformWorkspace from '@/components/EventSubplatformWorkspace';
import EventTicketCanvas from '@/components/EventTicketCanvas';
import TicketSocialShareCard from '@/components/TicketSocialShareCard';
import EditProfileModal from '@/components/EditProfileModal';

const ONGOING_EVENTS = [
  "AVEERANEX INNOVATE - NOV'26",
];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<PublicParticipantInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Project Submission states
  const [ongoingEvents, setOngoingEvents] = useState<string[]>(ONGOING_EVENTS);
  const [publicEventOptions, setPublicEventOptions] = useState<PublicEventOption[]>([]);
  const [selectedEvent, setSelectedEvent] = useState(ONGOING_EVENTS[0]);
  const [selectedRound, setSelectedRound] = useState('Round 1: Abstract & PPT');
  const [submissionFile, setSubmissionFile] = useState<File | null>(null);
  const [driveUrl, setDriveUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // Entry Ticket Generation states (Block 1 for Participants)
  const [ticketEventType, setTicketEventType] = useState<EventType>('Hackathon');
  const [ticketEventName, setTicketEventName] = useState<string>('');
  const [useCustomTicketEvent, setUseCustomTicketEvent] = useState<boolean>(false);
  const [ticketAttendanceMode, setTicketAttendanceMode] = useState<TicketAttendanceMode>('OFFLINE');
  const [ticketStartDate, setTicketStartDate] = useState<string>('');
  const [ticketEndDate, setTicketEndDate] = useState<string>('');
  const [ticketTeamName, setTicketTeamName] = useState<string>('');
  const [ticketContact, setTicketContact] = useState<string>('');
  const [editingTicketRequest, setEditingTicketRequest] = useState<boolean>(false);
  const [requestingTicket, setRequestingTicket] = useState<boolean>(false);
  const [ticketActionError, setTicketActionError] = useState<string | null>(null);
  const [ticketActionSuccess, setTicketActionSuccess] = useState<string | null>(null);

  // Event Hosting Proposal states (for Event Coordinator & Host Admin)
  const [eventName, setEventName] = useState('');
  const [eventType, setEventType] = useState('Hackathon');
  const [eventRounds, setEventRounds] = useState('');
  const [eventDates, setEventDates] = useState('');
  const [eventPrizes, setEventPrizes] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventMsg, setEventMsg] = useState<string | null>(null);
  const [hostTicketConfig, setHostTicketConfig] = useState<TicketConfigData | undefined>(undefined);
  const [hostTicketConfigsByEvent, setHostTicketConfigsByEvent] = useState<Record<string, string>>({});
  const [hostCertTemplatesByEvent, setHostCertTemplatesByEvent] = useState<Record<string, CertificateTemplateConfig>>({});
  const [certificateOptionsByEvent, setCertificateOptionsByEvent] = useState<Record<string, CertificateOptionItem[]>>({});
  const [certificateRequests, setCertificateRequests] = useState<CertificateRequestRecord[]>([]);
  const [selectedCertOptionIds, setSelectedCertOptionIds] = useState<string[]>([]);
  const [requestingTracks, setRequestingTracks] = useState(false);
  const [certificatesEnabledByEvent, setCertificatesEnabledByEvent] = useState<Record<string, boolean>>({});
  const [eventSocialLinksByEvent, setEventSocialLinksByEvent] = useState<Record<string, EventSocialLinks>>({});

  // Multi-event enrollments & self-service profile edit modal
  const [enrollments, setEnrollments] = useState<EventEnrollment[]>([]);
  const [activeEnrollmentId, setActiveEnrollmentId] = useState<string | null>(null);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [enrollingEventName, setEnrollingEventName] = useState<string | null>(null);
  const [enrollTeamInput, setEnrollTeamInput] = useState('');
  const [enrollTopicInput, setEnrollTopicInput] = useState('');
  const [enrollMsg, setEnrollMsg] = useState<string | null>(null);
  const [showManualEnrollForm, setShowManualEnrollForm] = useState(false);
  const [manualEventType, setManualEventType] = useState<EventType>('Event');
  const [manualEventName, setManualEventName] = useState('');

  // Super Admin Preview Mode
  const [previewCategory, setPreviewCategory] = useState<UserCategory | null>(null);
  const [previewAward, setPreviewAward] = useState<AwardLevel>('PARTICIPATION');
  const [previewOrientation, setPreviewOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [previewRunnerTheme, setPreviewRunnerTheme] = useState<'white' | 'black'>('white');
  const [previewTicketState, setPreviewTicketState] = useState<'FORM' | 'PENDING' | 'ISSUED'>('FORM');
  const [certTab, setCertTab] = useState<'AWARD' | 'PARTICIPATION'>('AWARD');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const p = params.get('preview') as UserCategory | null;
      if (p && ['PARTICIPANT', 'MENTOR_JURY', 'TECHNICAL_COORDINATOR', 'EVENT_COORDINATOR', 'ADMIN'].includes(p)) {
        setPreviewCategory(p);
      }
      const aw = params.get('award') as AwardLevel | null;
      if (aw) setPreviewAward(aw);
    }
  }, []);

  const fetchUserData = async () => {
    try {
      const [meRes, evRes] = await Promise.all([
        fetch('/api/auth/me', { cache: 'no-store' }),
        fetch('/api/public/events', { cache: 'no-store' }),
      ]);

      let loadedOptions: PublicEventOption[] = [];
      let loadedNames: string[] = [];
      if (evRes.ok) {
        const evData = await evRes.json();
        if (Array.isArray(evData.showcaseEvents) && evData.showcaseEvents.length > 0) {
          loadedOptions = evData.showcaseEvents.map((ev: any) => ({
            id: String(ev.id || ev.name),
            name: String(ev.name || '').trim(),
            eventType: inferEventType(ev.eventType, ev.name),
            dates: String(ev.dates || ''),
            organization: String(ev.organization || ''),
            venue: String(ev.venue || ''),
            hostName: String(ev.hostName || ''),
            status:
              ev.status === 'COMPLETED' || isEventDatePassed(ev.dates)
                ? 'COMPLETED'
                : 'LIVE',
          }));
        } else if (Array.isArray(evData.eventOptions) && evData.eventOptions.length > 0) {
          loadedOptions = evData.eventOptions.map((ev: any, idx: number) => ({
            id: String(ev.id || `opt-${idx}`),
            name: String(ev.name || '').trim(),
            eventType: inferEventType(ev.eventType, ev.name),
            dates: String(ev.dates || ''),
            organization: String(ev.organization || ''),
            venue: String(ev.venue || ''),
            hostName: String(ev.hostName || ''),
            status:
              ev.status === 'COMPLETED' || isEventDatePassed(ev.dates)
                ? 'COMPLETED'
                : 'LIVE',
          }));
        }
        if (Array.isArray(evData.events) && evData.events.length > 0) {
          loadedNames = evData.events;
        } else if (loadedOptions.length > 0) {
          loadedNames = loadedOptions.map((o) => o.name);
        }
      }

      if (!meRes.ok) {
        router.push('/signin');
        return;
      }
      const data = await meRes.json();
      setUser(data.user);

      const fetchedEnrollments: EventEnrollment[] = Array.isArray(data.enrollments)
        ? data.enrollments
        : [];
      setEnrollments(fetchedEnrollments);
      const primaryEnr = fetchedEnrollments[0] || null;
      setActiveEnrollmentId((prev) =>
        prev && fetchedEnrollments.some((e) => e.id === prev) ? prev : primaryEnr?.id || null
      );

      if (data.hostTicketConfigsByEvent && typeof data.hostTicketConfigsByEvent === 'object') {
        setHostTicketConfigsByEvent(data.hostTicketConfigsByEvent);
      } else {
        setHostTicketConfigsByEvent({});
      }

      if (data.hostCertTemplatesByEvent && typeof data.hostCertTemplatesByEvent === 'object') {
        setHostCertTemplatesByEvent(data.hostCertTemplatesByEvent);
      } else {
        setHostCertTemplatesByEvent({});
      }

      if (data.certificateOptionsByEvent && typeof data.certificateOptionsByEvent === 'object') {
        setCertificateOptionsByEvent(data.certificateOptionsByEvent);
      } else {
        setCertificateOptionsByEvent({});
      }

      if (Array.isArray(data.certificateRequests)) {
        setCertificateRequests(data.certificateRequests);
      } else {
        setCertificateRequests([]);
      }

      if (
        data.certificatesEnabledByEvent &&
        typeof data.certificatesEnabledByEvent === 'object'
      ) {
        setCertificatesEnabledByEvent(data.certificatesEnabledByEvent);
      } else {
        setCertificatesEnabledByEvent({});
      }

      if (
        data.eventSocialLinksByEvent &&
        typeof data.eventSocialLinksByEvent === 'object'
      ) {
        setEventSocialLinksByEvent(data.eventSocialLinksByEvent);
      } else {
        setEventSocialLinksByEvent({});
      }

      let parsedUserTicketCfg: TicketConfigData = {};
      const activeTicketCfgRaw = primaryEnr?.ticketConfig || data.user.ticketConfig;
      if (activeTicketCfgRaw) {
        try {
          const parsedU = JSON.parse(activeTicketCfgRaw);
          if (parsedU && typeof parsedU === 'object') parsedUserTicketCfg = parsedU;
        } catch {}
      }

      if (data.hostTicketConfig || activeTicketCfgRaw) {
        try {
          const parsedCfg = JSON.parse(data.hostTicketConfig || activeTicketCfgRaw);
          if (parsedCfg && typeof parsedCfg === 'object') {
            setHostTicketConfig(parsedCfg);
          }
        } catch {}
      }

      const participantEvent = (
        primaryEnr?.eventName ||
        data.user.assignedEvent ||
        data.user.presentedOn ||
        ''
      ).trim();
      if (participantEvent) {
        const existsInNames = loadedNames.some(
          (n) => n.trim().toLowerCase() === participantEvent.toLowerCase()
        );
        if (!existsInNames) {
          loadedNames = [participantEvent, ...loadedNames];
        }
        const existsInOptions = loadedOptions.some(
          (o) => o.name.trim().toLowerCase() === participantEvent.toLowerCase()
        );
        if (!existsInOptions) {
          loadedOptions = [
            {
              id: 'user-registered-event',
              name: participantEvent,
              eventType: inferEventType(data.user.eventType, participantEvent),
              dates: data.user.eventDates || data.user.ticketEventDate || '',
              organization: '',
              venue: data.user.ticketVenue || '',
              hostName: '',
              status: 'LIVE',
            },
            ...loadedOptions,
          ];
        }
      }

      if (loadedOptions.length > 0) {
        setPublicEventOptions(loadedOptions);
      }
      if (loadedNames.length > 0) {
        setOngoingEvents(loadedNames);
      }

      const defaultEventName =
        participantEvent || loadedNames[0] || ONGOING_EVENTS[0];
      setSelectedEvent(defaultEventName);
      setTicketEventName(defaultEventName);
      setUseCustomTicketEvent(false);
      setTicketEventType(
        inferEventType(
          primaryEnr?.eventType || data.user.eventType || parsedUserTicketCfg.eventType,
          defaultEventName
        )
      );
      setTicketAttendanceMode(
        primaryEnr?.ticketAttendanceMode ||
          data.user.ticketAttendanceMode ||
          parsedUserTicketCfg.attendanceMode ||
          'OFFLINE'
      );
      if (parsedUserTicketCfg.requestedStartDate) {
        setTicketStartDate(parsedUserTicketCfg.requestedStartDate);
      }
      if (parsedUserTicketCfg.requestedEndDate) {
        setTicketEndDate(parsedUserTicketCfg.requestedEndDate);
      }
      setTicketTeamName(primaryEnr?.teamName || data.user.teamName || '');
      setTicketContact(data.user.contact || '');

      const eventHostCfgRaw =
        data.hostTicketConfigsByEvent &&
        defaultEventName &&
        data.hostTicketConfigsByEvent[normalizeEventName(defaultEventName)];
      if (eventHostCfgRaw) {
        try {
          const parsedEvtCfg = JSON.parse(eventHostCfgRaw);
          if (parsedEvtCfg && typeof parsedEvtCfg === 'object') {
            setHostTicketConfig(parsedEvtCfg);
          }
        } catch {}
      }

      if (data.user.assignedEvent) {
        setEventName(data.user.assignedEvent);
      }
      if (data.user.eventType) setEventType(data.user.eventType);
      if (data.user.eventRounds) setEventRounds(data.user.eventRounds);
      if (data.user.eventDates) setEventDates(data.user.eventDates);
      if (data.user.eventPrizes) setEventPrizes(data.user.eventPrizes);
      if (data.user.eventDescription) setEventDescription(data.user.eventDescription);
      if (data.user.submissionGithubUrl) {
        setGithubUrl(data.user.submissionGithubUrl);
      }
    } catch (e) {
      console.error(e);
      router.push('/signin');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserData();
  }, []);

  const matchedTicketHostEv = !useCustomTicketEvent
    ? publicEventOptions.find((ev) => isSameEvent(ev.name, ticketEventName))
    : undefined;
  const hostScheduledEventDate =
    matchedTicketHostEv?.dates && hasConcreteEventSchedule(matchedTicketHostEv.dates)
      ? matchedTicketHostEv.dates.trim()
      : '';

  useEffect(() => {
    if (!hostScheduledEventDate) return;
    const parsedRange = parseEventDateRangeIso(hostScheduledEventDate);
    if (parsedRange) {
      setTicketStartDate(parsedRange.startIso);
      setTicketEndDate(parsedRange.endIso);
    }
  }, [hostScheduledEventDate]);

  const handleRequestCertificate = async () => {
    setRequesting(true);
    setActionMessage(null);

    try {
      const targetEnrollmentId =
        activeEnrollmentId && activeEnrollmentId.startsWith('enr_')
          ? activeEnrollmentId
          : undefined;
      const res = await fetch('/api/certificate/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetEnrollmentId ? { enrollmentId: targetEnrollmentId } : {}),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit request');
      }

      setUser(data.user);
      if (Array.isArray(data.enrollments)) {
        setEnrollments(data.enrollments);
      }
      if (Array.isArray(data.certificateRequests)) {
        setCertificateRequests(data.certificateRequests);
      }
      setActionMessage(
        data.message ||
          (category === 'PARTICIPANT'
            ? 'Certificate generation request submitted for Event Host Admin / Event Coordinator approval!'
            : 'Certificate generation request submitted for administrative approval!')
      );
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
      });
    } catch (err: any) {
      setActionMessage(err.message || 'Error requesting certificate');
    } finally {
      setRequesting(false);
    }
  };

  const handleRequestTrackCertificates = async (
    optionsToRequest: CertificateOptionItem[],
    targetEventName: string
  ) => {
    if (optionsToRequest.length === 0) return;
    setRequestingTracks(true);
    setActionMessage(null);
    try {
      const targetEnrollmentId =
        activeEnrollmentId && activeEnrollmentId.startsWith('enr_')
          ? activeEnrollmentId
          : undefined;
      const res = await fetch('/api/certificate/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(targetEnrollmentId ? { enrollmentId: targetEnrollmentId } : {}),
          eventName: targetEventName,
          options: optionsToRequest.map((opt) => ({
            optionId: opt.id,
            optionType: opt.optionType,
            optionLabel: opt.label,
            eventName: targetEventName,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit track certificate request(s).');
      }
      if (Array.isArray(data.certificateRequests)) {
        setCertificateRequests(data.certificateRequests);
      }
      setSelectedCertOptionIds((prev) =>
        prev.filter((id) => !optionsToRequest.some((o) => o.id === id))
      );
      setActionMessage(
        data.message || 'Certificate option request(s) submitted for Event Host / Coordinator approval!'
      );
      confetti({ particleCount: 55, spread: 70, origin: { y: 0.6 } });
    } catch (err: any) {
      setActionMessage(err.message || 'Error submitting certificate request(s).');
    } finally {
      setRequestingTracks(false);
    }
  };

  const handleRequestTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketActionError(null);
    setTicketActionSuccess(null);

    if (!ticketEventName.trim()) {
      setTicketActionError('Please select an approved event or enter the event name manually.');
      return;
    }

    const matchedEvObj = !useCustomTicketEvent
      ? publicEventOptions.find((ev) => isSameEvent(ev.name, ticketEventName))
      : undefined;
    const matchedHostDate =
      matchedEvObj?.dates && hasConcreteEventSchedule(matchedEvObj.dates)
        ? matchedEvObj.dates.trim()
        : '';

    if (!matchedHostDate) {
      if (!ticketStartDate) {
        setTicketActionError('Please choose a Start Date from the calendar.');
        return;
      }
      if (ticketEndDate && ticketEndDate < ticketStartDate) {
        setTicketActionError('End Date cannot be earlier than Start Date.');
        return;
      }
    }
    if (!ticketContact.trim()) {
      setTicketActionError('Contact / WhatsApp number is required for ticket generation.');
      return;
    }

    if (isSuperAdmin && previewCategory) {
      setTicketActionSuccess(
        'Preview mode active: in live sessions this submits your Entry Ticket request for Event Host Admin approval.'
      );
      return;
    }

    setRequestingTicket(true);
    try {
      const targetEnrollmentId =
        activeEnrollmentId && activeEnrollmentId.startsWith('enr_')
          ? activeEnrollmentId
          : undefined;
      const res = await fetch('/api/ticket/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(targetEnrollmentId ? { enrollmentId: targetEnrollmentId } : {}),
          eventType: ticketEventType,
          assignedEvent: ticketEventName.trim(),
          attendanceMode: ticketAttendanceMode,
          ...(matchedHostDate ? { eventDate: matchedHostDate } : {}),
          ...(ticketStartDate ? { startDate: ticketStartDate } : {}),
          ...(ticketEndDate || ticketStartDate
            ? { endDate: ticketEndDate || ticketStartDate }
            : {}),
          teamName: ticketTeamName.trim(),
          contact: ticketContact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit entry ticket request.');
      }

      setUser(data.user);
      if (Array.isArray(data.enrollments)) {
        setEnrollments(data.enrollments);
      }
      if (data.enrollment?.id) {
        setActiveEnrollmentId(data.enrollment.id);
      }
      setSelectedEvent(data.enrollment?.eventName || data.user.assignedEvent || ticketEventName.trim());
      setEditingTicketRequest(false);
      setTicketActionSuccess(
        data.message || 'Entry ticket request submitted for Event Host Admin approval!'
      );
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.55 },
      });
    } catch (err: any) {
      setTicketActionError(err.message || 'Error generating entry ticket request.');
    } finally {
      setRequestingTicket(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(`File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is 10 MB.`);
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!['pdf', 'ppt', 'pptx'].includes(ext || '')) {
        setUploadError('Only PDF or PPT/PPTX formats are accepted for project evaluation.');
        return;
      }
      setSubmissionFile(file);
    }
  };

  const handleProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentSubmissionEnr = enrollments.find((item) => item.id === activeEnrollmentId);
    const hasSavedSubmission = Boolean(
      currentSubmissionEnr
        ? currentSubmissionEnr.submissionFileName ||
          currentSubmissionEnr.submissionFileUrl ||
          currentSubmissionEnr.hasSubmissionFile
        : user?.submissionFileName || user?.submissionFileUrl || user?.hasSubmissionFile
    );
    if (!submissionFile && !driveUrl.trim() && !hasSavedSubmission) {
      setUploadError(
        'Please select a PDF/PPT file (max 10 MB) OR paste your Google Drive presentation link.'
      );
      return;
    }

    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const formData = new FormData();
      if (submissionFile) {
        formData.append('file', submissionFile);
      }
      if (driveUrl.trim()) {
        formData.append('driveUrl', driveUrl.trim());
      }
      if (activeEnrollmentId && activeEnrollmentId.startsWith('enr_')) {
        formData.append('enrollmentId', activeEnrollmentId);
      }
      formData.append('assignedEvent', selectedEvent);
      formData.append('round', selectedRound);
      formData.append('githubUrl', githubUrl);
      formData.append('notes', submissionNotes);

      const res = await fetch('/api/submission/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload project submission.');
      }

      setUser(data.user);
      if (Array.isArray(data.enrollments)) {
        setEnrollments(data.enrollments);
      }
      if (data.enrollment?.id) {
        setActiveEnrollmentId(data.enrollment.id);
      }
      setUploadSuccess('Your project presentation was submitted successfully! Event host admins have been notified for evaluation.');
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.5 },
      });
    } catch (err: any) {
      setUploadError(err.message || 'Error submitting project.');
    } finally {
      setUploading(false);
    }
  };

  const handleEventUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEvent(true);
    setEventMsg(null);
    try {
      const formData = new FormData();
      formData.append('assignedEvent', eventName);
      formData.append('eventType', eventType);
      formData.append('eventRounds', eventRounds);
      formData.append('eventDates', eventDates);
      formData.append('eventPrizes', eventPrizes);
      formData.append('eventDescription', eventDescription);
      if (bannerFile) {
        formData.append('banner', bannerFile);
      }

      const res = await fetch('/api/event/update', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save event details.');
      }

      setUser(data.user);
      setEventMsg('Event details saved and sent to Super Admin for approval!');
    } catch (err: any) {
      setEventMsg(err.message || 'Error saving event details.');
    } finally {
      setSavingEvent(false);
    }
  };

  const syncFormFieldsFromEnrollment = (
    enr: EventEnrollment | null,
    baseUser: PublicParticipantInfo
  ) => {
    const targetEvent = (
      enr?.eventName ||
      baseUser.assignedEvent ||
      baseUser.presentedOn ||
      ONGOING_EVENTS[0] ||
      ''
    ).trim();
    let cfg: TicketConfigData = {};
    const rawCfg = enr?.ticketConfig || baseUser.ticketConfig;
    if (rawCfg) {
      try {
        const parsed = JSON.parse(rawCfg);
        if (parsed && typeof parsed === 'object') cfg = parsed;
      } catch {}
    }
    setSelectedEvent(targetEvent);
    setTicketEventName(targetEvent);
    setUseCustomTicketEvent(false);
    setTicketEventType(
      inferEventType(enr?.eventType || cfg.eventType || baseUser.eventType, targetEvent)
    );
    setTicketAttendanceMode(
      enr?.ticketAttendanceMode || baseUser.ticketAttendanceMode || cfg.attendanceMode || 'OFFLINE'
    );
    setTicketStartDate(cfg.requestedStartDate || '');
    setTicketEndDate(cfg.requestedEndDate || '');
    setTicketTeamName(enr?.teamName ?? baseUser.teamName ?? '');
    setTicketContact(baseUser.contact || '');
    setUploadError(null);
    setUploadSuccess(null);
    setSubmissionFile(null);

    const matchedHostCfg = targetEvent
      ? hostTicketConfigsByEvent[normalizeEventName(targetEvent)]
      : undefined;
    if (matchedHostCfg) {
      try {
        const parsedHost = JSON.parse(matchedHostCfg);
        if (parsedHost && typeof parsedHost === 'object') {
          setHostTicketConfig(parsedHost);
        }
      } catch {}
    }
  };

  const selectEnrollment = (enr: EventEnrollment) => {
    setActiveEnrollmentId(enr.id);
    if (user) {
      syncFormFieldsFromEnrollment(enr, user);
    }
  };

  const handleApplyToEvent = async (evName: string, evType?: string) => {
    const cleanName = evName.trim();
    if (!cleanName || !user) return;
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('preview')
    ) {
      setEnrollMsg(
        'Preview mode: In a live participant account, this adds the event to your Enrolled Events hub.'
      );
      return;
    }

    setEnrollingEventName(cleanName);
    setEnrollMsg(null);
    try {
      const res = await fetch('/api/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventName: cleanName,
          eventType: evType || inferEventType(undefined, cleanName),
          teamName: enrollTeamInput.trim() || user.teamName || '',
          topicTitle: enrollTopicInput.trim() || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to apply to event.');
      }

      const updatedUser: PublicParticipantInfo = data.user || user;
      setUser(updatedUser);
      const nextEnrollments: EventEnrollment[] = Array.isArray(data.enrollments)
        ? data.enrollments
        : enrollments;
      setEnrollments(nextEnrollments);
      const createdEnr: EventEnrollment | null =
        data.enrollment ||
        nextEnrollments.find((item) => isSameEvent(item.eventName, cleanName)) ||
        null;
      if (createdEnr) {
        setActiveEnrollmentId(createdEnr.id);
        syncFormFieldsFromEnrollment(createdEnr, updatedUser);
      }
      setManualEventName('');
      setShowManualEnrollForm(false);
      setEnrollMsg(data.message || `Successfully applied to "${cleanName}"!`);
    } catch (err: any) {
      setEnrollMsg(err.message || 'Unable to apply for this event.');
    } finally {
      setEnrollingEventName(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center">
        <div className="w-12 h-12 border-4 border-aveeranex-cyan border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-slate-400 font-medium">Loading your portal profile...</p>
      </div>
    );
  }

  if (!user) return null;

  const isSuperAdmin = isSuperAdminUser(user);

  // Construct preview user if Super Admin has a preview category active
  const getDisplayUser = (): PublicParticipantInfo => {
    if (!isSuperAdmin || !previewCategory) return user;

    if (previewCategory === 'MENTOR_JURY') {
      return {
        ...user,
        name: 'Dr. Anand Sharma',
        category: 'MENTOR_JURY',
        organization: 'Microsoft Research India',
        designation: 'Principal AI Scientist & Jury Chair',
        specialization: 'Generative AI & Distributed Cloud',
        assignedEvent: "AVEERANEX INNOVATE - NOV'26",
        presentedOn: "AVEERANEX INNOVATE - NOV'26",
        certificateStatus: 'APPROVED',
        certificateId: 'AVX-MJ-2026-8821',
        ticketId: 'AVX-TKT-2026-MJ01',
        ticketStatus: 'ISSUED',
        ticketIssuedAt: '2026-11-01T10:00:00.000Z',
        ticketAttendanceMode: 'OFFLINE',
        ticketConfig: JSON.stringify({
          eventType: 'Hackathon',
          passType: 'MENTOR / JURY PASS',
          attendanceMode: 'OFFLINE',
          requestedStartDate: '2026-11-14',
          requestedEndDate: '2026-11-16',
          venueName: 'Aveeranex Innovation Hub, Hyderabad',
          reportingTime: '09:00 AM IST',
        }),
        teamName: undefined,
      };
    }
    if (previewCategory === 'TECHNICAL_COORDINATOR') {
      return {
        ...user,
        name: 'Prof. Rajesh Mehra',
        category: 'TECHNICAL_COORDINATOR',
        college: 'Chennai Institute of Technology',
        technicalResponsibility: 'Cloud Infrastructure & Evaluation Platform Lead',
        assignedEvent: "AVEERANEX INNOVATE - NOV'26",
        presentedOn: "AVEERANEX INNOVATE - NOV'26",
        certificateStatus: 'APPROVED',
        certificateId: 'AVX-TC-2026-4410',
        ticketId: 'AVX-TKT-2026-TC01',
        ticketStatus: 'ISSUED',
        ticketIssuedAt: '2026-11-01T10:00:00.000Z',
        ticketAttendanceMode: 'OFFLINE',
        ticketConfig: JSON.stringify({
          eventType: 'Hackathon',
          passType: 'TECHNICAL COORDINATOR PASS',
          attendanceMode: 'OFFLINE',
          requestedStartDate: '2026-11-14',
          requestedEndDate: '2026-11-16',
          venueName: 'Aveeranex Innovation Hub, Hyderabad',
          reportingTime: '08:30 AM IST',
        }),
        teamName: undefined,
      };
    }
    if (previewCategory === 'EVENT_COORDINATOR') {
      return {
        ...user,
        name: 'Priya Venkatesh',
        category: 'EVENT_COORDINATOR',
        college: 'Andhra University',
        committeeRole: 'Organizing Committee & Jury Hospitality Lead',
        assignedEvent: "National Tech Innovation Challenge 2026",
        presentedOn: "National Tech Innovation Challenge 2026",
        eventRounds: '3 Rounds (Ideation, Prototype, Grand Finale)',
        eventDates: '15 Dec - 17 Dec 2026',
        eventPrizes: '1st: ₹50,000 | 2nd: ₹25,000 | 3rd: ₹10,000',
        eventApproved: true,
        certificateStatus: 'APPROVED',
        certificateId: 'AVX-EC-2026-3109',
        teamName: undefined,
      };
    }
    if (previewCategory === 'ADMIN') {
      return {
        ...user,
        name: 'Dr. K. S. Raman',
        category: 'ADMIN',
        organization: 'Vel Tech University',
        designation: 'Dean of Academics & Event Host',
        assignedEvent: 'Vel Tech National AI Hackathon 2026',
        presentedOn: 'Vel Tech National AI Hackathon 2026',
        eventRounds: '2 Rounds',
        eventDates: '20 Dec - 21 Dec 2026',
        eventPrizes: '₹1,00,000 Total Prize Pool',
        eventApproved: false,
        certificateStatus: 'APPROVED',
        certificateId: 'AVX-ADM-2026-1002',
        teamName: undefined,
      };
    }
    return {
      ...user,
      name: 'Aditya Sharma',
      email: 'aditya.sharma@iitm.ac.in',
      contact: user.contact || '+91 9876543210',
      category: 'PARTICIPANT',
      teamName: 'Neural Nexians',
      college: 'Indian Institute of Technology Madras',
      topicTitle: 'Autonomous Edge-AI Fault Detection System',
      awardLevel: previewAward,
      awardOrientation: previewOrientation,
      runnerTheme: previewRunnerTheme,
      assignedEvent: "AVEERANEX INNOVATE - NOV'26",
      presentedOn: "AVEERANEX INNOVATE - NOV'26",
      certificateStatus: 'APPROVED',
      certificateId: previewAward === 'WINNER_1ST' ? 'AVX-WIN1-2026-9841' : 'AVX-2026-NOV-9841',
      participationCertificateId: previewAward !== 'PARTICIPATION' ? 'AVX-2026-NOV-9841' : undefined,
      ticketId: previewTicketState === 'ISSUED' ? 'AVX-TKT-2026-9841A' : undefined,
      ticketStatus:
        previewTicketState === 'ISSUED'
          ? 'ISSUED'
          : previewTicketState === 'PENDING'
          ? 'PENDING_APPROVAL'
          : 'NOT_ISSUED',
      ticketAttendanceMode: 'OFFLINE',
      ticketPassType: 'OFFLINE PARTICIPANT PASS',
      ticketVenue: 'Main Auditorium & Online Event Space',
      ticketEventDate: '22 Nov 2026',
      ticketGate: 'Gate A • Main Entry',
      ticketTheme: 'riseup',
      ticketRemarks:
        previewTicketState === 'ISSUED'
          ? 'Approved for Main Auditorium entry. Please carry your institutional ID card.'
          : undefined,
    };
  };

  const activeUser = getDisplayUser();
  const category = activeUser.category || 'PARTICIPANT';

  const livePublicEvents = publicEventOptions.filter((ev) => ev.status === 'LIVE');
  const completedPublicEvents = publicEventOptions.filter((ev) => ev.status === 'COMPLETED');
  const matchingTicketLiveEvents = livePublicEvents.filter(
    (ev) => ev.eventType.toLowerCase() === ticketEventType.toLowerCase()
  );
  const otherTicketLiveEvents = livePublicEvents.filter(
    (ev) => ev.eventType.toLowerCase() !== ticketEventType.toLowerCase()
  );
  const selectedTicketEventObj = matchedTicketHostEv;
  const formattedTicketDatePreview = ticketStartDate
    ? formatCalendarDateRange(ticketStartDate, ticketEndDate || ticketStartDate)
    : null;

  const previewMappedTicketStatus =
    previewTicketState === 'ISSUED'
      ? ('ISSUED' as const)
      : previewTicketState === 'PENDING'
      ? ('PENDING_APPROVAL' as const)
      : ('NOT_ISSUED' as const);

  const previewParticipantEnrollments: EventEnrollment[] =
    previewCategory === 'PARTICIPANT'
      ? [
          {
            id: 'mock-enr-1',
            userId: activeUser.id,
            eventName: "AVEERANEX INNOVATE - NOV'26",
            eventType: 'Hackathon',
            teamName: activeUser.teamName || 'Neural Ninjas',
            topicTitle: activeUser.topicTitle || 'Autonomous Cloud Security Mesh',
            topicDomain: activeUser.topicDomain || 'AI & Cybersecurity',
            ticketId: previewTicketState === 'ISSUED' ? 'AVX-TKT-2026-001' : undefined,
            ticketStatus: previewMappedTicketStatus,
            ticketIssuedAt: previewTicketState === 'ISSUED' ? '2026-11-01T10:00:00.000Z' : undefined,
            ticketPassType: 'PARTICIPANT PASS',
            ticketVenue: 'Aveeranex Innovation Hub, Hyderabad',
            ticketEventDate: '14 Nov 2026 - 16 Nov 2026',
            ticketGate: 'Gate A • Main Entry',
            ticketTheme: 'riseup',
            ticketAttendanceMode: 'OFFLINE',
            ticketConfig: JSON.stringify({
              eventType: 'Hackathon',
              attendanceMode: 'OFFLINE',
              requestedStartDate: '2026-11-14',
              requestedEndDate: '2026-11-16',
            }),
            submissionFileName: 'neural_ninjas_architecture.pdf',
            submissionFileSize: '3.4 MB',
            submissionFileType: 'PDF',
            submissionRound: 'Round 1: Abstract & PPT',
            submissionGithubUrl: 'https://github.com/aveeranex/neural-ninjas-demo',
            submissionStatus: 'FINALIST',
            submissionFeedback:
              'Strong architecture, clear real-time telemetry, and solid live demo.',
            submittedAt: '2026-11-12T14:30:00.000Z',
            scoreInnovation: 24,
            scoreTechnical: 24,
            scorePresentation: 23,
            scoreImpact: 23,
            leaderboardScore: 94,
            leaderboardRank: 1,
            isFinalist: true,
            certificateId: 'AVX-2026-NOV-1001',
            certificateStatus: 'APPROVED',
            awardLevel: 'WINNER_1ST',
            createdAt: '2026-10-20T09:00:00.000Z',
            updatedAt: '2026-11-16T18:00:00.000Z',
          },
          {
            id: 'mock-enr-2',
            userId: activeUser.id,
            eventName: "FUTURE TECH SUMMIT'26",
            eventType: 'Summit',
            teamName: activeUser.teamName || 'Individual Attendee',
            topicTitle: 'AI Infrastructure Keynote Track',
            ticketId: previewTicketState === 'ISSUED' ? 'AVX-TKT-2026-002' : undefined,
            ticketStatus: previewMappedTicketStatus,
            ticketIssuedAt: previewTicketState === 'ISSUED' ? '2026-11-06T10:00:00.000Z' : undefined,
            ticketPassType: 'PARTICIPANT PASS',
            ticketEventDate: '8 DEC - 9 DEC 2026',
            ticketAttendanceMode: 'ONLINE',
            ticketConfig: JSON.stringify({
              eventType: 'Summit',
              attendanceMode: 'ONLINE',
              requestedStartDate: '2026-12-08',
              requestedEndDate: '2026-12-09',
            }),
            certificateStatus: 'NOT_REQUESTED',
            createdAt: '2026-11-05T11:00:00.000Z',
            updatedAt: '2026-11-05T11:00:00.000Z',
          },
        ]
      : [];

  const effectiveEnrollments: EventEnrollment[] =
    category === 'PARTICIPANT'
      ? previewCategory === 'PARTICIPANT'
        ? previewParticipantEnrollments
        : enrollments
      : [];

  const activeEnrollment: EventEnrollment | null =
    category === 'PARTICIPANT'
      ? effectiveEnrollments.find((e) => e.id === activeEnrollmentId) ||
        effectiveEnrollments[0] ||
        null
      : null;

  const effectiveRecord: PublicParticipantInfo = activeEnrollment
    ? {
        ...activeUser,
        enrollmentId: activeEnrollment.id,
        assignedEvent: activeEnrollment.eventName,
        presentedOn: activeEnrollment.eventName,
        eventType: activeEnrollment.eventType,
        teamName: activeEnrollment.teamName || activeUser.teamName,
        topicTitle: activeEnrollment.topicTitle || activeUser.topicTitle,
        topicDomain: activeEnrollment.topicDomain || activeUser.topicDomain,
        contact: activeEnrollment.contact || activeUser.contact,
        ticketId: activeEnrollment.ticketId,
        ticketStatus: activeEnrollment.ticketStatus || 'NOT_ISSUED',
        ticketIssuedAt: activeEnrollment.ticketIssuedAt,
        ticketIssuedBy: activeEnrollment.ticketIssuedBy,
        ticketPassType: activeEnrollment.ticketPassType,
        ticketVenue: activeEnrollment.ticketVenue,
        ticketEventDate: activeEnrollment.ticketEventDate,
        ticketGate: activeEnrollment.ticketGate,
        ticketTheme: activeEnrollment.ticketTheme,
        ticketConfig: activeEnrollment.ticketConfig,
        ticketAttendanceMode: activeEnrollment.ticketAttendanceMode,
        ticketRemarks: activeEnrollment.ticketRemarks,
        submissionFileUrl: activeEnrollment.submissionFileUrl,
        hasSubmissionFile: activeEnrollment.hasSubmissionFile,
        submissionFileName: activeEnrollment.submissionFileName,
        submissionFileSize: activeEnrollment.submissionFileSize,
        submissionFileType: activeEnrollment.submissionFileType,
        submissionGithubUrl: activeEnrollment.submissionGithubUrl,
        submissionNotes: activeEnrollment.submissionNotes,
        submissionRound: activeEnrollment.submissionRound,
        submissionStatus: activeEnrollment.submissionStatus,
        submissionFeedback: activeEnrollment.submissionFeedback,
        submittedAt: activeEnrollment.submittedAt,
        scoreInnovation: activeEnrollment.scoreInnovation,
        scoreTechnical: activeEnrollment.scoreTechnical,
        scorePresentation: activeEnrollment.scorePresentation,
        scoreImpact: activeEnrollment.scoreImpact,
        leaderboardScore: activeEnrollment.leaderboardScore,
        leaderboardRank: activeEnrollment.leaderboardRank,
        isFinalist: activeEnrollment.isFinalist,
        certificateId: activeEnrollment.certificateId,
        participationCertificateId: activeEnrollment.participationCertificateId,
        certificateStatus: activeEnrollment.certificateStatus || 'NOT_REQUESTED',
        certificateApprovedAt: activeEnrollment.certificateApprovedAt,
        awardLevel: activeEnrollment.awardLevel,
        awardOrientation: activeEnrollment.awardOrientation,
        runnerTheme: activeEnrollment.runnerTheme,
        rejectionReason: activeEnrollment.rejectionReason,
      }
    : activeUser;

  const resolvedHostTicketConfig: TicketConfigData | undefined = (() => {
    const targetEv = (effectiveRecord.assignedEvent || effectiveRecord.presentedOn || '').trim();
    const rawFromMap = targetEv ? hostTicketConfigsByEvent[normalizeEventName(targetEv)] : undefined;
    if (rawFromMap) {
      try {
        const parsed = JSON.parse(rawFromMap);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {}
    }
    return hostTicketConfig;
  })();

  const activeEventCertificatesEnabled =
    category !== 'PARTICIPANT' ||
    isCertGenerationEnabledForEvent(
      effectiveRecord.assignedEvent || effectiveRecord.presentedOn,
      certificatesEnabledByEvent
    );

  const activeEventSocialLinks = resolveEventSocialLinks(
    effectiveRecord.assignedEvent || effectiveRecord.presentedOn,
    eventSocialLinksByEvent,
    resolvedHostTicketConfig
  );

  const handleSaveEventSocialShareConfig = async (
    targetEventName: string,
    nextConfig: SocialShareConfig
  ) => {
    const res = await fetch('/api/event/template', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partialSocialShareOnly: true,
        targetEventName,
        socialShareConfig: nextConfig,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save social share links and text.');
    }
    const evKey = normalizeEventName(targetEventName);
    if (evKey && data.hostCertTemplate) {
      setHostCertTemplatesByEvent((prev) => ({
        ...prev,
        [evKey]: data.hostCertTemplate,
      }));
    }
  };

  const isTicketApproved = Boolean(
    effectiveRecord.ticketId &&
      (effectiveRecord.ticketStatus === 'ISSUED' || effectiveRecord.ticketStatus === 'CHECKED_IN')
  );
  const isTicketPending = effectiveRecord.ticketStatus === 'PENDING_APPROVAL';
  const isTicketRevoked = effectiveRecord.ticketStatus === 'REVOKED';
  const hasSubmission = Boolean(
    effectiveRecord.submissionFileUrl ||
      effectiveRecord.hasSubmissionFile ||
      effectiveRecord.submissionFileName ||
      effectiveRecord.submissionGithubUrl ||
      effectiveRecord.submittedAt
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* SUPER ADMIN STAKEHOLDER PREVIEW BAR */}
      {isSuperAdmin && (
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-cyan-500/40 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-xl">
          <div className="space-y-0.5">
            <div className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Super Admin Stakeholder Dashboard &amp; Certificate Previewer</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Switch between roles to inspect their live dashboard view and tailored certificate model:
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'PARTICIPANT', label: 'Participant' },
              { id: 'MENTOR_JURY', label: 'Mentor / Jury (Gold)' },
              { id: 'TECHNICAL_COORDINATOR', label: 'Tech Coordinator' },
              { id: 'EVENT_COORDINATOR', label: 'Event Coordinator' },
              { id: 'ADMIN', label: 'Host Admin' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setPreviewCategory(item.id as UserCategory)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  previewCategory === item.id
                    ? 'bg-aveeranex-cyan text-slate-950 shadow'
                    : 'bg-slate-800 text-slate-300 hover:text-white border border-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}

            {previewCategory === 'PARTICIPANT' && (
              <>
                <select
                  value={previewTicketState}
                  onChange={(e) =>
                    setPreviewTicketState(e.target.value as 'FORM' | 'PENDING' | 'ISSUED')
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-orange-500/40 text-orange-300 text-xs font-bold outline-none"
                >
                  <option value="FORM">Ticket: Generate Form</option>
                  <option value="PENDING">Ticket: Pending Approval</option>
                  <option value="ISSUED">Ticket: Approved Pass</option>
                </select>

                <select
                  value={previewAward}
                  onChange={(e) => setPreviewAward(e.target.value as AwardLevel)}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-500/40 text-amber-300 text-xs font-bold outline-none"
                >
                  <option value="PARTICIPATION">Participation</option>
                  <option value="WINNER_1ST">🥇 1st Winner (Gold)</option>
                  <option value="WINNER_2ND">🥈 2nd Winner (Silver)</option>
                  <option value="WINNER_3RD">🥉 3rd Winner (Bronze)</option>
                  <option value="RUNNER_4TH">🏅 4th Runner</option>
                  <option value="RUNNER_5TH">🎖️ 5th Runner</option>
                </select>

                {previewAward !== 'PARTICIPATION' && (
                  <select
                    value={previewOrientation}
                    onChange={(e) => setPreviewOrientation(e.target.value as 'landscape' | 'portrait')}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-cyan-500/40 text-cyan-300 text-xs font-bold outline-none"
                  >
                    <option value="landscape">Landscape</option>
                    <option value="portrait">Vertical</option>
                  </select>
                )}

                {(previewAward === 'RUNNER_4TH' || previewAward === 'RUNNER_5TH') && (
                  <select
                    value={previewRunnerTheme}
                    onChange={(e) => setPreviewRunnerTheme(e.target.value as 'white' | 'black')}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-500/40 text-white text-xs font-bold outline-none"
                  >
                    <option value="white">Pure White</option>
                    <option value="black">Pure Black</option>
                  </select>
                )}
              </>
            )}

            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-xl bg-purple-950/60 border border-purple-700 text-purple-300 hover:text-white text-xs font-semibold"
            >
              &larr; Back to Admin Console
            </Link>
          </div>
        </div>
      )}

      {/* Top Welcome Banner */}
      <div className="bg-gradient-to-r from-aveeranex-card via-slate-900 to-aveeranex-card border border-aveeranex-border/80 rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="space-y-2 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-aveeranex-teal/20 border border-aveeranex-teal/40 text-aveeranex-cyan text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            {isSuperAdmin && !previewCategory
              ? 'SUPER ADMIN GOVERNANCE ACCOUNT'
              : category === 'MENTOR_JURY'
              ? 'DISTINGUISHED MENTOR / JURY PORTAL'
              : category === 'TECHNICAL_COORDINATOR'
              ? 'TECHNICAL COORDINATOR PORTAL'
              : category === 'EVENT_COORDINATOR'
              ? 'EVENT COORDINATOR PORTAL'
              : category === 'ADMIN'
              ? 'EVENT HOST ADMINISTRATOR'
              : 'PARTICIPANT DASHBOARD'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Welcome, {activeUser.name}!
          </h1>
          <p className="text-slate-400 text-sm max-w-xl">
            {category === 'PARTICIPANT' ? (
              <>
                {effectiveRecord.teamName ? (
                  <>
                    Team <span className="text-white font-semibold">{effectiveRecord.teamName}</span> &bull;{' '}
                  </>
                ) : null}
                {activeUser.college || activeUser.organization || 'Registered Participant'}
              </>
            ) : (
              <>
                <span className="text-white font-semibold">
                  {activeUser.designation || activeUser.technicalResponsibility || activeUser.committeeRole || 'Stakeholder'}
                </span>{' '}
                &bull; {activeUser.organization || activeUser.college}
              </>
            )}
          </p>
        </div>

        {/* Certificate Status Badge & Edit Details Action */}
        <div className="flex flex-col items-start md:items-end gap-2.5 relative z-10">
          {!previewCategory && (
            <button
              type="button"
              onClick={() => setShowEditProfileModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 text-slate-200 hover:text-white text-xs font-semibold transition-all shadow"
            >
              <Edit3 className="w-3.5 h-3.5 text-aveeranex-cyan" />
              <span>Edit My Details</span>
            </button>
          )}

          {(category !== 'PARTICIPANT' || activeEventCertificatesEnabled) && (
            <>
              <div className="text-xs text-slate-400 font-mono">
                {category === 'PARTICIPANT' && activeEnrollment
                  ? `CERTIFICATE STATUS • ${activeEnrollment.eventName}`
                  : 'CERTIFICATE STATUS'}
              </div>
              {effectiveRecord.certificateStatus === 'APPROVED' && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approved &amp; Issued</span>
                </div>
              )}

              {effectiveRecord.certificateStatus === 'PENDING_APPROVAL' && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-400 font-bold text-sm animate-pulse">
                  <Clock className="w-4 h-4" />
                  <span>
                    {category === 'PARTICIPANT'
                      ? 'Pending Host Admin / Coordinator Approval'
                      : 'Pending Administrative Approval'}
                  </span>
                </div>
              )}

              {effectiveRecord.certificateStatus === 'NOT_REQUESTED' && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-sm">
                  <Send className="w-4 h-4 text-cyan-400" />
                  <span>Ready to Generate</span>
                </div>
              )}

              {effectiveRecord.certificateStatus === 'REJECTED' && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-400 font-bold text-sm">
                  <AlertCircle className="w-4 h-4" />
                  <span>Verification Unsuccessful</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* PARTICIPANT APPROVED EVENTS HUB & MULTI-EVENT APPLICATION SWITCHER */}
      {category === 'PARTICIPANT' && (
        <section className="bg-gradient-to-b from-slate-900/95 to-slate-950 border border-cyan-500/35 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-semibold uppercase">
                <Sparkles className="w-3.5 h-3.5 text-aveeranex-cyan" />
                MULTI-EVENT REGISTRATION HUB
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Live Events
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowManualEnrollForm((prev) => !prev)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold transition-all shrink-0 self-start lg:self-auto"
            >
              {showManualEnrollForm ? 'Close Unlisted Event Form' : '+ Apply to Another / Unlisted Event'}
            </button>
          </div>

          {enrollMsg && (
            <div className="p-3.5 rounded-xl bg-cyan-950/50 border border-cyan-500/40 text-cyan-200 text-xs flex items-center justify-between gap-3">
              <span>{enrollMsg}</span>
              <button
                type="button"
                onClick={() => setEnrollMsg(null)}
                className="text-slate-400 hover:text-white font-bold shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Optional Team Name & Topic before applying */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-950/70 border border-slate-800">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Team Name for Next Application <span className="text-slate-500">(Optional)</span>
              </label>
              <input
                type="text"
                value={enrollTeamInput}
                onChange={(e) => setEnrollTeamInput(e.target.value)}
                placeholder={user?.teamName || 'e.g. Individual Attendee or Team Alpha'}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-aveeranex-cyan"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Project / Track Title <span className="text-slate-500">(Optional)</span>
              </label>
              <input
                type="text"
                value={enrollTopicInput}
                onChange={(e) => setEnrollTopicInput(e.target.value)}
                placeholder="e.g. AI Agents for Cloud Resilience"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-aveeranex-cyan"
              />
            </div>
          </div>

          {showManualEnrollForm && (
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-orange-500/40 space-y-3">
              <div className="text-xs font-bold text-orange-300 uppercase font-mono">
                Apply to Unlisted / Custom Event
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={manualEventType}
                  onChange={(e) => setManualEventType(e.target.value as EventType)}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                >
                  {EVENT_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={manualEventName}
                  onChange={(e) => setManualEventName(e.target.value)}
                  placeholder="Enter exact Event / Summit / Conference name..."
                  className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!manualEventName.trim() || enrollingEventName === manualEventName.trim()}
                  onClick={() => handleApplyToEvent(manualEventName, manualEventType)}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#FF5722] to-amber-500 text-white font-bold text-xs hover:brightness-110 disabled:opacity-50"
                >
                  {enrollingEventName === manualEventName.trim()
                    ? 'Applying...'
                    : 'Apply & Unlock Event Workspace'}
                </button>
              </div>
            </div>
          )}

          {/* Approved Live Events Grid */}
          {livePublicEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {livePublicEvents.map((ev) => {
                const existingEnr = effectiveEnrollments.find((item) =>
                  isSameEvent(item.eventName, ev.name)
                );
                const isSelected = existingEnr && activeEnrollment?.id === existingEnr.id;
                const isApplying = enrollingEventName === ev.name;

                return (
                  <div
                    key={ev.name}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'bg-cyan-950/35 border-aveeranex-cyan shadow-lg shadow-cyan-950/30'
                        : existingEnr
                        ? 'bg-emerald-950/20 border-emerald-500/40'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono font-bold text-[10px] uppercase">
                          {ev.eventType}
                        </span>
                        {ev.dates && (
                          <span className="text-[10px] font-mono text-slate-400 truncate">
                            {ev.dates}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-extrabold text-white leading-snug">
                        {ev.name}
                      </h3>
                      {ev.organization && (
                        <p className="text-[11px] text-slate-400 truncate">
                          Hosted by {ev.organization}
                        </p>
                      )}
                    </div>

                    {existingEnr ? (
                      <button
                        type="button"
                        onClick={() => selectEnrollment(existingEnr)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                          isSelected
                            ? 'bg-aveeranex-cyan text-slate-950 border-aveeranex-cyan'
                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                        }`}
                      >
                        {isSelected ? '✓ Active Workspace' : '✓ Enrolled — Open'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isApplying}
                        onClick={() => handleApplyToEvent(ev.name, ev.eventType)}
                        className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-aveeranex-teal to-aveeranex-cyan hover:brightness-110 text-slate-950 font-extrabold text-xs transition-all disabled:opacity-50"
                      >
                        {isApplying ? 'Applying...' : '+ Apply for Event'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
              No scheduled live events listed right now. Use &ldquo;+ Apply to Another / Unlisted Event&rdquo; above to apply directly.
            </div>
          )}

          {/* My Enrolled Events Switcher Strip */}
          {effectiveEnrollments.length > 0 && (
            <div className="pt-4 border-t border-slate-800 space-y-2.5">
              <div className="text-xs font-mono font-bold uppercase text-slate-400">
                My Enrolled Events ({effectiveEnrollments.length}) &mdash; Select an Event to Manage Ticket, Submission &amp; Certificate
              </div>
              <div className="flex flex-wrap gap-2.5">
                {effectiveEnrollments.map((enr) => {
                  const isActive = activeEnrollment?.id === enr.id;
                  return (
                    <button
                      key={enr.id}
                      type="button"
                      onClick={() => selectEnrollment(enr)}
                      className={`p-3 rounded-2xl border text-left transition-all min-w-[230px] max-w-sm ${
                        isActive
                          ? 'bg-gradient-to-r from-cyan-950/80 to-slate-900 border-aveeranex-cyan shadow-lg'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-cyan-300 uppercase">
                          [{enr.eventType || 'Event'}]
                        </span>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full bg-aveeranex-cyan text-slate-950 font-extrabold text-[9px] uppercase">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-white truncate mt-0.5">
                        {enr.eventName}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-mono">
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            enr.ticketStatus === 'ISSUED' || enr.ticketStatus === 'CHECKED_IN'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : enr.ticketStatus === 'PENDING_APPROVAL'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          Ticket: {enr.ticketStatus === 'ISSUED' || enr.ticketStatus === 'CHECKED_IN' ? 'Approved' : enr.ticketStatus === 'PENDING_APPROVAL' ? 'Pending' : 'Ready'}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            enr.submissionFileName || enr.submittedAt
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          Submission: {enr.submissionFileName || enr.submittedAt ? 'Uploaded' : 'Open'}
                        </span>
                        {isCertGenerationEnabledForEvent(
                          enr.eventName,
                          certificatesEnabledByEvent
                        ) && (
                          <span
                            className={`px-1.5 py-0.5 rounded border ${
                              enr.certificateStatus === 'APPROVED'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : enr.certificateStatus === 'PENDING_APPROVAL'
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            Cert: {enr.certificateStatus === 'APPROVED' ? 'Issued' : enr.certificateStatus === 'PENDING_APPROVAL' ? 'Pending' : 'Ready'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* GUIDED PROMPT WHEN PARTICIPANT HAS NOT APPLIED TO ANY EVENT YET */}
      {category === 'PARTICIPANT' && !activeEnrollment && (
        <div className="p-8 rounded-3xl bg-slate-900/80 border-2 border-dashed border-cyan-500/40 text-center space-y-3">
          <div className="text-lg font-extrabold text-white">
            Select or Apply to an Approved Event Above to Get Started
          </div>
          <p className="text-xs sm:text-sm text-slate-400 max-w-2xl mx-auto">
            Your basic participant profile is registered! Click <strong className="text-cyan-300">&ldquo;+ Apply for Event&rdquo;</strong> on any Hackathon, Summit, Conference, or Workshop above to unlock your <strong className="text-white">Entry Ticket Generation</strong> and <strong className="text-white">Project Presentation Submission</strong> workspaces.
          </p>
        </div>
      )}

      {/* PARTICIPANT QUICK NAVIGATION STRIP */}
      {category === 'PARTICIPANT' && activeEnrollment && (
        <div
          className={`grid grid-cols-1 ${
            activeEventCertificatesEnabled ? 'md:grid-cols-3' : 'md:grid-cols-2'
          } gap-4`}
        >
          <a
            href="#block-entry-ticket"
            className="p-4 rounded-2xl bg-slate-900/90 border border-orange-500/35 hover:border-orange-400/70 transition-all flex items-center justify-between gap-3 group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 text-[#FF5722] flex items-center justify-center shrink-0">
                <Ticket className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase text-orange-300 tracking-wider">
                  Block 1
                </div>
                <div className="text-sm font-bold text-white truncate group-hover:text-orange-200">
                  Entry Ticket Generation
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 border ${
                isTicketApproved
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : isTicketPending
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : isTicketRevoked
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {isTicketApproved
                ? effectiveRecord.ticketStatus === 'CHECKED_IN'
                  ? 'Checked In'
                  : 'Issued'
                : isTicketPending
                ? 'Pending Approval'
                : isTicketRevoked
                ? 'Declined'
                : 'Ready'}
            </span>
          </a>

          <a
            href="#block-project-submission"
            className="p-4 rounded-2xl bg-slate-900/90 border border-cyan-500/35 hover:border-cyan-400/70 transition-all flex items-center justify-between gap-3 group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase text-cyan-300 tracking-wider">
                  Block 2
                </div>
                <div className="text-sm font-bold text-white truncate group-hover:text-cyan-200">
                  Project Evaluation
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 border ${
                effectiveRecord.isFinalist || effectiveRecord.submissionStatus === 'FINALIST'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : effectiveRecord.submissionStatus === 'ROUND_1_APPROVED' ||
                    effectiveRecord.submissionStatus === 'ROUND_2_APPROVED'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : hasSubmission
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {hasSubmission
                ? effectiveRecord.submissionStatus?.replace(/_/g, ' ') || 'Submitted'
                : 'Open'}
            </span>
          </a>

          {activeEventCertificatesEnabled && (
            <a
              href="#block-certificate-generation"
              className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-500/35 hover:border-emerald-400/70 transition-all flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase text-emerald-300 tracking-wider">
                    Block 3
                  </div>
                  <div className="text-sm font-bold text-white truncate group-hover:text-emerald-200">
                    Certificate Generation
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 border ${
                  effectiveRecord.certificateStatus === 'APPROVED'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : effectiveRecord.certificateStatus === 'PENDING_APPROVAL'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : effectiveRecord.certificateStatus === 'REJECTED'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {effectiveRecord.certificateStatus === 'APPROVED'
                  ? 'Issued'
                  : effectiveRecord.certificateStatus === 'PENDING_APPROVAL'
                  ? 'Pending'
                  : effectiveRecord.certificateStatus === 'REJECTED'
                  ? 'Declined'
                  : 'Ready'}
              </span>
            </a>
          )}
        </div>
      )}

      {actionMessage && (
        <div className="p-4 rounded-xl bg-cyan-950/40 border border-cyan-800 text-cyan-300 text-sm flex items-center justify-between">
          <span>{actionMessage}</span>
          <button
            onClick={() => setActionMessage(null)}
            className="text-xs text-slate-400 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SUPER ADMIN EVENT COMMAND CARD (When not previewing a stakeholder role) */}
      {isSuperAdmin && !previewCategory && (
        <div className="bg-gradient-to-r from-indigo-950/60 via-slate-900 to-cyan-950/50 border border-indigo-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-xs font-mono font-bold uppercase">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              SUPER ADMIN FULL COMMAND PORTAL
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              Full Platform Command &amp; Event Space Workspace
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Manage hosted events, approve and issue entry tickets, review project submissions, and approve or issue certificates across all events — alongside Event Host Admins and Event Coordinators.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/admin"
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-aveeranex-teal to-aveeranex-cyan text-slate-950 font-extrabold text-xs sm:text-sm hover:brightness-110 shadow-lg shadow-cyan-950/40 inline-flex items-center gap-2 transition-all"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Open Super Admin Console &rarr;</span>
            </Link>
            <a
              href="#super-admin-event-workspace"
              className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-all"
            >
              <span>Event Space Workspace &darr;</span>
            </a>
          </div>
        </div>
      )}

      {/* EVENT HOSTING PROPOSAL CARD (For Event Coordinator & Host Admin) */}
      {(category === 'EVENT_COORDINATOR' ||
        (category === 'ADMIN' && (!isSuperAdmin || Boolean(previewCategory)))) && (
        <div className="bg-gradient-to-b from-aveeranex-card/80 to-slate-900 border border-purple-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-950/80 border border-purple-700 text-purple-300 text-xs font-mono font-semibold uppercase">
                <Trophy className="w-3.5 h-3.5 text-purple-400" />
                HOSTED EVENT PROPOSAL &amp; DETAILS
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Manage Your Hackathon / Competition Proposal
              </h2>
              <p className="text-slate-400 text-xs sm:text-sm">
                Complete your event details (rounds, dates, winning prizes, sample banner in 1200 &times; 630 px, and description). Once approved by the Super Admin, your event goes live for participant registration and submissions.
              </p>
            </div>

            <div className="shrink-0">
              {user.eventApproved ? (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 font-bold text-xs">
                  <CheckCircle2 className="w-4 h-4" />
                  Event Approved &amp; Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-400 font-bold text-xs">
                  <Clock className="w-4 h-4" />
                  Pending Super Admin Approval
                </span>
              )}
            </div>
          </div>

          {eventMsg && (
            <div className="p-4 rounded-xl bg-cyan-950/40 border border-cyan-700 text-cyan-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>{eventMsg}</span>
            </div>
          )}

          <form onSubmit={handleEventUpdate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Event / Hackathon / Competition Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="Enter your Event / Hackathon Name"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Event Format / Category
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400 cursor-pointer"
                >
                  {EVENT_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Number of Rounds
                </label>
                <input
                  type="text"
                  value={eventRounds}
                  onChange={(e) => setEventRounds(e.target.value)}
                  placeholder="e.g. 3 Rounds (Screening, Prototype, Finale)"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Event Dates
                </label>
                <input
                  type="text"
                  value={eventDates}
                  onChange={(e) => setEventDates(e.target.value)}
                  placeholder="e.g. 15 Dec 2026 - 17 Dec 2026"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Winning Prizes
                </label>
                <input
                  type="text"
                  value={eventPrizes}
                  onChange={(e) => setEventPrizes(e.target.value)}
                  placeholder="e.g. 1st Prize: ₹50,000 | 2nd Prize: ₹25,000 | 3rd Prize: ₹10,000"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Sample Banner Image <span className="text-slate-400">(Recommended dimensions: 1200 &times; 630 px, PNG/JPG)</span>
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-purple-950 file:text-purple-300 hover:file:bg-purple-900 cursor-pointer"
                />
                {user.eventBannerUrl && (
                  <p className="text-[11px] text-emerald-400 mt-1">
                    Current Banner: <a href={user.eventBannerUrl} target="_blank" rel="noreferrer" className="underline">{user.eventBannerUrl}</a>
                  </p>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Basic Description &amp; Rules
                </label>
                <textarea
                  rows={3}
                  value={eventDescription}
                  onChange={(e) => setEventDescription(e.target.value)}
                  placeholder="Describe your hackathon themes, eligibility, and evaluation process..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingEvent}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:brightness-110 text-white font-bold text-xs shadow-lg transition-all disabled:opacity-50"
              >
                {savingEvent ? 'Saving Proposal...' : 'Save & Submit Event for Super Admin Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OFFICIAL EVENT ENTRY PASS BLOCK (For Mentors/Jury & Technical Coordinators) */}
      {(category === 'MENTOR_JURY' || category === 'TECHNICAL_COORDINATOR') &&
        (!isSuperAdmin || Boolean(previewCategory)) && (
          <section className="bg-gradient-to-b from-slate-900/95 to-slate-950 border border-orange-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-950/70 border border-orange-500/40 text-orange-300 text-xs font-mono font-semibold uppercase">
                  <Ticket className="w-3.5 h-3.5 text-[#FF5722]" />
                  <span>OFFICIAL EVENT ENTRY PASS &bull; HOST ADMIN APPROVED</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  {category === 'MENTOR_JURY'
                    ? 'Mentor / Jury Official Entry Pass'
                    : 'Technical Coordinator Official Entry Pass'}
                </h2>
                <p className="text-slate-400 text-xs sm:text-sm">
                  Passes approved and issued by your Event Host Admin or Event Coordinator appear automatically below with QR check-in verification.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isTicketApproved && effectiveRecord.ticketId ? (
                  <>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        effectiveRecord.ticketStatus === 'CHECKED_IN'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {effectiveRecord.ticketStatus === 'CHECKED_IN'
                          ? 'Checked In'
                          : 'Approved & Issued'}
                      </span>
                    </span>
                    <Link
                      href={`/verify/${effectiveRecord.ticketId}`}
                      target="_blank"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-800/80"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify Pass</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </>
                ) : isTicketPending ? (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs animate-pulse">
                    <Clock className="w-4 h-4" />
                    <span>Pending Host Approval</span>
                  </span>
                ) : isTicketRevoked ? (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs">
                    <AlertCircle className="w-4 h-4" />
                    <span>Declined</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs">
                    <Ticket className="w-3.5 h-3.5 text-[#FF5722]" />
                    <span>Not Issued Yet</span>
                  </span>
                )}
              </div>
            </div>

            {ticketActionSuccess && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{ticketActionSuccess}</span>
              </div>
            )}

            {ticketActionError && (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{ticketActionError}</span>
              </div>
            )}

            {isTicketApproved && effectiveRecord.ticketId ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  {effectiveRecord.ticketAttendanceMode && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-orange-500/40 text-orange-300 font-mono font-bold">
                      {effectiveRecord.ticketAttendanceMode === 'ONLINE' ? (
                        <Globe className="w-3.5 h-3.5" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5" />
                      )}
                      <span>Mode: {effectiveRecord.ticketAttendanceMode}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200">
                    <Calendar className="w-3.5 h-3.5 text-orange-400" />
                    <span>
                      {effectiveRecord.ticketEventDate || effectiveRecord.eventDates || 'Scheduled Event Date'}
                    </span>
                  </span>
                </div>

                {effectiveRecord.ticketRemarks && (
                  <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-3">
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-mono font-bold uppercase text-emerald-300">
                        Host Admin Approval Remarks:
                      </div>
                      <p className="text-slate-200">{effectiveRecord.ticketRemarks}</p>
                    </div>
                  </div>
                )}

                <EventTicketCanvas
                  participantName={effectiveRecord.name}
                  organizationName={
                    effectiveRecord.organization || effectiveRecord.college || 'Event Stakeholder'
                  }
                  eventName={effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                  ticketId={effectiveRecord.ticketId}
                  ticketStatus={effectiveRecord.ticketStatus}
                  passType={
                    effectiveRecord.ticketPassType ||
                    (category === 'MENTOR_JURY'
                      ? 'MENTOR / JURY PASS'
                      : 'TECHNICAL COORDINATOR PASS')
                  }
                  eventDate={
                    effectiveRecord.ticketEventDate ||
                    effectiveRecord.eventDates ||
                    'Scheduled Event Date'
                  }
                  venue={effectiveRecord.ticketVenue || 'Official Event Venue'}
                  gate={effectiveRecord.ticketGate || 'VIP / Organizing Gate'}
                  eventType={effectiveRecord.eventType}
                  email={effectiveRecord.email}
                  contact={effectiveRecord.contact}
                  attendanceMode={effectiveRecord.ticketAttendanceMode}
                  theme={effectiveRecord.ticketTheme || 'riseup'}
                  ticketConfig={previewCategory ? undefined : resolvedHostTicketConfig}
                  onDownloadSuccess={() => {
                    confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
                  }}
                />

                <TicketSocialShareCard
                  attendeeName={effectiveRecord.name}
                  eventName={effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                  passType={
                    effectiveRecord.ticketPassType ||
                    (category === 'MENTOR_JURY'
                      ? 'MENTOR / JURY PASS'
                      : 'TECHNICAL COORDINATOR PASS')
                  }
                  ticketId={effectiveRecord.ticketId}
                  eventDate={
                    effectiveRecord.ticketEventDate ||
                    effectiveRecord.eventDates ||
                    'Scheduled Event Date'
                  }
                  linkedinUrl={activeEventSocialLinks.linkedinUrl}
                  instagramUrl={activeEventSocialLinks.instagramUrl}
                />
              </div>
            ) : isTicketPending && !editingTicketRequest ? (
              <div className="p-6 rounded-2xl bg-amber-950/20 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold uppercase">
                    Pending Host Admin / Coordinator Approval
                  </span>
                  <h3 className="text-base font-bold text-white">
                    Your Entry Pass Request Is Under Review
                  </h3>
                  <p className="text-xs text-slate-300">
                    Event: <strong className="text-white">{effectiveRecord.assignedEvent || ticketEventName}</strong> &bull; Requested Dates: {effectiveRecord.ticketEventDate || 'Scheduled Date'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={fetchUserData}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Check Approval Status</span>
                  </button>
                  {!previewCategory && (
                    <button
                      type="button"
                      onClick={() => setEditingTicketRequest(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-semibold text-xs border border-amber-500/40"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Request</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestTicket} className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
                  Your Host Admin or Event Coordinator can issue your{' '}
                  <strong className="text-white">
                    {category === 'MENTOR_JURY'
                      ? 'Mentor / Jury Entry Pass'
                      : 'Technical Coordinator Entry Pass'}
                  </strong>{' '}
                  directly, or you can request one below with your attendance schedule.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Assigned Event
                    </label>
                    <input
                      type="text"
                      required
                      value={ticketEventName}
                      onChange={(e) => setTicketEventName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Attendance Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['OFFLINE', 'ONLINE'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setTicketAttendanceMode(mode)}
                          className={`py-2 rounded-xl text-xs font-bold border ${
                            ticketAttendanceMode === mode
                              ? 'bg-orange-500/20 border-orange-400 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                  {hostScheduledEventDate ? (
                    <div className="sm:col-span-2 p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono font-bold uppercase text-cyan-300">
                          Event Schedule (Auto-Filled by Host)
                        </div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5 mt-0.5">
                          <Calendar className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                          <span>{hostScheduledEventDate}</span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
                        Printed on Ticket
                      </span>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Start Date <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={ticketStartDate}
                          onChange={(e) => {
                            setTicketStartDate(e.target.value);
                            if (ticketEndDate && e.target.value && ticketEndDate < e.target.value) {
                              setTicketEndDate(e.target.value);
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400 [color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          End Date
                        </label>
                        <input
                          type="date"
                          min={ticketStartDate || undefined}
                          value={ticketEndDate}
                          onChange={(e) => setTicketEndDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400 [color-scheme:dark]"
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="w-full sm:max-w-xs">
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Contact Number <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={ticketContact}
                      onChange={(e) => setTicketContact(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {editingTicketRequest && (
                      <button
                        type="button"
                        onClick={() => setEditingTicketRequest(false)}
                        className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={requestingTicket}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF5722] to-amber-500 text-white font-bold text-xs hover:brightness-110 disabled:opacity-50"
                    >
                      <Ticket className="w-4 h-4" />
                      <span>{requestingTicket ? 'Submitting...' : 'Request Official Entry Pass'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>
        )}

      {/* EVENT SUB-PLATFORM WORKSPACE (Certificate Designer, Onboarding, Submissions, Tickets & Jury Evaluations) */}
      {(category === 'EVENT_COORDINATOR' ||
        category === 'ADMIN' ||
        category === 'MENTOR_JURY' ||
        category === 'TECHNICAL_COORDINATOR' ||
        isSuperAdmin) && (
        <div id="super-admin-event-workspace" className="scroll-mt-24">
          <EventSubplatformWorkspace
            hostUser={activeUser}
            onTemplateSaved={(u) => setUser(u)}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* BLOCK 1: ENTRY TICKET GENERATION (For Participants)                   */}
      {/* ===================================================================== */}
      {category === 'PARTICIPANT' && activeEnrollment && (
        <section
          id="block-entry-ticket"
          className="bg-gradient-to-b from-slate-900/95 to-slate-950 border border-orange-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-950/70 border border-orange-500/40 text-orange-300 text-xs font-mono font-semibold uppercase">
                  <Ticket className="w-3.5 h-3.5 text-[#FF5722]" />
                  BLOCK 1 &bull; ENTRY TICKET GENERATION
                </div>
                <span className="px-2.5 py-1 rounded-full bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 text-[11px] font-mono font-bold">
                  Active Event: {effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                {isTicketApproved
                  ? 'Your Approved Official Event Entry Ticket'
                  : 'Generate Your Event Entry Ticket'}
              </h2>
              <p className="text-slate-400 text-xs sm:text-sm">
                Choose your Event Type, Approved Event (or enter manually), Online/Offline attendance mode, and Calendar Dates. Requests go to Event Host Admin approval before your QR entry pass is issued.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isTicketApproved ? (
                <>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      effectiveRecord.ticketStatus === 'CHECKED_IN'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {effectiveRecord.ticketStatus === 'CHECKED_IN'
                        ? 'Checked In at Venue'
                        : 'Approved & Issued'}
                    </span>
                  </span>

                  <Link
                    href={`/verify/${effectiveRecord.ticketId}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-800/80"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify Pass</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </>
              ) : isTicketPending ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs animate-pulse">
                  <Clock className="w-4 h-4" />
                  <span>Pending Host Admin Approval</span>
                </span>
              ) : isTicketRevoked ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs">
                  <AlertCircle className="w-4 h-4" />
                  <span>Declined &bull; Re-submit Required</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs">
                  <Send className="w-3.5 h-3.5 text-[#FF5722]" />
                  <span>Ready to Generate</span>
                </span>
              )}
            </div>
          </div>

          {ticketActionSuccess && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{ticketActionSuccess}</span>
            </div>
          )}

          {ticketActionError && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{ticketActionError}</span>
            </div>
          )}

          {/* STATE A: APPROVED & ISSUED ENTRY TICKET */}
          {isTicketApproved && effectiveRecord.ticketId ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 font-mono font-bold">
                  Format: {effectiveRecord.eventType || 'Hackathon'}
                </span>
                {effectiveRecord.ticketAttendanceMode && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-orange-500/40 text-orange-300 font-mono font-bold">
                    {effectiveRecord.ticketAttendanceMode === 'ONLINE' ? (
                      <Globe className="w-3.5 h-3.5" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5" />
                    )}
                    <span>Mode: {effectiveRecord.ticketAttendanceMode}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-orange-400" />
                  <span>{effectiveRecord.ticketEventDate || effectiveRecord.eventDates || 'Scheduled Date'}</span>
                </span>
              </div>

              {effectiveRecord.ticketRemarks && (
                <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-3">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-mono font-bold uppercase text-emerald-300">
                      Host Admin Approval Remarks:
                    </div>
                    <p className="text-slate-200">{effectiveRecord.ticketRemarks}</p>
                  </div>
                </div>
              )}

              <EventTicketCanvas
                participantName={effectiveRecord.name}
                organizationName={effectiveRecord.college || effectiveRecord.organization || 'Registered Institution'}
                eventName={effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                ticketId={effectiveRecord.ticketId}
                ticketStatus={effectiveRecord.ticketStatus}
                passType={effectiveRecord.ticketPassType || 'PARTICIPANT PASS'}
                eventDate={
                  (hasConcreteEventSchedule(effectiveRecord.ticketEventDate)
                    ? effectiveRecord.ticketEventDate
                    : (() => {
                        const matched = publicEventOptions.find((ev) =>
                          isSameEvent(ev.name, effectiveRecord.assignedEvent || effectiveRecord.presentedOn)
                        );
                        return matched?.dates && hasConcreteEventSchedule(matched.dates)
                          ? matched.dates.trim()
                          : effectiveRecord.ticketEventDate;
                      })()) ||
                  effectiveRecord.eventDates ||
                  'Scheduled Event Date'
                }
                venue={effectiveRecord.ticketVenue || 'Official Event Venue'}
                gate={effectiveRecord.ticketGate || 'Gate A • Main Entry'}
                teamName={effectiveRecord.teamName}
                eventType={effectiveRecord.eventType}
                email={effectiveRecord.email}
                contact={effectiveRecord.contact}
                topicTitle={effectiveRecord.topicTitle}
                topicDomain={effectiveRecord.topicDomain}
                location={
                  [effectiveRecord.location, effectiveRecord.state].filter(Boolean).join(', ') || undefined
                }
                attendanceMode={effectiveRecord.ticketAttendanceMode}
                theme={effectiveRecord.ticketTheme || 'riseup'}
                ticketConfig={
                  previewCategory === 'PARTICIPANT' ? undefined : resolvedHostTicketConfig
                }
                onDownloadSuccess={() => {
                  confetti({
                    particleCount: 60,
                    spread: 70,
                    origin: { y: 0.6 },
                  });
                }}
              />

              <TicketSocialShareCard
                attendeeName={effectiveRecord.name}
                eventName={effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                passType={effectiveRecord.ticketPassType || 'PARTICIPANT PASS'}
                ticketId={effectiveRecord.ticketId}
                eventDate={effectiveRecord.ticketEventDate || effectiveRecord.eventDates || 'Scheduled Event Date'}
                linkedinUrl={activeEventSocialLinks.linkedinUrl}
                instagramUrl={activeEventSocialLinks.instagramUrl}
              />
            </div>
          ) : isTicketPending && !editingTicketRequest ? (
            /* STATE B: PENDING HOST ADMIN APPROVAL */
            <div className="p-6 sm:p-8 rounded-2xl bg-amber-950/20 border border-amber-500/40 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0 animate-pulse">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold uppercase">
                      Under Host Admin Review
                    </span>
                    <h3 className="text-lg font-extrabold text-white">
                      Pending Event Host Admin Approval
                    </h3>
                    <p className="text-xs text-slate-300">
                      Your entry ticket request has been sent to the Event Host Admin / Coordinator. Once approved, your QR entry pass will unlock right here.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={fetchUserData}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Check Approval Status</span>
                  </button>

                  {!previewCategory && (
                    <button
                      type="button"
                      onClick={() => setEditingTicketRequest(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-semibold text-xs border border-amber-500/40 transition-all"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Request Details</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs pt-2 border-t border-amber-500/20">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Event Type</span>
                  <div className="font-bold text-orange-300">{effectiveRecord.eventType || 'Hackathon'}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5 sm:col-span-2">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Event Name</span>
                  <div className="font-bold text-white">{effectiveRecord.assignedEvent || effectiveRecord.presentedOn}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Attendance Mode</span>
                  <div className="font-bold text-cyan-300">
                    {effectiveRecord.ticketAttendanceMode === 'ONLINE'
                      ? 'Online (Virtual Access)'
                      : 'Offline (In-Person Venue)'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Event Schedule / Dates</span>
                  <div className="font-bold text-white">{effectiveRecord.ticketEventDate || 'Scheduled Date'}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Team Name</span>
                  <div className="font-semibold text-white">{effectiveRecord.teamName || 'Individual'}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Email ID</span>
                  <div className="font-mono text-slate-200 truncate">{effectiveRecord.email}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Contact Number</span>
                  <div className="font-mono text-slate-200">{effectiveRecord.contact}</div>
                </div>
              </div>
            </div>
          ) : (
            /* STATE C: ENTRY TICKET GENERATION FORM (NOT_ISSUED / REVOKED / EDITING) */
            <form onSubmit={handleRequestTicket} className="space-y-6">
              {isTicketRevoked && (
                <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-mono font-bold uppercase text-rose-300">
                      Previous Entry Ticket Request Declined &bull; Host Remarks:
                    </div>
                    <p className="text-slate-200">
                      {effectiveRecord.ticketRemarks ||
                        'Your previous entry ticket request was declined or revoked. Please update your details below and re-submit.'}
                    </p>
                  </div>
                </div>
              )}

              {/* 1. Event Type Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  1. Event Type <span className="text-rose-400">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {EVENT_TYPES.map((et) => {
                    const liveCount = livePublicEvents.filter(
                      (ev) => ev.eventType.toLowerCase() === et.toLowerCase()
                    ).length;
                    return (
                      <button
                        key={et}
                        type="button"
                        onClick={() => {
                          setTicketEventType(et);
                          const matching = livePublicEvents.filter(
                            (ev) => ev.eventType.toLowerCase() === et.toLowerCase()
                          );
                          if (matching.length > 0) {
                            setUseCustomTicketEvent(false);
                            setTicketEventName(matching[0].name);
                          }
                          setTicketActionError(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                          ticketEventType === et
                            ? 'bg-gradient-to-r from-[#FF5722] to-amber-500 border-orange-400 text-white shadow'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>{et}</span>
                        {liveCount > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                              ticketEventType === et
                                ? 'bg-black/25 text-white'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            }`}
                          >
                            {liveCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Event Name (Approved List OR Manual Other) + 3. Online/Offline */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    2. Event Name <span className="text-rose-400">*</span>{' '}
                    <span className="text-slate-500 font-normal">
                      (Approved list or write manually)
                    </span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <select
                      required={!useCustomTicketEvent}
                      value={useCustomTicketEvent ? '__CUSTOM__' : ticketEventName}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setUseCustomTicketEvent(true);
                          setTicketEventName('');
                        } else {
                          setUseCustomTicketEvent(false);
                          setTicketEventName(val);
                          const matched = publicEventOptions.find((ev) => ev.name === val);
                          if (matched) {
                            setTicketEventType(matched.eventType);
                          }
                        }
                        setTicketActionError(null);
                      }}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:border-orange-400 outline-none cursor-pointer"
                    >
                      {publicEventOptions.length === 0 && (
                        <option value="" disabled>
                          Select or enter event manually...
                        </option>
                      )}
                      {matchingTicketLiveEvents.length > 0 && (
                        <optgroup
                          label={`Live Approved ${ticketEventType}s`}
                          className="bg-slate-950 text-emerald-300"
                        >
                          {matchingTicketLiveEvents.map((ev) => (
                            <option
                              key={`tkt-match-${ev.name}`}
                              value={ev.name}
                              className="bg-slate-950 text-white"
                            >
                              [{ev.eventType}] {ev.name}
                              {ev.organization ? ` — ${ev.organization}` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {(matchingTicketLiveEvents.length > 0
                        ? otherTicketLiveEvents
                        : livePublicEvents
                      ).length > 0 && (
                        <optgroup
                          label={
                            matchingTicketLiveEvents.length > 0
                              ? 'Other Live Approved Events'
                              : 'Live Approved Events'
                          }
                          className="bg-slate-950 text-cyan-300"
                        >
                          {(matchingTicketLiveEvents.length > 0
                            ? otherTicketLiveEvents
                            : livePublicEvents
                          ).map((ev) => (
                            <option
                              key={`tkt-live-${ev.name}`}
                              value={ev.name}
                              className="bg-slate-950 text-white"
                            >
                              [{ev.eventType}] {ev.name}
                              {ev.organization ? ` — ${ev.organization}` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {completedPublicEvents.length > 0 && (
                        <optgroup
                          label="Completed Editions"
                          className="bg-slate-950 text-slate-400"
                        >
                          {completedPublicEvents.map((ev) => (
                            <option
                              key={`tkt-comp-${ev.name}`}
                              value={ev.name}
                              className="bg-slate-950 text-white"
                            >
                              [{ev.eventType}] {ev.name} (Completed)
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <option
                        value="__CUSTOM__"
                        className="bg-slate-950 text-orange-300 font-bold"
                      >
                        + Other — Write Event Name Manually
                      </option>
                    </select>
                  </div>

                  {useCustomTicketEvent && (
                    <input
                      type="text"
                      required
                      value={ticketEventName}
                      onChange={(e) => {
                        setTicketEventName(e.target.value);
                        setTicketActionError(null);
                      }}
                      placeholder={`Write exact ${ticketEventType} name (e.g. FUTURE TECH SUMMIT'26)`}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-orange-500/60 text-white placeholder-slate-500 text-xs focus:border-orange-400 outline-none"
                    />
                  )}
                </div>

                {/* 3. Online / Offline Attendance Mode */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    3. Attendance Mode <span className="text-rose-400">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTicketAttendanceMode('OFFLINE')}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                        ticketAttendanceMode === 'OFFLINE'
                          ? 'bg-orange-500/15 border-orange-400 text-white shadow'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <MapPin
                        className={`w-4 h-4 shrink-0 ${
                          ticketAttendanceMode === 'OFFLINE' ? 'text-[#FF5722]' : 'text-slate-500'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold">Offline</div>
                        <div className="text-[10px] text-slate-400">In-Person Venue</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTicketAttendanceMode('ONLINE')}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                        ticketAttendanceMode === 'ONLINE'
                          ? 'bg-cyan-500/15 border-cyan-400 text-white shadow'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Globe
                        className={`w-4 h-4 shrink-0 ${
                          ticketAttendanceMode === 'ONLINE' ? 'text-cyan-400' : 'text-slate-500'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold">Online</div>
                        <div className="text-[10px] text-slate-400">Virtual Access</div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. Event Dates (Auto-Filled from Event Host when available) */}
              {hostScheduledEventDate ? (
                <div className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/35 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-orange-400" />
                      <span>4. Event Dates (Auto-Filled from Event Host)</span>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 rounded-full font-bold">
                      Printed Directly on Ticket
                    </span>
                  </div>
                  <div className="px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-sm font-bold text-white">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{hostScheduledEventDate}</span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Official schedule set by Event Host Admin / Event Coordinator — no manual date entry needed.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-orange-400" />
                      <span>
                        4. Event Dates Selection (Calendar) <span className="text-rose-400">*</span>
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Start Date <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={ticketStartDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTicketStartDate(val);
                          if (ticketEndDate && val && ticketEndDate < val) {
                            setTicketEndDate(val);
                          }
                          setTicketActionError(null);
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-orange-400 outline-none [color-scheme:dark]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        End Date <span className="text-slate-500">(Optional for multi-day event)</span>
                      </label>
                      <input
                        type="date"
                        min={ticketStartDate || undefined}
                        value={ticketEndDate}
                        onChange={(e) => {
                          setTicketEndDate(e.target.value);
                          setTicketActionError(null);
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-orange-400 outline-none [color-scheme:dark]"
                      />
                    </div>
                  </div>

                  {formattedTicketDatePreview && (
                    <div className="text-[11px] text-emerald-300 font-mono flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Selected Ticket Date(s): {formattedTicketDatePreview}</span>
                    </div>
                  )}
                </div>
              )}

              {/* 5. Team Name, Email ID, Contact Number */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    5. Team Name <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={ticketTeamName}
                      onChange={(e) => setTicketTeamName(e.target.value)}
                      placeholder="e.g. Neural Nexians"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-orange-400 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Email ID <span className="text-emerald-400 font-mono text-[10px]">(Verified)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      readOnly
                      value={effectiveRecord.email}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 text-xs outline-none cursor-not-allowed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Contact Number <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      required
                      value={ticketContact}
                      onChange={(e) => setTicketContact(e.target.value)}
                      placeholder="e.g. +91 9876543210"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-orange-400 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <p className="text-[11px] text-slate-400">
                  Your request routes directly to the <strong className="text-slate-200">Event Host Admin / Coordinator</strong> for approval.
                </p>

                <div className="flex items-center gap-2.5 ml-auto">
                  {editingTicketRequest && (
                    <button
                      type="button"
                      onClick={() => setEditingTicketRequest(false)}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                    >
                      Cancel Edit
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={requestingTicket}
                    className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-[#FF5722] via-orange-500 to-amber-500 hover:brightness-110 active:scale-[0.98] text-white font-bold text-xs shadow-lg shadow-orange-950/30 transition-all disabled:opacity-50"
                  >
                    {requestingTicket ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Submitting for Host Approval...</span>
                      </>
                    ) : (
                      <>
                        <Ticket className="w-4 h-4" />
                        <span>
                          {editingTicketRequest ? 'Update Ticket Request' : 'Generate Entry Ticket'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* BLOCK 2: PROJECT PRESENTATION FOR EVALUATION (For Participants)       */}
      {/* ===================================================================== */}
      {category === 'PARTICIPANT' && activeEnrollment && (
        <section
          id="block-project-submission"
          className="bg-gradient-to-b from-aveeranex-card/80 to-slate-900 border border-aveeranex-cyan/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-700 text-cyan-300 text-xs font-mono font-semibold uppercase">
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  BLOCK 2 &bull; PROJECT PRESENTATION FOR EVALUATION
                </div>
                <span className="px-2.5 py-1 rounded-full bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 text-[11px] font-mono font-bold">
                  Active Event: {effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Project Presentation for Evaluation
              </h2>
              <p className="text-slate-400 text-xs sm:text-sm">
                Select your event and upload your PDF / PPT slides (max 10 MB). Submissions go to designated Event Host Admins &amp; Jury Evaluators for remarks and scoring.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasSubmission ? (
                <div className="p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/40 text-right">
                  <div className="text-[11px] font-mono text-emerald-400 font-bold flex items-center gap-1.5 justify-end">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {effectiveRecord.submissionStatus
                        ? effectiveRecord.submissionStatus.replace(/_/g, ' ')
                        : 'Submitted for Review'}
                    </span>
                  </div>
                  {effectiveRecord.submissionFileName && (
                    <div className="text-xs text-slate-300 font-semibold truncate max-w-[200px]">
                      {effectiveRecord.submissionFileName}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-400 font-mono">
                    {effectiveRecord.submissionFileSize || 'Uploaded'} &bull;{' '}
                    {effectiveRecord.submittedAt
                      ? new Date(effectiveRecord.submittedAt).toLocaleDateString()
                      : 'Active'}
                  </div>
                  {(effectiveRecord.submissionFileUrl || effectiveRecord.hasSubmissionFile) && (
                    <a
                      href={
                        effectiveRecord.submissionFileUrl ||
                        `/api/submission/download?userId=${encodeURIComponent(effectiveRecord.id)}${
                          effectiveRecord.enrollmentId?.startsWith('enr_')
                            ? `&enrollmentId=${encodeURIComponent(effectiveRecord.enrollmentId)}`
                            : ''
                        }`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-cyan-300 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open Submitted File</span>
                    </a>
                  )}
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs">
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Not Submitted Yet</span>
                </span>
              )}
            </div>
          </div>

          {uploadSuccess && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{uploadSuccess}</span>
            </div>
          )}

          {uploadError && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* JURY & EVALUATOR FEEDBACK BANNER */}
          {effectiveRecord.submissionFeedback && (
            <div className="p-4 rounded-2xl bg-cyan-950/60 border border-cyan-700/80 text-cyan-200 text-xs flex items-start gap-3 shadow-lg">
              <Sparkles className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <span className="font-bold text-white uppercase tracking-wider font-mono">
                  Event Host &amp; Jury Review Remarks:
                </span>
                <p className="text-slate-200">{effectiveRecord.submissionFeedback}</p>
                {effectiveRecord.submissionStatus && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-cyan-900 border border-cyan-700 text-cyan-300 text-[10px] font-bold">
                    Evaluation Status: {effectiveRecord.submissionStatus.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* LIVE EVENT STANDINGS & SCORE BREAKDOWN */}
          {(effectiveRecord.leaderboardScore !== undefined ||
            effectiveRecord.leaderboardRank !== undefined ||
            effectiveRecord.scoreInnovation !== undefined) && (
            <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-950/30 via-slate-900 to-slate-950 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-400 text-xl font-bold shadow-lg">
                  🏆
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-mono font-bold text-amber-400 uppercase">
                    Live Event Standings &amp; Evaluation Score
                  </div>
                  <div className="text-base font-extrabold text-white">
                    {effectiveRecord.leaderboardRank ? `Rank #${effectiveRecord.leaderboardRank}` : 'Evaluated'} &bull; Total Score: {effectiveRecord.leaderboardScore ?? 0}/100
                  </div>
                  <div className="text-xs text-slate-400">
                    Current Phase: {effectiveRecord.submissionRound || 'Round 1: Abstract & PPT'}
                  </div>
                  {effectiveRecord.scoreInnovation !== undefined && (
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono text-amber-200/90 pt-0.5">
                      <span>Innovation: {effectiveRecord.scoreInnovation}/25</span>
                      <span>&bull; Tech: {effectiveRecord.scoreTechnical ?? 0}/25</span>
                      <span>&bull; Pitch: {effectiveRecord.scorePresentation ?? 0}/25</span>
                      <span>&bull; Impact: {effectiveRecord.scoreImpact ?? 0}/25</span>
                    </div>
                  )}
                </div>
              </div>

              {effectiveRecord.isFinalist && (
                <span className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500 text-amber-300 font-extrabold text-xs shadow-md">
                  ⭐ Grand Finalist
                </span>
              )}
            </div>
          )}

          <form onSubmit={handleProjectSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Event Selector Dropdown */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Select Event <span className="text-rose-400">*</span>
                </label>
                <select
                  value={selectedEvent}
                  onChange={(e) => setSelectedEvent(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-aveeranex-cyan"
                >
                  {Array.from(
                    new Map(
                      [
                        ...effectiveEnrollments.map((item) => item.eventName),
                        ...ongoingEvents,
                        effectiveRecord.assignedEvent || '',
                      ]
                        .filter((ev) => Boolean(ev && ev.trim()))
                        .map((ev) => [normalizeEventName(ev), ev.trim()] as const)
                    ).values()
                  ).map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              </div>

              {/* Submission Round Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Submission Round <span className="text-rose-400">*</span>
                </label>
                <select
                  value={selectedRound}
                  onChange={(e) => setSelectedRound(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-aveeranex-cyan"
                >
                  <option value="Round 1: Abstract & PPT">Round 1: Abstract &amp; PPT</option>
                  <option value="Round 2: Prototype & Code">Round 2: Prototype &amp; Code</option>
                  <option value="Round 3: Grand Finale Pitch">Round 3: Grand Finale Pitch</option>
                </select>
              </div>

              {/* GitHub / Demo URL */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  GitHub / Live Demo Link <span className="text-slate-500">(Optional)</span>
                </label>
                <div className="relative">
                  <Github className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/your-team/project"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>
            </div>

            {/* Google Drive Direct Folder + Shareable Drive PDF / PPT Link */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-emerald-500/30 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-emerald-300">
                    Google Drive PDF / PPT Link <span className="text-slate-400">(Recommended for large decks — zero portal size limits)</span>
                  </label>
                </div>
                {resolvedHostTicketConfig?.submissionDriveFolderUrl && (
                  <a
                    href={resolvedHostTicketConfig.submissionDriveFolderUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Event Host Google Drive Folder</span>
                  </a>
                )}
              </div>
              <input
                type="url"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view (ensure Anyone with link can view)"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-400"
              />
            </div>

            {/* File Upload Box */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Or Upload Presentation / Documentation <span className="text-slate-400">(PDF or PPT/PPTX within 10 MB)</span>
              </label>
              <div className="relative border-2 border-dashed border-slate-700 hover:border-aveeranex-cyan rounded-2xl p-6 text-center bg-slate-950/60 transition-colors">
                <input
                  type="file"
                  accept=".pdf,.ppt,.pptx"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center space-y-2">
                  <div className="w-12 h-12 rounded-xl bg-cyan-950/60 border border-cyan-800 text-cyan-400 flex items-center justify-center">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold text-white">
                    {submissionFile ? submissionFile.name : 'Click or drag presentation file here'}
                  </div>
                  <p className="text-xs text-slate-400">
                    {submissionFile
                      ? `${(submissionFile.size / (1024 * 1024)).toFixed(2)} MB • Ready to submit`
                      : 'Accepts PDF, PPT, PPTX formats up to 10 MB'}
                  </p>
                </div>
              </div>
            </div>

            {/* Synopsis / Solution Highlights */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Executive Synopsis &amp; Key Features <span className="text-slate-500">(Optional notes for jury)</span>
              </label>
              <textarea
                value={submissionNotes}
                onChange={(e) => setSubmissionNotes(e.target.value)}
                rows={3}
                placeholder="Briefly summarize your architecture, innovations, and problem solved..."
                className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-aveeranex-cyan"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-gradient-to-r from-aveeranex-teal via-cyan-600 to-aveeranex-cyan hover:brightness-110 active:scale-[0.98] text-white font-bold text-xs shadow-lg shadow-cyan-950 transition-all disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Uploading Presentation (max 10MB)...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>{effectiveRecord.submissionFileName ? 'Re-Submit Presentation' : 'Submit Project for Evaluation'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ===================================================================== */}
      {/* BLOCK 3: CERTIFICATE GENERATION & VERIFIED CREDENTIALS                */}
      {/* ===================================================================== */}
      {(category !== 'PARTICIPANT' ||
        (Boolean(activeEnrollment) && activeEventCertificatesEnabled)) && (
      <section
        id="block-certificate-generation"
        className={`scroll-mt-24 ${
          category === 'PARTICIPANT'
            ? 'bg-gradient-to-b from-slate-900/90 to-slate-950 border border-emerald-500/35 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6'
            : 'space-y-8'
        }`}
      >
        {category === 'PARTICIPANT' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-semibold uppercase">
                  <Award className="w-3.5 h-3.5 text-emerald-400" />
                  BLOCK 3 &bull; CERTIFICATE GENERATION
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono font-bold">
                  Active Event: {effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Certificate Generation &amp; Verified Credentials
              </h2>
              <p className="text-slate-400 text-xs sm:text-sm">
                Submit your certificate request to your Event Host Admin / Event Coordinator for approval and download your QR-verified certificate upon approval.
              </p>
            </div>

            <div className="shrink-0">
              {effectiveRecord.certificateStatus === 'APPROVED' && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-xs">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approved &amp; Issued</span>
                </span>
              )}
              {effectiveRecord.certificateStatus === 'PENDING_APPROVAL' && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs animate-pulse">
                  <Clock className="w-4 h-4" />
                  <span>Pending Host / Coordinator Approval</span>
                </span>
              )}
              {effectiveRecord.certificateStatus === 'NOT_REQUESTED' && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs">
                  <Send className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Ready to Generate</span>
                </span>
              )}
              {effectiveRecord.certificateStatus === 'REJECTED' && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs">
                  <AlertCircle className="w-4 h-4" />
                  <span>Declined &bull; Remarks Attached</span>
                </span>
              )}
            </div>
          </div>
        )}
        {/* CASE 1: NOT_REQUESTED - Generate Certificate Card */}
        {effectiveRecord.certificateStatus === 'NOT_REQUESTED' && (
          <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-b from-aveeranex-card to-slate-900 border-2 border-dashed border-aveeranex-cyan/40 text-center space-y-6 max-w-3xl mx-auto shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-aveeranex-teal to-cyan-400 flex items-center justify-center mx-auto text-white shadow-lg shadow-cyan-950">
              <Award className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                {category === 'MENTOR_JURY'
                  ? 'Request Prestige Mentor / Jury Recognition Certificate'
                  : category === 'TECHNICAL_COORDINATOR'
                  ? 'Request Technical Coordinator Certificate'
                  : category === 'EVENT_COORDINATOR'
                  ? 'Request Event Coordinator Certificate'
                  : 'Generate Your Certificate of Participation'}
              </h2>
              <p className="text-slate-300 text-sm sm:text-base max-w-xl mx-auto">
                {category === 'PARTICIPANT' ? (
                  <>
                    Ready to receive your official credentials for{' '}
                    <span className="text-aveeranex-cyan font-semibold">
                      {effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                    </span>
                    ? Clicking below will submit your certificate request to your Event Host Admin / Event Coordinator for verification and issuance.
                  </>
                ) : (
                  <>
                    Ready to receive your official credentials for{' '}
                    <span className="text-aveeranex-cyan font-semibold">
                      {effectiveRecord.assignedEvent || effectiveRecord.presentedOn}
                    </span>
                    ? Clicking below will submit your profile to the central administration for official signature and issuance.
                  </>
                )}
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={handleRequestCertificate}
                disabled={requesting}
                className="inline-flex items-center gap-3 px-8 py-4 rounded-xl bg-gradient-to-r from-aveeranex-teal via-cyan-500 to-emerald-500 hover:brightness-110 active:scale-[0.98] text-white font-bold text-base shadow-xl shadow-cyan-900/40 transition-all disabled:opacity-50"
              >
                {requesting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <Award className="w-5 h-5" />
                    <span>Generate Certificate</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* CASE 2: PENDING_APPROVAL - Review Notice */}
        {effectiveRecord.certificateStatus === 'PENDING_APPROVAL' && (
          <div className="p-8 sm:p-10 rounded-3xl bg-amber-950/20 border border-amber-500/40 text-center space-y-6 max-w-3xl mx-auto shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto animate-pulse">
              <Clock className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-mono font-semibold uppercase">
                {category === 'PARTICIPANT'
                  ? 'Under Host Admin / Coordinator Review'
                  : 'Under Administrative Review'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                Certificate Authorization in Progress
              </h2>
              <p className="text-slate-300 text-sm max-w-lg mx-auto">
                {category === 'PARTICIPANT'
                  ? `Your credential request is currently being reviewed by your Event Host Admin / Event Coordinator for ${
                      effectiveRecord.assignedEvent || effectiveRecord.presentedOn
                    }. Once approved, your verified certificate will appear here ready for high-resolution download.`
                  : `Your credential request is currently being processed by the administration for ${
                      effectiveRecord.assignedEvent || effectiveRecord.presentedOn
                    }. Once approved, your verified certificate will appear here ready for high-resolution download.`}
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center">
              <button
                onClick={fetchUserData}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-all"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Check Status</span>
              </button>
            </div>
          </div>
        )}

        {/* CASE 3: APPROVED - Live Dynamic Certificate Canvas & Verification */}
        {effectiveRecord.certificateStatus === 'APPROVED' && effectiveRecord.certificateId && (
          <div className="space-y-10">
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                    <Award className="w-6 h-6 text-aveeranex-cyan" />
                    <span>Your Official Verified Certificate</span>
                  </h2>
                  <p className="text-slate-400 text-xs sm:text-sm">
                    Verified and signed by Dr. Rajesh Kumar, Director, AVEERANEX (OPC) PVT. LTD.
                  </p>
                </div>

                <Link
                  href={`/verify/${effectiveRecord.certificateId}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-800/80"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Public Verification Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              {/* Dual Certificate Switcher if recipient has BOTH Winner/Runner + Participation */}
              {effectiveRecord.participationCertificateId && effectiveRecord.awardLevel !== 'PARTICIPATION' && (
                <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-slate-900/90 border border-slate-800 w-fit">
                  <button
                    type="button"
                    onClick={() => setCertTab('AWARD')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      certTab === 'AWARD'
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    🏆 {effectiveRecord.awardLevel?.replace(/_/g, ' ')} Certificate
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertTab('PARTICIPATION')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      certTab === 'PARTICIPATION'
                        ? 'bg-aveeranex-teal text-white shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    🎓 Certificate of Participation
                  </button>
                </div>
              )}

              {/* Dynamic Certificate Renderer supporting all categories & award levels */}
              {(() => {
                const certEventName = (
                  effectiveRecord.assignedEvent ||
                  effectiveRecord.presentedOn ||
                  ''
                ).trim();
                const certEventKey = normalizeEventName(certEventName);
                const baseHostTemplate = hostCertTemplatesByEvent[certEventKey] || undefined;
                const activeAward =
                  certTab === 'PARTICIPATION' && effectiveRecord.participationCertificateId
                    ? 'PARTICIPATION'
                    : effectiveRecord.awardLevel;
                const resolvedHostCertTemplate = resolveRecipientCertTemplate(
                  baseHostTemplate,
                  {
                    category: effectiveRecord.category,
                    awardLevel: activeAward,
                    optionItem: null,
                  }
                );
                const matchedEventOption = publicEventOptions.find((ev) =>
                  isSameEvent(ev.name, certEventName)
                );
                const resolvedCertDates =
                  (effectiveRecord.eventDates && effectiveRecord.eventDates !== 'Upcoming'
                    ? effectiveRecord.eventDates
                    : '') ||
                  (matchedEventOption?.dates && matchedEventOption.dates !== 'Upcoming'
                    ? matchedEventOption.dates
                    : '');

                return (
                  <CertificateCanvas
                    participantName={effectiveRecord.name}
                    teamName={effectiveRecord.teamName}
                    certificateId={
                      certTab === 'PARTICIPATION' && effectiveRecord.participationCertificateId
                        ? effectiveRecord.participationCertificateId
                        : effectiveRecord.certificateId
                    }
                    topicTitle={effectiveRecord.topicTitle}
                    college={effectiveRecord.college}
                    category={effectiveRecord.category}
                    awardLevel={
                      certTab === 'PARTICIPATION' && effectiveRecord.participationCertificateId
                        ? 'PARTICIPATION'
                        : effectiveRecord.awardLevel
                    }
                    awardOrientation={
                      resolvedHostCertTemplate?.orientation ||
                      (certTab === 'PARTICIPATION' && effectiveRecord.participationCertificateId
                        ? 'landscape'
                        : effectiveRecord.awardOrientation)
                    }
                    runnerTheme={effectiveRecord.runnerTheme}
                    organization={effectiveRecord.organization}
                    designation={effectiveRecord.designation}
                    specialization={effectiveRecord.specialization}
                    eventDates={resolvedCertDates || undefined}
                    issueDate={resolvedCertDates || undefined}
                    presentedOn={certEventName}
                    template={resolvedHostCertTemplate}
                    onDownloadSuccess={() => {
                      confetti({
                        particleCount: 70,
                        spread: 80,
                        origin: { y: 0.6 },
                      });
                    }}
                  />
                );
              })()}
            </div>

            {/* Social Share & Tagging Card */}
            {(() => {
              const shareEventName = (
                effectiveRecord.assignedEvent ||
                effectiveRecord.presentedOn ||
                ''
              ).trim();
              const shareEventKey = normalizeEventName(shareEventName);
              const baseShareTemplate = shareEventKey
                ? hostCertTemplatesByEvent[shareEventKey]
                : undefined;
              const canSaveSocial = Boolean(
                isSuperAdmin || category === 'ADMIN' || category === 'EVENT_COORDINATOR'
              );
              return (
                <SocialShareCard
                  participantName={effectiveRecord.name}
                  teamName={effectiveRecord.teamName || ''}
                  topicTitle={effectiveRecord.topicTitle || ''}
                  organization={effectiveRecord.college || effectiveRecord.organization || ''}
                  eventName={shareEventName}
                  certificateId={effectiveRecord.certificateId}
                  socialShareConfig={baseShareTemplate?.socialShareConfig}
                  fallbackHostSocial={activeEventSocialLinks}
                  canSaveToEvent={canSaveSocial}
                  onSaveEventConfig={(cfg) =>
                    handleSaveEventSocialShareConfig(shareEventName, cfg)
                  }
                />
              );
            })()}
          </div>
        )}

        {/* CASE 4: REJECTED */}
        {effectiveRecord.certificateStatus === 'REJECTED' && (
          <div className="p-8 rounded-3xl bg-rose-950/20 border border-rose-500/40 text-center space-y-4 max-w-2xl mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-white">Certificate Request Not Approved</h2>
            <p className="text-slate-300 text-sm">
              Event Host / Coordinator Remarks:{' '}
              {effectiveRecord.rejectionReason || 'Details did not match event evaluation criteria.'}
            </p>
            <button
              onClick={handleRequestCertificate}
              className="px-6 py-2.5 rounded-xl bg-aveeranex-teal text-white font-semibold text-sm"
            >
              Re-submit Request
            </button>
          </div>
        )}

        {/* TRACK & PARTICIPATION CERTIFICATE OPTIONS (ONE OR MANY REQUESTS) */}
        {(() => {
          const trackEventName = (
            effectiveRecord.assignedEvent ||
            effectiveRecord.presentedOn ||
            ''
          ).trim();
          const trackEventKey = normalizeEventName(trackEventName);
          const hostBaseTemplate = hostCertTemplatesByEvent[trackEventKey] || undefined;
          const publishedOptions = (certificateOptionsByEvent[trackEventKey] || []).filter(
            (opt) => opt.enabled !== false
          );
          const matchingRequests = certificateRequests.filter((cr) =>
            isSameEvent(cr.eventName, trackEventName)
          );
          const matchedEventOpt = publicEventOptions.find((ev) =>
            isSameEvent(ev.name, trackEventName)
          );
          const resolvedTrackDates =
            (effectiveRecord.eventDates && effectiveRecord.eventDates !== 'Upcoming'
              ? effectiveRecord.eventDates
              : '') ||
            (matchedEventOpt?.dates && matchedEventOpt.dates !== 'Upcoming'
              ? matchedEventOpt.dates
              : '');

          if (publishedOptions.length === 0 && matchingRequests.length === 0) {
            return null;
          }

          const selectableOptions = publishedOptions.filter((opt) => {
            const existing = matchingRequests.find((r) => r.optionId === opt.id);
            return !existing || existing.status === 'REJECTED';
          });
          const checkedSelectable = selectableOptions.filter((opt) =>
            selectedCertOptionIds.includes(opt.id)
          );
          const approvedRequests = matchingRequests.filter(
            (cr) => cr.status === 'APPROVED' && cr.certificateId
          );

          return (
            <div className="space-y-6 pt-4 border-t border-slate-800/80">
              {publishedOptions.length > 0 && (
                <div className="p-6 rounded-3xl bg-slate-900/75 border border-purple-500/35 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                        <Award className="w-5 h-5 text-purple-400" />
                        <span>Participation &amp; Track Certificate Options</span>
                      </h3>
                      <p className="text-xs text-slate-400">
                        Select one or multiple certificate tracks offered for{' '}
                        <span className="text-cyan-300 font-semibold">{trackEventName}</span>{' '}
                        (Hackathon, Summit, Workshop, Conference, etc.) to submit generation requests.
                      </p>
                    </div>
                    {checkedSelectable.length > 0 && (
                      <button
                        type="button"
                        disabled={requestingTracks}
                        onClick={() =>
                          handleRequestTrackCertificates(checkedSelectable, trackEventName)
                        }
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:brightness-110 text-white text-xs font-bold shadow-lg disabled:opacity-50 inline-flex items-center gap-2 shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {requestingTracks
                            ? 'Submitting...'
                            : `Request Selected (${checkedSelectable.length})`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {publishedOptions.map((opt) => {
                      const req = matchingRequests.find((r) => r.optionId === opt.id);
                      const isLocked =
                        req?.status === 'APPROVED' || req?.status === 'PENDING_APPROVAL';
                      const isChecked = selectedCertOptionIds.includes(opt.id);

                      return (
                        <div
                          key={opt.id}
                          className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                            req?.status === 'APPROVED'
                              ? 'bg-emerald-950/20 border-emerald-500/40'
                              : req?.status === 'PENDING_APPROVAL'
                              ? 'bg-amber-950/20 border-amber-500/40'
                              : isChecked
                              ? 'bg-purple-950/35 border-purple-400'
                              : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <span className="inline-flex px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/30 text-purple-200 text-[10px] font-bold uppercase">
                                {opt.optionType}
                              </span>
                              <div className="font-bold text-white text-sm leading-snug">
                                {opt.label}
                              </div>
                            </div>
                            {!isLocked && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedCertOptionIds((prev) => [...prev, opt.id]);
                                  } else {
                                    setSelectedCertOptionIds((prev) =>
                                      prev.filter((id) => id !== opt.id)
                                    );
                                  }
                                }}
                                className="w-4 h-4 accent-purple-500 mt-1 cursor-pointer shrink-0"
                              />
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                            {req?.status === 'APPROVED' ? (
                              <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Issued ({req.certificateId})</span>
                              </span>
                            ) : req?.status === 'PENDING_APPROVAL' ? (
                              <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Pending Approval</span>
                              </span>
                            ) : (
                              <>
                                <span className="text-[11px] text-slate-400">
                                  {req?.status === 'REJECTED' ? 'Declined' : 'Available'}
                                </span>
                                <button
                                  type="button"
                                  disabled={requestingTracks}
                                  onClick={() =>
                                    handleRequestTrackCertificates([opt], trackEventName)
                                  }
                                  className="px-3 py-1 rounded-lg bg-aveeranex-teal hover:bg-cyan-600 text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  {req?.status === 'REJECTED' ? 'Re-request' : 'Request'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Render Each Approved Track / Option Certificate */}
              {approvedRequests.map((req) => {
                const matchingOpt = publishedOptions.find((o) => o.id === req.optionId);
                const mergedTpl = resolveRecipientCertTemplate(hostBaseTemplate, {
                  category: effectiveRecord.category,
                  awardLevel: req.awardLevel || 'PARTICIPATION',
                  optionItem: matchingOpt || null,
                });
                return (
                  <div
                    key={req.id}
                    className="space-y-3 p-5 rounded-3xl bg-slate-900/60 border border-emerald-500/35"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold uppercase mb-1">
                          {req.optionType} &bull; {req.certificateId}
                        </span>
                        <h3 className="text-base sm:text-lg font-extrabold text-white">
                          {req.optionLabel}
                        </h3>
                      </div>
                      <Link
                        href={`/verify/${req.certificateId}`}
                        target="_blank"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-800/80 w-fit"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verify Track Certificate</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <CertificateCanvas
                      participantName={effectiveRecord.name}
                      teamName={req.teamName || effectiveRecord.teamName}
                      certificateId={req.certificateId!}
                      topicTitle={req.topicTitle || effectiveRecord.topicTitle}
                      college={req.college || effectiveRecord.college}
                      organization={req.organization || effectiveRecord.organization}
                      designation={effectiveRecord.designation}
                      specialization={effectiveRecord.specialization}
                      category={effectiveRecord.category}
                      awardLevel={req.awardLevel || 'PARTICIPATION'}
                      awardOrientation={mergedTpl?.orientation || 'landscape'}
                      runnerTheme={effectiveRecord.runnerTheme}
                      eventDates={resolvedTrackDates || undefined}
                      issueDate={resolvedTrackDates || undefined}
                      presentedOn={req.eventName || trackEventName}
                      optionLabel={req.optionLabel}
                      optionType={req.optionType}
                      template={mergedTpl}
                      onDownloadSuccess={() => {
                        confetti({
                          particleCount: 65,
                          spread: 80,
                          origin: { y: 0.6 },
                        });
                      }}
                    />
                  </div>
                );
              })}

              {approvedRequests.length > 0 &&
                !(effectiveRecord.certificateStatus === 'APPROVED' && effectiveRecord.certificateId) && (() => {
                  const firstApprovedTrack = approvedRequests[0];
                  const trackEv = (firstApprovedTrack.eventName || trackEventName || '').trim();
                  const canSaveTrackSocial = Boolean(
                    isSuperAdmin || category === 'ADMIN' || category === 'EVENT_COORDINATOR'
                  );
                  return (
                    <SocialShareCard
                      participantName={effectiveRecord.name}
                      teamName={firstApprovedTrack.teamName || effectiveRecord.teamName || ''}
                      topicTitle={
                        firstApprovedTrack.topicTitle ||
                        effectiveRecord.topicTitle ||
                        firstApprovedTrack.optionLabel
                      }
                      organization={
                        firstApprovedTrack.college ||
                        firstApprovedTrack.organization ||
                        effectiveRecord.college ||
                        effectiveRecord.organization ||
                        ''
                      }
                      eventName={trackEv}
                      certificateId={firstApprovedTrack.certificateId || ''}
                      socialShareConfig={hostBaseTemplate?.socialShareConfig}
                      fallbackHostSocial={activeEventSocialLinks}
                      canSaveToEvent={canSaveTrackSocial}
                      onSaveEventConfig={(cfg) =>
                        handleSaveEventSocialShareConfig(trackEv, cfg)
                      }
                    />
                  );
                })()}
            </div>
          );
        })()}
      </section>
      )}

      {isSuperAdmin &&
        previewCategory === 'PARTICIPANT' &&
        activeEnrollment &&
        !activeEventCertificatesEnabled && (
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-amber-500/35 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-300 font-mono uppercase text-[11px]">
                  Super Admin Diagnostic Preview Notice
                </div>
                <p className="text-slate-300 mt-0.5">
                  Participant Certificate Generation &amp; Preview is currently <strong className="text-white">DISABLED</strong> for{' '}
                  <strong className="text-cyan-300">{effectiveRecord.assignedEvent || effectiveRecord.presentedOn}</strong>.
                  Real participants do not see Block 3 or Certificate Previews until enabled by the Host Admin, Event Coordinator, or Super Admin.
                </p>
              </div>
            </div>
            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 font-bold text-xs shrink-0 transition-all"
            >
              Manage in Admin Console &rarr;
            </Link>
          </div>
        )}

      {/* Profile Summary Card */}
      <div className="bg-aveeranex-card/50 border border-aveeranex-border/60 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-aveeranex-border/40">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <User className="w-5 h-5 text-aveeranex-cyan" />
              <span>Registered Profile &amp; Stakeholder Record</span>
            </h3>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-slate-400">
                Role: {activeUser.category || 'PARTICIPANT'}
              </span>
              {!previewCategory && (
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-slate-200 hover:text-white text-xs font-semibold transition-all"
                >
                  <Edit3 className="w-3.5 h-3.5 text-aveeranex-cyan" />
                  <span>Edit Profile &amp; Details</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-1">
              <span className="text-xs text-slate-400 uppercase font-mono">Full Name</span>
              <div className="font-semibold text-white">{activeUser.name}</div>
            </div>

            {(effectiveRecord.teamName || activeUser.teamName) && (
              <div className="space-y-1">
                <span className="text-xs text-slate-400 uppercase font-mono">Team Name</span>
                <div className="font-semibold text-white">{effectiveRecord.teamName || activeUser.teamName}</div>
              </div>
            )}

            <div className="space-y-1">
              <span className="text-xs text-slate-400 uppercase font-mono">E-mail ID</span>
              <div className="font-mono text-slate-300">{activeUser.email}</div>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-slate-400 uppercase font-mono">Contact Phone</span>
              <div className="font-mono text-slate-300">{activeUser.contact || 'N/A'}</div>
            </div>

            <div className="space-y-1 md:col-span-2">
              <span className="text-xs text-slate-400 uppercase font-mono">Organization / Institution</span>
              <div className="font-medium text-white">{activeUser.college || activeUser.organization || 'Aveeranex Partner'}</div>
            </div>

            {(effectiveRecord.topicTitle || activeUser.topicTitle) && (
              <div className="space-y-1 md:col-span-2">
                <span className="text-xs text-slate-400 uppercase font-mono">Project Topic</span>
                <div className="font-medium text-aveeranex-cyan">{effectiveRecord.topicTitle || activeUser.topicTitle}</div>
              </div>
            )}

            <div className="space-y-1 md:col-span-3">
              <span className="text-xs text-slate-400 uppercase font-mono">
                {effectiveEnrollments.length > 1 ? `Events Enrolled (${effectiveEnrollments.length})` : 'Event Enrolled'}
              </span>
              {effectiveEnrollments.length > 1 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {effectiveEnrollments.map((enr) => (
                    <span
                      key={enr.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium"
                    >
                      [{enr.eventType}] {enr.eventName}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="font-medium text-emerald-400">
                  {effectiveRecord.assignedEvent ||
                    activeUser.assignedEvent ||
                    activeUser.presentedOn ||
                    'Not Applied Yet (Apply to an Approved Event Above)'}
                </div>
              )}
            </div>
          </div>
        </div>

      {showEditProfileModal && user && !previewCategory && (
        <EditProfileModal
          user={user}
          activeEnrollmentId={
            activeEnrollmentId && activeEnrollmentId.startsWith('enr_')
              ? activeEnrollmentId
              : undefined
          }
          onClose={() => setShowEditProfileModal(false)}
          onSaved={(updatedUser) => {
            setUser(updatedUser);
            setShowEditProfileModal(false);
            fetchUserData();
          }}
        />
      )}
    </div>
  );
}
