'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, ShieldCheck, Ticket } from 'lucide-react';
import {
  TicketStatus,
  TicketTheme,
  TicketConfigData,
  TicketFieldKey,
  TicketAttendanceMode,
} from '@/lib/types';

export const DEFAULT_TICKET_FIELDS: TicketFieldKey[] = [
  'participantName',
  'organizationName',
  'eventType',
  'teamName',
  'email',
  'contact',
  'ticketId',
  'qrCode',
];

export interface EventTicketCanvasProps {
  participantName: string;
  organizationName: string;
  eventName: string;
  ticketId: string;
  ticketStatus?: TicketStatus;
  passType?: string;
  eventDate?: string;
  venue?: string;
  gate?: string;
  teamName?: string;
  eventType?: string;
  email?: string;
  contact?: string;
  topicTitle?: string;
  topicDomain?: string;
  location?: string;
  attendanceMode?: TicketAttendanceMode;
  theme?: TicketTheme;
  hostLogoUrl?: string;
  ticketConfig?: TicketConfigData;
  isPreviewDraft?: boolean;
  onDownloadSuccess?: () => void;
}

interface TicketPalette {
  bgStart: string;
  bgEnd: string;
  stubBg: string;
  cardBg: string;
  cardBorder: string;
  accentPrimary: string;
  accentSecondary: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  badgeBg: string;
  badgeText: string;
  perforation: string;
  divider: string;
  isDark: boolean;
}

const TICKET_PALETTES: Record<TicketTheme, TicketPalette> = {
  riseup: {
    bgStart: '#060B14',
    bgEnd: '#0D1B2A',
    stubBg: '#091220',
    cardBg: 'rgba(15, 28, 46, 0.85)',
    cardBorder: 'rgba(0, 180, 216, 0.35)',
    accentPrimary: '#00B4D8',
    accentSecondary: '#FF5722',
    textPrimary: '#FFFFFF',
    textSecondary: '#E2E8F0',
    textMuted: '#94A3B8',
    badgeBg: 'rgba(0, 180, 216, 0.14)',
    badgeText: '#38BDF8',
    perforation: 'rgba(148, 163, 184, 0.35)',
    divider: 'rgba(148, 163, 184, 0.2)',
    isDark: true,
  },
  royal: {
    bgStart: '#081024',
    bgEnd: '#132245',
    stubBg: '#0E1935',
    cardBg: 'rgba(20, 34, 68, 0.85)',
    cardBorder: 'rgba(212, 175, 55, 0.45)',
    accentPrimary: '#D4AF37',
    accentSecondary: '#F59E0B',
    textPrimary: '#FFFBEB',
    textSecondary: '#FDE68A',
    textMuted: '#CBD5E1',
    badgeBg: 'rgba(212, 175, 55, 0.16)',
    badgeText: '#FBBF24',
    perforation: 'rgba(212, 175, 55, 0.35)',
    divider: 'rgba(212, 175, 55, 0.22)',
    isDark: true,
  },
  light: {
    bgStart: '#FFFFFF',
    bgEnd: '#F8FAFC',
    stubBg: '#F1F5F9',
    cardBg: 'rgba(241, 245, 249, 0.9)',
    cardBorder: 'rgba(6, 127, 146, 0.3)',
    accentPrimary: '#067F92',
    accentSecondary: '#00B4D8',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    badgeBg: 'rgba(6, 127, 146, 0.1)',
    badgeText: '#067F92',
    perforation: 'rgba(100, 116, 139, 0.35)',
    divider: 'rgba(148, 163, 184, 0.3)',
    isDark: false,
  },
  emerald: {
    bgStart: '#05110E',
    bgEnd: '#0A241E',
    stubBg: '#071A15',
    cardBg: 'rgba(10, 38, 31, 0.85)',
    cardBorder: 'rgba(16, 185, 129, 0.38)',
    accentPrimary: '#10B981',
    accentSecondary: '#06B6D4',
    textPrimary: '#FFFFFF',
    textSecondary: '#D1FAE5',
    textMuted: '#94A3B8',
    badgeBg: 'rgba(16, 185, 129, 0.16)',
    badgeText: '#34D399',
    perforation: 'rgba(52, 211, 153, 0.32)',
    divider: 'rgba(52, 211, 153, 0.2)',
    isDark: true,
  },
};

const TICKET_WIDTH = 2200;
const TICKET_HEIGHT = 860;
const STUB_X = 1580;

function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function createTrimmedLogo(img: HTMLImageElement, stripWhiteBg: boolean = true): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = img.width;
  off.height = img.height;
  const octx = off.getContext('2d');
  if (!octx) return off;

  octx.drawImage(img, 0, 0);
  try {
    const imgData = octx.getImageData(0, 0, off.width, off.height);
    const { data, width, height } = imgData;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        if (stripWhiteBg) {
          const brightness = (r + g + b) / 3;
          const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
          if (brightness > 225 && maxDiff < 25) {
            data[idx + 3] = 0;
            continue;
          }
        }
        if (a > 25) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    octx.putImageData(imgData, 0, 0);
    if (maxX > minX && maxY > minY) {
      const tw = maxX - minX + 1;
      const th = maxY - minY + 1;
      const trimmed = document.createElement('canvas');
      trimmed.width = tw;
      trimmed.height = th;
      const tctx = trimmed.getContext('2d');
      if (tctx) {
        tctx.drawImage(off, minX, minY, tw, th, 0, 0, tw, th);
        return trimmed;
      }
    }
  } catch {
    // Ignore CORS errors on external host URLs
  }
  return off;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return true;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  fontBuilder: (size: number) => string
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = fontBuilder(size);
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 3 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

function drawWrappedLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  font: string,
  color: string
): number {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = candidate;
    }
  }
  if (currentLine) lines.push(currentLine);

  const visibleLines = lines.slice(0, maxLines);
  if (lines.length > maxLines && visibleLines.length > 0) {
    visibleLines[maxLines - 1] = truncateText(ctx, `${visibleLines[maxLines - 1]}...`, maxWidth);
  }

  visibleLines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });

  ctx.restore();
  return y + visibleLines.length * lineHeight;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function traceTicketShape(ctx: CanvasRenderingContext2D, w: number, h: number, stubX: number) {
  const cornerR = 36;
  const notchR = 28;
  ctx.beginPath();
  ctx.moveTo(cornerR, 0);
  ctx.lineTo(stubX - notchR, 0);
  ctx.arc(stubX, 0, notchR, Math.PI, 0, true);
  ctx.lineTo(w - cornerR, 0);
  ctx.quadraticCurveTo(w, 0, w, cornerR);
  ctx.lineTo(w, h - cornerR);
  ctx.quadraticCurveTo(w, h, w - cornerR, h);
  ctx.lineTo(stubX + notchR, h);
  ctx.arc(stubX, h, notchR, 0, Math.PI, true);
  ctx.lineTo(cornerR, h);
  ctx.quadraticCurveTo(0, h, 0, h - cornerR);
  ctx.lineTo(0, cornerR);
  ctx.quadraticCurveTo(0, 0, cornerR, 0);
  ctx.closePath();
}

function getTicketStatusMeta(ticketStatus: TicketStatus, isPreviewDraft: boolean) {
  if (ticketStatus === 'PENDING_APPROVAL') {
    return {
      label: 'PENDING APPROVAL',
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.2)',
    };
  }
  if (isPreviewDraft || ticketStatus === 'NOT_ISSUED') {
    return {
      label: 'PREVIEW DRAFT',
      color: '#FBBF24',
      bg: 'rgba(251, 191, 36, 0.18)',
    };
  }
  if (ticketStatus === 'CHECKED_IN') {
    return {
      label: '✓ CHECKED IN',
      color: '#34D399',
      bg: 'rgba(52, 211, 153, 0.18)',
    };
  }
  if (ticketStatus === 'REVOKED') {
    return {
      label: 'REVOKED',
      color: '#FB7185',
      bg: 'rgba(251, 113, 133, 0.18)',
    };
  }
  return {
    label: 'VERIFIED PASS',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.16)',
  };
}

/**
 * Renders an official high-resolution Pre-Designed or Custom Host-Uploaded Event Entry Ticket
 * on HTML5 Canvas, systematically fetching selected registration fields with PNG, PDF, and print support.
 */
