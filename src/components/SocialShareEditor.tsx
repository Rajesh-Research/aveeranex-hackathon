'use client';

import React, { useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Facebook,
  Github,
  Globe,
  GraduationCap,
  Instagram,
  Link2,
  Linkedin,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Twitter,
  X,
  Youtube,
} from 'lucide-react';
import type {
  SocialLinkPlatform,
  SocialShareConfig,
  SocialShareLinkItem,
} from '@/lib/types';
import {
  DEFAULT_SOCIAL_SHARE_LINKS,
  SOCIAL_PLATFORM_PRESETS,
  getSocialPlatformPreset,
  resolveSafeSocialLinkUrl,
} from '@/lib/socialShareUtils';

export function SocialPlatformIcon({
  platform,
  className = 'w-5 h-5',
}: {
  platform: SocialLinkPlatform;
  className?: string;
}) {
  switch (platform) {
    case 'linkedin':
      return <Linkedin className={className} />;
    case 'instagram':
      return <Instagram className={className} />;
    case 'youtube':
      return <Youtube className={className} />;
    case 'x':
      return <Twitter className={className} />;
    case 'facebook':
      return <Facebook className={className} />;
    case 'github':
      return <Github className={className} />;
    case 'discord':
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'learn':
      return <GraduationCap className={className} />;
    case 'website':
      return <Globe className={className} />;
    default:
      return <Link2 className={className} />;
  }
}

export interface SocialLinkFormState {
  editingId: string | null;
  platform: SocialLinkPlatform;
  name: string;
  handle: string;
  url: string;
  badge: string;
}

