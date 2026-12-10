import type {
  EventSocialLinks,
  SocialLinkPlatform,
  SocialShareConfig,
  SocialShareLinkItem,
} from '@/lib/types';

export interface SocialPlatformPreset {
  platform: SocialLinkPlatform;
  label: string;
  defaultName: string;
  defaultBadge: string;
  handlePlaceholder: string;
  urlPlaceholder: string;
  hoverColorClass: string;
  badgeHint: string;
}

export const SOCIAL_PLATFORM_PRESETS: SocialPlatformPreset[] = [
  {
    platform: 'linkedin',
    label: 'LinkedIn',
    defaultName: 'LinkedIn',
    defaultBadge: 'Tag on Post',
    handlePlaceholder: '@aveeranex or org handle',
    urlPlaceholder: 'https://www.linkedin.com/company/...',
    hoverColorClass: 'hover:text-[#0a66c2] hover:border-[#0a66c2]/50 hover:bg-[#0a66c2]/10',
    badgeHint: 'LinkedIn',
  },
  {
    platform: 'instagram',
    label: 'Instagram',
    defaultName: 'Instagram',
    defaultBadge: 'Tag on Stories/Post',
    handlePlaceholder: '@handle',
    urlPlaceholder: 'https://www.instagram.com/...',
    hoverColorClass: 'hover:text-[#E4405F] hover:border-[#E4405F]/50 hover:bg-[#E4405F]/10',
    badgeHint: 'Instagram',
  },
  {
    platform: 'youtube',
    label: 'YouTube',
    defaultName: 'YouTube',
    defaultBadge: 'Subscribe & Watch',
    handlePlaceholder: '@channel',
    urlPlaceholder: 'https://www.youtube.com/@...',
    hoverColorClass: 'hover:text-[#FF0000] hover:border-[#FF0000]/50 hover:bg-[#FF0000]/10',
    badgeHint: 'YouTube',
  },
  {
    platform: 'x',
    label: 'X / Twitter',
    defaultName: 'X (Twitter)',
    defaultBadge: 'Mention @handle',
    handlePlaceholder: '@handle',
    urlPlaceholder: 'https://x.com/...',
    hoverColorClass: 'hover:text-sky-300 hover:border-sky-400/50 hover:bg-sky-500/10',
    badgeHint: 'X',
  },
  {
    platform: 'facebook',
    label: 'Facebook',
    defaultName: 'Facebook',
    defaultBadge: 'Tag Page',
    handlePlaceholder: '@page',
    urlPlaceholder: 'https://www.facebook.com/...',
    hoverColorClass: 'hover:text-blue-400 hover:border-blue-400/50 hover:bg-blue-500/10',
    badgeHint: 'Facebook',
  },
  {
    platform: 'github',
    label: 'GitHub',
    defaultName: 'GitHub',
    defaultBadge: 'Star & Explore',
    handlePlaceholder: '@org',
    urlPlaceholder: 'https://github.com/...',
    hoverColorClass: 'hover:text-slate-100 hover:border-slate-400/50 hover:bg-slate-700/30',
    badgeHint: 'GitHub',
  },
  {
    platform: 'discord',
    label: 'Discord',
    defaultName: 'Discord Community',
    defaultBadge: 'Join Server',
    handlePlaceholder: 'discord.gg/...',
    urlPlaceholder: 'https://discord.gg/...',
    hoverColorClass: 'hover:text-indigo-300 hover:border-indigo-400/50 hover:bg-indigo-500/10',
    badgeHint: 'Discord',
  },
  {
    platform: 'whatsapp',
    label: 'WhatsApp',
    defaultName: 'WhatsApp Channel',
    defaultBadge: 'Join Group',
    handlePlaceholder: 'Community Link',
    urlPlaceholder: 'https://chat.whatsapp.com/...',
    hoverColorClass: 'hover:text-emerald-300 hover:border-emerald-400/50 hover:bg-emerald-500/10',
    badgeHint: 'WhatsApp',
  },
  {
    platform: 'website',
    label: 'Website',
    defaultName: 'Official Website',
    defaultBadge: 'Official Portal',
    handlePlaceholder: 'example.com',
    urlPlaceholder: 'https://...',
    hoverColorClass: 'hover:text-aveeranex-cyan hover:border-aveeranex-cyan/50 hover:bg-aveeranex-cyan/10',
    badgeHint: 'Website',
  },
  {
    platform: 'learn',
    label: 'Learn Portal',
    defaultName: 'AVEERANEX LEARN',
    defaultBadge: 'Register & Upskill',
    handlePlaceholder: 'aveeranex.com/products/learn',
    urlPlaceholder: 'https://www.aveeranex.com/products/learn',
    hoverColorClass: 'hover:text-emerald-400 hover:border-emerald-400/50 hover:bg-emerald-400/10',
    badgeHint: 'Learn',
  },
  {
    platform: 'custom',
    label: 'Custom Link',
    defaultName: 'Community Link',
    defaultBadge: 'Open Link',
    handlePlaceholder: '@tag or subtitle',
    urlPlaceholder: 'https://...',
    hoverColorClass: 'hover:text-purple-300 hover:border-purple-400/50 hover:bg-purple-500/10',
    badgeHint: 'Link',
  },
];

