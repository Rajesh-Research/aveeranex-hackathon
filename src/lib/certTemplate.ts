import type { CertificateTemplateConfig } from '@/components/CertificateCanvas';
import type {
  AwardLevel,
  CertificateOptionItem,
  CertificateTargetSlotKey,
  CustomUploadedTemplateSlot,
  SocialShareConfig,
  UserCategory,
} from '@/lib/types';
import { normalizeSocialShareConfig } from '@/lib/socialShareUtils';

export const CERT_ROLE_TARGET_SLOTS: Array<{
  key: CertificateTargetSlotKey;
  label: string;
  shortLabel: string;
  group: 'Master' | 'Winners' | 'Roles';
  description: string;
}> = [
  { key: '__MASTER__', label: 'Master / Default (All)', shortLabel: 'Master', group: 'Master', description: 'Default uploaded template used unless overridden by a specific position, role, or track' },
  { key: 'WINNER_ANY', label: 'All Winners / Certificate of Merit', shortLabel: 'All Winners', group: 'Winners', description: 'Automatically used for 1st, 2nd, 3rd, and Runner-Up assignments unless set per rank' },
  { key: 'WINNER_1ST', label: '1st Place Winner (Gold)', shortLabel: '1st Prize', group: 'Winners', description: 'Uploaded template specifically for 1st Place Grand Winners' },
  { key: 'WINNER_2ND', label: '2nd Place Winner (Silver)', shortLabel: '2nd Prize', group: 'Winners', description: 'Uploaded template specifically for 2nd Place Winners' },
  { key: 'WINNER_3RD', label: '3rd Place Winner (Bronze)', shortLabel: '3rd Prize', group: 'Winners', description: 'Uploaded template specifically for 3rd Place Winners' },
  { key: 'RUNNER_4TH', label: '4th Place Runner-Up', shortLabel: '4th Runner', group: 'Winners', description: 'Uploaded template specifically for 4th Place Finalists' },
  { key: 'RUNNER_5TH', label: '5th Place Runner-Up', shortLabel: '5th Runner', group: 'Winners', description: 'Uploaded template specifically for 5th Place Commendations' },
  { key: 'PARTICIPATION', label: 'Participation (Standard)', shortLabel: 'Participant', group: 'Roles', description: 'Uploaded template for standard Participation certificates' },
  { key: 'MENTOR_JURY', label: 'Jury / Mentor Appreciation', shortLabel: 'Jury / Mentor', group: 'Roles', description: 'Uploaded template automatically fetched when Jury or Mentors are approved' },
  { key: 'EVENT_COORDINATOR', label: 'Event Coordinator', shortLabel: 'Event Coord', group: 'Roles', description: 'Uploaded template automatically fetched when Event Coordinators are approved' },
  { key: 'TECHNICAL_COORDINATOR', label: 'Technical Coordinator', shortLabel: 'Tech Coord', group: 'Roles', description: 'Uploaded template automatically fetched when Technical Coordinators are approved' },
];

export interface HostCertTemplateFields {
  certOrientation?: 'landscape' | 'portrait';
  certBgStyle?: string;
  certFontStyle?: string;
  certAccentColor?: string;
  certCustomTitle?: string;
  certHostSignatory?: string;
  certCustomLogoUrl?: string;
  certLogoPosition?: string;
  certCustomRibbonText?: string;
  certCustomBodyText?: string;
  certSignatures?: string;
}

/**
 * Strips blank/invalid certificate options and deduplicates repeated labels,
 * keeping the last matching entry while preserving any uploaded custom PDF model.
 */
export function normalizeCertificateOptions(rawOptions: any): CertificateOptionItem[] {
  if (!Array.isArray(rawOptions)) return [];
  const byLabel = new Map<string, CertificateOptionItem>();

  for (const raw of rawOptions) {
    if (!raw || typeof raw !== 'object' || !raw.id) continue;
    const rawLabel = typeof raw.label === 'string' ? raw.label.trim().replace(/\s+/g, ' ') : '';
    if (!rawLabel) continue;
    const key = rawLabel.toLowerCase();
    const prev = byLabel.get(key);
    const currTemplate = raw.template && typeof raw.template === 'object' ? { ...raw.template } : {};
    const prevCustomPdf = prev?.template?.customUploadedTemplate;
    const currHasPdf = Boolean(currTemplate.customUploadedTemplate?.bgImageUrl);
    if (
      raw.enabled === false &&
      prev &&
      prev.enabled !== false &&
      prevCustomPdf?.bgImageUrl &&
      !currHasPdf
    ) {
      continue;
    }
    if (!currHasPdf && prevCustomPdf?.bgImageUrl && raw.enabled !== false) {
      currTemplate.customUploadedTemplate = prevCustomPdf;
    }
    const normalized: CertificateOptionItem = {
      ...raw,
      label: rawLabel,
      template: currTemplate,
    };
    // Re-insert so iteration order reflects the most recent option position.
    if (prev) byLabel.delete(key);
    byLabel.set(key, normalized);
  }

  return Array.from(byLabel.values());
}