export default function EventTicketCanvas({
  participantName,
  organizationName,
  eventName,
  ticketId,
  ticketStatus = 'ISSUED',
  passType = 'PARTICIPANT PASS',
  eventDate = 'Scheduled Event Date',
  venue = 'Official Event Venue',
  gate = 'Gate A • Main Entry',
  teamName,
  eventType = 'Event',
  email,
  contact,
  topicTitle,
  topicDomain,
  location,
  attendanceMode,
  theme = 'riseup',
  hostLogoUrl,
  ticketConfig,
  isPreviewDraft = false,
  onDownloadSuccess,
}: EventTicketCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const displayFont = '"Outfit", "Plus Jakarta Sans", sans-serif';
  const bodyFont = '"Plus Jakarta Sans", "Outfit", sans-serif';
  const palette = TICKET_PALETTES[theme] || TICKET_PALETTES.riseup;

  useEffect(() => {
    let active = true;

    const renderTicket = async () => {
      setIsReady(false);
      if (document.fonts) {
        try {
          await document.fonts.ready;
        } catch {}
      }

      const selectedFields: TicketFieldKey[] =
        ticketConfig?.selectedFields && ticketConfig.selectedFields.length > 0
          ? ticketConfig.selectedFields
          : DEFAULT_TICKET_FIELDS;
      const hasField = (key: TicketFieldKey) => selectedFields.includes(key);
      const resolvedEventType = (ticketConfig?.eventType || eventType || 'Event').trim();
      const resolvedAttendance = ticketConfig?.attendanceMode || attendanceMode;
      const rawPassLabel = (passType || 'PARTICIPANT PASS').trim().toUpperCase();
      const effectivePassBadge =
        resolvedAttendance && !rawPassLabel.includes(resolvedAttendance)
          ? `[${resolvedAttendance}] ${rawPassLabel}`
          : rawPassLabel;

      const extraDetails: string[] = [];
      if (hasField('email') && email?.trim()) extraDetails.push(`EMAIL: ${email.trim()}`);
      if (hasField('contact') && contact?.trim()) extraDetails.push(`PHONE: ${contact.trim()}`);
      if (hasField('location') && location?.trim()) extraDetails.push(`LOC: ${location.trim()}`);
      if (hasField('topicDomain') && topicDomain?.trim()) extraDetails.push(`TRACK: ${topicDomain.trim()}`);
      if (hasField('topicTitle') && topicTitle?.trim()) extraDetails.push(`TOPIC: ${topicTitle.trim()}`);
      const extraDetailsLine = extraDetails.join('  •  ');

      const verifyUrl = `https://aveeranex-hackathon.vercel.app/verify/${encodeURIComponent(ticketId)}`;
      let qrDataUrl = '';
      if (hasField('qrCode')) {
        try {
          qrDataUrl = await QRCode.toDataURL(verifyUrl, {
            width: 320,
            margin: 1,
            color: { dark: '#0F172A', light: '#FFFFFF' },
          });
        } catch {}
      }

      const isCustomMode =
        ticketConfig?.mode === 'custom' && Boolean(ticketConfig?.customTemplateUrl);
      const bottomLogoSrc = palette.isDark ? '/assets/logo.png' : '/assets/logo-dark-text.png';

      const [qrImg, aveeranexLogoImg, hostLogoImg, customTemplateImg] = await Promise.all([
        loadImage(qrDataUrl),
        loadImage(bottomLogoSrc),
        loadImage(hostLogoUrl),
        loadImage(isCustomMode ? ticketConfig?.customTemplateUrl : null),
      ]);

      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = TICKET_WIDTH;
      canvas.height = TICKET_HEIGHT;
      ctx.clearRect(0, 0, TICKET_WIDTH, TICKET_HEIGHT);

      const cleanName = (participantName || 'Registered Participant').trim();
      const cleanOrg = (organizationName || 'Registered Institution').trim();
      const safeEvent = (eventName || "AVEERANEX INNOVATE - NOV'26").trim();
      const statusMeta = getTicketStatusMeta(ticketStatus, isPreviewDraft);

      // =========================================================================
      // BRANCH A: HOST CUSTOM UPLOADED TICKET TEMPLATE MODE
      // =========================================================================
      if (isCustomMode && customTemplateImg) {
        ctx.save();
        traceRoundedRect(ctx, 0, 0, TICKET_WIDTH, TICKET_HEIGHT, 36);
        ctx.clip();

        // Draw uploaded artwork full-bleed using cover scaling
        const cw = customTemplateImg.width || TICKET_WIDTH;
        const ch = customTemplateImg.height || TICKET_HEIGHT;
        const coverScale = Math.max(TICKET_WIDTH / cw, TICKET_HEIGHT / ch);
        const drawW = cw * coverScale;
        const drawH = ch * coverScale;
        const drawX = (TICKET_WIDTH - drawW) / 2;
        const drawY = (TICKET_HEIGHT - drawH) / 2;
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, 0, TICKET_WIDTH, TICKET_HEIGHT);
        ctx.drawImage(customTemplateImg, drawX, drawY, drawW, drawH);

        const overlayStyle = ticketConfig?.overlayStyle || 'dark-glass';
        const qrPos = ticketConfig?.qrPosition || 'right';
        const showQrOrId = qrPos !== 'hidden' && (hasField('qrCode') || hasField('ticketId'));

        const ovPrimary =
          overlayStyle === 'transparent'
            ? ticketConfig?.overlayTextColor || '#FFFFFF'
            : overlayStyle === 'light-glass'
            ? '#0F172A'
            : '#FFFFFF';
        const ovSecondary =
          overlayStyle === 'transparent'
            ? ovPrimary
            : overlayStyle === 'light-glass'
            ? '#334155'
            : '#CBD5E1';
        const ovMuted =
          overlayStyle === 'transparent'
            ? ovPrimary
            : overlayStyle === 'light-glass'
            ? '#64748B'
            : '#94A3B8';
        const ovAccent = overlayStyle === 'light-glass' ? '#067F92' : '#38BDF8';

        const boxW = qrPos === 'right' && showQrOrId ? 1420 : 1560;
        const boxH = 560;
        const rawBoxX = 80 + (ticketConfig?.overlayX || 0);
        const rawBoxY = 140 + (ticketConfig?.overlayY || 0);
        const boxX = Math.max(24, Math.min(TICKET_WIDTH - boxW - 24, rawBoxX));
        const boxY = Math.max(24, Math.min(TICKET_HEIGHT - boxH - 54, rawBoxY));

        if (overlayStyle !== 'transparent') {
          ctx.save();
          traceRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
          ctx.fillStyle =
            overlayStyle === 'light-glass'
              ? 'rgba(255, 255, 255, 0.88)'
              : 'rgba(6, 11, 20, 0.78)';
          ctx.fill();
          ctx.strokeStyle =
            overlayStyle === 'light-glass'
              ? 'rgba(15, 23, 42, 0.18)'
              : 'rgba(0, 180, 216, 0.45)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        if (overlayStyle === 'transparent' && isLightHex(ovPrimary)) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 2;
        }

        const innerX = boxX + 36;
        const innerMaxW = boxW - 72;
        let curY = boxY + 28;

        // Eyebrow
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = ovAccent;
        ctx.font = `700 19px monospace`;
        const eyebrowText = hasField('eventType')
          ? `[ ${resolvedEventType.toUpperCase()} ]  •  ${effectivePassBadge}`
          : effectivePassBadge;
        ctx.fillText(truncateText(ctx, eyebrowText, innerMaxW), innerX, curY);
        curY += 32;

        // Event Title
        const evFontSize = fitFontSize(
          ctx,
          safeEvent,
          innerMaxW,
          40,
          24,
          (sz) => `800 ${sz}px ${displayFont}`
        );
        curY = drawWrappedLeftText(
          ctx,
          safeEvent,
          innerX,
          curY,
          innerMaxW,
          evFontSize * 1.16,
          2,
          `800 ${evFontSize}px ${displayFont}`,
          ovPrimary
        );
        curY += 16;

        // Team Pill if enabled & present
        let teamReserve = 0;
        if (hasField('teamName') && teamName?.trim()) {
          const tText = `TEAM: ${teamName.trim().toUpperCase()}`;
          ctx.font = `700 17px monospace`;
          const tw = Math.min(390, ctx.measureText(tText).width + 32);
          teamReserve = tw + 24;
          const tx = boxX + boxW - 36 - tw;
          ctx.save();
          traceRoundedRect(ctx, tx, curY + 6, tw, 38, 12);
          ctx.fillStyle =
            overlayStyle === 'light-glass'
              ? 'rgba(6, 127, 146, 0.12)'
              : 'rgba(56, 189, 248, 0.16)';
          ctx.fill();
          ctx.strokeStyle = ovAccent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = ovAccent;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(truncateText(ctx, tText, tw - 20), tx + tw / 2, curY + 25);
          ctx.restore();
        }

        // Participant Name
        if (hasField('participantName')) {
          ctx.fillStyle = ovMuted;
          ctx.font = `700 16px monospace`;
          ctx.fillText('REGISTERED ATTENDEE', innerX, curY);
          curY += 22;

          const pMaxW = innerMaxW - teamReserve;
          const pSize = fitFontSize(
            ctx,
            cleanName,
            pMaxW,
            50,
            28,
            (sz) => `800 ${sz}px ${displayFont}`
          );
          ctx.fillStyle = ovPrimary;
          ctx.font = `800 ${pSize}px ${displayFont}`;
          ctx.fillText(truncateText(ctx, cleanName, pMaxW), innerX, curY);
          curY += pSize + 14;
        }

        // Organization / Institution
        if (hasField('organizationName')) {
          ctx.fillStyle = ovMuted;
          ctx.font = `700 16px monospace`;
          ctx.fillText('ORGANIZATION / INSTITUTION', innerX, curY);
          curY += 22;

          const oSize = fitFontSize(
            ctx,
            cleanOrg,
            innerMaxW,
            30,
            20,
            (sz) => `700 ${sz}px ${bodyFont}`
          );
          curY = drawWrappedLeftText(
            ctx,
            cleanOrg,
            innerX,
            curY,
            innerMaxW,
            oSize * 1.18,
            2,
            `700 ${oSize}px ${bodyFont}`,
            ovSecondary
          );
          curY += 12;
        }

        // Extra fetched registration details
        if (extraDetailsLine && curY < boxY + boxH - 115) {
          curY = drawWrappedLeftText(
            ctx,
            extraDetailsLine,
            innerX,
            curY,
            innerMaxW,
            26,
            2,
            `600 18px monospace`,
            ovAccent
          );
          curY += 10;
        }

        // Logistics strip near bottom of overlay box
        const logY = Math.min(boxY + boxH - 76, Math.max(curY + 4, boxY + boxH - 86));
        ctx.strokeStyle =
          overlayStyle === 'light-glass' ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(innerX, logY - 10);
        ctx.lineTo(boxX + boxW - 36, logY - 10);
        ctx.stroke();

        const logisticsText = `${eventDate}   |   ${venue}   |   ${gate}`;
        const logSize = fitFontSize(
          ctx,
          logisticsText,
          innerMaxW,
          21,
          15,
          (sz) => `600 ${sz}px ${bodyFont}`
        );
        ctx.fillStyle = ovSecondary;
        ctx.font = `600 ${logSize}px ${bodyFont}`;
        ctx.fillText(truncateText(ctx, logisticsText, innerMaxW), innerX, logY);

        if (ticketConfig?.customNote?.trim()) {
          ctx.fillStyle = ovMuted;
          ctx.font = `italic 500 17px ${bodyFont}`;
          ctx.fillText(
            truncateText(ctx, ticketConfig.customNote.trim(), innerMaxW),
            innerX,
            logY + 32
          );
        }
        ctx.restore();

        // QR Code + Ticket ID Card for Custom Mode
        if (showQrOrId) {
          let qrCardX = 1790;
          let qrCardY = 195;
          let qrCardW = 320;
          let qrCardH = 440;
          let qrSize = 248;

          if (qrPos === 'bottom-right') {
            qrCardX = 1850;
            qrCardY = 470;
            qrCardW = 290;
            qrCardH = 335;
            qrSize = 186;
          } else if (qrPos === 'bottom-left') {
            qrCardX = 56;
            qrCardY = 470;
            qrCardW = 290;
            qrCardH = 335;
            qrSize = 186;
          }

          const qrCenterX = qrCardX + qrCardW / 2;
          ctx.save();
          traceRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 24);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(0, 180, 216, 0.4)';
          ctx.lineWidth = 3;
          ctx.stroke();

          // Status header inside QR card
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#0F172A';
          ctx.font = `800 16px monospace`;
          ctx.fillText(statusMeta.label, qrCenterX, qrCardY + 28);

          if (hasField('qrCode') && qrImg) {
            ctx.drawImage(qrImg, qrCenterX - qrSize / 2, qrCardY + 52, qrSize, qrSize);
          }

          if (hasField('ticketId')) {
            const idY = hasField('qrCode') ? qrCardY + 58 + qrSize + 28 : qrCardY + qrCardH / 2;
            ctx.fillStyle = '#067F92';
            ctx.font = `700 20px monospace`;
            ctx.fillText(truncateText(ctx, ticketId, qrCardW - 28), qrCenterX, idY);
          }

          ctx.fillStyle = '#64748B';
          ctx.font = `700 14px monospace`;
          ctx.fillText('SCAN TO VERIFY', qrCenterX, qrCardY + qrCardH - 22);
          ctx.restore();
        }

        // Discreet bottom brand attribution pill
        ctx.save();
        traceRoundedRect(ctx, TICKET_WIDTH / 2 - 330, 814, 660, 32, 16);
        ctx.fillStyle = 'rgba(6, 11, 20, 0.72)';
        ctx.fill();
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `600 15px ${bodyFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          'Powered by AVEERANEX (OPC) PRIVATE LIMITED  •  RISEUP',
          TICKET_WIDTH / 2,
          830
        );
        ctx.restore();

        ctx.restore();

        ctx.save();
        traceRoundedRect(ctx, 0, 0, TICKET_WIDTH, TICKET_HEIGHT, 36);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();

        if (active) setIsReady(true);
        return;
      }

      // =========================================================================
      // BRANCH B: PRE-DESIGNED TICKET THEME MODE (RISEUP / ROYAL / LIGHT / EMERALD)
      // =========================================================================
      ctx.save();
      traceTicketShape(ctx, TICKET_WIDTH, TICKET_HEIGHT, STUB_X);
      ctx.clip();

      // Main background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, STUB_X, TICKET_HEIGHT);
      bgGrad.addColorStop(0, palette.bgStart);
      bgGrad.addColorStop(1, palette.bgEnd);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, STUB_X, TICKET_HEIGHT);

      // Tear-off stub background
      ctx.fillStyle = palette.stubBg;
      ctx.fillRect(STUB_X, 0, TICKET_WIDTH - STUB_X, TICKET_HEIGHT);

      // Architectural dot grid on main left area
      ctx.fillStyle = palette.isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.055)';
      for (let gx = 60; gx < STUB_X - 40; gx += 44) {
        for (let gy = 48; gy < TICKET_HEIGHT - 40; gy += 44) {
          ctx.beginPath();
          ctx.arc(gx, gy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Corner ambient glow
      const glow = ctx.createRadialGradient(260, 120, 20, 260, 120, 520);
      glow.addColorStop(0, palette.isDark ? 'rgba(0, 180, 216, 0.14)' : 'rgba(6, 127, 146, 0.08)');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, STUB_X, TICKET_HEIGHT);

      // Left edge vertical accent stripe
      const stripeGrad = ctx.createLinearGradient(0, 0, 0, TICKET_HEIGHT);
      stripeGrad.addColorStop(0, palette.accentSecondary);
      stripeGrad.addColorStop(0.5, palette.accentPrimary);
      stripeGrad.addColorStop(1, palette.accentSecondary);
      ctx.fillStyle = stripeGrad;
      ctx.fillRect(0, 0, 26, TICKET_HEIGHT);

      // Header Row (RISEUP emblem + optional host logo + Pass Type pill)
      const leftX = 76;
      let headerNextX = leftX;

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `800 42px ${displayFont}`;
      ctx.fillStyle = palette.textPrimary;
      ctx.fillText('RISE', headerNextX, 94);
      const riseW = ctx.measureText('RISE').width;

      const upGrad = ctx.createLinearGradient(
        headerNextX + riseW,
        70,
        headerNextX + riseW + 90,
        110
      );
      upGrad.addColorStop(0, '#FF5722');
      upGrad.addColorStop(1, '#FF9800');
      ctx.fillStyle = upGrad;
      ctx.fillText('UP', headerNextX + riseW + 2, 94);
      const upW = ctx.measureText('UP').width;

      // Upward diagonal arrow next to RISEUP
      const arrowX = headerNextX + riseW + upW + 14;
      const arrowY = 94;
      ctx.save();
      ctx.strokeStyle = '#FF5722';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowY + 10);
      ctx.lineTo(arrowX + 20, arrowY - 10);
      ctx.moveTo(arrowX + 6, arrowY - 10);
      ctx.lineTo(arrowX + 20, arrowY - 10);
      ctx.lineTo(arrowX + 20, arrowY + 4);
      ctx.stroke();
      ctx.restore();

      headerNextX = arrowX + 44;

      if (hostLogoImg) {
        const trimmedHost = createTrimmedLogo(hostLogoImg, !palette.isDark);
        const maxH = 56;
        const maxW = 240;
        const sc = Math.min(maxW / trimmedHost.width, maxH / trimmedHost.height);
        const lw = trimmedHost.width * sc;
        const lh = trimmedHost.height * sc;

        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(headerNextX, 66);
        ctx.lineTo(headerNextX, 122);
        ctx.stroke();

        ctx.drawImage(trimmedHost, headerNextX + 22, 94 - lh / 2, lw, lh);
      }

      // Pass Type Badge (Top Right of left area)
      const passLabel = `●  ${effectivePassBadge}`;
      ctx.font = `700 22px ${bodyFont}`;
      const badgeTextW = ctx.measureText(passLabel).width;
      const badgeW = Math.min(520, badgeTextW + 52);
      const badgeH = 52;
      const badgeX = STUB_X - 60 - badgeW;
      const badgeY = 68;

      ctx.save();
      traceRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 26);
      ctx.fillStyle = palette.badgeBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = palette.badgeText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(ctx, passLabel, badgeW - 32),
        badgeX + badgeW / 2,
        badgeY + badgeH / 2
      );
      ctx.restore();

      // Eyebrow + Event Title
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.accentPrimary;
      ctx.font = `700 20px monospace`;
      const eyebrowLabel = hasField('eventType')
        ? `OFFICIAL ${resolvedEventType.toUpperCase()} ENTRY TICKET`
        : 'OFFICIAL EVENT ENTRY TICKET';
      ctx.fillText(eyebrowLabel, leftX, 150);

      const evFontSize = fitFontSize(
        ctx,
        safeEvent,
        1430,
        46,
        28,
        (sz) => `800 ${sz}px ${displayFont}`
      );
      drawWrappedLeftText(
        ctx,
        safeEvent,
        leftX,
        182,
        1440,
        evFontSize * 1.16,
        2,
        `800 ${evFontSize}px ${displayFont}`,
        palette.textPrimary
      );

      // Spotlight Attendee Card (Registered Participant Name + Organization / Institution + Fetched Fields)
      const cardX = leftX;
      const cardY = 304;
      const cardW = 1445;
      const cardH = 266;

      ctx.save();
      traceRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.clip();

      ctx.fillStyle = palette.accentPrimary;
      ctx.fillRect(cardX, cardY, 10, cardH);
      ctx.restore();

      let reservedTeamWidth = 0;
      if (hasField('teamName') && teamName?.trim()) {
        const teamText = `TEAM: ${teamName.trim().toUpperCase()}`;
        ctx.font = `700 18px monospace`;
        const tw = Math.min(430, ctx.measureText(teamText).width + 36);
        reservedTeamWidth = tw + 30;
        const tx = cardX + cardW - 32 - tw;
        const ty = cardY + 22;

        ctx.save();
        traceRoundedRect(ctx, tx, ty, tw, 40, 12);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = palette.badgeText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, teamText, tw - 24), tx + tw / 2, ty + 20);
        ctx.restore();
      }

      const cardInnerX = cardX + 38;
      const hasExtra = Boolean(extraDetailsLine);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      if (hasField('participantName')) {
        ctx.fillStyle = palette.textMuted;
        ctx.font = `700 17px monospace`;
        ctx.fillText('REGISTERED PARTICIPANT NAME', cardInnerX, cardY + 22);

        const nameMaxW = cardW - 76 - reservedTeamWidth;
        const nameSize = fitFontSize(
          ctx,
          cleanName,
          nameMaxW,
          hasExtra ? 46 : 52,
          28,
          (sz) => `800 ${sz}px ${displayFont}`
        );
        ctx.font = `800 ${nameSize}px ${displayFont}`;
        ctx.fillStyle = palette.textPrimary;
        ctx.fillText(truncateText(ctx, cleanName, nameMaxW), cardInnerX, cardY + 46);
      }

      if (hasField('organizationName')) {
        const dividerY = hasExtra ? cardY + 110 : cardY + 124;
        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cardInnerX, dividerY);
        ctx.lineTo(cardX + cardW - 34, dividerY);
        ctx.stroke();

        const orgLabelY = dividerY + 14;
        ctx.fillStyle = palette.textMuted;
        ctx.font = `700 17px monospace`;
        ctx.fillText('ORGANIZATION / INSTITUTION', cardInnerX, orgLabelY);

        const orgMaxW = cardW - 76;
        const orgSize = fitFontSize(
          ctx,
          cleanOrg,
          orgMaxW,
          hasExtra ? 30 : 34,
          20,
          (sz) => `700 ${sz}px ${bodyFont}`
        );
        drawWrappedLeftText(
          ctx,
          cleanOrg,
          cardInnerX,
          orgLabelY + 24,
          orgMaxW,
          orgSize * 1.18,
          hasExtra ? 1 : 2,
          `700 ${orgSize}px ${bodyFont}`,
          palette.textSecondary
        );
      }

      // Systematic extra registration detail chip row inside bottom of spotlight card
      if (hasExtra) {
        const extraY = cardY + 214;
        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cardInnerX, extraY - 8);
        ctx.lineTo(cardX + cardW - 34, extraY - 8);
        ctx.stroke();

        ctx.fillStyle = palette.accentPrimary;
        ctx.font = `600 17px monospace`;
        ctx.fillText(truncateText(ctx, extraDetailsLine, cardW - 76), cardInnerX, extraY + 4);
      }

      // Event Metadata 3-Column Strip (Date/Time, Venue, Entry Gate)
      const metaY = 598;
      const colPositions = [leftX, leftX + 490, leftX + 980];
      const metaItems = [
        { label: 'EVENT DATE & TIME', value: eventDate || 'Scheduled Event Date' },
        { label: 'VENUE / MODE', value: venue || 'Official Event Venue' },
        { label: 'ENTRY GATE / ZONE', value: gate || 'Gate A • Main Entry' },
      ];

      metaItems.forEach((item, idx) => {
        const cx = colPositions[idx];
        if (idx > 0) {
          ctx.strokeStyle = palette.divider;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx - 26, metaY + 4);
          ctx.lineTo(cx - 26, metaY + 114);
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = palette.accentPrimary;
        ctx.font = `700 16px monospace`;
        ctx.fillText(item.label, cx, metaY);

        const valSize = fitFontSize(
          ctx,
          item.value,
          445,
          26,
          18,
          (sz) => `600 ${sz}px ${bodyFont}`
        );
        drawWrappedLeftText(
          ctx,
          item.value,
          cx,
          metaY + 28,
          445,
          valSize * 1.25,
          2,
          `600 ${valSize}px ${bodyFont}`,
          palette.textPrimary
        );
      });

      // Bottom Attribution Bar
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftX, 756);
      ctx.lineTo(STUB_X - 56, 756);
      ctx.stroke();

      let brandTextX = leftX;
      if (aveeranexLogoImg) {
        // CRITICAL: On dark themes, /assets/logo.png has crisp WHITE "AVEERA" letters on transparent bg;
        // do NOT strip white pixels when palette.isDark is true!
        const trimmedBrand = createTrimmedLogo(aveeranexLogoImg, !palette.isDark);
        const bh = 30;
        const bw = Math.min(140, (trimmedBrand.width / trimmedBrand.height) * bh);
        ctx.drawImage(trimmedBrand, leftX, 788, bw, bh);
        brandTextX = leftX + bw + 14;
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.textMuted;
      ctx.font = `600 18px ${bodyFont}`;
      ctx.fillText('Powered by AVEERANEX (OPC) PRIVATE LIMITED  •  RISEUP', brandTextX, 804);

      ctx.textAlign = 'right';
      ctx.fillStyle = palette.textMuted;
      ctx.font = `700 17px monospace`;
      const rightNote = ticketConfig?.customNote?.trim() || 'ADMIT ONE  •  PRESENT QR AT ENTRY';
      ctx.fillText(truncateText(ctx, rightNote, 470), STUB_X - 56, 804);

      // Perforation Line
      ctx.save();
      ctx.strokeStyle = palette.perforation;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 12]);
      ctx.beginPath();
      ctx.moveTo(STUB_X, 38);
      ctx.lineTo(STUB_X, TICKET_HEIGHT - 38);
      ctx.stroke();
      ctx.restore();

      // Tear-Off Stub (x = 1580..2200)
      const stubCenterX = STUB_X + (TICKET_WIDTH - STUB_X) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `800 26px ${displayFont}`;
      ctx.fillText('ADMIT ONE', stubCenterX, 62);

      // Status Pill on Stub
      ctx.save();
      traceRoundedRect(ctx, stubCenterX - 115, 108, 230, 38, 19);
      ctx.fillStyle = statusMeta.bg;
      ctx.fill();
      ctx.strokeStyle = statusMeta.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = statusMeta.color;
      ctx.font = `700 17px monospace`;
      ctx.textBaseline = 'middle';
      ctx.fillText(statusMeta.label, stubCenterX, 127);
      ctx.restore();

      // White QR Code Container (or clean Pass Emblem if QR unchecked)
      const qrBoxSize = 290;
      const qrBoxX = stubCenterX - qrBoxSize / 2;
      const qrBoxY = 174;
      if (hasField('qrCode')) {
        ctx.save();
        traceRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.lineWidth = 3;
        ctx.stroke();
        if (qrImg) {
          ctx.drawImage(qrImg, qrBoxX + 18, qrBoxY + 18, qrBoxSize - 36, qrBoxSize - 36);
        }
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = palette.textMuted;
        ctx.font = `700 16px monospace`;
        ctx.fillText('SCAN TO VERIFY ENTRY', stubCenterX, 486);
      } else {
        ctx.save();
        traceRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
        ctx.fillStyle = palette.cardBg;
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = palette.accentPrimary;
        ctx.font = `800 26px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(resolvedEventType.toUpperCase(), stubCenterX, qrBoxY + qrBoxSize / 2 - 18);
        ctx.fillStyle = palette.textMuted;
        ctx.font = `700 17px monospace`;
        ctx.fillText('OFFICIAL PASS', stubCenterX, qrBoxY + qrBoxSize / 2 + 22);
        ctx.restore();
      }

      // Ticket ID Pill
      if (hasField('ticketId')) {
        ctx.save();
        const idPillW = 360;
        const idPillH = 50;
        traceRoundedRect(ctx, stubCenterX - idPillW / 2, 520, idPillW, idPillH, 14);
        ctx.fillStyle = palette.cardBg;
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = palette.accentPrimary;
        ctx.font = `700 22px monospace`;
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, ticketId, idPillW - 24), stubCenterX, 545);
        ctx.restore();
      }

      // Stub Attendee Name & Org Summary
      ctx.textBaseline = 'top';
      if (hasField('participantName')) {
        ctx.font = `700 24px ${displayFont}`;
        ctx.fillStyle = palette.textPrimary;
        ctx.fillText(truncateText(ctx, cleanName, 500), stubCenterX, 598);
      }

      if (hasField('organizationName')) {
        ctx.font = `500 19px ${bodyFont}`;
        ctx.fillStyle = palette.textMuted;
        ctx.fillText(truncateText(ctx, cleanOrg, 500), stubCenterX, 636);
      }

      // Deterministic Barcode Graphic at Bottom of Stub
      const barStartX = stubCenterX - 210;
      const barY = 710;
      const barH = 78;
      let bx = barStartX;
      const seedStr = `${ticketId}${cleanName}`;
      ctx.fillStyle = palette.isDark ? 'rgba(255, 255, 255, 0.72)' : 'rgba(15, 23, 42, 0.75)';
      let charIdx = 0;
      while (bx < barStartX + 420) {
        const code = seedStr.charCodeAt(charIdx % seedStr.length);
        const bw = (code % 4) * 2 + 3;
        const gap = ((code >> 2) % 3) * 2 + 4;
        if (bx + bw <= barStartX + 420) {
          ctx.fillRect(bx, barY, bw, barH);
        }
        bx += bw + gap;
        charIdx++;
      }

      ctx.restore();

      // Subtle outer border stroke matching ticket contour
      ctx.save();
      traceTicketShape(ctx, TICKET_WIDTH, TICKET_HEIGHT, STUB_X);
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      if (active) setIsReady(true);
    };

    renderTicket();
    return () => {
      active = false;
    };
  }, [
    participantName,
    organizationName,
    eventName,
    ticketId,
    ticketStatus,
    passType,
    eventDate,
    venue,
    gate,
    teamName,
    eventType,
    email,
    contact,
    topicTitle,
    topicDomain,
    location,
    attendanceMode,
    theme,
    hostLogoUrl,
    ticketConfig,
    isPreviewDraft,
    palette,
  ]);

  const handleDownloadPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDownloading(true);
    try {
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      const safeName = (participantName || 'Attendee').replace(/[^a-zA-Z0-9]/g, '_');
      link.download = `AVEERANEX_Ticket_${safeName}_${ticketId}.png`;
      link.href = dataUrl;
      link.click();
      if (onDownloadSuccess) onDownloadSuccess();
    } catch (err) {
      console.error('Download Ticket PNG failed:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadPDF = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPdfGenerating(true);
    try {
      const imgData = canvas.toDataURL('image/png', 1.0);
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [220, 86],
      });
      pdf.addImage(imgData, 'PNG', 0, 0, 220, 86, undefined, 'FAST');
      const safeName = (participantName || 'Attendee').replace(/[^a-zA-Z0-9]/g, '_');
      pdf.save(`AVEERANEX_Ticket_${safeName}_${ticketId}.pdf`);
      if (onDownloadSuccess) onDownloadSuccess();
    } catch (err) {
      console.error('Download Ticket PDF failed:', err);
    } finally {
      setPdfGenerating(false);
    }
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const html = `<!DOCTYPE html>
      <html>
        <head>
          <title>Aveeranex Event Ticket - ${participantName}</title>
          <style>
            @page { size: landscape; margin: 10mm; }
            body { margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
            img { width: 100%; max-width: 1000px; height: auto; }
          </style>
        </head>
        <body>
          <img src="${dataUrl}" onload="window.print(); window.close();" />
        </body>
      </html>`;
    const win = window.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  };

  return (
    <div className="flex flex-col items-center w-full space-y-4">
      <div className="w-full relative rounded-2xl overflow-hidden shadow-2xl border border-slate-800 bg-slate-950/70 p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
            <Ticket className="w-4 h-4 text-[#FF5722]" />
            <span>
              {ticketConfig?.mode === 'custom' && ticketConfig?.customTemplateUrl
                ? 'Custom Uploaded Event Ticket Template'
                : 'Pre-Designed Official Event Entry Ticket'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{ticketId}</span>
            </span>
          </div>
        </div>

        <div
          style={{ aspectRatio: `${TICKET_WIDTH} / ${TICKET_HEIGHT}` }}
          className="relative w-full mx-auto rounded-xl overflow-hidden shadow-inner bg-slate-900"
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full object-contain block"
          />
          {!isReady && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-sm text-cyan-400">
              <div className="w-8 h-8 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mb-2"></div>
              <p className="text-xs font-medium">Generating Event Entry Ticket...</p>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 w-full">
        <button
          type="button"
          onClick={handleDownloadPDF}
          disabled={!isReady || pdfGenerating}
          className="flex-1 min-w-[180px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#FF5722] via-orange-500 to-amber-500 hover:brightness-110 text-white font-bold text-xs shadow-lg transition-all disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>{pdfGenerating ? 'Preparing PDF...' : 'Download Ticket (PDF)'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadPNG}
          disabled={!isReady || downloading}
          className="flex-1 min-w-[180px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 hover:border-cyan-500/40 transition-all disabled:opacity-50"
        >
          <Download className="w-4 h-4 text-cyan-400" />
          <span>{downloading ? 'Exporting...' : 'Download Ticket (PNG)'}</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          disabled={!isReady}
          className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 font-semibold text-xs border border-slate-700 transition-all flex items-center gap-1.5 disabled:opacity-50"
          title="Print Event Pass"
        >
          <Printer className="w-4 h-4" />
          <span className="hidden sm:inline">Print Pass</span>
        </button>
      </div>
    </div>
  );
}