export const DEFAULT_SOCIAL_SHARE_LINKS: SocialShareLinkItem[] = [
  {
    id: 'default-linkedin',
    platform: 'linkedin',
    name: 'LinkedIn',
    handle: '@aveeranex',
    url: 'https://www.linkedin.com/company/aveeranex',
    badge: 'Tag @aveeranex',
    enabled: true,
  },
  {
    id: 'default-instagram',
    platform: 'instagram',
    name: 'Instagram',
    handle: '@aveeranex',
    url: 'https://www.instagram.com/aveeranex',
    badge: 'Tag on Stories/Post',
    enabled: true,
  },
  {
    id: 'default-youtube',
    platform: 'youtube',
    name: 'YouTube',
    handle: '@aveeranex',
    url: 'https://www.youtube.com/@aveeranex',
    badge: 'Subscribe & Watch',
    enabled: true,
  },
  {
    id: 'default-website',
    platform: 'website',
    name: 'AVEERANEX Website',
    handle: 'aveeranex.com',
    url: 'https://www.aveeranex.com',
    badge: 'Official Portal',
    enabled: true,
  },
  {
    id: 'default-learn',
    platform: 'learn',
    name: 'AVEERANEX LEARN',
    handle: 'aveeranex.com/products/learn',
    url: 'https://www.aveeranex.com/products/learn',
    badge: 'Register & Upskill',
    enabled: true,
  },
];

export function getSocialPlatformPreset(platform: SocialLinkPlatform): SocialPlatformPreset {
  return (
    SOCIAL_PLATFORM_PRESETS.find((p) => p.platform === platform) ||
    SOCIAL_PLATFORM_PRESETS[SOCIAL_PLATFORM_PRESETS.length - 1]
  );
}

const CLEAN_EMPTY_REGEX = /^(n\s*\/?\s*a|none|null|undefined|-+|_+|\.+)$/i;

export function cleanSocialTextValue(val?: string | null): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return !s || CLEAN_EMPTY_REGEX.test(s) ? '' : s;
}

