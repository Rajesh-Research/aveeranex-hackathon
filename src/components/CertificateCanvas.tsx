'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, ShieldCheck, Printer } from 'lucide-react';
import {
  UserCategory,
  AwardLevel,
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
  SocialShareConfig,
} from '@/lib/types';
import { resolveCustomUploadedSlot } from '@/lib/certTemplate';

function cleanPlaceholderText(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (/^(n\s*\/?\s*a|none|null|undefined|-+|_+|\.+)$/i.test(trimmed)) return '';
  return trimmed;
}

export interface CertificateSignatureItem {
  id?: string;
  name: string;
  title: string;
  imageUrl?: string;
  position: 'left' | 'center' | 'right';
}

export type CertificateLogoPlacement =
  | 'left'
  | 'center'
  | 'right'
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface CertificateLogoItem {
  id: string;
  label?: string;
  imageUrl: string;
  position: CertificateLogoPlacement;
  xOffset?: number;
  yOffset?: number;
  scale?: number;
}

export interface CertificateTemplateConfig {
  orientation?: 'landscape' | 'portrait';
  bgStyle?: 'classic' | 'gold' | 'silver' | 'bronze' | 'dark' | 'white' | 'custom';
  customBgColor?: string;
  fontStyle?: 'royal' | 'modern' | 'classic';
  accentColor?: string;
  titleColor?: string;
  bodyTextColor?: string;
  customTitle?: string;
  hostSignatory?: string;
  customLogoUrl?: string;
  logoPosition?: CertificateLogoPlacement;
  logoXOffset?: number;
  logoYOffset?: number;
  logoScale?: number;
  secondaryLogoUrl?: string;
  secondaryLogoPosition?: CertificateLogoPlacement;
  secondaryLogoXOffset?: number;
  secondaryLogoYOffset?: number;
  secondaryLogoScale?: number;
  extraLogos?: CertificateLogoItem[];
  bottomLogos?: CertificateLogoItem[];
  bottomLogosLabel?: string;
  showBottomLogoDivider?: boolean;
  customStampUrl?: string;
  stampPosition?: 'beside-sig' | 'left' | 'center' | 'right';
  stampXOffset?: number;
  stampYOffset?: number;
  stampScale?: number;
  presentedToLabel?: string;
  showTeamLine?: boolean;
  customRibbonText?: string;
  customBodyText?: string;
  customFooterText?: string;
  textOffsetY?: number;
  textStyles?: CertificateTextStylesMap;
  sections?: CertificateSectionsMap;
  topLogoStrip?: CertificateLogoStripConfig;
  bottomLogoStrip?: CertificateLogoStripConfig;
  borderConfig?: CertificateBorderConfig;
  customUploadedTemplate?: CustomUploadedTemplateSlot;
  roleTemplates?: Partial<
    Record<Exclude<CertificateTargetSlotKey, '__MASTER__'>, CustomUploadedTemplateSlot>
  >;
  signatureYOffset?: number;
  bottomLogosYOffset?: number;
  certificateOptions?: CertificateOptionItem[];
  signatures?: CertificateSignatureItem[];
  socialShareConfig?: SocialShareConfig;
  isCleanDraft?: boolean;
}

interface CertificateCanvasProps {
  participantName: string;
  teamName?: string;
  certificateId: string;
  category?: UserCategory;
  awardLevel?: AwardLevel;
  awardOrientation?: 'landscape' | 'portrait';
  runnerTheme?: 'white' | 'black';
  issueDate?: string;
  eventDates?: string;
  topicTitle?: string;
  college?: string;
  organization?: string;
  designation?: string;
  specialization?: string;
  presentedOn?: string;
  optionLabel?: string;
  optionType?: string;
  template?: CertificateTemplateConfig;
  onCanvasClickPct?: (xPct: number, yPct: number) => void;
  activeOverlayFieldKey?: CertificateOverlayFieldKey | null;
  onDownloadSuccess?: () => void;
}

/**
 * Auto-fits font size so long names/titles never overflow horizontally.
 */
/**
 * Checks whether a given HEX color is dark or light.
 */
function isColorDark(hex?: string): boolean {
  if (!hex || !hex.startsWith('#')) return false;
  const c = hex.substring(1);
  const rgb = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
  if (isNaN(rgb)) return false;
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = (rgb >> 0) & 0xff;
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma < 128;
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weightAndFamily: (size: number) => string
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = weightAndFamily(size);
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  }
  return size;
}

/**
 * Wraps and draws centered multi-line text, returning the Y coordinate after the last line.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.font = font;
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  font: string,
  color: string
): number {
  const lines = wrapTextLines(ctx, text, maxWidth, font);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let y = startY;
  for (const line of lines) {
    if (line === '') {
      y += Math.round(lineHeight * 0.55);
      continue;
    }
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function resolveCertificateTokens(
  text: string,
  tokens: {
    name: string;
    college: string;
    organization: string;
    team: string;
    event: string;
    dates: string;
  }
): string {
  if (!text) return '';
  const orgCombined = tokens.college || tokens.organization || '';
  return text
    .replace(/\{name\}|\{participant\}|\[Participant Name\]|\[Name\]/gi, tokens.name)
    .replace(/\{college\}|\[College\]|\[University\]/gi, tokens.college || orgCombined)
    .replace(/\{organization\}|\{org\}|\{affiliation\}|\[Organization\]/gi, tokens.organization || orgCombined)
    .replace(/\{team\}|\[Team Name\]|\[Team\]/gi, tokens.team)
    .replace(/\{event\}|\[Event Name\]|\[Event\]/gi, tokens.event)
    .replace(/\{dates\}|\{date\}|\[Workshop Date\]|\[Event Date\]|\[Date\]/gi, tokens.dates);
}

function normalizeAlnum(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Strips white / light gray backgrounds from any signature image so it renders cleanly
 * with 100% transparent ink on Gold, Dark, White, and Classic certificate canvases.
 */
function createTransparentSignature(
  img: HTMLImageElement,
  invertForDark: boolean
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = img.width;
  off.height = img.height;
  const octx = off.getContext('2d');
  if (!octx) return off;

  octx.drawImage(img, 0, 0);
  try {
    const imgData = octx.getImageData(0, 0, off.width, off.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const a = d[i + 3];
      if (a === 0) continue;

      const brightness = (r + g + b) / 3;
      const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));

      // Remove white / light-gray paper background
      if (brightness > 195 && maxDiff < 35) {
        d[i + 3] = 0;
      } else if (brightness > 165 && maxDiff < 25) {
        // Soft anti-aliased edge feathering
        d[i + 3] = Math.round(((195 - brightness) / 30) * a);
      } else if (invertForDark && brightness < 130) {
        // Make dark ink crisp light silver/white on Obsidian Black certificates
        d[i] = 244;
        d[i + 1] = 244;
        d[i + 2] = 245;
      }
    }
    octx.putImageData(imgData, 0, 0);
  } catch {
    // Fallback if cross-origin prevents pixel access
  }
  return off;
}

/**
 * Trims transparent or edge-connected white paper padding from any logo image
 * while preserving interior white lettering/icons cleanly (especially on dark strips).
 */
function createTrimmedLogo(img: HTMLImageElement, brightenDarkInk = false): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = img.width;
  off.height = img.height;
  const octx = off.getContext('2d');
  if (!octx) return off;

  octx.drawImage(img, 0, 0);
  try {
    const imgData = octx.getImageData(0, 0, off.width, off.height);
    const { data, width, height } = imgData;
    const total = width * height;

    // Detect if source already has an alpha channel with transparent background
    let hasTransparency = false;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 240) {
        hasTransparency = true;
        break;
      }
    }

    // Only remove edge-connected near-white paper if image is opaque (no alpha cutouts)
    if (!hasTransparency && total > 0) {
      const visited = new Uint8Array(total);
      const stack = new Int32Array(total);
      let top = 0;

      const tryPush = (px: number, py: number) => {
        if (px < 0 || px >= width || py < 0 || py >= height) return;
        const pIdx = py * width + px;
        if (visited[pIdx]) return;
        const off4 = pIdx * 4;
        const r = data[off4], g = data[off4 + 1], b = data[off4 + 2], a = data[off4 + 3];
        const brightness = (r + g + b) / 3;
        const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
        if (a > 0 && brightness > 228 && maxDiff < 26) {
          visited[pIdx] = 1;
          stack[top++] = pIdx;
        }
      };

      for (let x = 0; x < width; x++) {
        tryPush(x, 0);
        tryPush(x, height - 1);
      }
      for (let y = 1; y < height - 1; y++) {
        tryPush(0, y);
        tryPush(width - 1, y);
      }

      while (top > 0) {
        const pIdx = stack[--top];
        data[pIdx * 4 + 3] = 0;
        const px = pIdx % width;
        const py = (pIdx - px) / width;
        tryPush(px + 1, py);
        tryPush(px - 1, py);
        tryPush(px, py + 1);
        tryPush(px, py - 1);
      }
    }

    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        if (brightenDarkInk && data[idx + 3] > 20) {
          const r = data[idx], g = data[idx + 1], b = data[idx + 2];
          const brightness = (r + g + b) / 3;
          const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
          if (brightness < 95 && maxDiff < 32) {
            data[idx] = 248;
            data[idx + 1] = 250;
            data[idx + 2] = 252;
          }
        }
        if (data[idx + 3] > 20) {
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
    // Fallback if cross-origin
  }
  return off;
}