/**
 * Normalizes flat host `cert_*` fields + serialized `certSignatures` JSON into a
 * `CertificateTemplateConfig` consumed by `CertificateCanvas` and Studio.
 */
export function buildHostCertTemplate(
  source: HostCertTemplateFields | null | undefined
): CertificateTemplateConfig | undefined {
  if (!source) return undefined;

  let saved: Record<string, any> = {};
  if (source.certSignatures) {
    try {
      const parsed = JSON.parse(source.certSignatures);
      if (Array.isArray(parsed)) {
        saved = { signatures: parsed };
      } else if (parsed && typeof parsed === 'object') {
        saved = parsed;
      }
    } catch {
      saved = {};
    }
  }

  const extraLogos = Array.isArray(saved.extraLogos)
    ? saved.extraLogos.filter((l: any) => Boolean(l?.imageUrl))
    : [];
  const bottomLogos = Array.isArray(saved.bottomLogos)
    ? saved.bottomLogos.filter((l: any) => Boolean(l?.imageUrl))
    : [];
  const signatures = Array.isArray(saved.signatures) ? saved.signatures : [];
  const certificateOptions: CertificateOptionItem[] = normalizeCertificateOptions(
    saved.certificateOptions
  );
  const socialShareConfig: SocialShareConfig | undefined = normalizeSocialShareConfig(
    saved.socialShareConfig
  );

  const hasCustomization = Boolean(
    source.certOrientation ||
      source.certBgStyle ||
      source.certFontStyle ||
      source.certAccentColor ||
      source.certCustomTitle ||
      source.certHostSignatory ||
      source.certCustomLogoUrl ||
      source.certLogoPosition ||
      source.certCustomRibbonText ||
      source.certCustomBodyText ||
      signatures.length > 0 ||
      extraLogos.length > 0 ||
      bottomLogos.length > 0 ||
      certificateOptions.length > 0 ||
      Boolean(socialShareConfig) ||
      saved.secondaryLogoUrl ||
      saved.customFooterText ||
      saved.presentedToLabel !== undefined ||
      saved.showBottomLogoDivider ||
      saved.customBgColor ||
      saved.textStyles ||
      saved.sections ||
      saved.topLogoStrip?.enabled ||
      saved.bottomLogoStrip?.enabled ||
      saved.borderConfig ||
      (saved.customUploadedTemplate?.enabled && saved.customUploadedTemplate?.bgImageUrl) ||
      (saved.roleTemplates && Object.keys(saved.roleTemplates).length > 0)
  );

  if (!hasCustomization) return undefined;

  return {
    orientation: source.certOrientation || saved.orientation || 'landscape',
    bgStyle: (source.certBgStyle as CertificateTemplateConfig['bgStyle']) || saved.bgStyle || 'classic',
    fontStyle: (source.certFontStyle as CertificateTemplateConfig['fontStyle']) || saved.fontStyle || 'modern',
    accentColor: source.certAccentColor || saved.accentColor || '#067F92',
    customTitle: source.certCustomTitle || saved.customTitle || undefined,
    presentedToLabel:
      saved.presentedToLabel !== undefined ? saved.presentedToLabel : undefined,
    showTeamLine: saved.showTeamLine !== undefined ? Boolean(saved.showTeamLine) : undefined,
    hostSignatory: source.certHostSignatory || saved.hostSignatory || undefined,
    customLogoUrl: source.certCustomLogoUrl || saved.customLogoUrl || undefined,
    logoPosition:
      (source.certLogoPosition as CertificateTemplateConfig['logoPosition']) ||
      saved.logoPosition ||
      'top-center',
    logoXOffset: saved.logoXOffset || 0,
    logoYOffset: saved.logoYOffset || 0,
    logoScale: saved.logoScale || 1.0,
    secondaryLogoUrl: saved.secondaryLogoUrl || undefined,
    secondaryLogoPosition: saved.secondaryLogoPosition || 'top-right',
    secondaryLogoXOffset: saved.secondaryLogoXOffset || 0,
    secondaryLogoYOffset: saved.secondaryLogoYOffset || 0,
    secondaryLogoScale: saved.secondaryLogoScale || 1.0,
    extraLogos,
    bottomLogos,
    bottomLogosLabel:
      saved.bottomLogosLabel !== undefined ? saved.bottomLogosLabel : undefined,
    showBottomLogoDivider: Boolean(saved.showBottomLogoDivider),
    customStampUrl: saved.customStampUrl || undefined,
    stampPosition: saved.stampPosition || 'beside-sig',
    stampXOffset: saved.stampXOffset || 0,
    stampYOffset: saved.stampYOffset || 0,
    stampScale: saved.stampScale || 1.0,
    customRibbonText: source.certCustomRibbonText || saved.customRibbonText || undefined,
    customBodyText: source.certCustomBodyText || saved.customBodyText || undefined,
    customFooterText: saved.customFooterText || undefined,
    titleColor: saved.titleColor || undefined,
    bodyTextColor: saved.bodyTextColor || undefined,
    customBgColor: saved.customBgColor || undefined,
    textOffsetY: saved.textOffsetY || 0,
    textStyles: saved.textStyles && typeof saved.textStyles === 'object' ? saved.textStyles : undefined,
    sections: saved.sections && typeof saved.sections === 'object' ? saved.sections : undefined,
    topLogoStrip:
      saved.topLogoStrip && typeof saved.topLogoStrip === 'object' ? saved.topLogoStrip : undefined,
    bottomLogoStrip:
      saved.bottomLogoStrip && typeof saved.bottomLogoStrip === 'object'
        ? saved.bottomLogoStrip
        : undefined,
    borderConfig:
      saved.borderConfig && typeof saved.borderConfig === 'object' ? saved.borderConfig : undefined,
    customUploadedTemplate:
      saved.customUploadedTemplate && typeof saved.customUploadedTemplate === 'object'
        ? saved.customUploadedTemplate
        : undefined,
    roleTemplates:
      saved.roleTemplates && typeof saved.roleTemplates === 'object'
        ? saved.roleTemplates
        : undefined,
    signatureYOffset: saved.signatureYOffset || 0,
    bottomLogosYOffset: saved.bottomLogosYOffset || 0,
    certificateOptions,
    signatures,
    socialShareConfig,
    isCleanDraft: saved.isCleanDraft !== undefined ? Boolean(saved.isCleanDraft) : true,
  };
}