export function resolveSafeSocialLinkUrl(
  platform: SocialLinkPlatform,
  rawUrl?: string,
  rawHandle?: string
): { url: string; handle: string } {
  const urlInput = (rawUrl || '').trim();
  const handleInput = (rawHandle || '').trim();
  const candidate = urlInput || handleInput;

  if (!candidate) {
    return { url: '', handle: handleInput };
  }

  if (/^https?:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const cleanUrl = parsed.toString().replace(/\/+$/, '');
        const cleanHost = parsed.hostname.replace(/^www\./i, '');
        const segments = parsed.pathname.split('/').filter(Boolean);
        const derivedHandle =
          handleInput ||
          (platform === 'website' || platform === 'learn' || platform === 'custom'
            ? cleanHost + (segments.length > 0 ? `/${segments.join('/')}` : '')
            : segments.length > 0
            ? `@${segments[segments.length - 1].replace(/^@+/, '')}`
            : cleanHost);
        return { url: cleanUrl, handle: derivedHandle };
      }
    } catch {
      return { url: '', handle: handleInput || candidate };
    }
  }

  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(candidate)) {
    return resolveSafeSocialLinkUrl(platform, `https://${candidate}`, handleInput);
  }

  const cleanSlug = candidate.replace(/^@+/, '').replace(/\/+$/, '');
  const encoded = encodeURIComponent(cleanSlug);
  const displayHandle = handleInput || `@${cleanSlug}`;

  switch (platform) {
    case 'linkedin':
      return { url: `https://www.linkedin.com/company/${encoded}`, handle: displayHandle };
    case 'instagram':
      return { url: `https://www.instagram.com/${encoded}`, handle: displayHandle };
    case 'youtube':
      return {
        url: `https://www.youtube.com/${cleanSlug.startsWith('@') ? encoded : `@${encoded}`}`,
        handle: displayHandle,
      };
    case 'x':
      return { url: `https://x.com/${encoded}`, handle: displayHandle };
    case 'facebook':
      return { url: `https://www.facebook.com/${encoded}`, handle: displayHandle };
    case 'github':
      return { url: `https://github.com/${encoded}`, handle: displayHandle };
    default:
      return { url: `https://${cleanSlug}`, handle: handleInput || cleanSlug };
  }
}

export function normalizeSocialShareConfig(raw: any): SocialShareConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rawLinks = Array.isArray(raw.links) ? raw.links : undefined;
  const normalizedLinks: SocialShareLinkItem[] | undefined = rawLinks
    ? rawLinks
        .map((item: any, idx: number): SocialShareLinkItem | null => {
          if (!item || typeof item !== 'object') return null;
          const platform = (item.platform || 'custom') as SocialLinkPlatform;
          const name = typeof item.name === 'string' ? item.name.trim() : '';
          const resolved = resolveSafeSocialLinkUrl(platform, item.url, item.handle);
          if (!name && !resolved.url) return null;
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `social-${idx + 1}`,
            platform,
            name: name || getSocialPlatformPreset(platform).defaultName,
            handle: resolved.handle || item.handle?.trim() || '',
            url: resolved.url || '',
            badge: typeof item.badge === 'string' ? item.badge.trim() : '',
            enabled: item.enabled !== false,
          };
        })
        .filter((x: SocialShareLinkItem | null): x is SocialShareLinkItem => Boolean(x))
    : undefined;

  const badgeLabel = typeof raw.badgeLabel === 'string' ? raw.badgeLabel.trim() : undefined;
  const heading = typeof raw.heading === 'string' ? raw.heading.trim() : undefined;
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.trim() : undefined;
  const captionTemplate =
    typeof raw.captionTemplate === 'string' ? raw.captionTemplate : undefined;

  if (
    !badgeLabel &&
    !heading &&
    !subtitle &&
    normalizedLinks === undefined &&
    captionTemplate === undefined
  ) {
    return undefined;
  }

  return {
    badgeLabel,
    heading,
    subtitle,
    links: normalizedLinks,
    captionTemplate,
  };
}

export function resolveInitialSocialShareLinks(
  config?: SocialShareConfig | null,
  fallbackHostSocial?: EventSocialLinks | null
): SocialShareLinkItem[] {
  if (config?.links && Array.isArray(config.links)) {
    return config.links;
  }

  const base = DEFAULT_SOCIAL_SHARE_LINKS.map((l) => ({ ...l }));
  const extra: SocialShareLinkItem[] = [];

  if (fallbackHostSocial?.linkedinUrl?.trim()) {
    const resolved = resolveSafeSocialLinkUrl('linkedin', fallbackHostSocial.linkedinUrl);
    if (resolved.url && !base.some((b) => b.url.toLowerCase() === resolved.url.toLowerCase())) {
      extra.push({
        id: 'event-host-linkedin',
        platform: 'linkedin',
        name: 'Event LinkedIn',
        handle: resolved.handle,
        url: resolved.url,
        badge: 'Tag Event Host',
        enabled: true,
      });
    }
  }

  if (fallbackHostSocial?.instagramUrl?.trim()) {
    const resolved = resolveSafeSocialLinkUrl('instagram', fallbackHostSocial.instagramUrl);
    if (resolved.url && !base.some((b) => b.url.toLowerCase() === resolved.url.toLowerCase())) {
      extra.push({
        id: 'event-host-instagram',
        platform: 'instagram',
        name: 'Event Instagram',
        handle: resolved.handle,
        url: resolved.url,
        badge: 'Tag on Stories/Post',
        enabled: true,
      });
    }
  }

  return [...extra, ...base];
}

