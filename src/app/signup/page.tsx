'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  User,
  Users,
  Mail,
  Phone,
  School,
  MapPin,
  Compass,
  Globe,
  Hash,
  Lightbulb,
  Layers,
  Calendar,
  Lock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Award,
  Briefcase,
  Cpu,
  BookmarkCheck,
  Building,
  Building2,
  Linkedin,
  Sparkles,
} from 'lucide-react';
import { UserCategory, EVENT_TYPES, EventType } from '@/lib/types';
import {
  PublicEventOption,
  inferEventType,
  isEventDatePassed,
  normalizeEventName,
} from '@/lib/eventStatus';

const VALID_SIGNUP_CATEGORIES: UserCategory[] = [
  'PARTICIPANT',
  'MENTOR_JURY',
  'TECHNICAL_COORDINATOR',
  'EVENT_COORDINATOR',
  'ADMIN',
];

function formatEventOptionLabel(ev: PublicEventOption): string {
  const orgSuffix = ev.organization ? ` — ${ev.organization}` : '';
  const completedSuffix = ev.status === 'COMPLETED' ? ' (Completed)' : '';
  return `[${ev.eventType}] ${ev.name}${orgSuffix}${completedSuffix}`;
}

function renderStandardEventOptGroups(
  liveList: PublicEventOption[],
  completedList: PublicEventOption[]
) {
  return (
    <>
      {liveList.length > 0 && (
        <optgroup label="Live Approved Events" className="bg-slate-900 text-emerald-300">
          {liveList.map((ev) => (
            <option key={`std-live-${ev.name}`} value={ev.name} className="bg-slate-900 text-white">
              {formatEventOptionLabel(ev)}
            </option>
          ))}
        </optgroup>
      )}
      {completedList.length > 0 && (
        <optgroup label="Completed Editions" className="bg-slate-900 text-slate-400">
          {completedList.map((ev) => (
            <option key={`std-done-${ev.name}`} value={ev.name} className="bg-slate-900 text-white">
              {formatEventOptionLabel(ev)}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

function SignupPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const roleParam = searchParams.get('role') as UserCategory | null;
  const urlRole: UserCategory | null =
    roleParam && VALID_SIGNUP_CATEGORIES.includes(roleParam) ? roleParam : null;
  const urlEvent = searchParams.get('event')?.trim() || null;
  const urlTypeRaw = searchParams.get('type')?.trim() || null;
  const initialEventType: EventType =
    urlTypeRaw || urlEvent ? inferEventType(urlTypeRaw, urlEvent) : 'Hackathon';

  const initialSeedEvents: PublicEventOption[] = urlEvent
    ? [
        {
          id: 'url-selected',
          name: urlEvent,
          eventType: initialEventType,
          dates: '',
          organization: '',
          venue: '',
          hostName: '',
          status: 'LIVE',
        },
      ]
    : [];

  const [category, setCategory] = useState<UserCategory>(urlRole || 'PARTICIPANT');
  const [availableEvents, setAvailableEvents] =
    useState<PublicEventOption[]>(initialSeedEvents);
  const [eventsLoading, setEventsLoading] = useState<boolean>(true);
  const [useCustomEventInput, setUseCustomEventInput] = useState(false);
  const [showOptionalEventPicker, setShowOptionalEventPicker] = useState<boolean>(
    Boolean(urlEvent)
  );
  const [certOptionsByEvent, setCertOptionsByEvent] = useState<
    Record<string, Array<{ id: string; optionType: string; label: string; description?: string }>>
  >({});
  const [selectedCertOptions, setSelectedCertOptions] = useState<string[]>([]);

  const [formData, setFormData] = useState({
    name: '',
    teamName: '',
    email: '',
    contact: '',
    college: '',
    location: '',
    state: '',
    country: 'India',
    pincode: '',
    topicTitle: '',
    topicDomain: 'AI / Machine Learning',
    presentedOn: urlEvent || '',
    eventType: initialEventType,
    organization: '',
    designation: '',
    specialization: 'AI / Machine Learning',
    technicalResponsibility: 'Technical Evaluation & Platform Lead',
    committeeRole: 'Event Management & Organizing Lead',
    linkedinUrl: '',
    assignedEvent: '',
    eventRounds: '',
    eventDates: '',
    eventPrizes: '',
    eventDescription: '',
    password: '',
    confirmPassword: '',
  });

  useEffect(() => {
    let mounted = true;

    if (urlRole) {
      setCategory(urlRole);
    }

    const loadApprovedEvents = async () => {
      setEventsLoading(true);
      let fetched: PublicEventOption[] = [];

      try {
        const res = await fetch('/api/public/events', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.certOptionsByEvent && typeof data.certOptionsByEvent === 'object') {
            setCertOptionsByEvent(data.certOptionsByEvent);
          }
          if (Array.isArray(data.showcaseEvents) && data.showcaseEvents.length > 0) {
            fetched = data.showcaseEvents.map((ev: any) => ({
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
          } else if (Array.isArray(data.eventOptions) && data.eventOptions.length > 0) {
            fetched = data.eventOptions.map((ev: any, idx: number) => ({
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
          } else if (Array.isArray(data.events)) {
            fetched = data.events.map((name: string, idx: number) => ({
              id: `ev-${idx}`,
              name: String(name || '').trim(),
              eventType: inferEventType(null, name),
              dates: '',
              organization: '',
              venue: '',
              hostName: '',
              status: name.toLowerCase().includes("nov'26") ? 'COMPLETED' : 'LIVE',
            }));
          }
        }
      } catch {
        // Fallback handled cleanly below
      }

      if (fetched.length === 0) {
        fetched = [
          {
            id: 'baseline-aveeranex-innovate-nov26',
            name: "AVEERANEX INNOVATE - NOV'26",
            eventType: 'Hackathon',
            dates: '22 November 2026',
            organization: 'AVEERANEX (OPC) PRIVATE LIMITED',
            venue: 'Online Portal',
            hostName: 'Dr. Rajesh Kumar',
            status: 'COMPLETED',
          },
        ];
      }

      // Remove empty names and deduplicate case-insensitively while preserving LIVE-first order
      const deduped = new Map<string, PublicEventOption>();
      fetched
        .filter((ev) => Boolean(ev.name))
        .sort((a, b) => (a.status === b.status ? 0 : a.status === 'LIVE' ? -1 : 1))
        .forEach((ev) => {
          const key = ev.name.toLowerCase();
          if (!deduped.has(key)) {
            deduped.set(key, ev);
          }
        });

      let mergedList = Array.from(deduped.values());
      const resolvedUrlType: EventType | null =
        urlTypeRaw || urlEvent ? inferEventType(urlTypeRaw, urlEvent) : null;

      if (urlEvent) {
        const matched = mergedList.find(
          (ev) => ev.name.trim().toLowerCase() === urlEvent.toLowerCase()
        );
        if (!matched) {
          const syntheticUrlOption: PublicEventOption = {
            id: 'url-selected',
            name: urlEvent,
            eventType: resolvedUrlType || 'Event',
            dates: '',
            organization: '',
            venue: '',
            hostName: '',
            status: 'LIVE',
          };
          mergedList = [syntheticUrlOption, ...mergedList];
        }

        if (!mounted) return;
        setAvailableEvents(mergedList);
        setUseCustomEventInput(false);
        setFormData((prev) => ({
          ...prev,
          presentedOn: matched ? matched.name : urlEvent,
          eventType: matched
            ? matched.eventType || inferEventType(urlTypeRaw, matched.name)
            : resolvedUrlType || prev.eventType,
        }));
      } else {
        if (!mounted) return;
        setAvailableEvents(mergedList);
        const firstLive = mergedList.find((ev) => ev.status === 'LIVE');
        const defaultPick = firstLive || mergedList[0];
        if (defaultPick) {
          setUseCustomEventInput(false);
          // Leave participant presentedOn empty by default unless deep-linked from home screen;
          // non-participant staff categories auto-select a default event.
          setFormData((prev) => ({
            ...prev,
            presentedOn:
              (urlRole || 'PARTICIPANT') === 'PARTICIPANT' ? '' : defaultPick.name,
            eventType: defaultPick.eventType || prev.eventType,
          }));
        }
      }

      if (mounted) {
        setEventsLoading(false);
      }
    };

    loadApprovedEvents();
    return () => {
      mounted = false;
    };
  }, [urlRole, urlEvent, urlTypeRaw]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const topicDomains = [
    'AI / Machine Learning',
    'Generative AI & LLMs',
    'Web3 / Blockchain & Decentralized Systems',
    'Cloud Computing & DevOps',
    'IoT, Robotics & Embedded Systems',
    'HealthTech & BioInformatics',
    'FinTech & InsurTech',
    'Cybersecurity & Ethical Hacking',
    'EdTech & Future of Learning',
    'CleanTech, Green Energy & Sustainability',
    'AR / VR & Spatial Computing',
    'Open Innovation & Social Impact',
  ];

  const liveEvents = availableEvents.filter((ev) => ev.status === 'LIVE');
  const completedEvents = availableEvents.filter((ev) => ev.status === 'COMPLETED');
  const matchingLiveEvents = liveEvents.filter(
    (ev) => ev.eventType.toLowerCase() === formData.eventType.toLowerCase()
  );
  const otherLiveEvents = liveEvents.filter(
    (ev) => ev.eventType.toLowerCase() !== formData.eventType.toLowerCase()
  );
  const selectedEventObj = !useCustomEventInput
    ? availableEvents.find(
        (ev) => ev.name.trim().toLowerCase() === formData.presentedOn.trim().toLowerCase()
      )
    : undefined;
  const isFromHomeScreen = Boolean(
    urlEvent &&
      selectedEventObj &&
      selectedEventObj.name.trim().toLowerCase() === urlEvent.toLowerCase()
  );
  const isTeamBasedEvent =
    formData.eventType === 'Hackathon' || formData.eventType === 'Competition';

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match. Please verify your password.');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);

    try {
      const evKey = normalizeEventName(formData.presentedOn || '');
      const availTrackOpts = certOptionsByEvent[evKey] || [];
      const chosenTrackObjects = availTrackOpts.filter((o) =>
        selectedCertOptions.includes(o.id)
      );
      const payload = {
        ...formData,
        category,
        ...(chosenTrackObjects.length > 0
          ? { requestedCertOptions: chosenTrackObjects }
          : {}),
      };

      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to register.');
      }

      setSuccess(`Registration successful as ${category.replace(/_/g, ' ')}! Redirecting to your dashboard...`);
      setTimeout(() => {
        if (category === 'ADMIN') {
          router.push('/admin');
        } else {
          router.push('/dashboard');
        }
      }, 1200);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 relative">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-aveeranex-teal/20 border border-aveeranex-teal/40 text-aveeranex-cyan text-xs font-semibold uppercase tracking-wider mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            AVEERANEX HACKATHON REGISTRATION
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Portal Registration & Credential Issuance
          </h1>
          <p className="text-slate-400 text-sm mt-2 max-w-lg mx-auto">
            Select your participation category below to register for the official hackathon and verified credentials.
          </p>
        </div>

        {/* Form Container */}
        <div className="bg-aveeranex-card/70 border border-aveeranex-border/80 rounded-2xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
          {error && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* STEP 1: CATEGORY SELECTION (MUST COME FIRST) */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-aveeranex-cyan/40 space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-aveeranex-cyan uppercase tracking-wider font-mono">
                  Select Registration Category <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] text-slate-400">Step 1 of 2</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setCategory('PARTICIPANT')}
                  className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition-all ${
                    category === 'PARTICIPANT'
                      ? 'bg-gradient-to-b from-teal-500/20 to-cyan-500/20 border-aveeranex-cyan text-white shadow-lg shadow-cyan-950'
                      : 'bg-slate-900/60 border-slate-700/80 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <Users className="w-4 h-4 text-aveeranex-cyan" />
                  <span>Participant</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCategory('MENTOR_JURY');
                    if (!formData.presentedOn && availableEvents.length > 0) {
                      const pick = availableEvents.find((e) => e.status === 'LIVE') || availableEvents[0];
                      setFormData((prev) => ({ ...prev, presentedOn: pick.name }));
                    }
                  }}
                  className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition-all ${
                    category === 'MENTOR_JURY'
                      ? 'bg-gradient-to-b from-amber-500/20 to-yellow-500/20 border-amber-400 text-white shadow-lg shadow-amber-950'
                      : 'bg-slate-900/60 border-slate-700/80 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <Award className="w-4 h-4 text-amber-400" />
                  <span>Mentor / Jury</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCategory('TECHNICAL_COORDINATOR');
                    if (!formData.presentedOn && availableEvents.length > 0) {
                      const pick = availableEvents.find((e) => e.status === 'LIVE') || availableEvents[0];
                      setFormData((prev) => ({ ...prev, presentedOn: pick.name }));
                    }
                  }}
                  className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition-all ${
                    category === 'TECHNICAL_COORDINATOR'
                      ? 'bg-gradient-to-b from-cyan-500/20 to-blue-500/20 border-cyan-400 text-white shadow-lg shadow-blue-950'
                      : 'bg-slate-900/60 border-slate-700/80 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  <span>Tech Coordinator</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCategory('EVENT_COORDINATOR')}
                  className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition-all ${
                    category === 'EVENT_COORDINATOR'
                      ? 'bg-gradient-to-b from-emerald-500/20 to-teal-500/20 border-emerald-400 text-white shadow-lg shadow-emerald-950'
                      : 'bg-slate-900/60 border-slate-700/80 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <BookmarkCheck className="w-4 h-4 text-emerald-400" />
                  <span>Event Coord.</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCategory('ADMIN')}
                  className={`col-span-2 sm:col-span-1 p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition-all ${
                    category === 'ADMIN'
                      ? 'bg-gradient-to-b from-purple-500/20 to-indigo-500/20 border-purple-400 text-white shadow-lg shadow-purple-950'
                      : 'bg-slate-900/60 border-slate-700/80 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <Building className="w-4 h-4 text-purple-400" />
                  <span>Host Admin</span>
                </button>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* CATEGORY 1: PARTICIPANT LAYOUT (BASIC SIGNUP + MULTI-EVENT FLOW)          */}
            {/* ========================================================================= */}
            {category === 'PARTICIPANT' && (
              <>
                {/* Basic Signup Multi-Event Guidance Banner + Optional Event Pre-Selection */}
                <div className="p-5 rounded-2xl bg-slate-900/80 border border-cyan-500/35 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono font-bold uppercase tracking-wider">
                        <Sparkles className="w-3 h-3" />
                        Basic Registration &bull; Multi-Event Access
                      </div>
                      <h3 className="text-sm font-bold text-white">
                        Create Your Participant Profile First — Apply to Multiple Approved Events Inside
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Once you complete basic signup below, all approved Live Events (Hackathons, Summits, Conferences, Workshops, etc.) are visible on your Dashboard so you can apply to <strong className="text-white">one or multiple events</strong> for Entry Tickets, Project Submissions, and Certificates.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowOptionalEventPicker((prev) => {
                          const next = !prev;
                          if (!next) {
                            setUseCustomEventInput(false);
                            setFormData((f) => ({ ...f, presentedOn: '' }));
                          } else if (!formData.presentedOn && availableEvents.length > 0) {
                            const firstLive = availableEvents.find((ev) => ev.status === 'LIVE') || availableEvents[0];
                            if (firstLive) {
                              setFormData((f) => ({
                                ...f,
                                presentedOn: firstLive.name,
                                eventType: firstLive.eventType || f.eventType,
                              }));
                            }
                          }
                          return next;
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-semibold shrink-0 transition-all"
                    >
                      {showOptionalEventPicker
                        ? 'Skip Event Selection for Now'
                        : 'Optionally Pre-Select an Event Now'}
                    </button>
                  </div>

                  {showOptionalEventPicker && (
                    <div className="space-y-4 pt-3 border-t border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-xs font-bold text-orange-300 uppercase tracking-wider font-mono">
                          Optional: Pre-Select Program Format &amp; Approved Event
                        </label>
                        {formData.presentedOn && (
                          <button
                            type="button"
                            onClick={() => {
                              setUseCustomEventInput(false);
                              setFormData((f) => ({ ...f, presentedOn: '' }));
                              setShowOptionalEventPicker(false);
                            }}
                            className="text-[11px] text-slate-400 hover:text-rose-300 underline"
                          >
                            Clear / Choose Later on Dashboard
                          </button>
                        )}
                      </div>

                      {/* Event Type Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        {EVENT_TYPES.map((et) => {
                          const liveCountForType = liveEvents.filter(
                            (ev) => ev.eventType.toLowerCase() === et.toLowerCase()
                          ).length;
                          return (
                            <button
                              key={et}
                              type="button"
                              onClick={() => {
                                const matching = liveEvents.filter(
                                  (ev) => ev.eventType.toLowerCase() === et.toLowerCase()
                                );
                                if (matching.length > 0) {
                                  setUseCustomEventInput(false);
                                  setFormData((prev) => ({
                                    ...prev,
                                    eventType: et,
                                    presentedOn: matching[0].name,
                                  }));
                                } else {
                                  setFormData((prev) => ({ ...prev, eventType: et }));
                                }
                                setError(null);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                                formData.eventType === et
                                  ? 'bg-gradient-to-r from-[#FF5722] to-amber-500 border-orange-400 text-white shadow'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              <span>{et}</span>
                              {liveCountForType > 0 && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                                    formData.eventType === et
                                      ? 'bg-black/25 text-white'
                                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  }`}
                                >
                                  {liveCountForType}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Auto-Selected Live Approved Event Banner */}
                      {!useCustomEventInput &&
                        selectedEventObj &&
                        selectedEventObj.status === 'LIVE' && (
                          <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-orange-500/10 border border-emerald-500/35 flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold uppercase tracking-wider">
                                <Sparkles className="w-3 h-3" />
                                {isFromHomeScreen
                                  ? 'PRE-SELECTED FROM HOME SCREEN'
                                  : 'LIVE APPROVED EDITION'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-300 text-[10px] font-mono font-bold uppercase">
                                {selectedEventObj.eventType}
                              </span>
                            </div>
                            <div className="text-sm sm:text-base font-bold text-white tracking-tight">
                              {selectedEventObj.name}
                            </div>
                            <p className="text-[11px] text-slate-300">
                              You can also apply for additional approved events from your Dashboard right after signup.
                            </p>
                          </div>
                        )}

                      {/* Particular Event Picker */}
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Select Particular {formData.eventType} <span className="text-slate-500">(Optional)</span>
                        </label>
                        <div className="relative">
                          <Calendar className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                          <select
                            value={useCustomEventInput ? '__CUSTOM__' : formData.presentedOn}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__CUSTOM__') {
                                setUseCustomEventInput(true);
                                setFormData((prev) => ({ ...prev, presentedOn: '' }));
                              } else {
                                setUseCustomEventInput(false);
                                const matched = availableEvents.find((ev) => ev.name === val);
                                setFormData((prev) => ({
                                  ...prev,
                                  presentedOn: val,
                                  eventType: matched ? matched.eventType : prev.eventType,
                                }));
                              }
                              setError(null);
                            }}
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700/80 text-white text-sm focus:border-orange-400 outline-none transition-all appearance-none cursor-pointer"
                          >
                            <option value="" className="bg-slate-950 text-slate-400">
                              -- Skip for now &amp; apply from Dashboard --
                            </option>
                            {matchingLiveEvents.length > 0 && (
                              <optgroup
                                label={`Live Approved ${formData.eventType}s`}
                                className="bg-slate-950 text-emerald-300"
                              >
                                {matchingLiveEvents.map((ev) => (
                                  <option
                                    key={`match-${ev.name}`}
                                    value={ev.name}
                                    className="bg-slate-950 text-white"
                                  >
                                    {formatEventOptionLabel(ev)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {(matchingLiveEvents.length > 0 ? otherLiveEvents : liveEvents).length >
                              0 && (
                              <optgroup
                                label={
                                  matchingLiveEvents.length > 0
                                    ? 'Other Live Approved Events'
                                    : 'Live & Open Approved Events'
                                }
                                className="bg-slate-950 text-cyan-300"
                              >
                                {(matchingLiveEvents.length > 0 ? otherLiveEvents : liveEvents).map(
                                  (ev) => (
                                    <option
                                      key={`live-${ev.name}`}
                                      value={ev.name}
                                      className="bg-slate-950 text-white"
                                    >
                                      {formatEventOptionLabel(ev)}
                                    </option>
                                  )
                                )}
                              </optgroup>
                            )}
                            {completedEvents.length > 0 && (
                              <optgroup
                                label="Completed Editions"
                                className="bg-slate-950 text-slate-400"
                              >
                                {completedEvents.map((ev) => (
                                  <option
                                    key={`comp-${ev.name}`}
                                    value={ev.name}
                                    className="bg-slate-950 text-white"
                                  >
                                    {formatEventOptionLabel(ev)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <option value="__CUSTOM__" className="bg-slate-950 text-orange-300 font-semibold">
                              + Enter a Specific Event Name Manually
                            </option>
                          </select>
                        </div>

                        {useCustomEventInput && (
                          <input
                            type="text"
                            name="presentedOn"
                            placeholder={`Enter exact ${formData.eventType} name...`}
                            value={formData.presentedOn}
                            onChange={handleChange}
                            className="mt-2.5 w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-orange-500/50 text-white placeholder-slate-500 text-sm focus:border-orange-400 outline-none transition-all"
                          />
                        )}

                        {(() => {
                          const evKey = normalizeEventName(formData.presentedOn || '');
                          const trackOptions = certOptionsByEvent[evKey] || [];
                          if (!evKey || trackOptions.length === 0) return null;
                          return (
                            <div className="mt-3 p-3 rounded-xl bg-purple-950/25 border border-purple-500/35 space-y-2">
                              <span className="text-[11px] font-bold text-purple-200 flex items-center gap-1.5">
                                <Award className="w-3.5 h-3.5 text-cyan-400" />
                                <span>
                                  Select Participation / Track Certificate Option(s) to Request:
                                </span>
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {trackOptions.map((opt) => {
                                  const checked = selectedCertOptions.includes(opt.id);
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-all ${
                                        checked
                                          ? 'bg-purple-600/30 border-purple-400 text-white'
                                          : 'bg-slate-950/70 border-slate-800 text-slate-300'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            setSelectedCertOptions((prev) => [...prev, opt.id]);
                                          } else {
                                            setSelectedCertOptions((prev) =>
                                              prev.filter((id) => id !== opt.id)
                                            );
                                          }
                                        }}
                                        className="accent-purple-400"
                                      />
                                      <span className="font-semibold truncate">{opt.label}</span>
                                      <span className="ml-auto text-[10px] font-mono text-cyan-300 shrink-0">
                                        {opt.optionType}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>

                {/* 1. Personal & Contact Details */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-aveeranex-border/40">
                    <User className="w-4 h-4 text-aveeranex-cyan" />
                    <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider font-mono">
                      1. Participant & Contact Information
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Full Name <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="name"
                          required
                          placeholder="e.g. Rahul Sharma"
                          value={formData.name}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        This exact name will be printed on your official certificate.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Team Name <span className="text-slate-500">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Users className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="teamName"
                          placeholder={isTeamBasedEvent ? 'e.g. Neural Nexians (optional now)' : 'e.g. Individual / Optional Team Name'}
                          value={formData.teamName}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Optional during basic signup — you can add or edit this per event on your Dashboard.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Email Address <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="email"
                          name="email"
                          required
                          placeholder="e.g. rahul.sharma@gmail.com"
                          value={formData.email}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Used for certificate delivery & verification link.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Contact / WhatsApp Number <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="tel"
                          name="contact"
                          required
                          placeholder="e.g. +91 9876543210"
                          value={formData.contact}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Academic & Geographic Details */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-aveeranex-border/40">
                    <School className="w-4 h-4 text-aveeranex-cyan" />
                    <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider font-mono">
                      2. Academic & Location Details
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        College / University / Organization / Company <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <School className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="college"
                          required
                          placeholder="e.g. Indian Institute of Technology (IIT), Delhi / Google"
                          value={formData.college}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Automatically fetched onto your official Event Entry Ticket &amp; Certificate.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        City / Location <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="location"
                          required
                          placeholder="e.g. Bengaluru"
                          value={formData.location}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        State <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <Compass className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="state"
                          required
                          placeholder="e.g. Karnataka"
                          value={formData.state}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Country <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <Globe className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="country"
                          required
                          value={formData.country}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        PIN / Postal Code <span className="text-slate-500">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Hash className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="pincode"
                          placeholder="e.g. 560001"
                          value={formData.pincode}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Optional Topic / Session Track Details */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-aveeranex-border/40">
                    <Lightbulb className="w-4 h-4 text-aveeranex-cyan" />
                    <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider font-mono">
                      3. Topic &amp; Track Preferences <span className="text-slate-400 normal-case font-sans">(Optional — editable anytime)</span>
                    </h3>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Topic / Session Title <span className="text-slate-500">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Lightbulb className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          name="topicTitle"
                          placeholder="e.g. Autonomous Edge AI / Area of Interest"
                          value={formData.topicTitle}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Primary Domain / Track <span className="text-slate-500">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Layers className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <select
                          name="topicDomain"
                          value={formData.topicDomain}
                          onChange={handleChange}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-sm focus:border-aveeranex-cyan outline-none transition-all appearance-none cursor-pointer"
                        >
                          {topicDomains.map((domain) => (
                            <option key={domain} value={domain} className="bg-slate-900 text-white">
                              {domain}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ========================================================================= */}
            {/* CATEGORY 2: MENTOR / JURY LAYOUT                                          */}
            {/* ========================================================================= */}
            {category === 'MENTOR_JURY' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-amber-500/40">
                  <Award className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider font-mono">
                    Mentor & Jury Credentials
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Full Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="name"
                        required
                        placeholder="e.g. Dr. Anand Verma"
                        value={formData.name}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-amber-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Official Email Address <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="e.g. anand.verma@company.com"
                        value={formData.email}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-amber-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Contact / Phone Number <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="tel"
                        name="contact"
                        required
                        placeholder="e.g. +91 9876543210"
                        value={formData.contact}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-amber-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Current Organization / Company / University <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="organization"
                        required
                        placeholder="e.g. Microsoft / IIT Madras"
                        value={formData.organization}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-amber-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Professional Designation <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="designation"
                        required
                        placeholder="e.g. Principal AI Architect / Professor"
                        value={formData.designation}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-amber-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Domain Expertise / Area of Specialization <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Layers className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <select
                        name="specialization"
                        value={formData.specialization}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-sm focus:border-amber-400 outline-none transition-all appearance-none cursor-pointer"
                      >
                        {topicDomains.map((domain) => (
                          <option key={domain} value={domain} className="bg-slate-900 text-white">
                            {domain}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Hackathon Event Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <select
                        name="presentedOn"
                        value={formData.presentedOn}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-sm focus:border-amber-400 outline-none transition-all appearance-none cursor-pointer"
                      >
                        {renderStandardEventOptGroups(liveEvents, completedEvents)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      LinkedIn Profile URL <span className="text-slate-500">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Linkedin className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="url"
                        name="linkedinUrl"
                        placeholder="https://linkedin.com/in/username"
                        value={formData.linkedinUrl}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-amber-400 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* CATEGORY 3: TECHNICAL COORDINATOR LAYOUT                                  */}
            {/* ========================================================================= */}
            {category === 'TECHNICAL_COORDINATOR' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-cyan-500/40">
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-cyan-300 uppercase tracking-wider font-mono">
                    Technical Coordinator Credentials
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Full Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="name"
                        required
                        placeholder="e.g. Prof. Rajesh Mehra"
                        value={formData.name}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-cyan-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email Address <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="e.g. rajesh.mehra@college.edu"
                        value={formData.email}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-cyan-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Contact Number <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="tel"
                        name="contact"
                        required
                        placeholder="e.g. +91 9876543210"
                        value={formData.contact}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-cyan-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Institution / College <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <School className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="college"
                        required
                        placeholder="e.g. Chennai Institute of Technology"
                        value={formData.college}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-cyan-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Technical Responsibility / Area Managed <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Cpu className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="technicalResponsibility"
                        required
                        placeholder="e.g. Cloud Infrastructure, Evaluation Platform & Code Review Lead"
                        value={formData.technicalResponsibility}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-cyan-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Associated Hackathon Event <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <select
                        name="presentedOn"
                        value={formData.presentedOn}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-sm focus:border-cyan-400 outline-none transition-all appearance-none cursor-pointer"
                      >
                        {renderStandardEventOptGroups(liveEvents, completedEvents)}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* CATEGORY 4: EVENT COORDINATOR LAYOUT                                      */}
            {/* ========================================================================= */}
            {category === 'EVENT_COORDINATOR' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-emerald-500/40">
                  <BookmarkCheck className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-emerald-300 uppercase tracking-wider font-mono">
                    Event Coordinator Credentials
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Full Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="name"
                        required
                        placeholder="e.g. Priya Venkatesh"
                        value={formData.name}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email Address <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="e.g. priya.v@institution.org"
                        value={formData.email}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Contact Number <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="tel"
                        name="contact"
                        required
                        placeholder="e.g. +91 9876543210"
                        value={formData.contact}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      College / Organizing Institution <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <School className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="college"
                        required
                        placeholder="e.g. Andhra University"
                        value={formData.college}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Committee / Organizing Role <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <BookmarkCheck className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="committeeRole"
                        required
                        placeholder="e.g. Student Convenor, Logistics & Jury Hospitality Head"
                        value={formData.committeeRole}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Event Format / Category <span className="text-rose-400">*</span>
                    </label>
                    <select
                      name="eventType"
                      value={formData.eventType}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-sm focus:border-emerald-400 outline-none transition-all cursor-pointer"
                    >
                      {EVENT_TYPES.map((et) => (
                        <option key={et} value={et} className="bg-slate-900 text-white">
                          {et}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Event / {formData.eventType} Name to Host <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="assignedEvent"
                        required
                        placeholder={`Type your ${formData.eventType} Name`}
                        value={formData.assignedEvent}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Number of Rounds <span className="text-slate-500">(or update after login)</span>
                    </label>
                    <input
                      type="text"
                      name="eventRounds"
                      placeholder="e.g. 3 Rounds (Idea, Prototype, Finale)"
                      value={formData.eventRounds}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Event Dates
                    </label>
                    <input
                      type="text"
                      name="eventDates"
                      placeholder="e.g. 15 Dec - 17 Dec 2026"
                      value={formData.eventDates}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Winning Prizes
                    </label>
                    <input
                      type="text"
                      name="eventPrizes"
                      placeholder="e.g. 1st: ₹50,000, 2nd: ₹25,000, 3rd: ₹10,000"
                      value={formData.eventPrizes}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Basic Description &amp; Rules
                    </label>
                    <textarea
                      name="eventDescription"
                      rows={2}
                      placeholder="Brief overview of the hackathon theme and evaluation criteria..."
                      value={formData.eventDescription}
                      onChange={(e) => setFormData((prev) => ({ ...prev, eventDescription: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-emerald-400 outline-none transition-all"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Sample Banner (1200 &times; 630 px) and event edits can also be uploaded from your portal after registration. Your event goes to Super Admin for approval.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* CATEGORY 5: ADMIN (EVENT HOST) LAYOUT                                     */}
            {/* ========================================================================= */}
            {category === 'ADMIN' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-purple-500/40">
                  <Building className="w-4 h-4 text-purple-400" />
                  <h3 className="text-sm font-semibold text-purple-300 uppercase tracking-wider font-mono">
                    Host Admin Details (Colleges & Corporates)
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Administrator Full Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="name"
                        required
                        placeholder="e.g. Dr. K. S. Raman"
                        value={formData.name}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Official Admin Email <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="e.g. hackathon.lead@university.edu"
                        value={formData.email}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Contact Number <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="tel"
                        name="contact"
                        required
                        placeholder="e.g. +91 9876543210"
                        value={formData.contact}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      College / Corporate Host Entity <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="organization"
                        required
                        placeholder="e.g. Vel Tech University / Tech Mahindra"
                        value={formData.organization}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Admin Designation <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="designation"
                        required
                        placeholder="e.g. Dean of Academics / Head of Incubation"
                        value={formData.designation}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Event Format / Category <span className="text-rose-400">*</span>
                    </label>
                    <select
                      name="eventType"
                      value={formData.eventType}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-sm focus:border-purple-400 outline-none transition-all cursor-pointer"
                    >
                      {EVENT_TYPES.map((et) => (
                        <option key={et} value={et} className="bg-slate-900 text-white">
                          {et}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Event / {formData.eventType} Name to Host <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        name="assignedEvent"
                        required
                        placeholder={`Type your ${formData.eventType} Name`}
                        value={formData.assignedEvent}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Number of Rounds <span className="text-slate-500">(or update after login)</span>
                    </label>
                    <input
                      type="text"
                      name="eventRounds"
                      placeholder="e.g. 3 Rounds"
                      value={formData.eventRounds}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Event Dates
                    </label>
                    <input
                      type="text"
                      name="eventDates"
                      placeholder="e.g. 15 Dec - 17 Dec 2026"
                      value={formData.eventDates}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Winning Prizes
                    </label>
                    <input
                      type="text"
                      name="eventPrizes"
                      placeholder="e.g. 1st: ₹50,000, 2nd: ₹25,000, 3rd: ₹10,000"
                      value={formData.eventPrizes}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Basic Description &amp; Rules
                    </label>
                    <textarea
                      name="eventDescription"
                      rows={2}
                      placeholder="Brief description of the event, themes, and rules..."
                      value={formData.eventDescription}
                      onChange={(e) => setFormData((prev) => ({ ...prev, eventDescription: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-purple-400 outline-none transition-all"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Sample Banner (1200 &times; 630 px) and event edits can also be uploaded from your portal after registration. Your event goes to Super Admin for approval.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* STEP 4: PASSWORD CREDENTIALS (COMMON TO ALL CATEGORIES)                   */}
            {/* ========================================================================= */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-2 pb-2 border-b border-aveeranex-border/40">
                <Lock className="w-4 h-4 text-aveeranex-cyan" />
                <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider font-mono">
                  Account Security Password
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      name="password"
                      required
                      placeholder="Minimum 6 characters"
                      value={formData.password}
                      onChange={handleChange}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirm Password <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      name="confirmPassword"
                      required
                      placeholder="Re-enter password"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:border-aveeranex-cyan outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-4">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-aveeranex-teal via-cyan-600 to-aveeranex-cyan hover:brightness-110 active:scale-[0.99] text-white font-bold text-base shadow-xl shadow-cyan-950 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <span>Processing Registration...</span>
                ) : (
                  <>
                    <span>Complete {category.replace(/_/g, ' ')} Registration</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Sign In Link */}
          <div className="text-center pt-8 border-t border-aveeranex-border/40 mt-8">
            <p className="text-sm text-slate-400">
              Already registered?{' '}
              <Link href="/signin" className="text-aveeranex-cyan hover:underline font-semibold">
                Sign In to Your Dashboard &rarr;
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <SignupPageContent />
    </Suspense>
  );
}
