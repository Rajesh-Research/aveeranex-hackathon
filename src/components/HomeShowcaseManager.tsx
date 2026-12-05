'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { PublicShowcaseEvent, normalizeEventName } from '@/lib/eventStatus';

interface HomeShowcaseManagerProps {
  onChanged?: () => void;
}

export default function HomeShowcaseManager({ onChanged }: HomeShowcaseManagerProps) {
  const [visibleItems, setVisibleItems] = useState<PublicShowcaseEvent[]>([]);
  const [hiddenItems, setHiddenItems] = useState<PublicShowcaseEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchShowcase = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/home-showcase', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load Home Screen showcase configuration.');
      }
      setVisibleItems(Array.isArray(data.visibleItems) ? data.visibleItems : []);
      setHiddenItems(Array.isArray(data.hiddenItems) ? data.hiddenItems : []);
    } catch (err: any) {
      setBannerMsg({
        type: 'error',
        text: err?.message || 'Unable to load Home Screen boxes.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShowcase();
  }, [fetchShowcase]);

  const persistOrder = async (
    nextVisible: PublicShowcaseEvent[],
    currentHidden: PublicShowcaseEvent[]
  ) => {
    const prevVisible = visibleItems;
    setVisibleItems(nextVisible);
    setSavingKey('__ORDER__');
    setBannerMsg(null);
    try {
      const orderedItems = [
        ...nextVisible.map((item, idx) => ({
          eventKey: item.eventKey || normalizeEventName(item.name),
          eventName: item.name,
          visibleOnHome: true,
          sortOrder: idx,
        })),
        ...currentHidden.map((item) => ({
          eventKey: item.eventKey || normalizeEventName(item.name),
          eventName: item.name,
          visibleOnHome: false,
          sortOrder: 9999,
        })),
      ];

      const res = await fetch('/api/admin/home-showcase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_ORDER',
          orderedItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save Home Screen box order.');
      }
      setVisibleItems(Array.isArray(data.visibleItems) ? data.visibleItems : nextVisible);
      setHiddenItems(Array.isArray(data.hiddenItems) ? data.hiddenItems : currentHidden);
      setBannerMsg({
        type: 'success',
        text: data.message || 'Home Screen display order updated!',
      });
      onChanged?.();
    } catch (err: any) {
      setVisibleItems(prevVisible);
      setBannerMsg({
        type: 'error',
        text: err?.message || 'Could not save order.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleMove = (index: number, direction: 'UP' | 'DOWN' | 'TOP') => {
    if (visibleItems.length < 2) return;
    let targetIndex = index;
    if (direction === 'TOP') targetIndex = 0;
    else if (direction === 'UP') targetIndex = Math.max(0, index - 1);
    else if (direction === 'DOWN') targetIndex = Math.min(visibleItems.length - 1, index + 1);

    if (targetIndex === index) return;
    const next = [...visibleItems];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    persistOrder(next, hiddenItems);
  };

  const handleDrop = (targetIndex: number) => {
    if (draggingIndex === null || draggingIndex === targetIndex) {
      setDraggingIndex(null);
      setDragOverIndex(null);
      return;
    }
    const next = [...visibleItems];
    const [moved] = next.splice(draggingIndex, 1);
    next.splice(targetIndex, 0, moved);
    setDraggingIndex(null);
    setDragOverIndex(null);
    persistOrder(next, hiddenItems);
  };

  const handleToggleVisibility = async (
    item: PublicShowcaseEvent,
    showOnHome: boolean,
    approveFirst: boolean = false
  ) => {
    const key = item.eventKey || normalizeEventName(item.name);
    setSavingKey(key);
    setBannerMsg(null);
    try {
      const res = await fetch('/api/admin/home-showcase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'TOGGLE_VISIBILITY',
          eventKey: key,
          eventName: item.name,
          visibleOnHome: showOnHome,
          ...(approveFirst && item.hostUserId ? { approveHostUserId: item.hostUserId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update Home Screen visibility.');
      }
      setVisibleItems(Array.isArray(data.visibleItems) ? data.visibleItems : []);
      setHiddenItems(Array.isArray(data.hiddenItems) ? data.hiddenItems : []);
      setBannerMsg({
        type: 'success',
        text: data.message || 'Home Screen visibility updated!',
      });
      onChanged?.();
    } catch (err: any) {
      setBannerMsg({
        type: 'error',
        text: err?.message || 'Error updating visibility.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleCertGeneration = async (item: PublicShowcaseEvent) => {
    const key = item.eventKey || normalizeEventName(item.name);
    const nextEnabled = !Boolean(item.certificatesEnabled);
    setSavingKey(key);
    setBannerMsg(null);
    try {
      const res = await fetch('/api/event/certificate-visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventKey: key,
          eventName: item.name,
          certificatesEnabled: nextEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update certificate visibility.');
      }
      setBannerMsg({
        type: 'success',
        text:
          data.message ||
          (nextEnabled
            ? `Enabled participant certificates for "${item.name}".`
            : `Disabled participant certificates for "${item.name}".`),
      });
      await fetchShowcase();
      onChanged?.();
    } catch (err: any) {
      setBannerMsg({
        type: 'error',
        text: err?.message || 'Error updating certificate visibility.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleResetOrder = async () => {
    setSavingKey('__RESET__');
    setBannerMsg(null);
    try {
      const res = await fetch('/api/admin/home-showcase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RESET_ORDER' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset order.');
      }
      setVisibleItems(Array.isArray(data.visibleItems) ? data.visibleItems : []);
      setHiddenItems(Array.isArray(data.hiddenItems) ? data.hiddenItems : []);
      setBannerMsg({
        type: 'success',
        text: data.message || 'Reset to automatic date order.',
      });
      onChanged?.();
    } catch (err: any) {
      setBannerMsg({
        type: 'error',
        text: err?.message || 'Error resetting order.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Manager Header */}
      <div className="bg-gradient-to-r from-orange-950/35 via-slate-900 to-cyan-950/30 border border-orange-500/35 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 font-mono text-[10px] font-bold uppercase">
              <LayoutGrid className="w-3.5 h-3.5" />
              Super Admin Showcase Control
            </span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[10px] font-bold">
              {visibleItems.length} Live on Home
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[10px] font-bold">
              {hiddenItems.length} Hidden / Available
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white">
            Home Screen Advertisement Boxes Manager
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Push approved events onto the public Home Screen, remove unwanted boxes from display without deleting event data, or drag and reorder cards to organize what visitors see first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={savingKey !== null || loading}
            onClick={handleResetOrder}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>Reset Default Order</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={fetchShowcase}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF5722] to-amber-500 hover:brightness-110 text-white text-xs font-bold shadow transition-all"
          >
            <span>View Live Home Screen</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {bannerMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{bannerMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-slate-400 hover:text-white font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION 1: CURRENTLY VISIBLE ON HOME SCREEN */}
      <div className="bg-aveeranex-card/60 border border-aveeranex-border/60 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-400" />
              <span>Currently Visible on Home Screen ({visibleItems.length})</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Drag handles or use Move Up / Move Down / Pin to Top to reorganize display order on the Home Screen. Changes go live immediately.
            </p>
          </div>
          {savingKey === '__ORDER__' && (
            <span className="text-xs font-mono text-amber-300 animate-pulse">
              Saving layout order...
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400 font-mono">
            Loading live Home Screen boxes...
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="py-10 text-center rounded-xl bg-slate-950/70 border border-dashed border-slate-800 space-y-2">
            <div className="text-sm font-bold text-slate-300">
              No Event Boxes Are Currently Visible on Home Screen
            </div>
            <p className="text-xs text-slate-500">
              Push any event from Section 2 below to feature it on the Home Screen.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleItems.map((item, idx) => {
              const key = item.eventKey || normalizeEventName(item.name);
              const isBusy = savingKey === key || savingKey === '__ORDER__' || savingKey === '__RESET__';
              const isDragging = draggingIndex === idx;
              const isDragOver = dragOverIndex === idx && draggingIndex !== idx;

              return (
                <div
                  key={item.id || key}
                  draggable
                  onDragStart={() => setDraggingIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={() => handleDrop(idx)}
                  onDragEnd={() => {
                    setDraggingIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`p-4 rounded-2xl border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isDragging
                      ? 'opacity-50 border-orange-400 bg-orange-950/20'
                      : isDragOver
                      ? 'border-cyan-400 bg-cyan-950/25 ring-1 ring-cyan-400/60'
                      : 'bg-slate-950/85 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                      title="Drag to reorder"
                    >
                      <GripVertical className="w-4 h-4" />
                    </div>

                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500/25 to-cyan-500/20 border border-orange-500/40 text-white font-mono font-extrabold text-xs flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </div>

                    {item.bannerUrl && (
                      <img
                        src={item.bannerUrl}
                        alt={item.name}
                        className="w-16 h-11 rounded-lg object-cover border border-slate-800 hidden sm:block shrink-0"
                      />
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.status === 'LIVE' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/40 text-orange-300 font-mono font-bold text-[10px] uppercase">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#FF5722]" />
                            LIVE EDITION
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono font-bold text-[10px] uppercase">
                            <CheckCircle2 className="w-3 h-3" />
                            COMPLETED EDITION
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono font-bold text-[10px] uppercase">
                          {item.eventType}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono font-bold text-[10px] uppercase border ${
                            item.certificatesEnabled
                              ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                              : 'bg-slate-800/90 border-slate-700 text-slate-400'
                          }`}
                        >
                          <Award className="w-3 h-3" />
                          <span>{item.certificatesEnabled ? 'Certs: Enabled' : 'Certs: Disabled'}</span>
                        </span>
                      </div>

                      <div className="text-sm sm:text-base font-extrabold text-white truncate">
                        {item.name}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                          <span>
                            {item.organization}
                            {item.hostName ? ` • ${item.hostName}` : ''}
                          </span>
                        </span>
                        {item.dates && (
                          <span className="inline-flex items-center gap-1 text-slate-300">
                            <Calendar className="w-3.5 h-3.5 text-orange-400" />
                            <span>{item.dates}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono text-slate-400">
                          <Users className="w-3.5 h-3.5 text-emerald-400" />
                          <span>
                            {item.participantCount} Reg &bull; {item.approvedCertCount} Certs
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {idx > 0 && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMove(idx, 'TOP')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[11px] font-semibold disabled:opacity-40"
                      >
                        Pin to Top
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy || idx === 0}
                      onClick={() => handleMove(idx, 'UP')}
                      title="Move Up"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || idx === visibleItems.length - 1}
                      onClick={() => handleMove(idx, 'DOWN')}
                      title="Move Down"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleCertGeneration(item)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all disabled:opacity-50 ${
                        item.certificatesEnabled
                          ? 'bg-purple-950/70 hover:bg-purple-900 text-purple-200 border-purple-700/60'
                          : 'bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 border-emerald-700/60'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{item.certificatesEnabled ? 'Disable Certs' : 'Enable Certs'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleVisibility(item, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-700/60 text-xs font-bold transition-all disabled:opacity-50"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>{savingKey === key ? 'Removing...' : 'Remove from Home'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: REMOVED / AVAILABLE TO PUSH TO HOME SCREEN */}
      <div className="bg-aveeranex-card/50 border border-aveeranex-border/60 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="border-b border-slate-800 pb-3">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-slate-400" />
            <span>Removed / Available to Push to Home Screen ({hiddenItems.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Events removed from the Home Screen or awaiting approval appear here. Push any event back onto the Home Screen whenever needed.
          </p>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-500 font-mono">
            Checking hidden &amp; pending events...
          </div>
        ) : hiddenItems.length === 0 ? (
          <div className="py-6 text-center rounded-xl bg-slate-950/50 border border-slate-800 text-xs text-slate-500">
            All approved hosted events are currently visible on the Home Screen.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {hiddenItems.map((item) => {
              const key = item.eventKey || normalizeEventName(item.name);
              const isBusy = savingKey === key || savingKey === '__ORDER__' || savingKey === '__RESET__';
              const isApproved = Boolean(item.isApproved);

              return (
                <div
                  key={item.id || key}
                  className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {isApproved ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[10px] font-bold uppercase">
                          <EyeOff className="w-3 h-3 text-rose-400" />
                          Hidden from Home
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold uppercase">
                          <Clock className="w-3 h-3" />
                          Pending Event Approval
                        </span>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono font-bold text-[10px] uppercase">
                          {item.eventType}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono font-bold text-[10px] uppercase border ${
                            item.certificatesEnabled
                              ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                              : 'bg-slate-800/90 border-slate-700 text-slate-400'
                          }`}
                        >
                          <Award className="w-3 h-3" />
                          <span>{item.certificatesEnabled ? 'Certs: Enabled' : 'Certs: Disabled'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="text-sm font-extrabold text-white">{item.name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>
                        Hosted by {item.organization}
                        {item.hostName ? ` (${item.hostName})` : ''}
                      </span>
                    </div>
                    {item.dates && (
                      <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                        <span>{item.dates}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-slate-500">
                      {item.participantCount} Reg &bull; {item.approvedCertCount} Certs
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleCertGeneration(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all disabled:opacity-50 ${
                          item.certificatesEnabled
                            ? 'bg-purple-950/70 hover:bg-purple-900 text-purple-200 border-purple-700/60'
                            : 'bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 border-emerald-700/60'
                        }`}
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{item.certificatesEnabled ? 'Disable Certs' : 'Enable Certs'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleVisibility(item, true, !isApproved)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-50 ${
                          isApproved
                            ? 'bg-gradient-to-r from-aveeranex-teal to-aveeranex-cyan text-slate-950 hover:brightness-110'
                            : 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:brightness-110'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>
                          {savingKey === key
                            ? 'Updating...'
                            : isApproved
                            ? 'Push to Home Screen'
                            : 'Approve & Push to Home'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
