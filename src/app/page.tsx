'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  CheckCircle2,
  Calendar,
  MapPin,
  Trophy,
  Ticket,
  ArrowRight,
  Building2,
} from 'lucide-react';
import { PublicShowcaseEvent, isEventDatePassed } from '@/lib/eventStatus';

const DEFAULT_COMPLETED_EVENT: PublicShowcaseEvent = {
  id: 'baseline-aveeranex-innovate-nov26',
  name: "AVEERANEX INNOVATE - NOV'26",
  eventType: 'Hackathon',
  hostName: 'Dr. Rajesh Kumar',
  organization: 'AVEERANEX (OPC) PRIVATE LIMITED',
  rounds: 'Grand Edition Completed',
  dates: '22 November 2026',
  venue: 'Online Portal',
  prizes: '',
  bannerUrl: '',
  description: '',
  status: 'COMPLETED',
  endDateIso: '2026-11-22T23:59:59.999Z',
  participantCount: 0,
  approvedCertCount: 0,
  sampleCertificateId: 'AVX-2026-NOV-9841',
};

export default function HomePage() {
  const router = useRouter();
  const [certId, setCertId] = useState('');
  const [showcaseEvents, setShowcaseEvents] = useState<PublicShowcaseEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  useEffect(() => {
    let active = true;
    const loadEvents = async () => {
      try {
        const res = await fetch('/api/public/events', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.showcaseEvents)) {
          const synced: PublicShowcaseEvent[] = data.showcaseEvents.map(
            (ev: PublicShowcaseEvent) => ({
              ...ev,
              status:
                ev.status === 'COMPLETED' || isEventDatePassed(ev.dates)
                  ? 'COMPLETED'
                  : 'LIVE',
            })
          );
          setShowcaseEvents(synced);
        }
      } catch (err) {
        console.error('Error loading showcase events:', err);
        if (active) {
          setShowcaseEvents((prev) =>
            prev.length > 0 ? prev : [DEFAULT_COMPLETED_EVENT]
          );
        }
      } finally {
        if (active) setLoadingEvents(false);
      }
    };

    loadEvents();
    return () => {
      active = false;
    };
  }, []);

  const liveEvents = showcaseEvents.filter((e) => e.status === 'LIVE');
  const showcaseRuns: Array<{
    status: 'LIVE' | 'COMPLETED';
    items: PublicShowcaseEvent[];
  }> = [];
  for (const ev of showcaseEvents) {
    const lastRun = showcaseRuns[showcaseRuns.length - 1];
    if (lastRun && lastRun.status === ev.status) {
      lastRun.items.push(ev);
    } else {
      showcaseRuns.push({ status: ev.status, items: [ev] });
    }
  }

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (certId.trim()) {
      router.push(`/verify/${encodeURIComponent(certId.trim())}`);
    } else {
      router.push('/verify/AVX-2026-NOV-9841');
    }
  };

  return (
    <div className="min-h-screen bg-black text-white selection:bg-cyan-500 selection:text-black flex flex-col justify-between">
      {/* Subtle top ambient glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[950px] h-[480px] bg-gradient-to-b from-orange-500/10 via-cyan-500/10 to-transparent blur-3xl pointer-events-none" />

      {/* HERO SECTION */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12 md:pt-24 md:pb-14 text-center relative z-10">
        {/* Brand Eyebrow Tag in Aveeranex Logo Typography */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-zinc-950/90 border border-zinc-800 text-[11px] font-mono tracking-[0.28em] text-zinc-300 uppercase mb-8 shadow-inner">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>AVEERANEX ECOSYSTEM</span>
        </div>

        {/* RISEUP Display Emblem (Matching Image with Aveeranex Font Style) */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative inline-block">
            <h1 className="text-5xl sm:text-7xl lg:text-8xl font-extrabold tracking-[0.16em] uppercase font-display select-none flex items-center justify-center">
              <span className="text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.15)]">
                RISE
              </span>
              <span className="text-[#FF5722] bg-gradient-to-r from-[#FF5722] via-[#FF6D00] to-[#FFA000] bg-clip-text text-transparent drop-shadow-[0_2px_16px_rgba(255,87,34,0.4)]">
                UP
              </span>
            </h1>

            {/* Upward Rising Arrow (Matching Image 2 Angle & Color) */}
            <div className="flex justify-center -mt-1 sm:-mt-2 mb-2">
              <svg
                className="w-8 h-8 sm:w-11 sm:h-11 text-[#FF5722] stroke-[#FF5722] drop-shadow-[0_0_12px_rgba(255,87,34,0.6)] transform hover:translate-x-1 hover:-translate-y-1 transition-transform"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="7" y1="17" x2="17" y2="7"></line>
                <polyline points="7 7 17 7 17 17"></polyline>
              </svg>
            </div>
          </div>

          {/* Caption 1: Compete. Achieve. Rise. (In Aveeranex Logo Font Style) */}
          <div className="mt-1 text-lg sm:text-2xl lg:text-3xl font-semibold tracking-[0.18em] text-white font-display">
            <span>Compete</span>
            <span className="text-cyan-400 mx-1">.</span>
            <span>Achieve</span>
            <span className="text-emerald-400 mx-1">.</span>
            <span>Rise</span>
            <span className="text-[#FF5722] mx-1">.</span>
          </div>

          {/* Caption 2: Powered by AVEERANEX (Aveeranex Logo Font Tracking) */}
          <p className="mt-2.5 text-xs sm:text-sm font-light tracking-[0.32em] text-zinc-400 uppercase font-sans">
            Powered by{' '}
            <span className="font-bold text-white tracking-[0.25em]">
              AVEERANEX
            </span>
          </p>
        </div>

        {/* Clean, Grammar-Checked Subtitle */}
        <p className="mt-8 text-base sm:text-lg text-zinc-300 max-w-2xl mx-auto font-normal leading-relaxed">
          Welcome to <span className="text-white font-semibold">AVEERANEX RISEUP</span> — the premier platform for hosting events, competitions, and hackathons for corporates, colleges, and universities.
        </p>

        {/* DYNAMIC EVENT ADVERTISEMENT SHOWCASE BLOCKS */}
        <div className="mt-12 space-y-10">
          {showcaseRuns.map((run, runIndex) => {
            const firstLiveIdx = showcaseRuns.findIndex((r) => r.status === 'LIVE');
            const firstCompletedIdx = showcaseRuns.findIndex((r) => r.status === 'COMPLETED');

            if (run.status === 'LIVE') {
              return (
                <div key={`run-live-${runIndex}`} className="space-y-4">
                  {runIndex === firstLiveIdx && (
                    <div className="flex items-center justify-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#FF5722] animate-pulse" />
                      <span className="text-[11px] font-mono font-bold uppercase tracking-[0.24em] text-orange-300">
                        Live &amp; Upcoming Editions
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/30 text-[10px] font-mono font-bold text-orange-300">
                        {liveEvents.length} Open
                      </span>
                    </div>
                  )}

                  <div
                    className={
                      run.items.length === 1
                        ? 'max-w-3xl mx-auto'
                        : 'grid grid-cols-1 md:grid-cols-2 gap-5 max-w-5xl mx-auto'
                    }
                  >
                    {run.items.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-2xl bg-gradient-to-br from-zinc-950 via-slate-950 to-zinc-950 border border-orange-500/35 hover:border-orange-400/70 overflow-hidden shadow-xl transition-all text-left flex flex-col justify-between"
                      >
                        <div>
                          {ev.bannerUrl ? (
                            <div className="relative h-36 w-full overflow-hidden border-b border-zinc-800/80">
                              <img
                                src={ev.bannerUrl}
                                alt={ev.name}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/30 to-transparent" />
                            </div>
                          ) : (
                            <div className="h-1.5 w-full bg-gradient-to-r from-[#FF5722] via-amber-400 to-cyan-400" />
                          )}

                          <div className="p-5 sm:p-6 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-500/40 text-orange-300 text-[10px] font-mono font-bold uppercase tracking-wider">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#FF5722] animate-pulse" />
                                LIVE EDITION
                              </span>

                              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono font-bold uppercase">
                                {ev.eventType}
                              </span>
                            </div>

                            <div>
                              <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                                {ev.name}
                              </h3>
                              <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                <span>Hosted by {ev.organization}</span>
                              </p>
                            </div>

                            {ev.description && (
                              <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                                {ev.description}
                              </p>
                            )}

                            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-zinc-800 text-zinc-200">
                                <Calendar className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                                <span>{ev.dates || 'Registration Open'}</span>
                              </span>

                              {ev.venue && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-zinc-800 text-zinc-300">
                                  <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                  <span className="truncate max-w-[200px]">{ev.venue}</span>
                                </span>
                              )}

                              {ev.prizes && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-amber-500/30 text-amber-300">
                                  <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span className="truncate max-w-[220px]">{ev.prizes}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="px-5 sm:px-6 pb-5 pt-4 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2.5">
                          <Link
                            href={`/signup?role=PARTICIPANT&event=${encodeURIComponent(
                              ev.name
                            )}&type=${encodeURIComponent(ev.eventType)}`}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF5722] via-orange-500 to-amber-500 hover:brightness-110 active:scale-[0.98] text-white text-xs font-bold shadow-lg shadow-orange-950/30 transition-all"
                          >
                            <span>Register / Get Tickets</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>

                          <Link
                            href="/dashboard"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition-colors"
                          >
                            <Ticket className="w-3.5 h-3.5" />
                            <span>My Ticket</span>
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            return (
              <div key={`run-comp-${runIndex}`} className="space-y-4">
                {runIndex === firstCompletedIdx && liveEvents.length > 0 && (
                  <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-emerald-400/90">
                    Completed Editions &bull; Verify Certificates
                  </div>
                )}

                <div
                  className={
                    run.items.length === 1
                      ? 'max-w-2xl mx-auto'
                      : 'grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl mx-auto'
                  }
                >
                  {run.items.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-5 rounded-2xl bg-zinc-950/90 border border-zinc-800/90 hover:border-emerald-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-left transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                              COMPLETED EDITION
                            </span>
                            <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400 uppercase">
                              {ev.eventType}
                            </span>
                          </div>
                          <div className="text-base font-bold text-white truncate">
                            {ev.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {ev.organization}
                            {ev.dates ? ` • ${ev.dates}` : ''}
                          </div>
                        </div>
                      </div>

                      <Link
                        href={
                          ev.sampleCertificateId
                            ? `/verify/${encodeURIComponent(ev.sampleCertificateId)}`
                            : '/verify'
                        }
                        className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-emerald-400 transition-colors shrink-0"
                      >
                        Verify Certificates &rarr;
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {loadingEvents && showcaseEvents.length === 0 && (
            <div className="text-[11px] font-mono text-zinc-500">
              Checking live hosted editions...
            </div>
          )}
        </div>
      </section>

      {/* INSTANT CERTIFICATE & TICKET VERIFICATION BAR */}
      <section className="max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-24 text-center relative z-10">
        <form
          onSubmit={handleVerify}
          className="flex items-center gap-2 p-2 rounded-2xl bg-zinc-950 border border-zinc-800 shadow-lg focus-within:border-aveeranex-cyan transition-colors"
        >
          <Search className="w-4 h-4 text-zinc-500 ml-3 shrink-0" />
          <input
            type="text"
            placeholder="Verify Certificate or Event Ticket ID (e.g. AVX-2026-NOV-9841)"
            value={certId}
            onChange={(e) => setCertId(e.target.value)}
            className="flex-1 bg-transparent py-2.5 px-2 text-sm text-white placeholder-zinc-500 outline-none"
          />
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-aveeranex-teal hover:bg-cyan-600 text-white text-xs font-bold transition-colors"
          >
            Verify ID
          </button>
        </form>
      </section>
    </div>
  );
}
