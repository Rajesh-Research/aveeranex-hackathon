'use client';

import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  EventSocialLinks,
  SocialLinkPlatform,
  SocialShareConfig,
  SocialShareLinkItem,
} from '@/lib/types';
import {
  buildSmartDefaultCaptionTemplate,
  cleanSocialTextValue,
  getSocialPlatformPreset,
  renderSocialShareCaption,
  resolveInitialSocialShareLinks,
  resolveSafeSocialLinkUrl,
} from '@/lib/socialShareUtils';
import {
  SocialLinkComposerForm,
  SocialLinkFormState,
  SocialPlatformIcon,
  SocialShareStudioEditor,
} from '@/components/SocialShareEditor';

interface SocialShareCardProps {
  participantName: string;
  teamName?: string;
  topicTitle?: string;
  organization?: string;
  eventName?: string;
  certificateId: string;
  socialShareConfig?: SocialShareConfig | null;
  fallbackHostSocial?: EventSocialLinks | null;
  canSaveToEvent?: boolean;
  onSaveEventConfig?: (config: SocialShareConfig) => Promise<void>;
}

export default function SocialShareCard({
  participantName,
  teamName,
  topicTitle,
  organization,
  eventName,
  certificateId,
  socialShareConfig,
  fallbackHostSocial,
  canSaveToEvent = false,
  onSaveEventConfig,
}: SocialShareCardProps) {
  const [copied, setCopied] = useState(false);
  const [showManagePanel, setShowManagePanel] = useState(false);
  const [showCaptionEditor, setShowCaptionEditor] = useState(false);
  const [inlineCardForm, setInlineCardForm] = useState<SocialLinkFormState | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [draftConfig, setDraftConfig] = useState<SocialShareConfig>(() => ({
    badgeLabel: socialShareConfig?.badgeLabel,
    heading: socialShareConfig?.heading,
    subtitle: socialShareConfig?.subtitle,
    links: resolveInitialSocialShareLinks(socialShareConfig, fallbackHostSocial),
    captionTemplate: socialShareConfig?.captionTemplate,
  }));

  useEffect(() => {
    setDraftConfig({
      badgeLabel: socialShareConfig?.badgeLabel,
      heading: socialShareConfig?.heading,
      subtitle: socialShareConfig?.subtitle,
      links: resolveInitialSocialShareLinks(socialShareConfig, fallbackHostSocial),
      captionTemplate: socialShareConfig?.captionTemplate,
    });
  }, [socialShareConfig, fallbackHostSocial?.linkedinUrl, fallbackHostSocial?.instagramUrl]);

  const activeLinks = draftConfig.links || [];
  const visibleLinks = activeLinks.filter((l) => l.enabled !== false && (l.url || l.handle));

  const captionCtx = {
    participantName,
    teamName,
    topicTitle,
    organization,
    eventName,
    certificateId,
  };

  const defaultCaptionTemplate = buildSmartDefaultCaptionTemplate(captionCtx);
  const shareCaption = renderSocialShareCaption(
    draftConfig.captionTemplate,
    captionCtx,
    visibleLinks
  );

  const badgeText =
    cleanSocialTextValue(draftConfig.badgeLabel) || 'Social Recognition & Tagging';
  const headingText =
    cleanSocialTextValue(draftConfig.heading) || 'Share Your Achievement & Tag AVEERANEX';
  const subtitleText =
    cleanSocialTextValue(draftConfig.subtitle) ||
    'Tag us in your post or story to get featured across our official community channels!';

  const handleCopyCaption = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareCaption).catch(() => {});
    }
    setCopied(true);
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.7 },
      colors: ['#067f92', '#00b4d8', '#10b981', '#38bdf8'],
    });
    setTimeout(() => setCopied(false), 3000);
  };

  const handlePersistEventConfig = async () => {
    if (!onSaveEventConfig) return;
    setSavingEvent(true);
    setSaveMsg(null);
    try {
      await onSaveEventConfig(draftConfig);
      setSaveMsg('Saved! Updated links & caption text will show for this event.');
    } catch (err: any) {
      setSaveMsg(err?.message || 'Unable to save social share settings.');
    } finally {
      setSavingEvent(false);
    }
  };

  const openQuickInlineEdit = (item: SocialShareLinkItem) => {
    setInlineCardForm({
      editingId: item.id,
      platform: item.platform,
      name: item.name,
      handle: item.handle,
      url: item.url,
      badge: item.badge || '',
    });
  };

  const openQuickInlineAdd = (platform: SocialLinkPlatform = 'custom') => {
    const preset = getSocialPlatformPreset(platform);
    setInlineCardForm({
      editingId: null,
      platform,
      name: preset.defaultName,
      handle: '',
      url: '',
      badge: preset.defaultBadge,
    });
  };

  const handleCommitInlineCardForm = () => {
    if (!inlineCardForm) return;
    const preset = getSocialPlatformPreset(inlineCardForm.platform);
    const resolved = resolveSafeSocialLinkUrl(
      inlineCardForm.platform,
      inlineCardForm.url,
      inlineCardForm.handle
    );
    const finalName = inlineCardForm.name.trim() || preset.defaultName;
    const nextItem: SocialShareLinkItem = {
      id:
        inlineCardForm.editingId ||
        `social_${inlineCardForm.platform}_${Date.now().toString(36)}`,
      platform: inlineCardForm.platform,
      name: finalName,
      handle: resolved.handle || inlineCardForm.handle.trim() || finalName,
      url: resolved.url || inlineCardForm.url.trim(),
      badge: inlineCardForm.badge.trim() || preset.defaultBadge,
      enabled: true,
    };
    const nextLinks = inlineCardForm.editingId
      ? activeLinks.map((l) => (l.id === inlineCardForm.editingId ? { ...l, ...nextItem } : l))
      : [...activeLinks, nextItem];
    setDraftConfig((prev) => ({ ...prev, links: nextLinks }));
    setInlineCardForm(null);
  };

  const handleDeleteLink = (id: string) => {
    setDraftConfig((prev) => ({
      ...prev,
      links: (prev.links || []).filter((l) => l.id !== id),
    }));
  };

  return (
    <div className="w-full bg-gradient-to-br from-aveeranex-card/90 via-slate-900/90 to-slate-950/90 rounded-2xl border border-aveeranex-border/70 p-6 md:p-8 shadow-xl relative overflow-hidden space-y-5">
      {/* Background ambient glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-aveeranex-cyan/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-aveeranex-teal/20 border border-aveeranex-teal/40 text-aveeranex-cyan text-xs font-semibold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{badgeText}</span>
          </div>
          <h3 className="text-xl md:text-2xl font-bold text-white tracking-tight">
            {headingText}
          </h3>
          <p className="text-slate-400 text-sm mt-1">{subtitleText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openQuickInlineAdd('custom')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 font-bold text-xs transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Social Link</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManagePanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border font-bold text-xs transition-all ${
              showManagePanel
                ? 'bg-purple-600 text-white border-purple-400 shadow'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{showManagePanel ? 'Close Options' : 'Edit Links & Text'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCaption}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-semibold text-sm shadow-lg shadow-emerald-900/30 transition-all active:scale-[0.98]"
          >
            {copied ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Caption Copied!' : 'Copy Post Caption with Tags'}</span>
          </button>
        </div>
      </div>

      {/* Inline Card Quick Add / Edit Form */}
      {inlineCardForm && (
        <div className="relative z-10">
          <SocialLinkComposerForm
            form={inlineCardForm}
            onChange={setInlineCardForm}
            onSave={handleCommitInlineCardForm}
            onCancel={() => setInlineCardForm(null)}
          />
        </div>
      )}

      {/* Full Multi-Option Editor Panel (Add Platforms, Edit Header & Caption Text) */}
      {showManagePanel && (
        <div className="relative z-10">
          <SocialShareStudioEditor
            config={draftConfig}
            activeLinks={activeLinks}
            defaultCaptionTemplate={defaultCaptionTemplate}
            onUpdateConfig={setDraftConfig}
            canSaveEvent={canSaveToEvent}
            savingEvent={savingEvent}
            onSaveEvent={handlePersistEventConfig}
            saveStatusMsg={saveMsg}
            compact
          />
        </div>
      )}

      {/* Official Community Channels Grid with Direct Edit & Remove Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 relative z-10">
        {visibleLinks.map((item) => {
          const preset = getSocialPlatformPreset(item.platform);
          const href = item.url || '#';
          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 transition-all duration-200 group ${preset.hoverColorClass}`}
            >
              <a
                href={href}
                target={item.url ? '_blank' : undefined}
                rel={item.url ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  if (!item.url) {
                    e.preventDefault();
                    openQuickInlineEdit(item);
                  }
                }}
                className="flex items-center justify-between gap-2.5 flex-1 min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-lg bg-slate-800/80 group-hover:bg-slate-800 transition-colors shrink-0">
                    <SocialPlatformIcon
                      platform={item.platform}
                      className="w-5 h-5 text-slate-300 group-hover:text-inherit transition-colors"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 text-sm group-hover:text-inherit transition-colors truncate">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono truncate">
                      {item.handle || item.url}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 group-hover:text-slate-300 shrink-0">
                  {item.badge && (
                    <span className="hidden xl:inline-block text-[11px] px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 font-medium max-w-[125px] truncate">
                      {item.badge}
                    </span>
                  )}
                  <ExternalLink className="w-3.5 h-3.5" />
                </div>
              </a>

              <div className="flex items-center gap-1 pl-1.5 border-l border-slate-800/90 shrink-0">
                <button
                  type="button"
                  onClick={() => openQuickInlineEdit(item)}
                  title={`Edit ${item.name}`}
                  aria-label={`Edit ${item.name}`}
                  className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-cyan-950/70 text-slate-400 hover:text-cyan-300 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLink(item.id)}
                  title={`Remove ${item.name}`}
                  aria-label={`Remove ${item.name}`}
                  className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Direct + Add Link Card in Grid */}
        <button
          type="button"
          onClick={() => openQuickInlineAdd('linkedin')}
          className="flex items-center justify-center gap-2 p-4 rounded-xl bg-slate-950/50 hover:bg-cyan-950/25 border border-dashed border-slate-700 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-200 text-xs font-bold transition-all min-h-[72px]"
        >
          <Plus className="w-4 h-4 text-cyan-400" />
          <span>+ Add Social Media Link (LinkedIn, X, Instagram, Custom...)</span>
        </button>
      </div>

      {/* Pre-formatted Caption Preview & Direct Text Edit Options Below */}
      <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800/80 relative z-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono">
          <span>RECOMMENDED POST CAPTION</span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCaptionEditor((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/40 text-purple-200 text-[11px] font-sans font-bold"
            >
              <Pencil className="w-3 h-3" />
              <span>{showCaptionEditor ? 'Done Editing Text' : 'Edit Text Below'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="text-aveeranex-cyan hover:underline flex items-center gap-1"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        </div>

        {showCaptionEditor ? (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                  Title Text
                </label>
                <input
                  type="text"
                  value={draftConfig.heading ?? 'Share Your Achievement & Tag AVEERANEX'}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, heading: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                  Subtitle Text
                </label>
                <input
                  type="text"
                  value={
                    draftConfig.subtitle ??
                    'Tag us in your post or story to get featured across our official community channels!'
                  }
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-300">
                  Post Caption &amp; Hashtags (Multi-Line Editable)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftConfig((prev) => ({ ...prev, captionTemplate: undefined }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Default Text</span>
                </button>
              </div>
              <textarea
                rows={6}
                value={
                  draftConfig.captionTemplate !== undefined
                    ? draftConfig.captionTemplate
                    : shareCaption
                }
                onChange={(e) =>
                  setDraftConfig((prev) => ({ ...prev, captionTemplate: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs leading-relaxed outline-none focus:border-purple-400 resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {saveMsg || 'Edits update your copyable caption immediately.'}
              </span>
              <div className="flex items-center gap-2">
                {canSaveToEvent && onSaveEventConfig && (
                  <button
                    type="button"
                    onClick={handlePersistEventConfig}
                    disabled={savingEvent}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-cyan-600 hover:brightness-110 text-white text-xs font-bold disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingEvent ? 'Saving...' : 'Save Text to Event'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? 'Copied!' : 'Copy Text'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto select-all">
            {shareCaption}
          </pre>
        )}
      </div>
    </div>
  );
}
