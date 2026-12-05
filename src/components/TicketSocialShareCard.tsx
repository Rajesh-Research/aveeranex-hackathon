'use client';

import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Check,
  Copy,
  ExternalLink,
  Instagram,
  Linkedin,
  Share2,
} from 'lucide-react';
import { normalizeSocialLink } from '@/lib/ticketBulkUtils';

export interface TicketSocialShareCardProps {
  attendeeName: string;
  eventName: string;
  passType?: string;
  ticketId?: string;
  eventDate?: string;
  linkedinUrl?: string;
  instagramUrl?: string;
}

export default function TicketSocialShareCard({
  attendeeName,
  eventName,
  passType,
  ticketId,
  eventDate,
  linkedinUrl,
  instagramUrl,
}: TicketSocialShareCardProps) {
  const [copied, setCopied] = useState(false);

  const linkedin = normalizeSocialLink('linkedin', linkedinUrl);
  const instagram = normalizeSocialLink('instagram', instagramUrl);

  if (!linkedin && !instagram) {
    return null;
  }

  const resolvedPass = passType?.trim() || 'Official Entry Pass';
  const resolvedEvent = eventName?.trim() || 'Official Event';
  const tagLines: string[] = [];
  if (linkedin) {
    tagLines.push(`💼 LinkedIn (${linkedin.handle}): ${linkedin.url}`);
  }
  if (instagram) {
    tagLines.push(`📸 Instagram (${instagram.handle}): ${instagram.url}`);
  }

  const shareCaption = [
    `🎟️ Excited to share my ${resolvedPass} for ${resolvedEvent}${eventDate ? ` (${eventDate})` : ''}!`,
    `Issued to ${attendeeName}${ticketId ? ` • Pass ID: ${ticketId}` : ''}.`,
    '',
    'Connect & tag the official event channels:',
    ...tagLines,
    '',
    '#EventPass #TechCommunity #Aveeranex',
  ].join('\n');

  const handleCopyCaption = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareCaption).catch(() => {});
    }
    setCopied(true);
    confetti({
      particleCount: 55,
      spread: 65,
      origin: { y: 0.72 },
      colors: ['#0a66c2', '#E4405F', '#00b4d8', '#10b981'],
    });
    setTimeout(() => setCopied(false), 3000);
  };

  const linkedInShareUrl = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(
    shareCaption
  )}`;

  return (
    <div className="mt-4 p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-slate-900/95 via-slate-900 to-indigo-950/40 border border-cyan-500/30 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-mono font-bold uppercase tracking-wider">
            <Share2 className="w-3 h-3" />
            <span>Official Event Social Channels</span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-white">
            Share Your Ticket on Social Media
          </h3>
          <p className="text-xs text-slate-400">
            Download your entry ticket above, copy the caption, and tag the event&apos;s official handles when posting.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyCaption}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-bold text-xs shadow-lg transition-all shrink-0"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Caption Copied!' : 'Copy Ticket Post Caption'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {linkedin && (
          <div className="p-4 rounded-xl bg-slate-950/85 border border-[#0a66c2]/40 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-[#0a66c2]/15 text-[#38bdf8] shrink-0">
                  <Linkedin className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">LinkedIn Page</div>
                  <div className="text-xs text-cyan-300 font-mono truncate">{linkedin.handle}</div>
                </div>
              </div>
              <a
                href={linkedin.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold shrink-0 transition-all"
              >
                <span>Open Page</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <a
              href={linkedInShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 rounded-lg bg-[#0a66c2] hover:bg-[#0855a3] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
            >
              <Linkedin className="w-3.5 h-3.5" />
              <span>Post on LinkedIn</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {instagram && (
          <div className="p-4 rounded-xl bg-slate-950/85 border border-[#E4405F]/40 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-[#E4405F]/15 text-[#fb7185] shrink-0">
                  <Instagram className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Instagram Handle</div>
                  <div className="text-xs text-rose-300 font-mono truncate">{instagram.handle}</div>
                </div>
              </div>
              <a
                href={instagram.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#E4405F] to-amber-500 hover:brightness-110 text-white text-[11px] font-bold shrink-0 transition-all"
              >
                <span>Open Instagram</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-[11px] text-slate-400">
              Download your ticket PNG/PDF above and attach it to your Instagram Post or Story tagging{' '}
              <strong className="text-rose-300">{instagram.handle}</strong>.
            </div>
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono uppercase mb-1.5">
          <span>Pre-filled Ticket Share Caption</span>
          <button
            type="button"
            onClick={handleCopyCaption}
            className="text-cyan-400 hover:underline flex items-center gap-1"
          >
            <Copy className="w-3 h-3" /> Copy
          </button>
        </div>
        <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed select-all">
          {shareCaption}
        </pre>
      </div>
    </div>
  );
}
