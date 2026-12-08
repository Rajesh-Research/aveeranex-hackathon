import type { CertificateTemplateConfig } from '@/components/CertificateCanvas';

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
      saved.secondaryLogoUrl ||
      saved.customFooterText ||
      saved.presentedToLabel !== undefined ||
      saved.showBottomLogoDivider ||
      saved.customBgColor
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
    customRibbonText: source.certCustomRibbonText || saved.customRibbonText || undefined,
    customBodyText: source.certCustomBodyText || saved.customBodyText || undefined,
    customFooterText: saved.customFooterText || undefined,
    titleColor: saved.titleColor || undefined,
    bodyTextColor: saved.bodyTextColor || undefined,
    customBgColor: saved.customBgColor || undefined,
    textOffsetY: saved.textOffsetY || 0,
    signatures,
    isCleanDraft: saved.isCleanDraft !== undefined ? Boolean(saved.isCleanDraft) : true,
  };
}