/**
 * Resolves a track/option-specific CertificateTemplateConfig by merging any track
 * text/typography overrides over the host's base template (preserving uploaded header
 * logos, bottom partner logos, and authorized signatures automatically).
 */
export function resolveOptionCertTemplate(
  baseTemplate: CertificateTemplateConfig | undefined,
  optionItem?: CertificateOptionItem | null
): CertificateTemplateConfig | undefined {
  if (!optionItem || !optionItem.template) return baseTemplate;
  const ov = optionItem.template as Partial<CertificateTemplateConfig>;
  const inheritLogos = optionItem.inheritLogosFromBase !== false;

  if (!baseTemplate) {
    return {
      ...(ov as CertificateTemplateConfig),
      isCleanDraft: true,
    };
  }

  return {
    ...baseTemplate,
    ...ov,
    customLogoUrl:
      ov.customLogoUrl || (inheritLogos ? baseTemplate.customLogoUrl : undefined),
    secondaryLogoUrl:
      ov.secondaryLogoUrl || (inheritLogos ? baseTemplate.secondaryLogoUrl : undefined),
    extraLogos:
      Array.isArray(ov.extraLogos) && ov.extraLogos.length > 0
        ? ov.extraLogos
        : inheritLogos
        ? baseTemplate.extraLogos
        : [],
    bottomLogos:
      Array.isArray(ov.bottomLogos) && ov.bottomLogos.length > 0
        ? ov.bottomLogos
        : inheritLogos
        ? baseTemplate.bottomLogos
        : [],
    showBottomLogoDivider:
      ov.showBottomLogoDivider !== undefined
        ? ov.showBottomLogoDivider
        : inheritLogos
        ? baseTemplate.showBottomLogoDivider
        : false,
    bottomLogosLabel:
      ov.bottomLogosLabel !== undefined
        ? ov.bottomLogosLabel
        : inheritLogos
        ? baseTemplate.bottomLogosLabel
        : undefined,
    signatures:
      Array.isArray(ov.signatures) && ov.signatures.length > 0
        ? ov.signatures
        : inheritLogos
        ? baseTemplate.signatures
        : [],
    customStampUrl:
      ov.customStampUrl || (inheritLogos ? baseTemplate.customStampUrl : undefined),
    stampPosition:
      ov.stampPosition || (inheritLogos ? baseTemplate.stampPosition : 'beside-sig'),
    stampXOffset:
      ov.stampXOffset ?? (inheritLogos ? baseTemplate.stampXOffset : 0),
    stampYOffset:
      ov.stampYOffset ?? (inheritLogos ? baseTemplate.stampYOffset : 0),
    stampScale:
      ov.stampScale ?? (inheritLogos ? baseTemplate.stampScale : 1.0),
    textStyles: ov.textStyles || baseTemplate.textStyles,
    sections: ov.sections
      ? { ...(baseTemplate.sections || {}), ...ov.sections }
      : baseTemplate.sections,
    topLogoStrip: ov.topLogoStrip
      ? { ...(baseTemplate.topLogoStrip || {}), ...ov.topLogoStrip }
      : inheritLogos
      ? baseTemplate.topLogoStrip
      : undefined,
    bottomLogoStrip: ov.bottomLogoStrip
      ? { ...(baseTemplate.bottomLogoStrip || {}), ...ov.bottomLogoStrip }
      : inheritLogos
      ? baseTemplate.bottomLogoStrip
      : undefined,
    borderConfig: ov.borderConfig
      ? { ...(baseTemplate.borderConfig || {}), ...ov.borderConfig }
      : baseTemplate.borderConfig,
    customUploadedTemplate:
      ov.customUploadedTemplate !== undefined
        ? ov.customUploadedTemplate
        : inheritLogos
        ? baseTemplate.customUploadedTemplate
        : undefined,
    roleTemplates: ov.roleTemplates || baseTemplate.roleTemplates,
    isCleanDraft: true,
  };
}

