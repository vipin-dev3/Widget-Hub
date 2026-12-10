import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Database, Layers } from 'lucide-react';
import { WIDGET_REGISTRY } from '../core/widgetRegistry';
import {
  getAllWidgetSummaries,
  getStorageStats,
  getWidgetState,
  subscribeToStorage,
} from '../core/db';

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function resolveWidgetSummary(widget, rawState, pushedSummary) {
  if (typeof widget.getSummary === 'function') {
    return widget.getSummary(rawState);
  }
  if (typeof pushedSummary === 'string' && pushedSummary.trim()) {
    return {
      badge: pushedSummary,
      detail: widget.category,
      highlight: false,
    };
  }
  if (pushedSummary && typeof pushedSummary === 'object') {
    return {
      badge: pushedSummary.badge || pushedSummary.text || 'Ready',
      detail: pushedSummary.detail || widget.category,
      highlight: Boolean(pushedSummary.highlight),
    };
  }
  return { badge: 'Ready', detail: widget.category, highlight: false };
}

export default function WidgetHubGrid({ onSelectWidget, onOpenBackup }) {
  const [states, setStates] = useState({});
  const [pushedSummaries, setPushedSummaries] = useState({});
  const [stats, setStats] = useState({ widgetCount: 0, payloadBytes: 0 });
  const [, setTick] = useState(0);

  const refreshSummaries = useCallback(async () => {
    try {
      const [entries, pushedMap, nextStats] = await Promise.all([
        Promise.all(
          WIDGET_REGISTRY.map(async (widget) => {
            const state = await getWidgetState(
              widget.id,
              widget.defaultState ?? null
            );
            return [widget.id, state];
          })
        ),
        getAllWidgetSummaries(),
        getStorageStats(),
      ]);

      setStates(Object.fromEntries(entries));
      setPushedSummaries(pushedMap || {});
      setStats(nextStats);
    } catch {
      // Prevent unhandled IndexedDB errors in restricted contexts
    }
  }, []);

  useEffect(() => {
    refreshSummaries();
    const unsubscribe = subscribeToStorage(() => {
      refreshSummaries();
    });
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 1000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [refreshSummaries]);

  return (
    <div className="space-y-6">
      {/* Editorial Intro Masthead */}
      <section className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2410c]">
              Studio Index
            </span>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
              Modular Offline Utilities
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#6b7280]">
              Self-contained micro-apps running locally in your browser with
              isolated IndexedDB storage and zero network dependency.
            </p>
          </div>
          <div className="hidden sm:flex flex-col items-end text-right shrink-0">
            <span className="mono-numeric text-xs font-medium text-[#111827]">
              {WIDGET_REGISTRY.length} Modules
            </span>
            <span className="mono-numeric mt-0.5 text-[11px] text-[#6b7280]">
              {formatBytes(stats.payloadBytes)} stored
            </span>
          </div>
        </div>
      </section>

      {/* 1-to-2 Column Editorial Widget Grid */}
      <section aria-label="Registered Widgets">
        <div className="mb-3 flex items-center justify-between px-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Installed Modules
          </span>
          <span className="mono-numeric text-[11px] text-[#6b7280]">
            TAP TO OPEN
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {WIDGET_REGISTRY.map((widget, index) => {
            const Icon = widget.icon;
            const code = widget.code || String(index + 1).padStart(2, '0');
            const rawState = states[widget.id] ?? widget.defaultState ?? null;
            const summary = resolveWidgetSummary(
              widget,
              rawState,
              pushedSummaries[widget.id]
            );

            return (
              <button
                key={widget.id}
                type="button"
                onClick={() => onSelectWidget(widget.id)}
                className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-5 text-left transition-colors hover:border-[#111827] active:bg-[#f8f9fa] cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] text-[#111827] group-hover:border-[#c2410c] group-hover:text-[#c2410c] transition-colors">
                        {Icon ? <Icon className="h-5 w-5" /> : null}
                      </div>
                      <div>
                        <span className="mono-numeric block text-[11px] font-medium text-[#6b7280]">
                          {code} · {String(widget.category || 'Utility').toUpperCase()}
                        </span>
                        <h3 className="text-base font-bold tracking-tight text-[#111827]">
                          {widget.title}
                        </h3>
                      </div>
                    </div>

                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#6b7280] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#c2410c]" />
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#6b7280]">
                    {widget.subtitle}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#e5e7eb] pt-3">
                  <span
                    className={`mono-numeric inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      summary.highlight
                        ? 'border-[#c2410c]/40 bg-[#c2410c]/10 text-[#c2410c]'
                        : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#111827]'
                    }`}
                  >
                    {summary.badge}
                  </span>
                  <span className="truncate text-[11px] text-[#6b7280]">
                    {summary.detail}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Studio Telemetry & Backup Bar */}
      <section className="flex flex-col justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] text-[#111827]">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#111827]">
              IndexedDB Isolated Vault
            </p>
            <p className="mono-numeric text-[11px] text-[#6b7280]">
              {WIDGET_REGISTRY.length} active modules ·{' '}
              {formatBytes(stats.payloadBytes)} JSON footprint
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenBackup}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 text-xs font-semibold text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
        >
          <Database className="h-3.5 w-3.5 text-[#c2410c]" />
          Export / Restore Backup
        </button>
      </section>
    </div>
  );
}