export interface CaptionRenderContext {
  participantName?: string;
  teamName?: string;
  topicTitle?: string;
  organization?: string;
  eventName?: string;
  certificateId?: string;
}

export function buildSocialLinksSummaryBlock(links: SocialShareLinkItem[]): string {
  const active = links.filter((l) => l.enabled !== false && l.url);
  if (active.length === 0) return '';
  return active
    .map((l) => {
      const icon =
        l.platform === 'instagram'
          ? '📸'
          : l.platform === 'youtube'
          ? '▶️'
          : l.platform === 'linkedin'
          ? '💼'
          : l.platform === 'x'
          ? '𝕏'
          : l.platform === 'github'
          ? '💻'
          : l.platform === 'learn'
          ? '🎓'
          : '🔗';
      return `${icon} ${l.name}${l.handle ? ` (${l.handle})` : ''}: ${l.url}`;
    })
    .join('\n');
}

export function buildSmartDefaultCaptionTemplate(ctx: CaptionRenderContext): string {
  const cleanTeam = cleanSocialTextValue(ctx.teamName);
  const cleanTopic = cleanSocialTextValue(ctx.topicTitle);
  const cleanEvent = cleanSocialTextValue(ctx.eventName) || "FUTURE TECH SUMMIT'26";
  const cleanOrg = cleanSocialTextValue(ctx.organization);

  let introLine = `🎓 Proud to share my verified certification from {event}`;
  if (cleanTeam && cleanTopic && cleanTopic.toLowerCase() !== cleanEvent.toLowerCase()) {
    introLine = `🎓 Proud to announce that our team "{team}" presented "{topic}" at {event}! 🚀`;
  } else if (cleanTeam) {
    introLine = `🎓 Proud to share that our team "{team}" participated in {event}! 🚀`;
  } else if (cleanTopic && cleanTopic.toLowerCase() !== cleanEvent.toLowerCase()) {
    introLine = `🎓 Proud to share my participation & presentation on "{topic}" at {event}! 🚀`;
  } else {
    introLine = `🎓 Delighted to receive my official verified certificate for {event}${
      cleanOrg ? ' — representing {organization}' : ''
    }! 🚀`;
  }

  return `${introLine}

Huge gratitude to the organizers, mentors, and AVEERANEX for an inspiring platform celebrating Innovation, Technology, and Research!

Connect & Tag Us:
{socialLinks}

#Aveeranex #FutureTechSummit26 #Innovation #Technology #CertificateOfParticipation`;
}

export function renderSocialShareCaption(
  rawTemplate: string | undefined,
  ctx: CaptionRenderContext,
  links: SocialShareLinkItem[]
): string {
  const cleanName = cleanSocialTextValue(ctx.participantName) || 'Participant';
  const cleanTeam = cleanSocialTextValue(ctx.teamName);
  const cleanTopic = cleanSocialTextValue(ctx.topicTitle);
  const cleanOrg = cleanSocialTextValue(ctx.organization);
  const cleanEvent = cleanSocialTextValue(ctx.eventName) || "FUTURE TECH SUMMIT'26";
  const cleanCertId = cleanSocialTextValue(ctx.certificateId);
  const linksBlock = buildSocialLinksSummaryBlock(links);

  const template =
    rawTemplate !== undefined && rawTemplate.trim().length > 0
      ? rawTemplate
      : buildSmartDefaultCaptionTemplate(ctx);

  return template
    .replace(/\{name\}/gi, cleanName)
    .replace(/\{team\}/gi, cleanTeam || cleanName)
    .replace(/\{topic\}/gi, cleanTopic || cleanEvent)
    .replace(/\{organization\}/gi, cleanOrg)
    .replace(/\{event\}/gi, cleanEvent)
    .replace(/\{certificateId\}/gi, cleanCertId)
    .replace(/\{socialLinks\}/gi, linksBlock)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
