import type { CertificateTemplateConfig } from '@/components/CertificateCanvas';
import type { CertificateOptionItem } from '@/lib/types';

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
  const certificateOptions: CertificateOptionItem[] = Array.isArray(saved.certificateOptions)
    ? saved.certificateOptions.filter((opt: any) => opt && opt.id && opt.label)
    : [];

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
      saved.secondaryLogoUrl ||
      saved.customFooterText ||
      saved.presentedToLabel !== undefined ||
      saved.showBottomLogoDivider ||
      saved.customBgColor ||
      saved.textStyles ||
      saved.sections ||
      saved.topLogoStrip?.enabled ||
      saved.bottomLogoStrip?.enabled ||
      saved.borderConfig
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
    signatureYOffset: saved.signatureYOffset || 0,
    bottomLogosYOffset: saved.bottomLogosYOffset || 0,
    certificateOptions,
    signatures,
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
    isCleanDraft: true,
  };
}