export default function CertificateCanvas({
  participantName,
  teamName,
  certificateId,
  category = 'PARTICIPANT',
  awardLevel = 'PARTICIPATION',
  awardOrientation,
  runnerTheme = 'white',
  issueDate = '22 November 2026',
  eventDates,
  topicTitle,
  college,
  organization,
  designation,
  specialization,
  presentedOn = "AVEERANEX INNOVATE - NOV'26",
  optionLabel,
  optionType,
  template,
  onCanvasClickPct,
  activeOverlayFieldKey,
  onDownloadSuccess,
}: CertificateCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const resolvedCustomSlot = resolveCustomUploadedSlot(template, {
    category,
    awardLevel,
  });
  const isCustomUploadedMode = Boolean(
    resolvedCustomSlot?.enabled && resolvedCustomSlot?.bgImageUrl
  );

  const isMentorJury = category === 'MENTOR_JURY';
  const isWinnerOrRunner = category === 'PARTICIPANT' && Boolean(awardLevel) && awardLevel !== 'PARTICIPATION';

  const orientation: 'landscape' | 'portrait' =
    (isCustomUploadedMode ? resolvedCustomSlot?.orientation : undefined) ||
    template?.orientation ||
    (isMentorJury ? 'portrait' : awardOrientation || 'landscape');
  const isPortrait = orientation === 'portrait';

  const resolveBgStyle = (): 'classic' | 'gold' | 'silver' | 'bronze' | 'dark' | 'white' | 'custom' => {
    if (template?.bgStyle) return template.bgStyle;
    if (isMentorJury || awardLevel === 'WINNER_1ST') return 'gold';
    if (awardLevel === 'WINNER_2ND') return 'silver';
    if (awardLevel === 'WINNER_3RD') return 'bronze';
    if (awardLevel === 'RUNNER_4TH' || awardLevel === 'RUNNER_5TH') {
      return runnerTheme === 'black' ? 'dark' : 'white';
    }
    return 'classic';
  };

  const bgStyle = resolveBgStyle();

  const fontStyle: 'royal' | 'modern' | 'classic' =
    template?.fontStyle || (isMentorJury || isWinnerOrRunner ? 'royal' : 'modern');

  const certWidth = isPortrait ? 2400 : 3508;
  const certHeight =
    isCustomUploadedMode && resolvedCustomSlot?.aspectRatio
      ? Math.max(1200, Math.round(certWidth / resolvedCustomSlot.aspectRatio))
      : isPortrait
      ? 3000
      : 2479;

  const getThemeColor = () => {
    if (template?.accentColor) return template.accentColor;
    if (bgStyle === 'gold' || bgStyle === 'silver' || bgStyle === 'bronze') return '#09090B'; // Black visible font
    if (bgStyle === 'dark') return '#FFFFFF'; // Crisp white font on pure black
    if (bgStyle === 'white' && isWinnerOrRunner) return '#09090B'; // Crisp black font on pure white
    if (category === 'TECHNICAL_COORDINATOR') return '#0284C7';
    if (category === 'EVENT_COORDINATOR') return '#059669';
    if (category === 'ADMIN') return '#7C3AED';
    return '#067F92';
  };

  const themeColor = getThemeColor();

  const getFontFamily = (kind: 'display' | 'body', styleOverride?: 'inherit' | 'modern' | 'royal' | 'classic') => {
    const activeStyle = styleOverride && styleOverride !== 'inherit' ? styleOverride : fontStyle;
    if (activeStyle === 'royal') {
      return kind === 'display'
        ? '"Cinzel", "Playfair Display", "Georgia", serif'
        : '"Playfair Display", "Georgia", "Times New Roman", serif';
    }
    if (activeStyle === 'classic') {
      return '"Georgia", "Times New Roman", serif';
    }
    return kind === 'display'
      ? '"Outfit", "Plus Jakarta Sans", sans-serif'
      : '"Plus Jakarta Sans", "Outfit", sans-serif';
  };

  useEffect(() => {
    const verifyUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://aveeranex-hackathon.vercel.app'}/verify/${certificateId}`;
    QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 280,
      color: {
        dark: bgStyle === 'dark' ? '#00B4D8' : '#09090B',
        light: '#FFFFFF',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Error generating QR code', err));
  }, [certificateId, bgStyle]);

  const extraLogosKey = JSON.stringify(template?.extraLogos || []);
  const bottomLogosKey = JSON.stringify(template?.bottomLogos || []);
  const textStylesKey = JSON.stringify(template?.textStyles || {});
  const sectionsKey = JSON.stringify(template?.sections || {});
  const stripsAndBordersKey = JSON.stringify({
    top: template?.topLogoStrip || null,
    bottom: template?.bottomLogoStrip || null,
    border: template?.borderConfig || null,
  });
  const customUploadedKey = JSON.stringify(resolvedCustomSlot || null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = certWidth;
    canvas.height = certHeight;

    const loadImage = (src: string): Promise<HTMLImageElement | null> =>
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const renderCertificate = async () => {
      setIsReady(false);

      // CUSTOM UPLOADED PDF / IMAGE TEMPLATE MODE (Overlays only fetched dynamic fields)
      if (isCustomUploadedMode && resolvedCustomSlot?.bgImageUrl) {
        const [bgImg, customQrImg] = await Promise.all([
          loadImage(resolvedCustomSlot.bgImageUrl),
          qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
        ]);

        if (bgImg) {
          ctx.drawImage(bgImg, 0, 0, certWidth, certHeight);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, certWidth, certHeight);
        }

        const cCollege = cleanPlaceholderText(college);
        const cOrg = cleanPlaceholderText(organization);
        const cTeam = cleanPlaceholderText(teamName);
        const cTopic = cleanPlaceholderText(topicTitle);
        const cOption = cleanPlaceholderText(optionLabel);
        const cOrgDisplay =
          cCollege && cOrg && cCollege.toLowerCase() !== cOrg.toLowerCase()
            ? `${cCollege} • ${cOrg}`
            : cCollege || cOrg || '';

        const resolveOverlayAwardLabel = (): string => {
          if (category === 'MENTOR_JURY') return 'JURY & MENTOR';
          if (category === 'EVENT_COORDINATOR') return 'EVENT COORDINATOR';
          if (category === 'TECHNICAL_COORDINATOR') return 'TECHNICAL COORDINATOR';
          if (category === 'ADMIN') return 'EVENT HOST';
          if (awardLevel === 'WINNER_1ST') return '1ST PRIZE WINNER • GOLD';
          if (awardLevel === 'WINNER_2ND') return '2ND PRIZE WINNER • SILVER';
          if (awardLevel === 'WINNER_3RD') return '3RD PRIZE WINNER • BRONZE';
          if (awardLevel === 'RUNNER_4TH') return '4TH PLACE RUNNER-UP';
          if (awardLevel === 'RUNNER_5TH') return '5TH PLACE RUNNER-UP';
          return cOption || 'CERTIFICATE OF MERIT';
        };

        const resolveOverlayCategoryLabel = (): string => {
          if (category === 'MENTOR_JURY') return 'Jury & Mentor';
          if (category === 'EVENT_COORDINATOR') return 'Event Coordinator';
          if (category === 'TECHNICAL_COORDINATOR') return 'Technical Coordinator';
          if (category === 'ADMIN') return 'Event Host Admin';
          return 'Participant';
        };

        const resolveWeightNum = (
          w?: CertificateOverlayFieldConfig['fontWeight'],
          fallback = 600
        ): number => {
          if (w === 'normal') return 400;
          if (w === 'medium') return 500;
          if (w === 'semibold') return 600;
          if (w === 'bold') return 700;
          if (w === 'extrabold') return 800;
          return fallback;
        };

        const fieldKeys = Object.keys(DEFAULT_CUSTOM_OVERLAY_FIELDS) as CertificateOverlayFieldKey[];
        fieldKeys.forEach((key) => {
          const def = DEFAULT_CUSTOM_OVERLAY_FIELDS[key];
          const cfg: CertificateOverlayFieldConfig = {
            ...def,
            ...(resolvedCustomSlot.overlayFields?.[key] || {}),
          };
          if (!cfg.enabled) return;

          const px = (Math.max(0, Math.min(100, cfg.xPct)) / 100) * certWidth;
          const py = (Math.max(0, Math.min(100, cfg.yPct)) / 100) * certHeight;

          if (key === 'qrCode') {
            if (customQrImg) {
              const qSize = Math.round((cfg.qrSize || 155) * (certWidth / 3508));
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(px - qSize / 2 - 8, py - qSize / 2 - 8, qSize + 16, qSize + 16);
              ctx.drawImage(customQrImg, px - qSize / 2, py - qSize / 2, qSize, qSize);
            }
            return;
          }

          let rawValue = '';
          if (key === 'participantName') {
            rawValue = cleanPlaceholderText(participantName) || 'Recipient Name';
          } else if (key === 'teamName') {
            rawValue = cTeam || (cfg.optionalHideWhenEmpty !== false ? '' : 'Team Name');
          } else if (key === 'organization') {
            rawValue = cOrgDisplay || (cfg.optionalHideWhenEmpty !== false ? '' : 'Institution / Organization');
          } else if (key === 'awardTitle') {
            rawValue = resolveOverlayAwardLabel();
          } else if (key === 'optionLabel') {
            rawValue =
              cOption ||
              (cfg.optionalHideWhenEmpty !== false ? '' : 'Hackathon / Workshop Track');
          } else if (key === 'categoryLabel') {
            rawValue = resolveOverlayCategoryLabel();
          } else if (key === 'topicTitle') {
            rawValue = cTopic || (cfg.optionalHideWhenEmpty !== false ? '' : 'Project Title');
          } else if (key === 'eventName') {
            rawValue = [cleanPlaceholderText(presentedOn), cleanPlaceholderText(eventDates)]
              .filter(Boolean)
              .join(' • ');
          } else if (key === 'issueDate') {
            rawValue = cleanPlaceholderText(issueDate);
          } else if (key === 'certificateId') {
            rawValue = certificateId;
          } else if (key === 'verifyUrl') {
            rawValue = `aveeranex-hackathon.vercel.app/verify/${certificateId}`;
          }

          if (!rawValue) return;
          const prefix = cfg.prefix || '';
          let fullText = `${prefix}${rawValue}`;
          if (cfg.uppercase) fullText = fullText.toUpperCase();

          const scaleRatio = certWidth / 3508;
          const startSz = Math.round((cfg.fontSize || 48) * scaleRatio);
          const minSz = Math.max(18, Math.round(startSz * 0.52));
          const maxW = ((cfg.maxWidthPct || 74) / 100) * certWidth;
          const fam = getFontFamily(
            key === 'participantName' ? 'display' : 'body',
            cfg.fontStyle || 'royal'
          );
          const wt = resolveWeightNum(cfg.fontWeight, 700);
          const mkFont = (sz: number) => `${cfg.italic ? 'italic ' : ''}${wt} ${sz}px ${fam}`;
          const finalSz = fitFontSize(ctx, fullText, maxW, startSz, minSz, mkFont);
          const fontStr = mkFont(finalSz);

          ctx.font = fontStr;
          ctx.textAlign = cfg.align || 'center';
          ctx.textBaseline = 'middle';

          if (cfg.maskBehind) {
            const metrics = ctx.measureText(fullText);
            const coverW = Math.max(Math.min(maxW, metrics.width + 120), 420 * scaleRatio);
            const coverH = Math.max(finalSz * 1.38, 64 * scaleRatio);
            let boxX = px - coverW / 2;
            if (cfg.align === 'left') boxX = px - 18;
            if (cfg.align === 'right') boxX = px - coverW + 18;

            let fillCover = cfg.maskColor || '';
            if (!fillCover && bgImg) {
              try {
                const sampleX = Math.max(0, Math.min(certWidth - 1, Math.round(px - coverW * 0.42)));
                const sampleY = Math.max(0, Math.min(certHeight - 1, Math.round(py)));
                const p = ctx.getImageData(sampleX, sampleY, 1, 1).data;
                fillCover = `rgb(${p[0]}, ${p[1]}, ${p[2]})`;
              } catch {
                fillCover = '#FAF6F0';
              }
            }
            ctx.fillStyle = fillCover || '#FFFFFF';
            ctx.fillRect(boxX, py - coverH / 2, coverW, coverH);
          }

          ctx.fillStyle = cfg.color || '#1E293B';
          ctx.fillText(fullText, px, py);
        });

        setIsReady(true);
        return;
      }

      const isHostConsole = Boolean(template);
      const isDarkBg =
        bgStyle === 'dark' || (Boolean(template?.customBgColor) && isColorDark(template?.customBgColor));

      // Clean Draft Mode: For event hosts & admin consoles, do NOT pre-load default director name or logo!
      const sigList: CertificateSignatureItem[] = isHostConsole
        ? template?.signatures || []
        : [
            {
              name: 'Dr. Rajesh Kumar',
              title: 'Director, AVEERANEX (OPC) PVT. LTD.',
              imageUrl: '/assets/signature.png',
              position: 'left',
            },
          ];

      // Top logo: in clean draft mode, only display if host explicitly uploaded customLogoUrl!
      const logoSrc = isHostConsole
        ? template?.customLogoUrl || null
        : (isDarkBg ? '/assets/logo.png' : '/assets/logo-dark-text.png');

      const secondaryLogoSrc = template?.secondaryLogoUrl || null;
      const allExtraDefs: CertificateLogoItem[] = (template?.extraLogos || []).filter(
        (item) => Boolean(item?.imageUrl)
      );
      const extraLogoDefs = allExtraDefs.filter((item) => !item.position?.startsWith('bottom'));
      const bottomLogoDefs: CertificateLogoItem[] = [
        ...(template?.bottomLogos || []).filter((item) => Boolean(item?.imageUrl)),
        ...allExtraDefs.filter((item) => item.position?.startsWith('bottom')),
      ];
      const aveeranexBottomLogoSrc = isDarkBg ? '/assets/logo.png' : '/assets/logo-dark-text.png';

      const [coreImgs, loadedSigImgs, loadedExtraLogoImgs, loadedBottomLogoImgs] = await Promise.all([
        Promise.all([
          bgStyle === 'classic' && !isPortrait && !isHostConsole
            ? loadImage('/assets/certificate-template.png')
            : Promise.resolve(null),
          logoSrc ? loadImage(logoSrc) : Promise.resolve(null),
          secondaryLogoSrc ? loadImage(secondaryLogoSrc) : Promise.resolve(null),
          !isHostConsole
            ? loadImage('/assets/seal.png')
            : template?.customStampUrl
            ? loadImage(template.customStampUrl)
            : Promise.resolve(null),
          qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
          loadImage(aveeranexBottomLogoSrc),
        ]),
        Promise.all(
          sigList.map((s) =>
            s.imageUrl
              ? loadImage(s.imageUrl)
              : isHostConsole
              ? Promise.resolve(null)
              : loadImage('/assets/signature.png')
          )
        ),
        Promise.all(extraLogoDefs.map((l) => loadImage(l.imageUrl))),
        Promise.all(bottomLogoDefs.map((l) => loadImage(l.imageUrl))),
      ]);

      const [
        baseTemplateImg,
        logoImg,
        secondaryLogoImg,
        sealImg,
        qrImg,
        aveeranexBottomImg,
      ] = coreImgs;
      const hasAnyCustomHeaderLogo = Boolean(
        logoImg || secondaryLogoImg || loadedExtraLogoImgs.some(Boolean)
      );

      const centerX = certWidth / 2;
      const isMetallicBg = bgStyle === 'gold' || bgStyle === 'silver' || bgStyle === 'bronze';
      const hasPreprintedBackdrop = Boolean(baseTemplateImg);

      const drawFrameBorders = (
        defaultOuterColor: string,
        defaultInnerColor: string,
        insetOuter = 80,
        insetInner = 116
      ) => {
        const bc = template?.borderConfig;
        const outerWidth = bc?.outerWidth !== undefined ? bc.outerWidth : 14;
        const innerWidth = bc?.innerWidth !== undefined ? bc.innerWidth : 4;
        const showInner = bc?.showInnerBorder !== false;
        const outerColor = bc?.outerColor || defaultOuterColor;
        const innerColor = bc?.innerColor || defaultInnerColor;

        if (outerWidth > 0) {
          ctx.strokeStyle = outerColor;
          ctx.lineWidth = outerWidth;
          ctx.strokeRect(insetOuter, insetOuter, certWidth - insetOuter * 2, certHeight - insetOuter * 2);
        }
        if (showInner && innerWidth > 0) {
          ctx.strokeStyle = innerColor;
          ctx.lineWidth = innerWidth;
          ctx.strokeRect(insetInner, insetInner, certWidth - insetInner * 2, certHeight - insetInner * 2);
        }
      };

      // 1. DRAW BACKGROUND
      if (template?.customBgColor) {
        ctx.fillStyle = template.customBgColor;
        ctx.fillRect(0, 0, certWidth, certHeight);
        drawFrameBorders(template.titleColor || themeColor, template.accentColor || '#94A3B8');
      } else if (isMetallicBg) {
        const grad = ctx.createLinearGradient(0, 0, certWidth, certHeight);
        if (bgStyle === 'gold') {
          grad.addColorStop(0, '#F7DF8A');
          grad.addColorStop(0.25, '#E2B84A');
          grad.addColorStop(0.55, '#F5D67B');
          grad.addColorStop(0.85, '#C89B2B');
          grad.addColorStop(1, '#B3831E');
        } else if (bgStyle === 'silver') {
          grad.addColorStop(0, '#F1F5F9');
          grad.addColorStop(0.25, '#CBD5E1');
          grad.addColorStop(0.55, '#E2E8F0');
          grad.addColorStop(0.85, '#94A3B8');
          grad.addColorStop(1, '#64748B');
        } else {
          // Bronze
          grad.addColorStop(0, '#F3C9A4');
          grad.addColorStop(0.25, '#D99B66');
          grad.addColorStop(0.55, '#E8B88A');
          grad.addColorStop(0.85, '#B86B35');
          grad.addColorStop(1, '#8F4C1E');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, certWidth, certHeight);

        const sheen = ctx.createRadialGradient(centerX, certHeight * 0.38, 100, centerX, certHeight * 0.4, certWidth * 0.7);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
        sheen.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, certWidth, certHeight);

        drawFrameBorders('#09090B', '#18181B', 85, 118);

        const cornerSize = 90;
        const corners = [
          [85, 85],
          [certWidth - 85 - cornerSize, 85],
          [85, certHeight - 85 - cornerSize],
          [certWidth - 85 - cornerSize, certHeight - 85 - cornerSize],
        ];
        ctx.strokeStyle = template?.borderConfig?.outerColor || '#09090B';
        ctx.lineWidth = 8;
        corners.forEach(([cx, cy]) => {
          ctx.strokeRect(cx, cy, cornerSize, cornerSize);
        });
      } else if (bgStyle === 'dark') {
        // Pure Black Background with White Font
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, certWidth, certHeight);
        drawFrameBorders(template?.accentColor || '#FFFFFF', template?.accentColor || '#FFFFFF', 80, 112);
      } else if (bgStyle === 'white' || (bgStyle === 'classic' && (isPortrait || isHostConsole))) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, certWidth, certHeight);
        drawFrameBorders(themeColor, '#94A3B8');
      } else if (baseTemplateImg) {
        ctx.drawImage(baseTemplateImg, 0, 0, certWidth, certHeight);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, certWidth, certHeight);
      }

      const primaryText = template?.titleColor || (isDarkBg ? '#FFFFFF' : '#09090B');
      const secondaryText = template?.bodyTextColor || (isDarkBg ? '#F1F5F9' : isMetallicBg ? '#09090B' : '#0F172A');
      const mutedText = isDarkBg ? '#E2E8F0' : isMetallicBg ? '#18181B' : '#334155';
      const accentText = template?.accentColor || (isMetallicBg ? '#000000' : isDarkBg ? '#FFFFFF' : themeColor);

      const displayFont = getFontFamily('display');
      const bodyFont = getFontFamily('body');
      const isSectionOn = (key: CertificateSectionKey) => template?.sections?.[key] !== false;
      const shouldDrawStamp =
        isSectionOn('stamp') &&
        Boolean(sealImg) &&
        (!isHostConsole || Boolean(template?.customStampUrl));

      // Helper to compute X position from 'left' | 'center' | 'right'
      const getSlotX = (pos: 'left' | 'center' | 'right') => {
        if (pos === 'left') return isPortrait ? 520 : 660;
        if (pos === 'right') return isPortrait ? certWidth - 520 : certWidth - 660;
        return centerX;
      };

      // Helper to draw all background-removed signatures + optional uploaded stamp
      const drawSignatures = (sigBaseY: number) => {
        if (isSectionOn('signatures') && sigList.length > 0) {
          sigList.forEach((sig, idx) => {
            const pos = sig.position || (idx === 0 ? 'left' : idx === 1 ? 'right' : 'center');
            const sx = getSlotX(pos);
            const rawImg = loadedSigImgs[idx];
            if (rawImg) {
              const cleanCanvas = createTransparentSignature(rawImg, isDarkBg);
              const sigW = 370;
              const sigH = Math.min(155, (cleanCanvas.height / cleanCanvas.width) * sigW || 145);
              // Move signature down slightly so it rests cleanly right above the line
              ctx.drawImage(cleanCanvas, sx - sigW / 2, sigBaseY + 34, sigW, sigH);
            }

            // Signatory underline + Name + Title
            ctx.strokeStyle = mutedText;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx - 210, sigBaseY + 185);
            ctx.lineTo(sx + 210, sigBaseY + 185);
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.fillStyle = primaryText;
            ctx.font = `700 36px ${displayFont}`;
            ctx.fillText(sig.name || 'Authorized Signatory', sx, sigBaseY + 230);

            ctx.fillStyle = mutedText;
            ctx.font = `500 28px ${bodyFont}`;
            ctx.fillText(sig.title || 'Event Host', sx, sigBaseY + 278);
          });
        }

        // Stamp only draws when enabled AND (legacy platform certs OR host explicitly uploaded customStampUrl)
        if (shouldDrawStamp && sealImg) {
          const cleanSeal = createTransparentSignature(sealImg, isDarkBg);
          const stampSize = Math.round(230 * (template?.stampScale || 1.0));
          const stampPos = template?.stampPosition || 'beside-sig';
          let stampX = centerX - stampSize / 2;
          if (stampPos === 'beside-sig' && isSectionOn('signatures') && sigList.length > 0) {
            const firstPos = sigList[0]?.position || 'left';
            const sx0 = getSlotX(firstPos);
            stampX = firstPos === 'right' ? sx0 - 185 - stampSize : sx0 + 185;
          } else if (stampPos === 'left' || stampPos === 'right' || stampPos === 'center') {
            stampX = getSlotX(stampPos) - stampSize / 2;
          }
          stampX += template?.stampXOffset || 0;
          const stampY = sigBaseY + 42 + (template?.stampYOffset || 0);
          ctx.drawImage(cleanSeal, stampX, stampY, stampSize, stampSize);
        }
      };

      const isDarkHexColor = (hex?: string | null): boolean => {
        if (!hex) return false;
        const clean = hex.replace('#', '').trim();
        const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
        if (full.length !== 6) return false;
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
        return 0.299 * r + 0.587 * g + 0.114 * b < 138;
      };

      const traceStripRect = (rx: number, ry: number, rw: number, rh: number, rad: number) => {
        const r = Math.min(rad, rw / 2, rh / 2);
        ctx.beginPath();
        if (r <= 0) {
          ctx.rect(rx, ry, rw, rh);
        } else {
          ctx.moveTo(rx + r, ry);
          ctx.lineTo(rx + rw - r, ry);
          ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
          ctx.lineTo(rx + rw, ry + rh - r);
          ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
          ctx.lineTo(rx + r, ry + rh);
          ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
          ctx.lineTo(rx, ry + r);
          ctx.quadraticCurveTo(rx, ry, rx + r, ry);
          ctx.closePath();
        }
      };

      const drawBorderedStrip = (opts: {
        x: number;
        y: number;
        w: number;
        h: number;
        fillColor: string;
        borderColor: string;
        borderWidth: number;
        radius: number;
      }) => {
        const { x, y, w, h, fillColor, borderColor, borderWidth, radius } = opts;
        ctx.save();
        traceStripRect(x, y, w, h, radius);
        ctx.fillStyle = fillColor;
        ctx.fill();
        if (borderWidth > 0) {
          const inset = borderWidth / 2;
          traceStripRect(
            x + inset,
            y + inset,
            w - borderWidth,
            h - borderWidth,
            Math.max(0, radius - inset)
          );
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = borderWidth;
          ctx.stroke();
        }
        ctx.restore();
      };

      const resolveStripRect = (
        strip: CertificateLogoStripConfig | undefined,
        opts: {
          defaultY: number;
          defaultH: number;
          bandWidth: number;
          defaultFill: string;
          defaultBorder: string;
        }
      ) => {
        const span = strip?.span || 'inside';
        const insetMargin = 118;
        const w =
          span === 'full'
            ? certWidth
            : span === 'band'
            ? Math.min(certWidth - insetMargin * 2 - 40, opts.bandWidth)
            : certWidth - insetMargin * 2;
        const x = centerX - w / 2;
        const h = Math.max(115, Math.min(500, strip?.height || opts.defaultH));
        const y = (span === 'full' && opts.defaultY === 120 ? 0 : opts.defaultY) + (strip?.yOffset || 0);
        const fillColor = strip?.fillColor || opts.defaultFill;
        const borderWidth = strip?.borderWidth !== undefined ? strip.borderWidth : 8;
        const borderColor = strip?.borderColor || opts.defaultBorder;
        const radius = strip?.cornerRadius ?? (span === 'band' ? 18 : 0);
        return { x, y, w, h, fillColor, borderColor, borderWidth, radius, span };
      };

      const drawPlacedLogo = (
        img: HTMLImageElement | null,
        opts: {
          position?: CertificateLogoPlacement;
          xOffset?: number;
          yOffset?: number;
          scale?: number;
          maxW: number;
          maxH: number;
          marginX: number;
          baseY: number;
          stripInnerH?: number;
          leftBound?: number;
          rightBound?: number;
          brightenDarkInk?: boolean;
        }
      ) => {
        if (!img) return;
        const trimmed = createTrimmedLogo(img, Boolean(opts.brightenDarkInk));
        const scaleFactor = opts.scale || 1.0;
        const scaledMaxW = opts.maxW * scaleFactor;
        const scaledMaxH = opts.stripInnerH
          ? Math.min(opts.maxH * scaleFactor, opts.stripInnerH)
          : opts.maxH * scaleFactor;
        const fitScale = Math.min(scaledMaxW / trimmed.width, scaledMaxH / trimmed.height);
        const drawW = trimmed.width * fitScale;
        const drawH = trimmed.height * fitScale;
        const minLeft = opts.leftBound !== undefined ? opts.leftBound : opts.marginX;
        const maxRight = opts.rightBound !== undefined ? opts.rightBound : certWidth - opts.marginX;
        let drawX = centerX - drawW / 2;
        if (opts.position === 'left' || opts.position === 'top-left') {
          drawX = minLeft;
        } else if (opts.position === 'right' || opts.position === 'top-right') {
          drawX = maxRight - drawW;
        }
        drawX += opts.xOffset || 0;
        const drawY = opts.stripInnerH
          ? opts.baseY + (opts.stripInnerH - drawH) / 2 + (opts.yOffset || 0)
          : opts.baseY + (opts.yOffset || 0) + (opts.maxH * scaleFactor - drawH) / 2;
        ctx.drawImage(trimmed, drawX, drawY, drawW, drawH);
      };

      const drawAllHeaderLogos = (
        marginX: number,
        baseY: number,
        primaryMaxW: number,
        secondaryMaxW: number,
        extraMaxW: number
      ): number | null => {
        const tStrip = template?.topLogoStrip;
        const stripActive = Boolean(tStrip?.enabled);
        let logoBaseY = baseY;
        let logoMarginX = marginX;
        let stripInnerH: number | undefined;
        let leftBound: number | undefined;
        let rightBound: number | undefined;
        let stripBottomY: number | null = null;

        if (stripActive && tStrip) {
          const rect = resolveStripRect(tStrip, {
            defaultY: 120,
            defaultH: isPortrait ? 270 : 265,
            bandWidth: isPortrait ? 1960 : 2840,
            defaultFill: '#09090B',
            defaultBorder: accentText || '#FFFFFF',
          });
          drawBorderedStrip(rect);
          const padY = rect.borderWidth + 18;
          const padX = rect.borderWidth + 56;
          stripInnerH = Math.max(80, rect.h - padY * 2);
          logoBaseY = rect.y + padY;
          leftBound = rect.x + padX;
          rightBound = rect.x + rect.w - padX;
          logoMarginX = Math.max(marginX, leftBound);
          stripBottomY = rect.y + rect.h;
        }

        const primaryMaxH = stripInnerH ? Math.min(240, stripInnerH) : 215;
        const secMaxH = stripInnerH ? Math.min(220, stripInnerH) : 200;
        const extraMaxH = stripInnerH ? Math.min(210, stripInnerH) : 190;
        const brightenHeaderDark = Boolean(stripActive && tStrip?.brightenDarkLogos);

        drawPlacedLogo(logoImg, {
          position: template?.logoPosition || 'top-center',
          xOffset: template?.logoXOffset || 0,
          yOffset: template?.logoYOffset || 0,
          scale: template?.logoScale || 1.0,
          maxW: primaryMaxW,
          maxH: primaryMaxH,
          marginX: logoMarginX,
          baseY: logoBaseY,
          stripInnerH,
          leftBound,
          rightBound,
          brightenDarkInk: brightenHeaderDark,
        });

        const fallbackSecPos: CertificateLogoPlacement =
          template?.logoPosition === 'right' || template?.logoPosition === 'top-right'
            ? 'top-left'
            : 'top-right';
        drawPlacedLogo(secondaryLogoImg, {
          position: template?.secondaryLogoPosition || fallbackSecPos,
          xOffset: template?.secondaryLogoXOffset || 0,
          yOffset: template?.secondaryLogoYOffset ?? template?.logoYOffset ?? 0,
          scale: template?.secondaryLogoScale || template?.logoScale || 1.0,
          maxW: secondaryMaxW,
          maxH: secMaxH,
          marginX: logoMarginX,
          baseY: logoBaseY,
          stripInnerH,
          leftBound,
          rightBound,
          brightenDarkInk: brightenHeaderDark,
        });

        extraLogoDefs.forEach((logoItem, idx) => {
          drawPlacedLogo(loadedExtraLogoImgs[idx] || null, {
            position: logoItem.position || 'top-center',
            xOffset: logoItem.xOffset || 0,
            yOffset: logoItem.yOffset || 0,
            scale: logoItem.scale || 1.0,
            maxW: extraMaxW,
            maxH: extraMaxH,
            marginX: logoMarginX,
            baseY: logoBaseY,
            stripInnerH,
            leftBound,
            rightBound,
            brightenDarkInk: brightenHeaderDark,
          });
        });

        return stripBottomY;
      };

      const cleanCollege = cleanPlaceholderText(college);
      const cleanOrg = cleanPlaceholderText(organization);
      const cleanTeam = cleanPlaceholderText(teamName);
      const cleanTopic = cleanPlaceholderText(topicTitle);
      const cleanDesignation = cleanPlaceholderText(designation);
      const cleanSpecialization = cleanPlaceholderText(specialization);

      const getBlockStyle = (key: CertificateTextStyleKey): CertificateTextBlockStyle =>
        template?.textStyles?.[key] || {};

      const resolveWeightNum = (w?: CertificateTextBlockStyle['fontWeight'], fallback = 600): number => {
        if (w === 'normal') return 400;
        if (w === 'medium') return 500;
        if (w === 'semibold') return 600;
        if (w === 'bold') return 700;
        if (w === 'extrabold') return 800;
        return fallback;
      };

      const makeBlockFont = (
        key: CertificateTextStyleKey,
        kind: 'display' | 'body',
        size: number,
        fallbackWeight: number
      ): string => {
        const blk = getBlockStyle(key);
        const fam = getFontFamily(kind, blk.fontStyle);
        const wt = resolveWeightNum(blk.fontWeight, fallbackWeight);
        return `${blk.italic ? 'italic ' : ''}${wt} ${size}px ${fam}`;
      };

      const applyBlockTransform = (text: string, key: CertificateTextStyleKey): string =>
        getBlockStyle(key).uppercase ? text.toUpperCase() : text;

      const orgDisplay =
        cleanCollege && cleanOrg && cleanCollege.toLowerCase() !== cleanOrg.toLowerCase()
          ? `${cleanCollege} • ${cleanOrg}`
          : cleanCollege || cleanOrg || '';
      const tokenMap = {
        name: cleanPlaceholderText(participantName) || 'Recipient Name',
        college: cleanCollege || cleanOrg || '',
        organization: cleanOrg || cleanCollege || '',
        team: cleanTeam || 'Individual',
        event: presentedOn || '',
        dates: eventDates || issueDate || '',
      };

      const resolvedCustomTitle = template?.customTitle
        ? resolveCertificateTokens(template.customTitle, tokenMap)
        : '';
      const resolvedPresentedTo =
        template?.presentedToLabel !== undefined
          ? resolveCertificateTokens(template.presentedToLabel, tokenMap).trim()
          : isHostConsole
          ? 'This certificate is presented to'
          : isPortrait
          ? 'THIS CERTIFICATE IS PROUDLY PRESENTED TO'
          : 'PROUDLY PRESENTED TO';
      const resolvedCustomRibbon = template?.customRibbonText
        ? resolveCertificateTokens(template.customRibbonText, tokenMap)
        : '';
      const resolvedCustomBody = template?.customBodyText
        ? resolveCertificateTokens(template.customBodyText, tokenMap)
        : '';
      const resolvedCustomFooter = template?.customFooterText
        ? resolveCertificateTokens(template.customFooterText, tokenMap)
        : '';

      const bodyMentionsEvent = Boolean(
        template?.customBodyText &&
          (/\{event\}|\[Event Name\]|\[Event\]/i.test(template.customBodyText) ||
            (normalizeAlnum(presentedOn) &&
              normalizeAlnum(resolvedCustomBody).includes(normalizeAlnum(presentedOn))))
      );

      const fitMultiLineFontSize = (
        text: string,
        maxW: number,
        maxSz: number,
        minSz: number,
        fontBuilder: (size: number) => string
      ) => {
        const rawLines = text
          .replace(/\r\n/g, '\n')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (rawLines.length === 0) return maxSz;
        let size = maxSz;
        for (const line of rawLines) {
          size = Math.min(size, fitFontSize(ctx, line, maxW, maxSz, minSz, fontBuilder));
        }
        return size;
      };

      interface MiddleLineSpec {
        text: string;
        font: string;
        color: string;
        lineHeight: number;
        gapBefore: number;
      }

      const buildMiddleSpecs = (bodySize: number): MiddleLineSpec[] => {
        const specs: MiddleLineSpec[] = [];
        const addSpec = (
          text: string,
          weight: number,
          size: number,
          family: string,
          color: string,
          gapBefore: number
        ) => {
          if (!text || !text.trim()) return;
          specs.push({
            text,
            font: `${weight} ${size}px ${family}`,
            color,
            lineHeight: Math.round(size * 1.38),
            gapBefore,
          });
        };

        if (!isSectionOn('body')) {
          if (isSectionOn('team') && cleanTeam && category === 'PARTICIPANT' && template?.showTeamLine !== false) {
            addSpec(`Team: ${cleanTeam}`, 600, Math.max(38, bodySize - 6), bodyFont, accentText, 0);
          }
          if (isSectionOn('topic') && cleanTopic && category === 'PARTICIPANT') {
            addSpec(`Project: "${cleanTopic}"`, 500, Math.max(36, bodySize - 8), bodyFont, secondaryText, specs.length > 0 ? 14 : 0);
          }
          return specs;
        }

        if (isMentorJury && !resolvedCustomBody) {
          addSpec('Thank you for serving as Mentor / Jury for', 600, bodySize, bodyFont, primaryText, 0);
          addSpec(presentedOn, 800, bodySize + 6, displayFont, primaryText, 24);
          if (cleanSpecialization) {
            addSpec(`Domain Expertise: ${cleanSpecialization}`, 500, Math.max(34, bodySize - 8), bodyFont, mutedText, 20);
          }
          return specs;
        }

        const bodyBlock = getBlockStyle('body');
        const bodyMult = bodyBlock.lineHeightMult && bodyBlock.lineHeightMult > 0 ? bodyBlock.lineHeightMult : 1.38;
        const pushBodySpec = (text: string, weight: number, size: number, color: string, gapBefore: number) => {
          if (!text || !text.trim()) return;
          specs.push({
            text: applyBlockTransform(text, 'body'),
            font: makeBlockFont('body', 'body', size, weight),
            color,
            lineHeight: Math.round(size * bodyMult),
            gapBefore,
          });
        };

        if (resolvedCustomBody) {
          pushBodySpec(resolvedCustomBody, 500, bodySize, secondaryText, 0);
          if (!bodyMentionsEvent) {
            addSpec(presentedOn, 800, bodySize + 4, displayFont, primaryText, 24 + (bodyBlock.gapBelow || 0));
          }
        } else if (category === 'TECHNICAL_COORDINATOR') {
          pushBodySpec(
            'for exemplary technical leadership, infrastructure management, and service as',
            500,
            bodySize,
            secondaryText,
            0
          );
          addSpec('TECHNICAL COORDINATOR', 700, bodySize + 4, displayFont, accentText, 18);
          addSpec(`at ${presentedOn}`, 700, bodySize, displayFont, primaryText, 18);
        } else if (category === 'EVENT_COORDINATOR') {
          pushBodySpec(
            'in sincere appreciation of outstanding organizing leadership and dedication as',
            500,
            bodySize,
            secondaryText,
            0
          );
          addSpec('EVENT COORDINATOR', 700, bodySize + 4, displayFont, accentText, 18);
          addSpec(`at ${presentedOn}`, 700, bodySize, displayFont, primaryText, 18);
        } else if (category === 'ADMIN') {
          pushBodySpec(
            'in recognition of institutional partnership and excellence in hosting',
            500,
            bodySize,
            secondaryText,
            0
          );
          addSpec('HACKATHON EVENT HOST', 700, bodySize + 4, displayFont, accentText, 18);
          addSpec(presentedOn, 700, bodySize, displayFont, primaryText, 18);
        } else {
          const defaultStatement =
            awardLevel && awardLevel !== 'PARTICIPATION'
              ? 'in recognition of outstanding innovation, creativity, and excellence at'
              : 'in recognition of active participation and innovation at';
          pushBodySpec(defaultStatement, 500, bodySize, secondaryText, 0);
          addSpec(presentedOn, 800, bodySize + 6, displayFont, primaryText, 22 + (bodyBlock.gapBelow || 0));
        }

        const extraAfterBody = bodyMentionsEvent ? (bodyBlock.gapBelow || 0) : 0;
        if (isSectionOn('team') && cleanTeam && category === 'PARTICIPANT' && template?.showTeamLine !== false) {
          addSpec(`Team: ${cleanTeam}`, 600, Math.max(38, bodySize - 6), bodyFont, accentText, 20 + extraAfterBody);
        }
        if (isSectionOn('topic') && cleanTopic && category === 'PARTICIPANT') {
          addSpec(`Project: "${cleanTopic}"`, 500, Math.max(36, bodySize - 8), bodyFont, secondaryText, 14 + extraAfterBody);
        }
        return specs;
      };

      const drawFittedMiddleBlock = (opts: {
        startY: number;
        maxW: number;
        maxBottomY: number;
        minIssueDateY: number;
        showIssueDate: boolean;
      }) => {
        const bodyBlk = getBlockStyle('body');
        const customBodyPx = bodyBlk.fontSize;
        const candidateSizes = customBodyPx
          ? [
              customBodyPx,
              Math.max(30, customBodyPx - 5),
              Math.max(28, customBodyPx - 10),
              Math.max(26, customBodyPx - 14),
            ]
          : isPortrait
          ? [50, 46, 42, 38, 34, 30]
          : [54, 48, 44, 40, 36, 32];
        let chosenSize = candidateSizes[candidateSizes.length - 1];
        let chosenSpecs: MiddleLineSpec[] = [];

        const shiftedStartY = opts.startY + (bodyBlk.yOffset || 0);
        for (const sz of candidateSizes) {
          const specs = buildMiddleSpecs(sz);
          let h = 0;
          specs.forEach((spec, idx) => {
            if (idx > 0) h += spec.gapBefore;
            const lines = wrapTextLines(ctx, spec.text, opts.maxW, spec.font);
            for (const line of lines) {
              h += line === '' ? Math.round(spec.lineHeight * 0.55) : spec.lineHeight;
            }
          });
          if (opts.showIssueDate) {
            h += 84 + Math.max(0, bodyBlk.gapBelow || 0);
          }
          if (shiftedStartY + h <= opts.maxBottomY || sz === candidateSizes[candidateSizes.length - 1]) {
            chosenSize = sz;
            chosenSpecs = specs;
            break;
          }
        }

        let flowY = shiftedStartY;
        chosenSpecs.forEach((spec, idx) => {
          if (idx > 0) flowY += spec.gapBefore;
          flowY = drawWrappedText(
            ctx,
            spec.text,
            centerX,
            flowY,
            opts.maxW,
            spec.lineHeight,
            spec.font,
            spec.color
          );
        });

        if (opts.showIssueDate) {
          const dateY = Math.max(
            flowY + (chosenSpecs.length > 0 ? 40 : 12) + (bodyBlk.gapBelow || 0),
            opts.minIssueDateY
          );
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = mutedText;
          ctx.font = `600 ${Math.max(30, chosenSize - 12)}px ${bodyFont}`;
          ctx.fillText(`Issued on ${issueDate}`, centerX, dateY);
          flowY = dateY + 44;
        }
        return flowY;
      };

      const drawFooterAttribution = (badgeY: number, brandWidthPadding: number) => {
        if (!template) return;
        const badgeLogo = aveeranexBottomImg;
        const badgeH = 38;
        const badgeW = badgeLogo ? Math.min(126, (badgeLogo.width / badgeLogo.height) * badgeH) : 38;
        const brandText = 'Powered by AVEERANEX (OPC) PRIVATE LIMITED';
        ctx.font = `700 23px ${bodyFont}`;
        const textW = ctx.measureText(brandText).width;
        const brandTotalW = badgeW + 14 + textW + brandWidthPadding;
        const brandX = centerX - brandTotalW / 2;

        if (badgeLogo) {
          const trimmed = createTrimmedLogo(badgeLogo);
          ctx.drawImage(trimmed, brandX, badgeY - badgeH / 2, badgeW, badgeH);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = mutedText;
        ctx.fillText(brandText, brandX + badgeW + 14, badgeY);
      };

      const validBottomPairs = bottomLogoDefs
        .map((def, idx) => ({ def, img: loadedBottomLogoImgs[idx] || null }))
        .filter((pair): pair is { def: CertificateLogoItem; img: HTMLImageElement } => Boolean(pair.img));
      const hasBottomStrip = isSectionOn('bottomLogos') && Boolean(template?.bottomLogoStrip?.enabled);
      const hasBottomBand =
        isSectionOn('bottomLogos') &&
        Boolean(validBottomPairs.length > 0 || template?.showBottomLogoDivider || hasBottomStrip);

      const drawBottomPartnerBand = (lineY: number, rowWidth: number, maxLogoH: number): number => {
        if (!hasBottomBand) return lineY;

        const bStrip = template?.bottomLogoStrip;
        const useStrip = Boolean(bStrip?.enabled);
        const resolvedPartnerLabel =
          template?.bottomLogosLabel !== undefined
            ? template.bottomLogosLabel.trim()
            : validBottomPairs.length > 0 || useStrip
            ? 'COLLABORATORS & PARTNERS'
            : '';

        if (useStrip && bStrip) {
          const rect = resolveStripRect(bStrip, {
            defaultY: lineY,
            defaultH: isPortrait ? 205 : 210,
            bandWidth: rowWidth + 160,
            defaultFill: '#09090B',
            defaultBorder: accentText || '#09090B',
          });
          drawBorderedStrip(rect);

          const isDarkStrip = isDarkHexColor(rect.fillColor);
          const stripLabelColor =
            bStrip.labelColor || (isDarkStrip ? '#F8FAFC' : '#0F172A');
          const innerTop = rect.y + rect.borderWidth + 14;
          const innerBottom = rect.y + rect.h - rect.borderWidth - 14;

          let logoZoneTop = innerTop;
          if (resolvedPartnerLabel) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = stripLabelColor;
            ctx.font = `700 22px ${bodyFont}`;
            ctx.fillText(resolvedPartnerLabel, centerX, innerTop + 14);
            logoZoneTop = innerTop + 36;
          }

          const logoZoneH = Math.max(54, innerBottom - logoZoneTop);
          if (validBottomPairs.length > 0) {
            const safeRowW = Math.min(rowWidth, rect.w - rect.borderWidth * 2 - 96);
            const count = validBottomPairs.length;
            const gap = bStrip.logoGap ?? (count > 4 ? 32 : 52);
            const maxSlotW = Math.min(340, (safeRowW - Math.max(0, count - 1) * gap) / count);
            const totalW = count * maxSlotW + Math.max(0, count - 1) * gap;
            const startX = centerX - totalW / 2;

            validBottomPairs.forEach(({ def, img }, idx) => {
              const trimmed = createTrimmedLogo(img, Boolean(bStrip.brightenDarkLogos));
              const scaleFactor = def.scale || 1.0;
              const availW = maxSlotW * scaleFactor;
              const availH = Math.min(logoZoneH, Math.max(logoZoneH, maxLogoH) * scaleFactor);
              const fit = Math.min(
                availW / trimmed.width,
                availH / trimmed.height,
                logoZoneH / trimmed.height
              );
              const drawW = trimmed.width * fit;
              const drawH = trimmed.height * fit;
              const slotCenterX = startX + idx * (maxSlotW + gap) + maxSlotW / 2 + (def.xOffset || 0);
              const drawX = slotCenterX - drawW / 2;
              const rawDrawY = logoZoneTop + (logoZoneH - drawH) / 2 + (def.yOffset || 0);
              const drawY = Math.max(
                logoZoneTop + 2,
                Math.min(innerBottom - drawH, rawDrawY)
              );
              ctx.drawImage(trimmed, drawX, drawY, drawW, drawH);
            });
          }

          return rect.y + rect.h;
        }

        // Clean horizontal divider line directly beneath the signature row
        ctx.save();
        ctx.strokeStyle = mutedText;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(centerX - rowWidth / 2, lineY);
        ctx.lineTo(centerX + rowWidth / 2, lineY);
        ctx.stroke();
        ctx.restore();

        let rowY = lineY + 24;
        if (resolvedPartnerLabel) {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = mutedText;
          ctx.font = `700 22px ${bodyFont}`;
          ctx.fillText(resolvedPartnerLabel, centerX, lineY + 28);
          rowY = lineY + 54;
        }

        if (validBottomPairs.length === 0) {
          return resolvedPartnerLabel ? rowY + 12 : lineY + 16;
        }

        const count = validBottomPairs.length;
        const gap = bStrip?.logoGap ?? (count > 4 ? 34 : 52);
        const maxSlotW = Math.min(340, (rowWidth - Math.max(0, count - 1) * gap) / count);
        const totalW = count * maxSlotW + Math.max(0, count - 1) * gap;
        const startX = centerX - totalW / 2;

        validBottomPairs.forEach(({ def, img }, idx) => {
          const trimmed = createTrimmedLogo(img);
          const scaleFactor = def.scale || 1.0;
          const availW = maxSlotW * scaleFactor;
          const availH = maxLogoH * scaleFactor;
          const fit = Math.min(availW / trimmed.width, availH / trimmed.height);
          const drawW = trimmed.width * fit;
          const drawH = trimmed.height * fit;
          const slotCenterX = startX + idx * (maxSlotW + gap) + maxSlotW / 2 + (def.xOffset || 0);
          const drawX = slotCenterX - drawW / 2;
          const drawY = rowY + (maxLogoH - drawH) / 2 + (def.yOffset || 0);
          ctx.drawImage(trimmed, drawX, drawY, drawW, drawH);
        });

        return rowY + maxLogoH;
      };

      // 2. DRAW CONTENT BASED ON ORIENTATION
      if (isPortrait) {
        // ==================== VERTICAL PORTRAIT LAYOUT (2400 x 3000) ====================
        const textOffsetY = template?.textOffsetY || 0;

        let portraitTopStripBottomY: number | null = null;
        if (isSectionOn('headerLogos')) {
          portraitTopStripBottomY = drawAllHeaderLogos(200, 160, 980, 750, 650);
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const titleBlk = getBlockStyle('title');
        let divY = (portraitTopStripBottomY ? portraitTopStripBottomY + 35 : 390) + textOffsetY;
        if (isSectionOn('title')) {
          const headerTitleRaw =
            resolvedCustomTitle ||
            (isWinnerOrRunner
              ? 'CERTIFICATE OF APPRECIATION'
              : isMentorJury
              ? 'CERTIFICATE OF DISTINCTION'
              : category === 'TECHNICAL_COORDINATOR'
              ? 'CERTIFICATE OF TECHNICAL EXCELLENCE'
              : category === 'EVENT_COORDINATOR'
              ? 'CERTIFICATE OF LEADERSHIP'
              : 'CERTIFICATE OF PARTICIPATION');
          const headerTitle = applyBlockTransform(headerTitleRaw, 'title');

          const titleMaxSz = titleBlk.fontSize || 96;
          const headerFontSize = fitMultiLineFontSize(
            headerTitle,
            1960,
            titleMaxSz,
            Math.min(54, titleMaxSz),
            (sz) => makeBlockFont('title', 'display', sz, 700)
          );
          const titleMult = titleBlk.lineHeightMult && titleBlk.lineHeightMult > 0 ? titleBlk.lineHeightMult : 1.18;
          const portraitTitleY =
            Math.max(445, portraitTopStripBottomY ? portraitTopStripBottomY + 82 : 445) +
            textOffsetY +
            (titleBlk.yOffset || 0);
          const afterHeaderY = drawWrappedText(
            ctx,
            headerTitle,
            centerX,
            portraitTitleY,
            1960,
            Math.round(headerFontSize * titleMult),
            makeBlockFont('title', 'display', headerFontSize, 700),
            primaryText
          ) + (titleBlk.gapBelow || 0);

          divY = afterHeaderY + 12;
          ctx.strokeStyle = primaryText;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(centerX - 540, divY);
          ctx.lineTo(centerX + 540, divY);
          ctx.stroke();
        }

        const presBlk = getBlockStyle('presentedTo');
        const presentedLabelY =
          Math.max(divY + 62, (isSectionOn('title') ? 600 : 480) + textOffsetY) +
          (presBlk.yOffset || 0);
        const presStr = isSectionOn('presentedTo')
          ? applyBlockTransform(resolvedPresentedTo, 'presentedTo')
          : '';
        if (presStr) {
          const presSz = presBlk.fontSize || 44;
          ctx.fillStyle = secondaryText;
          ctx.font = makeBlockFont('presentedTo', 'body', presSz, 600);
          ctx.fillText(presStr, centerX, presentedLabelY);
        }

        const nameBlk = getBlockStyle('name');
        const showName = isSectionOn('name');
        const nameY =
          Math.max(
            presStr ? presentedLabelY + 128 + (presBlk.gapBelow || 0) : divY + 95,
            (isSectionOn('title') ? 745 : 620) + textOffsetY
          ) + (nameBlk.yOffset || 0);
        if (showName) {
          const nameDisplay = applyBlockTransform(cleanPlaceholderText(participantName) || 'Recipient Name', 'name');
          const nameMaxSz = nameBlk.fontSize || 142;
          const nameSize = fitFontSize(
            ctx,
            nameDisplay,
            1960,
            nameMaxSz,
            Math.min(72, nameMaxSz),
            (sz) => makeBlockFont('name', 'display', sz, 800)
          );
          ctx.fillStyle = accentText;
          ctx.font = makeBlockFont('name', 'display', nameSize, 800);
          ctx.fillText(nameDisplay, centerX, nameY);
        }

        const ribbonBlk = getBlockStyle('ribbon');
        let ribbonText = isSectionOn('ribbon') ? resolvedCustomRibbon : '';
        if (isSectionOn('ribbon') && !ribbonText) {
          if (isMentorJury) ribbonText = 'HONOURABLE MENTOR & JURY PANEL';
          else if (category === 'TECHNICAL_COORDINATOR') ribbonText = 'TECHNICAL COORDINATOR';
          else if (category === 'EVENT_COORDINATOR') ribbonText = 'EVENT COORDINATOR';
          else if (category === 'ADMIN') ribbonText = 'EVENT HOST ADMINISTRATOR';
          else if (awardLevel === 'WINNER_1ST') ribbonText = '1ST PRIZE WINNER • GRAND CHAMPION';
          else if (awardLevel === 'WINNER_2ND') ribbonText = '2ND PRIZE WINNER • 1ST RUNNER-UP';
          else if (awardLevel === 'WINNER_3RD') ribbonText = '3RD PRIZE WINNER • 2ND RUNNER-UP';
          else if (awardLevel === 'RUNNER_4TH') ribbonText = '4TH LEVEL RUNNER-UP';
          else if (awardLevel === 'RUNNER_5TH') ribbonText = '5TH LEVEL RUNNER-UP';
          else if (!isHostConsole) ribbonText = 'OFFICIAL PARTICIPANT';
        }
        ribbonText = ribbonText ? applyBlockTransform(ribbonText, 'ribbon') : '';

        let afterRibbonY =
          (showName ? nameY + 88 : presStr ? presentedLabelY + 74 : divY + 54) +
          (nameBlk.gapBelow || 0);
        if (ribbonText) {
          const ribMaxSz = ribbonBlk.fontSize || 50;
          const ribbonSize = fitMultiLineFontSize(
            ribbonText,
            1920,
            ribMaxSz,
            Math.min(34, ribMaxSz),
            (sz) => makeBlockFont('ribbon', 'display', sz, 700)
          );
          const ribMult = ribbonBlk.lineHeightMult && ribbonBlk.lineHeightMult > 0 ? ribbonBlk.lineHeightMult : 1.25;
          afterRibbonY = drawWrappedText(
            ctx,
            ribbonText,
            centerX,
            afterRibbonY + 12 + (ribbonBlk.yOffset || 0),
            1920,
            Math.round(ribbonSize * ribMult),
            makeBlockFont('ribbon', 'display', ribbonSize, 700),
            primaryText
          ) + (ribbonBlk.gapBelow || 0);
        }

        const orgBlk = getBlockStyle('organization');
        const recipientOrgLine = isSectionOn('organization')
          ? applyBlockTransform(
              isMentorJury ? [cleanDesignation, orgDisplay].filter(Boolean).join(' • ') : orgDisplay,
              'organization'
            )
          : '';
        let afterIdentityY = afterRibbonY;
        if (recipientOrgLine) {
          const orgMaxSz = orgBlk.fontSize || 54;
          const orgSize = fitMultiLineFontSize(
            recipientOrgLine,
            1940,
            orgMaxSz,
            Math.min(34, orgMaxSz),
            (sz) => makeBlockFont('organization', 'display', sz, 700)
          );
          const orgMult = orgBlk.lineHeightMult && orgBlk.lineHeightMult > 0 ? orgBlk.lineHeightMult : 1.28;
          afterIdentityY = drawWrappedText(
            ctx,
            recipientOrgLine,
            centerX,
            (ribbonText ? afterRibbonY + 28 : showName ? nameY + 96 + (nameBlk.gapBelow || 0) : afterRibbonY + 18) + (orgBlk.yOffset || 0),
            1940,
            Math.round(orgSize * orgMult),
            makeBlockFont('organization', 'display', orgSize, 700),
            primaryText
          ) + (orgBlk.gapBelow || 0);
        }

        const hasIdentityBlock = Boolean(showName || ribbonText || recipientOrgLine);
        const nameRuleY = recipientOrgLine
          ? afterIdentityY + 34
          : ribbonText
          ? afterRibbonY + 28
          : showName
          ? nameY + 100 + (nameBlk.gapBelow || 0)
          : afterIdentityY;
        if (hasIdentityBlock) {
          ctx.strokeStyle = primaryText;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(centerX - 680, nameRuleY);
          ctx.lineTo(centerX + 680, nameRuleY);
          ctx.stroke();
        }

        const sigShift = template?.signatureYOffset || 0;
        const botShift = template?.bottomLogosYOffset || 0;
        const pStripHeightEst = hasBottomStrip
          ? Math.max(115, Math.min(500, template?.bottomLogoStrip?.height || 205))
          : 0;
        const pFooterActive = Boolean(resolvedCustomFooter && isSectionOn('footer'));
        const maxPBottomBandTopY = hasBottomStrip
          ? Math.max(1960, 2540 - (pFooterActive ? 54 : 16) - pStripHeightEst)
          : 2450;

        const flowEndY = drawFittedMiddleBlock({
          startY: hasIdentityBlock ? nameRuleY + 95 : nameRuleY + 55,
          maxW: 1920,
          maxBottomY:
            (hasBottomStrip
              ? Math.min(1965, maxPBottomBandTopY - 375)
              : hasBottomBand
              ? validBottomPairs.length > 0
                ? 1965
                : 2025
              : 2085) + sigShift,
          minIssueDateY: hasBottomBand ? 1845 : 1920,
          showIssueDate: isSectionOn('issueDate'),
        });

        const portraitHasSigOrStamp =
          (isSectionOn('signatures') && sigList.length > 0) || shouldDrawStamp;
        const portraitSigBase = portraitHasSigOrStamp
          ? Math.max(
              flowEndY + 40,
              hasBottomStrip ? Math.min(2005, maxPBottomBandTopY - 344) : hasBottomBand ? 2005 : 2120
            ) + sigShift
          : flowEndY + 16 + sigShift;
        const portraitSigMax = hasBottomBand
          ? hasBottomStrip
            ? Math.min(2120, maxPBottomBandTopY - 344)
            : validBottomPairs.length > 0
            ? 2095
            : 2175
          : 2235;
        const portraitSigY = portraitHasSigOrStamp
          ? Math.min(Math.max(portraitSigBase, flowEndY + 34), Math.max(flowEndY + 34, portraitSigMax))
          : Math.min(portraitSigBase, 2235);
        if (portraitHasSigOrStamp) {
          drawSignatures(portraitSigY);
        }

        let afterPartnerBandY = portraitHasSigOrStamp ? portraitSigY + 310 : flowEndY + 24;
        if (hasBottomBand) {
          const pPartnerBaseY = portraitHasSigOrStamp
            ? portraitSigY + 348
            : Math.max(flowEndY + 56, 2040);
          const pPartnerMinY = portraitHasSigOrStamp ? portraitSigY + 332 : flowEndY + 40;
          const pPartnerLineY = Math.max(pPartnerBaseY + botShift, pPartnerMinY);
          afterPartnerBandY = drawBottomPartnerBand(pPartnerLineY, 1760, 128);
        }

        const footerBlk = getBlockStyle('footer');
        const footerStr = isSectionOn('footer')
          ? applyBlockTransform(resolvedCustomFooter, 'footer')
          : '';
        if (footerStr) {
          const footerSz = footerBlk.fontSize || 32;
          const footerMult = footerBlk.lineHeightMult && footerBlk.lineHeightMult > 0 ? footerBlk.lineHeightMult : 1.38;
          drawWrappedText(
            ctx,
            footerStr,
            centerX,
            Math.min(
              (hasBottomBand
                ? afterPartnerBandY + 34
                : portraitHasSigOrStamp
                ? portraitSigY + 355
                : flowEndY + 50) + (footerBlk.yOffset || 0),
              2550
            ),
            1900,
            Math.round(footerSz * footerMult),
            makeBlockFont('footer', 'body', footerSz, 600),
            mutedText
          );
        }

        // QR Code neatly at bottom right below signatures row
        if (isSectionOn('qrCode') && qrImg) {
          const qrX = certWidth - 385;
          const qrY = 2580;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(qrX - 10, qrY - 10, 200, 200);
          ctx.drawImage(qrImg, qrX, qrY, 180, 180);
          ctx.textAlign = 'center';
          ctx.fillStyle = mutedText;
          ctx.font = `700 22px ${bodyFont}`;
          ctx.fillText('SCAN TO VERIFY', qrX + 90, qrY + 218);
        }

        if (isSectionOn('verificationMeta')) {
          ctx.textAlign = 'left';
          ctx.fillStyle = mutedText;
          ctx.font = `600 30px monospace`;
          ctx.fillText(`Certificate ID: ${certificateId}`, 185, 2660);
          ctx.font = `600 28px ${bodyFont}`;
          ctx.fillText(`Verify: aveeranex-hackathon.vercel.app/verify/${certificateId}`, 185, 2714);
        }

        drawFooterAttribution(2860, 0);
      } else {
        // ==================== HORIZONTAL LANDSCAPE LAYOUT (3508 x 2479) ====================
        const textOffsetY = template?.textOffsetY || 0;
        const showAnyCustomHeaderLogo = isSectionOn('headerLogos') && hasAnyCustomHeaderLogo;

        let landscapeTopStripBottomY: number | null = null;
        if (
          isSectionOn('headerLogos') &&
          (!hasPreprintedBackdrop || hasAnyCustomHeaderLogo || template?.topLogoStrip?.enabled)
        ) {
          if (hasPreprintedBackdrop && hasAnyCustomHeaderLogo) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(centerX - 550, 120, 1100, 230);
          }

          landscapeTopStripBottomY = drawAllHeaderLogos(240, 135, 1060, 800, 720);
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const titleBlk = getBlockStyle('title');
        const presBlk = getBlockStyle('presentedTo');
        const ribbonBlk = getBlockStyle('ribbon');
        const nameBlk = getBlockStyle('name');
        const orgBlk = getBlockStyle('organization');
        const footerBlk = getBlockStyle('footer');
        const sigShift = template?.signatureYOffset || 0;
        const botShift = template?.bottomLogosYOffset || 0;

        const minLandscapeHeaderY = landscapeTopStripBottomY
          ? landscapeTopStripBottomY + 82
          : showAnyCustomHeaderLogo
          ? 465
          : 445;
        let cursorY =
          (hasPreprintedBackdrop ? 680 : Math.max(445, minLandscapeHeaderY)) + textOffsetY;

        if (!hasPreprintedBackdrop) {
          if (isSectionOn('title')) {
            const customHeadRaw =
              resolvedCustomTitle ||
              (isWinnerOrRunner
                ? 'CERTIFICATE OF APPRECIATION'
                : category === 'TECHNICAL_COORDINATOR'
                ? 'CERTIFICATE OF TECHNICAL COORDINATION'
                : category === 'EVENT_COORDINATOR'
                ? 'CERTIFICATE OF EVENT COORDINATION'
                : category === 'ADMIN'
                ? 'CERTIFICATE OF HOSTING LEADERSHIP'
                : 'CERTIFICATE OF PARTICIPATION');
            const customHead = applyBlockTransform(customHeadRaw, 'title');

            const headMaxSz = titleBlk.fontSize || 102;
            const headSize = fitMultiLineFontSize(
              customHead,
              2700,
              headMaxSz,
              Math.min(54, headMaxSz),
              (sz) => makeBlockFont('title', 'display', sz, 800)
            );
            const headMult = titleBlk.lineHeightMult && titleBlk.lineHeightMult > 0 ? titleBlk.lineHeightMult : 1.18;
            cursorY = drawWrappedText(
              ctx,
              customHead,
              centerX,
              cursorY + (titleBlk.yOffset || 0),
              2700,
              Math.round(headSize * headMult),
              makeBlockFont('title', 'display', headSize, 800),
              primaryText
            ) + (titleBlk.gapBelow || 0);
          } else {
            cursorY = (landscapeTopStripBottomY ? landscapeTopStripBottomY + 42 : showAnyCustomHeaderLogo ? 425 : 405) + textOffsetY;
          }

          const presentedY =
            Math.max(
              cursorY + 12,
              (isSectionOn('title') ? 560 : 455) + textOffsetY
            ) + (presBlk.yOffset || 0);
          const presText = isSectionOn('presentedTo')
            ? applyBlockTransform(resolvedPresentedTo, 'presentedTo')
            : '';
          if (presText) {
            const presSz = presBlk.fontSize || 44;
            ctx.textAlign = 'center';
            ctx.fillStyle = secondaryText;
            ctx.font = makeBlockFont('presentedTo', 'body', presSz, 600);
            ctx.fillText(presText, centerX, presentedY);
            cursorY = presentedY + 58 + (presBlk.gapBelow || 0);
          } else {
            cursorY = presentedY + (isSectionOn('title') ? 16 : 0);
          }
        }

        // Recipient Name comes directly after Intro Line
        const showName = isSectionOn('name');
        const nameY =
          (hasPreprintedBackdrop
            ? 840 + textOffsetY
            : Math.max(cursorY + 32, (isSectionOn('title') ? 665 : 540) + textOffsetY)) +
          (nameBlk.yOffset || 0);
        if (showName) {
          const nameDisplay = applyBlockTransform(cleanPlaceholderText(participantName) || 'Recipient Name', 'name');
          const nameMaxSz = nameBlk.fontSize || 144;
          const nameSize = fitFontSize(
            ctx,
            nameDisplay,
            2640,
            nameMaxSz,
            Math.min(72, nameMaxSz),
            (sz) => makeBlockFont('name', 'display', sz, 800)
          );
          ctx.fillStyle = accentText;
          ctx.font = makeBlockFont('name', 'display', nameSize, 800);
          ctx.fillText(nameDisplay, centerX, nameY);
        }

        let afterNameY = showName
          ? nameY + 86 + (nameBlk.gapBelow || 0)
          : cursorY + 18 + (nameBlk.gapBelow || 0);

        // Ribbon Pill comes AFTER Recipient Name
        let ribbonText = isSectionOn('ribbon') ? resolvedCustomRibbon : '';
        if (isSectionOn('ribbon') && !ribbonText) {
          if (category === 'TECHNICAL_COORDINATOR') {
            ribbonText = 'HONOUR OF EXCELLENCE • TECHNICAL COORDINATOR';
          } else if (category === 'EVENT_COORDINATOR') {
            ribbonText = 'HONOUR OF LEADERSHIP • EVENT COORDINATOR';
          } else if (category === 'ADMIN') {
            ribbonText = 'HACKATHON HOSTING LEADERSHIP • EVENT ADMIN';
          } else if (category === 'PARTICIPANT') {
            if (awardLevel === 'WINNER_1ST') ribbonText = '1ST PRIZE WINNER • GRAND CHAMPION';
            else if (awardLevel === 'WINNER_2ND') ribbonText = '2ND PRIZE WINNER • 1ST RUNNER-UP';
            else if (awardLevel === 'WINNER_3RD') ribbonText = '3RD PRIZE WINNER • 2ND RUNNER-UP';
            else if (awardLevel === 'RUNNER_4TH') ribbonText = '4TH LEVEL RUNNER-UP • FINALIST';
            else if (awardLevel === 'RUNNER_5TH') ribbonText = '5TH LEVEL RUNNER-UP • COMMENDATION';
          }
        }
        ribbonText = ribbonText ? applyBlockTransform(ribbonText, 'ribbon') : '';

        let afterRibbonY = afterNameY;
        if (ribbonText) {
          const maxBannerTextW = 2480;
          const ribMaxSz = ribbonBlk.fontSize || 48;
          let ribbonSize = fitMultiLineFontSize(
            ribbonText,
            maxBannerTextW,
            ribMaxSz,
            Math.min(34, ribMaxSz),
            (sz) => makeBlockFont('ribbon', 'display', sz, 700)
          );
          let ribbonLines = wrapTextLines(
            ctx,
            ribbonText,
            maxBannerTextW,
            makeBlockFont('ribbon', 'display', ribbonSize, 700)
          );
          if (ribbonLines.length > 2 && ribbonSize > 36 && !ribbonBlk.fontSize) {
            ribbonSize = 38;
            ribbonLines = wrapTextLines(
              ctx,
              ribbonText,
              maxBannerTextW,
              makeBlockFont('ribbon', 'display', ribbonSize, 700)
            );
          }
          ctx.font = makeBlockFont('ribbon', 'display', ribbonSize, 700);
          const maxLineW = Math.max(
            ...ribbonLines.map((l) => (l ? ctx.measureText(l).width : 0)),
            600
          );
          const ribMult = ribbonBlk.lineHeightMult && ribbonBlk.lineHeightMult > 0 ? ribbonBlk.lineHeightMult : 1.28;
          const ribbonLineH = Math.round(ribbonSize * ribMult);
          const bannerWidth = Math.min(2660, Math.max(1220, Math.ceil(maxLineW + 150)));
          const bannerHeight = Math.max(88, ribbonLines.length * ribbonLineH + 30);
          const bannerX = centerX - bannerWidth / 2;
          const bannerY = Math.max(afterNameY + 12, showName ? nameY + 92 : afterNameY + 12) + (ribbonBlk.yOffset || 0);

          ctx.fillStyle = isMetallicBg ? 'rgba(0,0,0,0.08)' : themeColor + '18';
          ctx.fillRect(bannerX, bannerY, bannerWidth, bannerHeight);
          ctx.strokeStyle = accentText;
          ctx.lineWidth = 3;
          ctx.strokeRect(bannerX, bannerY, bannerWidth, bannerHeight);

          const textStartY = bannerY + bannerHeight / 2 - ((ribbonLines.length - 1) * ribbonLineH) / 2;
          ctx.fillStyle = accentText;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ribbonLines.forEach((line, idx) => {
            if (line) {
              ctx.fillText(line, centerX, textStartY + idx * ribbonLineH);
            }
          });
          afterRibbonY = bannerY + bannerHeight + 48 + (ribbonBlk.gapBelow || 0);
        }

        // Organization / University Name below Ribbon (or directly below Name when no Ribbon)
        const recipientOrgLine = isSectionOn('organization')
          ? applyBlockTransform(
              isMentorJury ? [cleanDesignation, orgDisplay].filter(Boolean).join(' • ') : orgDisplay,
              'organization'
            )
          : '';
        let afterIdentityY = afterRibbonY;
        if (recipientOrgLine) {
          const orgMaxSz = orgBlk.fontSize || 56;
          const orgSize = fitMultiLineFontSize(
            recipientOrgLine,
            2540,
            orgMaxSz,
            Math.min(34, orgMaxSz),
            (sz) => makeBlockFont('organization', 'display', sz, 700)
          );
          const orgMult = orgBlk.lineHeightMult && orgBlk.lineHeightMult > 0 ? orgBlk.lineHeightMult : 1.28;
          afterIdentityY = drawWrappedText(
            ctx,
            recipientOrgLine,
            centerX,
            (ribbonText ? afterRibbonY + 6 : showName ? nameY + 96 + (nameBlk.gapBelow || 0) : afterRibbonY + 10) + (orgBlk.yOffset || 0),
            2540,
            Math.round(orgSize * orgMult),
            makeBlockFont('organization', 'display', orgSize, 700),
            primaryText
          ) + (orgBlk.gapBelow || 0);
        }

        const bodyStartY = recipientOrgLine
          ? afterIdentityY + 46
          : ribbonText
          ? afterRibbonY + 20
          : showName
          ? nameY + 115 + (nameBlk.gapBelow || 0)
          : afterNameY + 24;
        const bStripHeightEst = hasBottomStrip
          ? Math.max(115, Math.min(500, template?.bottomLogoStrip?.height || 210))
          : 0;
        const hasFooterEnabled = Boolean(resolvedCustomFooter && isSectionOn('footer'));
        const maxBottomBandTopY = hasBottomStrip
          ? Math.max(1450, 2110 - (hasFooterEnabled ? 54 : 16) - bStripHeightEst)
          : 1920;

        const maxBodyBottomY =
          (hasPreprintedBackdrop
            ? 1680
            : hasBottomStrip
            ? Math.min(1485, maxBottomBandTopY - 375)
            : hasBottomBand
            ? validBottomPairs.length > 0
              ? 1485
              : 1550
            : 1620) + sigShift;

        const bodyEndY = drawFittedMiddleBlock({
          startY: bodyStartY,
          maxW: 2540,
          maxBottomY: maxBodyBottomY,
          minIssueDateY: 0,
          showIssueDate: isSectionOn('issueDate'),
        });

        // Draw background-removed signature(s) + Round Stamp + Collaborator Logos + Footer Note + Verify QR
        if (!hasPreprintedBackdrop) {
          const sigBlockActive =
            (isSectionOn('signatures') && sigList.length > 0) || shouldDrawStamp;
          const sigFloorY = hasBottomBand
            ? hasBottomStrip
              ? Math.min(1500, maxBottomBandTopY - 344)
              : 1500
            : 1615;
          const rawSigY = sigBlockActive
            ? Math.max(bodyEndY + 40, sigFloorY) + sigShift
            : bodyEndY + 12 + sigShift;
          const minSafeSigY = bodyEndY + 32;
          const maxSafeSigY = hasBottomBand
            ? hasBottomStrip
              ? Math.min(1590, maxBottomBandTopY - 344)
              : validBottomPairs.length > 0
              ? 1560
              : 1690
            : 1785;
          const sigBaseY = sigBlockActive
            ? Math.min(Math.max(rawSigY, minSafeSigY), Math.max(minSafeSigY, maxSafeSigY))
            : Math.min(rawSigY, 1785);
          if (sigBlockActive) {
            drawSignatures(sigBaseY);
          }

          let afterPartnerBandY = sigBlockActive ? sigBaseY + 310 : bodyEndY + 20;
          if (hasBottomBand) {
            const partnerBaseY = sigBlockActive
              ? sigBaseY + 344
              : Math.max(bodyEndY + 54, hasBottomStrip ? Math.min(1580, maxBottomBandTopY) : 1580);
            const partnerMinY = sigBlockActive ? sigBaseY + 328 : bodyEndY + 40;
            const partnerLineY = Math.max(partnerBaseY + botShift, partnerMinY);
            const partnerMaxH = hasFooterEnabled ? 122 : 140;
            afterPartnerBandY = drawBottomPartnerBand(partnerLineY, 2140, partnerMaxH);
          }

          const footerStr = isSectionOn('footer')
            ? applyBlockTransform(resolvedCustomFooter, 'footer')
            : '';
          if (footerStr) {
            const footerSz = footerBlk.fontSize || 32;
            const footerMult = footerBlk.lineHeightMult && footerBlk.lineHeightMult > 0 ? footerBlk.lineHeightMult : 1.38;
            const footerY = Math.min(
              (hasBottomBand
                ? afterPartnerBandY + 26
                : sigBlockActive
                ? sigBaseY + 340
                : bodyEndY + 45) + (footerBlk.yOffset || 0),
              2112
            );
            drawWrappedText(
              ctx,
              footerStr,
              centerX,
              footerY,
              2140,
              Math.round(footerSz * footerMult),
              makeBlockFont('footer', 'body', footerSz, 600),
              mutedText
            );
          }

          if (isSectionOn('verificationMeta')) {
            ctx.textAlign = 'left';
            ctx.fillStyle = mutedText;
            ctx.font = `600 30px monospace`;
            ctx.fillText(`Certificate ID: ${certificateId}`, 200, 2140);
            ctx.font = `600 28px ${bodyFont}`;
            ctx.fillText(`Verification: aveeranex-hackathon.vercel.app/verify/${certificateId}`, 200, 2190);
          }

          drawFooterAttribution(2285, 0);

          if (isSectionOn('qrCode') && qrImg) {
            const stripSpansEdge =
              hasBottomStrip && template?.bottomLogoStrip?.span !== 'band';
            const rawQrY =
              stripSpansEdge && afterPartnerBandY > 1985
                ? Math.min(2135, afterPartnerBandY + 20)
                : 2000;
            const qrSize = rawQrY > 2050 ? 155 : 175;
            const qrX = certWidth - 200 - qrSize;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(qrX - 10, rawQrY - 10, qrSize + 20, qrSize + 20);
            ctx.drawImage(qrImg, qrX, rawQrY, qrSize, qrSize);
            ctx.textAlign = 'center';
            ctx.fillStyle = mutedText;
            ctx.font = `700 20px ${bodyFont}`;
            ctx.fillText('SCAN TO VERIFY', qrX + qrSize / 2, rawQrY + qrSize + 28);
          }
        } else {
          if (
            (isSectionOn('signatures') && template?.signatures && template.signatures.length > 0) ||
            shouldDrawStamp
          ) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(1050, 1740, 2000, 380);
            drawSignatures(1780);
          }

          if (isSectionOn('footer') && resolvedCustomFooter) {
            drawWrappedText(
              ctx,
              resolvedCustomFooter,
              centerX,
              2135,
              1900,
              44,
              `600 32px ${bodyFont}`,
              mutedText
            );
          }

          if (isSectionOn('verificationMeta')) {
            ctx.textAlign = 'left';
            ctx.fillStyle = mutedText;
            ctx.font = `600 28px monospace`;
            ctx.fillText(`Certificate ID: ${certificateId}`, 360, 2195);
            ctx.font = `600 26px ${bodyFont}`;
            ctx.fillText(`Verification: aveeranex-hackathon.vercel.app/verify/${certificateId}`, 360, 2238);
          }

          drawFooterAttribution(2340, 0);

          if (qrImg) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(3162, 1952, 176, 176);
            ctx.drawImage(qrImg, 3170, 1960, 160, 160);
            ctx.textAlign = 'center';
            ctx.fillStyle = mutedText;
            ctx.font = `700 18px ${bodyFont}`;
            ctx.fillText('SCAN TO VERIFY', 3250, 2148);
          }
        }
      }

      setIsReady(true);
    };

    renderCertificate();
  }, [
    participantName,
    teamName,
    certificateId,
    category,
    awardLevel,
    issueDate,
    eventDates,
    qrDataUrl,
    presentedOn,
    organization,
    designation,
    specialization,
    college,
    topicTitle,
    themeColor,
    orientation,
    bgStyle,
    fontStyle,
    template?.customTitle,
    template?.presentedToLabel,
    template?.showTeamLine,
    template?.hostSignatory,
    template?.accentColor,
    template?.customLogoUrl,
    template?.logoPosition,
    template?.customRibbonText,
    template?.customBodyText,
    template?.signatures,
    template?.titleColor,
    template?.bodyTextColor,
    template?.customBgColor,
    template?.logoXOffset,
    template?.logoYOffset,
    template?.logoScale,
    template?.secondaryLogoUrl,
    template?.secondaryLogoPosition,
    template?.secondaryLogoXOffset,
    template?.secondaryLogoYOffset,
    template?.secondaryLogoScale,
    extraLogosKey,
    bottomLogosKey,
    template?.customStampUrl,
    template?.stampPosition,
    template?.stampXOffset,
    template?.stampYOffset,
    template?.stampScale,
    textStylesKey,
    sectionsKey,
    stripsAndBordersKey,
    customUploadedKey,
    optionLabel,
    optionType,
    template?.signatureYOffset,
    template?.bottomLogosYOffset,
    template?.bottomLogosLabel,
    template?.showBottomLogoDivider,
    template?.customFooterText,
    template?.textOffsetY,
    template?.isCleanDraft,
    certWidth,
    certHeight,
    isPortrait,
    isMentorJury,
  ]);

  const handleDownloadPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDownloading(true);
    try {
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      const safeName = participantName.replace(/[^a-zA-Z0-9]/g, '_');
      link.download = `AVEERANEX_${category}_${safeName}_Certificate.png`;
      link.href = dataUrl;
      link.click();
      if (onDownloadSuccess) onDownloadSuccess();
    } catch (err) {
      console.error('Download PNG failed', err);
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
      const pdfW = isPortrait ? 210 : 297;
      const pdfH = Math.round((certHeight / certWidth) * pdfW);
      const pdf = new jsPDF({
        orientation: isPortrait ? 'portrait' : 'landscape',
        unit: 'mm',
        format: [pdfW, pdfH],
      });

      pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
      const safeName = participantName.replace(/[^a-zA-Z0-9]/g, '_');
      pdf.save(`AVEERANEX_${category}_${safeName}_Certificate.pdf`);
      if (onDownloadSuccess) onDownloadSuccess();
    } catch (err) {
      console.error('Download PDF failed', err);
    } finally {
      setPdfGenerating(false);
    }
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const windowContent = `<!DOCTYPE html>
      <html>
        <head>
          <title>Aveeranex Certificate - ${participantName}</title>
          <style>
            @page { size: ${isPortrait ? 'portrait' : 'landscape'}; margin: 0; }
            body { margin: 0; display: flex; align-items: center; justify-content: center; height: 100vh; background: #fff; }
            img { width: 100vw; height: auto; max-height: 100vh; object-fit: contain; }
          </style>
        </head>
        <body>
          <img src="${dataUrl}" onload="window.print(); window.close();" />
        </body>
      </html>`;
    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(windowContent);
      printWin.document.close();
    }
  };

  return (
    <div className="flex flex-col items-center w-full">
      <div className="w-full relative rounded-2xl overflow-hidden shadow-2xl border border-aveeranex-border/60 bg-aveeranex-card/40 backdrop-blur-md p-3 md:p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-aveeranex-border/40 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span className="text-xs md:text-sm font-semibold tracking-wide text-slate-200 uppercase">
              {isMentorJury
                ? '👑 Vertical Royal Gold Mentor / Jury Certificate'
                : category === 'TECHNICAL_COORDINATOR'
                ? '⚙️ Technical Coordinator Certificate'
                : category === 'EVENT_COORDINATOR'
                ? '📋 Event Coordinator Certificate'
                : category === 'ADMIN'
                ? '🛡️ Host Admin Credential'
                : awardLevel && awardLevel !== 'PARTICIPATION'
                ? `🏆 ${awardLevel.replace(/_/g, ' ')} Certificate`
                : 'Official Verified Participant Certificate'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono uppercase">
              {isPortrait ? 'Vertical (A4 Portrait)' : 'Horizontal (A4 Landscape)'}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-aveeranex-teal/20 text-aveeranex-cyan border border-aveeranex-cyan/30 font-mono">
              {certificateId}
            </span>
          </div>
        </div>

        <div
          style={{ aspectRatio: `${certWidth} / ${certHeight}` }}
          className={`relative mx-auto rounded-xl overflow-hidden shadow-inner bg-slate-900 border border-slate-700/50 ${
            isPortrait ? 'max-w-md w-full' : 'max-w-4xl w-full'
          }`}
        >
          <canvas
            ref={canvasRef}
            onClick={(e) => {
              if (!onCanvasClickPct || !canvasRef.current) return;
              const rect = canvasRef.current.getBoundingClientRect();
              if (!rect.width || !rect.height) return;
              const xPct = Math.max(
                0,
                Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10)
              );
              const yPct = Math.max(
                0,
                Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10)
              );
              onCanvasClickPct(xPct, yPct);
            }}
            className={`w-full h-full object-contain block ${
              onCanvasClickPct ? 'cursor-crosshair' : ''
            }`}
            title={
              onCanvasClickPct && activeOverlayFieldKey
                ? `Click anywhere to place ${activeOverlayFieldKey} on your uploaded template`
                : undefined
            }
            style={{ imageRendering: 'auto' }}
          />

          {!isReady && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-sm text-cyan-400">
              <div className="w-10 h-10 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mb-3"></div>
              <p className="text-sm font-medium">Rendering high-definition certificate...</p>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 w-full max-w-3xl">
        <button
          onClick={handleDownloadPDF}
          disabled={!isReady || pdfGenerating}
          className="flex-1 min-w-[200px] flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-aveeranex-teal via-cyan-600 to-aveeranex-cyan text-white font-semibold shadow-lg hover:shadow-cyan-500/25 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50"
        >
          <Download className="w-5 h-5" />
          <span>{pdfGenerating ? 'Preparing PDF...' : 'Download Official PDF'}</span>
        </button>

        <button
          onClick={handleDownloadPNG}
          disabled={!isReady || downloading}
          className="flex-1 min-w-[200px] flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 font-semibold border border-slate-600/70 hover:border-aveeranex-cyan/50 shadow-md transition-all active:scale-[0.98] disabled:opacity-50"
        >
          <Download className="w-5 h-5 text-aveeranex-cyan" />
          <span>{downloading ? 'Exporting...' : 'Download High-Res PNG'}</span>
        </button>

        <button
          onClick={handlePrint}
          disabled={!isReady}
          className="px-5 py-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-medium border border-slate-700 hover:border-slate-500 shadow-sm transition-all"
          title="Print Certificate"
        >
          <Printer className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
