'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Instagram,
  Linkedin,
  Loader2,
  Share2,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  EVENT_TYPES,
  EventSocialLinks,
  TicketAttendanceMode,
  TicketTheme,
} from '@/lib/types';
import { normalizeEventName } from '@/lib/eventStatus';
import {
  BULK_TICKET_ROLES,
  ParsedBulkTicketRow,
  downloadSampleCsv,
  downloadSampleExcel,
  normalizeSocialLink,
  parseCsvText,
  parseSpreadsheetBuffer,
  resolveBulkTicketRole,
  resolveEventSocialLinks,
} from '@/lib/ticketBulkUtils';
import EventTicketCanvas from '@/components/EventTicketCanvas';
import TicketSocialShareCard from '@/components/TicketSocialShareCard';

interface BulkEventOption {
  eventKey: string;
  name: string;
  eventType: string;
  dates?: string;
  organization?: string;
  status?: 'LIVE' | 'COMPLETED';
  visibleOnHome?: boolean;
}

interface GeneratedTicketResult {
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
}

export interface BulkTicketGeneratorPanelProps {
  mode: 'SUPER_ADMIN' | 'HOST';
  fixedEventName?: string;
  fixedEventType?: string;
  defaultVenue?: string;
  defaultEventDate?: string;
  defaultGate?: string;
  defaultTheme?: TicketTheme;
  onGenerated?: () => void;
}

