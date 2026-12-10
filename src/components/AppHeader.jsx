import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  WifiOff,
} from 'lucide-react';

export default function AppHeader({
  activeWidget,
  onBackToHub,
  isOnline,
  swCached,
  canInstall,
  onInstallClick,
  onOpenBackup,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#e5e7eb] bg-[#f8f9fa]">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {activeWidget ? (
            <button
              type="button"
              onClick={onBackToHub}
              aria-label="Back to Widget Hub"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#ffffff] text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#ffffff]">
              <span className="text-xs font-bold tracking-tight text-[#111827]">
                PV
              </span>
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {activeWidget && activeWidget.code && (
                <span className="mono-numeric text-[11px] font-medium text-[#c2410c]">
                  {activeWidget.code}
                </span>
              )}
              <h1 className="truncate text-base font-bold tracking-tight text-[#111827] sm:text-lg">
                {activeWidget ? activeWidget.title : 'PocketVault'}
              </h1>
            </div>
            <p className="truncate text-[11px] font-medium text-[#6b7280]">
              {activeWidget
                ? activeWidget.category
                : 'Offline Modular Widget Studio'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Offline Ready / Cached Status Indicator Pill */}
          <div
            title={
              isOnline
                ? swCached
                  ? 'App shell & assets precached for offline use'
                  : 'Online (local IndexedDB storage active)'
                : 'Operating 100% offline from local cache'
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-[#15803d]/25 bg-[#15803d]/10 px-2.5 py-1 text-[11px] font-semibold text-[#15803d]"
          >
            {isOnline ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden xs:inline sm:inline">
              {!isOnline
                ? 'Offline Mode'
                : swCached
                ? 'Offline Cached'
                : 'Local Vault'}
            </span>
          </div>

          {canInstall && (
            <button
              type="button"
              onClick={onInstallClick}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#c2410c] px-3 text-xs font-semibold text-[#ffffff] hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenBackup}
            aria-label="Backup & Storage"
            title="Backup & Restore JSON Vault"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#ffffff] text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
          >
            <Database className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