interface SocialLinkComposerModalProps {
  form: SocialLinkFormState;
  onChange: (next: SocialLinkFormState) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function SocialLinkComposerForm({
  form,
  onChange,
  onSave,
  onCancel,
}: SocialLinkComposerModalProps) {
  const preset = getSocialPlatformPreset(form.platform);

  return (
    <div className="p-4 rounded-xl bg-slate-950/95 border border-cyan-500/40 space-y-3 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
          <SocialPlatformIcon platform={form.platform} className="w-4 h-4" />
          <span>{form.editingId ? 'Edit Social Media Link' : `Add ${preset.label} Link`}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Close link form"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div>
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">Platform</label>
          <select
            value={form.platform}
            onChange={(e) => {
              const nextPlat = e.target.value as SocialLinkPlatform;
              const nextPreset = getSocialPlatformPreset(nextPlat);
              const oldPreset = getSocialPlatformPreset(form.platform);
              onChange({
                ...form,
                platform: nextPlat,
                name:
                  !form.name.trim() || form.name === oldPreset.defaultName
                    ? nextPreset.defaultName
                    : form.name,
                badge:
                  !form.badge.trim() || form.badge === oldPreset.defaultBadge
                    ? nextPreset.defaultBadge
                    : form.badge,
              });
            }}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
          >
            {SOCIAL_PLATFORM_PRESETS.map((p) => (
              <option key={p.platform} value={p.platform}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            Display Title
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            placeholder={preset.defaultName}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            Handle / Subtitle
          </label>
          <input
            type="text"
            value={form.handle}
            onChange={(e) => onChange({ ...form, handle: e.target.value })}
            placeholder={preset.handlePlaceholder}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            Link URL or @handle
          </label>
          <input
            type="text"
            value={form.url}
            onChange={(e) => onChange({ ...form, url: e.target.value })}
            placeholder={preset.urlPlaceholder}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            Action Badge
          </label>
          <input
            type="text"
            value={form.badge}
            onChange={(e) => onChange({ ...form, badge: e.target.value })}
            placeholder={preset.defaultBadge}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!form.name.trim() && !form.url.trim() && !form.handle.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-teal-600 hover:brightness-110 text-white text-xs font-bold disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{form.editingId ? 'Update Link' : 'Add Link'}</span>
        </button>
      </div>
    </div>
  );
}

interface SocialShareStudioEditorProps {
  config: SocialShareConfig;
  activeLinks: SocialShareLinkItem[];
  defaultCaptionTemplate: string;
  onUpdateConfig: (next: SocialShareConfig) => void;
  canSaveEvent?: boolean;
  savingEvent?: boolean;
  onSaveEvent?: () => void;
  saveStatusMsg?: string | null;
  compact?: boolean;
}

export function SocialShareStudioEditor({
  config,
  activeLinks,
  defaultCaptionTemplate,
  onUpdateConfig,
  canSaveEvent,
  savingEvent,
  onSaveEvent,
  saveStatusMsg,
  compact = false,
}: SocialShareStudioEditorProps) {
  const [composerForm, setComposerForm] = useState<SocialLinkFormState | null>(null);
  const captionAreaRef = useRef<HTMLTextAreaElement>(null);

  const openNewPlatformComposer = (platform: SocialLinkPlatform) => {
    const preset = getSocialPlatformPreset(platform);
    setComposerForm({
      editingId: null,
      platform,
      name: preset.defaultName,
      handle: '',
      url: '',
      badge: preset.defaultBadge,
    });
  };

  const openEditComposer = (item: SocialShareLinkItem) => {
    setComposerForm({
      editingId: item.id,
      platform: item.platform,
      name: item.name,
      handle: item.handle,
      url: item.url,
      badge: item.badge || '',
    });
  };

  const commitLinkForm = () => {
    if (!composerForm) return;
    const preset = getSocialPlatformPreset(composerForm.platform);
    const resolved = resolveSafeSocialLinkUrl(
      composerForm.platform,
      composerForm.url,
      composerForm.handle
    );
    const finalName = composerForm.name.trim() || preset.defaultName;
    const nextItem: SocialShareLinkItem = {
      id: composerForm.editingId || `social_${composerForm.platform}_${Date.now().toString(36)}`,
      platform: composerForm.platform,
      name: finalName,
      handle: resolved.handle || composerForm.handle.trim() || finalName,
      url: resolved.url || composerForm.url.trim(),
      badge: composerForm.badge.trim() || preset.defaultBadge,
      enabled: true,
    };
    const nextLinks = composerForm.editingId
      ? activeLinks.map((l) => (l.id === composerForm.editingId ? { ...l, ...nextItem } : l))
      : [...activeLinks, nextItem];
    onUpdateConfig({ ...config, links: nextLinks });
    setComposerForm(null);
  };

  const handleToggleLink = (id: string) => {
    onUpdateConfig({
      ...config,
      links: activeLinks.map((l) => (l.id === id ? { ...l, enabled: l.enabled === false } : l)),
    });
  };

  const handleDeleteLink = (id: string) => {
    onUpdateConfig({
      ...config,
      links: activeLinks.filter((l) => l.id !== id),
    });
  };

  const insertPlaceholder = (token: string) => {
    const baseText =
      config.captionTemplate !== undefined ? config.captionTemplate : defaultCaptionTemplate;
    const el = captionAreaRef.current;
    if (el) {
      const start = el.selectionStart ?? baseText.length;
      const end = el.selectionEnd ?? start;
      const updated = `${baseText.slice(0, start)}${token}${baseText.slice(end)}`;
      onUpdateConfig({ ...config, captionTemplate: updated });
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 0);
    } else {
      onUpdateConfig({ ...config, captionTemplate: `${baseText}${baseText ? ' ' : ''}${token}` });
    }
  };

  const effectiveCaptionDraft =
    config.captionTemplate !== undefined ? config.captionTemplate : defaultCaptionTemplate;

  return (
    <div className="space-y-4">
      {/* Add Multiple Social Platforms Bar */}
      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-bold uppercase text-cyan-300">
            Add Social Media Link Options
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  ...config,
                  links: DEFAULT_SOCIAL_SHARE_LINKS.map((l) => ({ ...l })),
                })
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-semibold"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore Defaults</span>
            </button>
            <button
              type="button"
              onClick={() => openNewPlatformComposer('custom')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-bold"
            >
              <Plus className="w-3 h-3" />
              <span>Custom Link</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SOCIAL_PLATFORM_PRESETS.filter((p) => p.platform !== 'custom').map((preset) => (
            <button
              key={preset.platform}
              type="button"
              onClick={() => openNewPlatformComposer(preset.platform)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-cyan-950/50 border border-slate-700 hover:border-cyan-500/50 text-[10px] font-semibold text-slate-200 transition-all"
            >
              <SocialPlatformIcon platform={preset.platform} className="w-3 h-3 text-cyan-300" />
              <span>+{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Inline Add / Edit Form */}
      {composerForm && (
        <SocialLinkComposerForm
          form={composerForm}
          onChange={setComposerForm}
          onSave={commitLinkForm}
          onCancel={() => setComposerForm(null)}
        />
      )}

      {/* Existing Links List with Edit / Visibility / Delete Controls (shown in Studio view or compact list) */}
      {compact && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono font-bold uppercase text-slate-400">
            Configured Social Links ({activeLinks.length})
          </div>
          {activeLinks.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
              No social links added yet. Click any platform button above to add links.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {activeLinks.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-slate-900 text-cyan-300 shrink-0">
                      <SocialPlatformIcon platform={item.platform} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold truncate ${
                          item.enabled === false ? 'text-slate-500 line-through' : 'text-white'
                        }`}
                      >
                        {item.name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono truncate">
                        {item.handle} {item.url ? `• ${item.url}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditComposer(item)}
                      title="Edit link"
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleLink(item.id)}
                      title={item.enabled === false ? 'Show link' : 'Hide link'}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
                    >
                      {item.enabled === false ? (
                        <EyeOff className="w-3 h-3 text-slate-500" />
                      ) : (
                        <Eye className="w-3 h-3 text-emerald-300" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLink(item.id)}
                      title="Delete link"
                      className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-800/60 text-rose-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Header & Caption Text Editor Section Below */}
      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-purple-500/30 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-bold uppercase text-purple-300">
            Text Edit Options (Heading, Subtitle &amp; Post Caption)
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateConfig({
                ...config,
                badgeLabel: 'SOCIAL RECOGNITION & TAGGING',
                heading: 'Share Your Achievement & Tag AVEERANEX',
                subtitle:
                  'Tag us in your post or story to get featured across our official community channels!',
                captionTemplate: undefined,
              })
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-semibold"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Text Defaults</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-[10px] font-semibold text-slate-400 mb-1">
              Badge Label
            </label>
            <input
              type="text"
              value={config.badgeLabel ?? 'SOCIAL RECOGNITION & TAGGING'}
              onChange={(e) => onUpdateConfig({ ...config, badgeLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-400 mb-1">
              Section Heading Text
            </label>
            <input
              type="text"
              value={config.heading ?? 'Share Your Achievement & Tag AVEERANEX'}
              onChange={(e) => onUpdateConfig({ ...config, heading: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-400 mb-1">
            Subtitle / Description Text
          </label>
          <input
            type="text"
            value={
              config.subtitle ??
              'Tag us in your post or story to get featured across our official community channels!'
            }
            onChange={(e) => onUpdateConfig({ ...config, subtitle: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-400"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[10px] font-semibold text-slate-300">
              Recommended Post Caption Text (Multi-line Editable)
            </label>
            <div className="flex flex-wrap gap-1">
              {['{name}', '{event}', '{organization}', '{team}', '{certificateId}', '{socialLinks}'].map(
                (tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertPlaceholder(tok)}
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-purple-950/60 border border-slate-700 text-[10px] font-mono text-cyan-300"
                  >
                    +{tok}
                  </button>
                )
              )}
            </div>
          </div>
          <textarea
            ref={captionAreaRef}
            rows={compact ? 5 : 6}
            value={effectiveCaptionDraft}
            onChange={(e) => onUpdateConfig({ ...config, captionTemplate: e.target.value })}
            placeholder="Write or customize your post caption text, social tags, and hashtags..."
            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs leading-relaxed outline-none focus:border-purple-400 resize-y"
          />
        </div>

        {canSaveEvent && onSaveEvent && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">
              {saveStatusMsg || 'Save changes here to publish these social links and caption text for all event attendees.'}
            </span>
            <button
              type="button"
              onClick={onSaveEvent}
              disabled={savingEvent}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:brightness-110 text-white text-xs font-bold shadow disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingEvent ? 'Saving...' : 'Save Links & Text to Event'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