export default function BulkTicketGeneratorPanel({
  mode,
  fixedEventName,
  fixedEventType,
  defaultVenue,
  defaultEventDate,
  defaultGate,
  defaultTheme,
  onGenerated,
}: BulkTicketGeneratorPanelProps) {
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<BulkEventOption[]>([]);
  const [socialLinksByEvent, setSocialLinksByEvent] = useState<Record<string, EventSocialLinks>>({});

  // Target Event
  const [selectedEventName, setSelectedEventName] = useState<string>(fixedEventName || '');
  const [useCustomEvent, setUseCustomEvent] = useState(false);
  const [customEventName, setCustomEventName] = useState('');
  const [eventType, setEventType] = useState<string>(fixedEventType || 'Hackathon');

  // Optional Social Media Handles (LinkedIn & Instagram)
  const [linkedinInput, setLinkedinInput] = useState('');
  const [instagramInput, setInstagramInput] = useState('');
  const [savingSocial, setSavingSocial] = useState(false);

  // Role & Ticket Settings
  const [defaultRoleKey, setDefaultRoleKey] = useState<string>('PARTICIPANT');
  const [customPassType, setCustomPassType] = useState<string>('');
  const [overrideRowRoles, setOverrideRowRoles] = useState<boolean>(false);
  const [attendanceMode, setAttendanceMode] = useState<'' | TicketAttendanceMode>('');
  const [eventDate, setEventDate] = useState<string>(defaultEventDate || '');
  const [venue, setVenue] = useState<string>(defaultVenue || 'Main Auditorium / Online Event Space');
  const [gate, setGate] = useState<string>(defaultGate || 'Gate A • Main Entry');
  const [theme, setTheme] = useState<TicketTheme>(defaultTheme || 'riseup');
  const [remarks, setRemarks] = useState<string>('');

  // File / CSV upload & parsed preview state
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedBulkTicketRow[]>([]);
  const [showCsvPaste, setShowCsvPaste] = useState<boolean>(false);
  const [csvPasteText, setCsvPasteText] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);

  // Result & Feedback
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [generatedTickets, setGeneratedTickets] = useState<GeneratedTicketResult[]>([]);
  const [persistedIssuedTickets, setPersistedIssuedTickets] = useState<GeneratedTicketResult[]>([]);
  const [generationSummary, setGenerationSummary] = useState<{
    totalRows: number;
    issuedCount: number;
    createdUsersCount: number;
    updatedUsersCount: number;
    errorCount: number;
  } | null>(null);
  const [rowErrors, setRowErrors] = useState<
    Array<{ rowNumber: number; name?: string; email?: string; error: string }>
  >([]);
  const [previewTicket, setPreviewTicket] = useState<GeneratedTicketResult | null>(null);

  const effectiveEventName = (
    mode === 'HOST'
      ? fixedEventName || selectedEventName
      : useCustomEvent
      ? customEventName
      : selectedEventName
  ).trim();

  const loadPanelData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/event/bulk-tickets', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const loadedEvents: BulkEventOption[] = Array.isArray(data.events) ? data.events : [];
      const loadedSocial: Record<string, EventSocialLinks> =
        data.socialLinksByEvent && typeof data.socialLinksByEvent === 'object'
          ? data.socialLinksByEvent
          : {};

      setEvents(loadedEvents);
      setSocialLinksByEvent(loadedSocial);
      setPersistedIssuedTickets(Array.isArray(data.issuedTickets) ? data.issuedTickets : []);

      const initialEvent =
        (mode === 'HOST' ? fixedEventName : '') ||
        loadedEvents[0]?.name ||
        '';
      if (initialEvent) {
        setSelectedEventName((prev) => prev || initialEvent);
        const matchedEv = loadedEvents.find(
          (e) => normalizeEventName(e.name) === normalizeEventName(initialEvent)
        );
        if (matchedEv?.eventType && !fixedEventType) {
          setEventType(matchedEv.eventType);
        }
        const initialSocial = resolveEventSocialLinks(initialEvent, loadedSocial);
        setLinkedinInput(initialSocial.linkedinUrl || '');
        setInstagramInput(initialSocial.instagramUrl || '');
      }

      if (data.defaults) {
        if (!defaultEventDate && data.defaults.eventDate) {
          setEventDate((prev) => prev || data.defaults.eventDate);
        }
        if (!defaultVenue && data.defaults.venue) {
          setVenue((prev) => prev || data.defaults.venue);
        }
        if (!defaultGate && data.defaults.gate) {
          setGate((prev) => prev || data.defaults.gate);
        }
        if (!defaultTheme && data.defaults.theme) {
          setTheme(data.defaults.theme);
        }
      }
    } catch (err) {
      console.error('Failed to load bulk ticket panel data:', err);
    } finally {
      setLoading(false);
    }
  }, [mode, fixedEventName, fixedEventType, defaultEventDate, defaultVenue, defaultGate, defaultTheme]);

  useEffect(() => {
    loadPanelData();
  }, [loadPanelData]);

  // Sync social inputs and event type when Super Admin changes selected event
  useEffect(() => {
    if (!effectiveEventName) return;
    const links = resolveEventSocialLinks(effectiveEventName, socialLinksByEvent);
    setLinkedinInput(links.linkedinUrl || '');
    setInstagramInput(links.instagramUrl || '');
    const match = events.find(
      (e) => normalizeEventName(e.name) === normalizeEventName(effectiveEventName)
    );
    if (match) {
      if (match.eventType) setEventType(match.eventType);
      if (match.dates && !defaultEventDate) setEventDate(match.dates);
    }
  }, [effectiveEventName, socialLinksByEvent, events, defaultEventDate]);

  const handleFileUpload = async (file: File | undefined | null) => {
    if (!file) return;
    setBanner(null);
    setFileName(file.name);
    try {
      const lower = file.name.toLowerCase();
      let rows: ParsedBulkTicketRow[] = [];
      if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const txt = await file.text();
        rows = parseCsvText(txt);
      } else {
        const buf = await file.arrayBuffer();
        rows = parseSpreadsheetBuffer(buf);
      }

      if (rows.length === 0) {
        setParsedRows([]);
        setBanner({
          type: 'error',
          text: 'No attendee rows were found in that file. Check that your sheet has "Name" and "Email" columns.',
        });
        return;
      }
      setParsedRows(rows);
    } catch (err: any) {
      setParsedRows([]);
      setBanner({
        type: 'error',
        text: err?.message || 'Could not read Excel / CSV file.',
      });
    }
  };

  const handleApplyCsvPaste = () => {
    setBanner(null);
    const rows = parseCsvText(csvPasteText);
    if (rows.length === 0) {
      setBanner({
        type: 'error',
        text: 'Could not parse any rows. Include a header line such as Name,Email,Role,Organization.',
      });
      return;
    }
    setFileName('pasted-attendees.csv');
    setParsedRows(rows);
  };

  const handleSaveSocialLinks = async () => {
    if (!effectiveEventName) {
      setBanner({ type: 'error', text: 'Please select or enter a target event name first.' });
      return;
    }
    setSavingSocial(true);
    setBanner(null);
    try {
      const res = await fetch('/api/event/bulk-tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_SOCIAL_LINKS',
          eventName: effectiveEventName,
          socialLinkedinUrl: linkedinInput,
          socialInstagramUrl: instagramInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save social media handles.');
      }
      if (data.socialLinksByEvent && typeof data.socialLinksByEvent === 'object') {
        setSocialLinksByEvent(data.socialLinksByEvent);
      }
      setBanner({
        type: 'success',
        text: data.message || 'Social media handles saved!',
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Error saving social media handles.',
      });
    } finally {
      setSavingSocial(false);
    }
  };

  const validRows = parsedRows.filter((r) => r.isValid);
  const invalidRowsCount = parsedRows.length - validRows.length;

  const handleGenerateBulkTickets = async () => {
    if (!effectiveEventName) {
      setBanner({ type: 'error', text: 'Please select or enter a target event name.' });
      return;
    }
    if (validRows.length === 0) {
      setBanner({
        type: 'error',
        text: 'Please upload an Excel/CSV file with at least one valid row (Name & Email).',
      });
      return;
    }

    setGenerating(true);
    setBanner(null);
    setRowErrors([]);
    try {
      const res = await fetch('/api/event/bulk-tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'GENERATE_BULK_TICKETS',
          eventName: effectiveEventName,
          eventType,
          rows: validRows,
          defaultRoleKey,
          customPassType: customPassType.trim() || undefined,
          overrideRowRoles,
          attendanceMode: attendanceMode || undefined,
          eventDate: eventDate.trim() || undefined,
          venue: venue.trim() || undefined,
          gate: gate.trim() || undefined,
          theme,
          remarks: remarks.trim() || undefined,
          socialLinkedinUrl: linkedinInput,
          socialInstagramUrl: instagramInput,
          saveSocialLinks: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Bulk ticket generation failed.');
      }
      if (data.socialLinksByEvent && typeof data.socialLinksByEvent === 'object') {
        setSocialLinksByEvent(data.socialLinksByEvent);
      }
      setGeneratedTickets(Array.isArray(data.generatedTickets) ? data.generatedTickets : []);
      setGenerationSummary(data.summary || null);
      setRowErrors(Array.isArray(data.errors) ? data.errors : []);
      setBanner({
        type: 'success',
        text: data.message || `Issued ${data.summary?.issuedCount || 0} tickets!`,
      });
      await loadPanelData();
      onGenerated?.();
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Error generating bulk tickets.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const normalizedTargetEvent = effectiveEventName ? normalizeEventName(effectiveEventName) : '';
  const filteredPersistedTickets = normalizedTargetEvent
    ? persistedIssuedTickets.filter(
        (t) => normalizeEventName(t.eventName) === normalizedTargetEvent
      )
    : persistedIssuedTickets;

  const displayedGeneratedTickets: GeneratedTicketResult[] = (() => {
    const merged: GeneratedTicketResult[] = [...generatedTickets];
    const seen = new Set(generatedTickets.map((t) => t.ticketId.trim().toUpperCase()));
    for (const t of filteredPersistedTickets) {
      const key = t.ticketId.trim().toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(t);
      }
    }
    return merged;
  })();

  const handleExportGeneratedCsv = () => {
    if (displayedGeneratedTickets.length === 0) return;
    const headers = [
      'Ticket ID',
      'Attendee Name',
      'Email',
      'Role',
      'Pass Type',
      'Organization',
      'Team Name',
      'Contact',
      'Event Name',
      'Event Type',
      'Event Date',
      'Venue',
      'Gate',
      'Mode',
      'Account Status',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...displayedGeneratedTickets.map((t) =>
        [
          esc(t.ticketId),
          esc(t.name),
          esc(t.email),
          esc(t.roleLabel),
          esc(t.passType),
          esc(t.organization),
          esc(t.teamName || ''),
          esc(t.contact),
          esc(t.eventName),
          esc(t.eventType),
          esc(t.eventDate),
          esc(t.venue),
          esc(t.gate),
          esc(t.attendanceMode || 'DEFAULT'),
          esc(t.isNewUser ? 'New User Onboarded' : 'Existing User'),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bulk-issued-tickets-${normalizeEventName(effectiveEventName || 'event').replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const normalizedPreviewLi = normalizeSocialLink('linkedin', linkedinInput);
  const normalizedPreviewIg = normalizeSocialLink('instagram', instagramInput);

  return (
    <div id="bulk-ticket-generator-section" className="space-y-6">
      {banner && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* CARD 1: TARGET EVENT & OPTIONAL SOCIAL MEDIA HANDLES */}
      <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/35 text-orange-300 font-mono text-[10px] font-bold uppercase">
              <FileSpreadsheet className="w-3 h-3" />
              <span>Excel / CSV Bulk Ticket Studio &amp; Social Handles</span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Bulk Generate Tickets by Role &amp; Attach Event Social Handles
            </h3>
            <p className="text-xs text-slate-400">
              Upload an Excel (<code>.xlsx</code>/<code>.xls</code>) or <code>.csv</code> sheet to issue tickets for Participants, Speakers, Jury Members, Mentors, VIPs, or Coordinators.
            </p>
          </div>
          {loading && (
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              <span>Loading events...</span>
            </div>
          )}
        </div>

        {/* Target Event Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-8">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Target Event <span className="text-rose-400">*</span>
            </label>
            {mode === 'HOST' ? (
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-cyan-500/30 text-sm font-bold text-cyan-300 flex items-center justify-between">
                <span>{effectiveEventName || 'Assigned Event'}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-500/30">
                  HOST SCOPED
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <select
                  value={useCustomEvent ? '__CUSTOM__' : selectedEventName}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__CUSTOM__') {
                      setUseCustomEvent(true);
                    } else {
                      setUseCustomEvent(false);
                      setSelectedEventName(val);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs sm:text-sm outline-none focus:border-cyan-400"
                >
                  {events.map((ev) => (
                    <option key={ev.eventKey} value={ev.name}>
                      [{ev.eventType}] {ev.name}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Enter Custom Event Name</option>
                </select>
                {useCustomEvent && (
                  <input
                    type="text"
                    value={customEventName}
                    onChange={(e) => setCustomEventName(e.target.value)}
                    placeholder="Enter full Event / Summit / Hackathon name..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-cyan-500/50 text-white text-xs sm:text-sm outline-none"
                  />
                )}
              </div>
            )}
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Event Format
            </label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              disabled={mode === 'HOST' && Boolean(fixedEventType)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs sm:text-sm outline-none focus:border-cyan-400 disabled:opacity-70"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional Social Media Handles Section */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/80 border border-cyan-500/25 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-cyan-400" />
                <span>Event Social Media Handles for Ticket Sharing</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  Both Optional
                </span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Links saved here are shown directly underneath issued tickets so Participants, Speakers &amp; Jury can post and tag your pages on LinkedIn &amp; Instagram.
              </p>
            </div>
            <button
              type="button"
              disabled={savingSocial || !effectiveEventName}
              onClick={handleSaveSocialLinks}
              className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 transition-all shrink-0"
            >
              {savingSocial ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{savingSocial ? 'Saving...' : 'Save Social Media Handles'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Linkedin className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>LinkedIn Page URL or @handle (Optional)</span>
              </label>
              <input
                type="text"
                value={linkedinInput}
                onChange={(e) => setLinkedinInput(e.target.value)}
                placeholder="e.g. https://linkedin.com/company/aveeranex or @aveeranex"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-[#38bdf8]"
              />
              {normalizedPreviewLi && (
                <div className="text-[10px] font-mono text-cyan-300 truncate">
                  Reflected link: {normalizedPreviewLi.handle} ({normalizedPreviewLi.url})
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Instagram className="w-3.5 h-3.5 text-[#fb7185]" />
                <span>Instagram Handle or URL (Optional)</span>
              </label>
              <input
                type="text"
                value={instagramInput}
                onChange={(e) => setInstagramInput(e.target.value)}
                placeholder="e.g. @aveeranex or https://instagram.com/aveeranex"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-[#fb7185]"
              />
              {normalizedPreviewIg && (
                <div className="text-[10px] font-mono text-rose-300 truncate">
                  Reflected link: {normalizedPreviewIg.handle} ({normalizedPreviewIg.url})
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CARD 2: ROLE SELECTION, DEFAULTS & EXCEL / CSV UPLOAD */}
      <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 shadow-xl">
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-orange-400" />
              <span>Select Ticket Role / Category</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={overrideRowRoles}
                onChange={(e) => setOverrideRowRoles(e.target.checked)}
                className="accent-orange-500 w-3.5 h-3.5"
              />
              <span>Apply selected role to all uploaded rows (ignore Role column)</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BULK_TICKET_ROLES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setDefaultRoleKey(r.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  defaultRoleKey === r.key
                    ? 'bg-gradient-to-r from-[#FF5722] to-amber-500 text-white border-orange-400 shadow'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Role Dropdown
              </label>
              <select
                value={defaultRoleKey}
                onChange={(e) => setDefaultRoleKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
              >
                {BULK_TICKET_ROLES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label} ({r.passType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Custom Pass Badge Override (Optional)
              </label>
              <input
                type="text"
                value={customPassType}
                onChange={(e) => setCustomPassType(e.target.value)}
                placeholder="Leave blank for role default (e.g. SPEAKER PASS)"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Default Attendance Mode
              </label>
              <select
                value={attendanceMode}
                onChange={(e) => setAttendanceMode(e.target.value as '' | TicketAttendanceMode)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
              >
                <option value="">Use File Mode / Standard</option>
                <option value="OFFLINE">Offline (In-Person Venue)</option>
                <option value="ONLINE">Online (Virtual Access)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Event Date / Reporting Time
              </label>
              <input
                type="text"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                placeholder="e.g. 08 Dec - 09 Dec 2026"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Venue / Hall
              </label>
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Main Auditorium / Online Event Space"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Entry Gate / Ticket Theme
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={gate}
                  onChange={(e) => setGate(e.target.value)}
                  placeholder="Gate A • Main Entry"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                />
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as TicketTheme)}
                  className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
                >
                  <option value="riseup">RiseUp</option>
                  <option value="royal">Royal Gold</option>
                  <option value="emerald">Emerald</option>
                  <option value="light">Light</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Host / Admin Remarks on Issued Tickets (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Carry valid ID card at Main Gate A"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-orange-400"
            />
          </div>
        </div>

        {/* Template Downloads & Upload Area */}
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-white">
              Upload Excel (<code>.xlsx</code>, <code>.xls</code>) or CSV (<code>.csv</code>) File
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadSampleExcel()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-xs font-semibold transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Sample Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSampleCsv()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-semibold transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Sample CSV (.csv)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCsvPaste((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold transition-all"
              >
                <span>{showCsvPaste ? 'Hide CSV Paste' : 'Paste CSV Rows'}</span>
              </button>
            </div>
          </div>

          <label className="block border-2 border-dashed border-slate-700 hover:border-orange-400/70 rounded-2xl p-6 text-center cursor-pointer bg-slate-950/60 transition-all">
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
            <Upload className="w-7 h-7 text-orange-400 mx-auto mb-2" />
            <div className="text-sm font-bold text-white">
              {fileName ? `Selected File: ${fileName}` : 'Click to Upload Excel (.xlsx / .xls) or CSV (.csv)'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Supported columns: <code>Name</code>, <code>Email</code>, <code>Role</code>, <code>Organization</code>, <code>Contact</code>, <code>TeamName</code>, <code>Designation</code>, <code>Mode</code> (max 500 rows per upload)
            </div>
          </label>

          {showCsvPaste && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <textarea
                rows={4}
                value={csvPasteText}
                onChange={(e) => setCsvPasteText(e.target.value)}
                placeholder={'Name,Email,Role,Organization,Contact,TeamName,Mode\nDr. Kavya Rao,kavya@example.org,Speaker,TechCorp AI,+91 9811223344,Keynote,Offline'}
                className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={handleApplyCsvPaste}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold"
              >
                Parse Pasted CSV
              </button>
            </div>
          )}
        </div>

        {/* Parsed Preview Table */}
        {parsedRows.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold">
                  {validRows.length} Valid Ready
                </span>
                {invalidRowsCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold">
                    {invalidRowsCount} Invalid (Will Skip)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setParsedRows([]);
                    setFileName('');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear File</span>
                </button>
                <button
                  type="button"
                  disabled={generating || validRows.length === 0 || !effectiveEventName}
                  onClick={handleGenerateBulkTickets}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF5722] to-amber-500 hover:brightness-110 text-white text-xs font-extrabold shadow-lg disabled:opacity-40 transition-all"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Ticket className="w-4 h-4" />
                  )}
                  <span>
                    {generating
                      ? 'Generating Tickets...'
                      : `Generate & Issue Bulk Tickets (${validRows.length})`}
                  </span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-72 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-950 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Attendee Name</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5">Resolved Role &amp; Pass</th>
                    <th className="px-3 py-2.5">Organization / Team</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 bg-slate-900/50">
                  {parsedRows.slice(0, 100).map((row, i) => {
                    const resolved = resolveBulkTicketRole(
                      overrideRowRoles ? undefined : row.role,
                      defaultRoleKey,
                      customPassType
                    );
                    return (
                      <tr key={`${row.rowNumber}-${i}`} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 text-slate-500 font-mono">{row.rowNumber}</td>
                        <td className="px-3 py-2 font-semibold text-white">{row.name || '—'}</td>
                        <td className="px-3 py-2 text-slate-300 font-mono">{row.email || '—'}</td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-cyan-300">{resolved.roleLabel}</div>
                          <div className="text-[10px] font-mono text-orange-300">{resolved.passType}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-400">
                          <div>{row.organization || 'Event Default'}</div>
                          {row.teamName && (
                            <div className="text-[10px] text-slate-500">{row.teamName}</div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {row.isValid ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] border border-emerald-500/30">
                              Ready
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono text-[10px] border border-rose-500/30">
                              {row.validationError || 'Invalid'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {parsedRows.length > 100 && (
              <div className="text-[11px] text-slate-400 font-mono">
                Showing first 100 rows in preview table; all {validRows.length} valid rows will be processed.
              </div>
            )}
          </div>
        )}
      </div>

      {/* CARD 3: GENERATED TICKETS RESULTS & PREVIEW */}
      {displayedGeneratedTickets.length > 0 && (
        <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/90 border border-emerald-500/35 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="space-y-1">
              <h4 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>
                  {generatedTickets.length > 0
                    ? `Generated & Issued Bulk Tickets (${displayedGeneratedTickets.length})`
                    : `Generated & Issued Tickets Registry (${displayedGeneratedTickets.length})`}
                </span>
              </h4>
              {generationSummary && (
                <p className="text-xs text-slate-400 font-mono">
                  Issued: {generationSummary.issuedCount} &bull; New Accounts: {generationSummary.createdUsersCount} &bull; Updated Existing: {generationSummary.updatedUsersCount}
                  {generationSummary.errorCount > 0 ? ` • Skipped: ${generationSummary.errorCount}` : ''}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportGeneratedCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Generated Tickets CSV</span>
            </button>
          </div>

          {rowErrors.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-200 space-y-1">
              <div className="font-bold">Skipped Rows ({rowErrors.length}):</div>
              {rowErrors.slice(0, 10).map((err, idx) => (
                <div key={idx} className="font-mono text-[11px]">
                  Row {err.rowNumber} ({err.email || err.name || 'unknown'}): {err.error}
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-950 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2.5">Ticket ID</th>
                  <th className="px-3 py-2.5">Attendee</th>
                  <th className="px-3 py-2.5">Role &amp; Pass Type</th>
                  <th className="px-3 py-2.5">Organization</th>
                  <th className="px-3 py-2.5 text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {displayedGeneratedTickets.map((t) => (
                  <tr key={t.ticketId} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 font-mono text-emerald-300 font-bold">{t.ticketId}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-white">{t.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{t.email}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-cyan-300 font-semibold">{t.roleLabel}</div>
                      <div className="text-[10px] font-mono text-orange-300">{t.passType}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{t.organization}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewTicket(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold transition-all"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview / Download Ticket</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: LIVE PREVIEW & DOWNLOAD OF GENERATED BULK TICKET + SOCIAL SHARE CARD */}
      {previewTicket && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-4xl w-full bg-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-7 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-xs font-mono text-emerald-400 font-bold uppercase">
                  {previewTicket.ticketId} &bull; {previewTicket.roleLabel}
                </div>
                <h3 className="text-lg font-extrabold text-white">{previewTicket.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <EventTicketCanvas
              participantName={previewTicket.name}
              organizationName={previewTicket.organization}
              eventName={previewTicket.eventName}
              ticketId={previewTicket.ticketId}
              ticketStatus="ISSUED"
              passType={previewTicket.passType}
              eventDate={previewTicket.eventDate}
              venue={previewTicket.venue}
              gate={previewTicket.gate}
              teamName={previewTicket.teamName}
              eventType={previewTicket.eventType}
              email={previewTicket.email}
              contact={previewTicket.contact}
              attendanceMode={previewTicket.attendanceMode}
              theme={previewTicket.theme}
              ticketConfig={{
                eventType: previewTicket.eventType,
                ...(normalizedPreviewLi?.url ? { socialLinkedinUrl: normalizedPreviewLi.url } : {}),
                ...(normalizedPreviewIg?.url ? { socialInstagramUrl: normalizedPreviewIg.url } : {}),
              }}
            />

            <TicketSocialShareCard
              attendeeName={previewTicket.name}
              eventName={previewTicket.eventName}
              passType={previewTicket.passType}
              ticketId={previewTicket.ticketId}
              eventDate={previewTicket.eventDate}
              linkedinUrl={normalizedPreviewLi?.url || linkedinInput}
              instagramUrl={normalizedPreviewIg?.url || instagramInput}
            />
          </div>
        </div>
      )}
    </div>
  );
}