/**
 * Resolves the active Custom Uploaded Template slot for a specific recipient's
 * category, assigned award rank (1st/2nd/3rd/Runner-Up/Participation), and optional
 * requested track/participation option.
 */
export function resolveCustomUploadedSlot(
  template: CertificateTemplateConfig | undefined,
  opts: {
    category?: UserCategory;
    awardLevel?: AwardLevel;
    optionItem?: CertificateOptionItem | null;
  }
): CustomUploadedTemplateSlot | undefined {
  const { category = 'PARTICIPANT', awardLevel = 'PARTICIPATION', optionItem } = opts;

  const optSlot = optionItem?.template?.customUploadedTemplate as
    | CustomUploadedTemplateSlot
    | undefined;
  if (optSlot?.enabled && optSlot?.bgImageUrl) return optSlot;

  const rt = template?.roleTemplates;
  if (rt) {
    if (
      category === 'MENTOR_JURY' ||
      category === 'EVENT_COORDINATOR' ||
      category === 'TECHNICAL_COORDINATOR'
    ) {
      const roleSlot = rt[category];
      if (roleSlot?.enabled && roleSlot?.bgImageUrl) return roleSlot;
    } else if (category === 'PARTICIPANT') {
      if (awardLevel && awardLevel !== 'PARTICIPATION') {
        const exactRankSlot = rt[awardLevel];
        if (exactRankSlot?.enabled && exactRankSlot?.bgImageUrl) return exactRankSlot;
        const anyWinnerSlot = rt.WINNER_ANY;
        if (anyWinnerSlot?.enabled && anyWinnerSlot?.bgImageUrl) return anyWinnerSlot;
      } else {
        const partSlot = rt.PARTICIPATION;
        if (partSlot?.enabled && partSlot?.bgImageUrl) return partSlot;
      }
    }
  }

  const masterSlot = template?.customUploadedTemplate;
  if (masterSlot?.enabled && masterSlot?.bgImageUrl) return masterSlot;
  return undefined;
}

/**
 * Resolves the full CertificateTemplateConfig for a recipient across Participation Options,
 * Winner Awards (1st/2nd/3rd/Runner), and Stakeholder Roles (Jury/Coordinator/Participant).
 */
export function resolveRecipientCertTemplate(
  baseTemplate: CertificateTemplateConfig | undefined,
  opts: {
    category?: UserCategory;
    awardLevel?: AwardLevel;
    optionItem?: CertificateOptionItem | null;
  }
): CertificateTemplateConfig | undefined {
  const merged = opts.optionItem
    ? resolveOptionCertTemplate(baseTemplate, opts.optionItem)
    : baseTemplate;
  if (!merged) return undefined;

  const matchedSlot = resolveCustomUploadedSlot(merged, opts);
  if (matchedSlot) {
    return {
      ...merged,
      orientation: matchedSlot.orientation || merged.orientation,
      customUploadedTemplate: matchedSlot,
    };
  }
  return merged;
}
