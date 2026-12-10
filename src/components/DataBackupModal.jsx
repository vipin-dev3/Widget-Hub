import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  exportAllData,
  getStorageStats,
  importAllData,
} from '../core/db';

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DataBackupModal({ isOpen, onClose }) {
  const [stats, setStats] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    getStorageStats().then(setStats);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExport = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const data = await exportAllData();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pocketvault-backup-${dateStr}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        type: 'success',
        message: `Exported ${Object.keys(data.widgets).length} widget stores to JSON.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to export backup.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFeedback(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = await importAllData(parsed, { replaceExisting: true });
      const nextStats = await getStorageStats();
      setStats(nextStats);
      setFeedback({
        type: 'success',
        message: `Restored ${result.importedWidgets.length} widget store(s) from backup.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Invalid backup JSON file.',
      });
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-[#e5e7eb] bg-[#ffffff] p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e5e7eb] pb-3.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2410c]">
              Data Portability
            </span>
            <h2
              id="backup-modal-title"
              className="mt-0.5 text-lg font-bold tracking-tight text-[#111827]"
            >
              Vault Backup & Restore
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e5e7eb] text-[#6b7280] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Storage Telemetry */}
          <div className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
              <HardDrive className="h-4 w-4 text-[#c2410c]" />
              <span>Local IndexedDB Snapshot</span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="block text-[11px] text-[#6b7280]">
                  Saved Stores
                </span>
                <span className="mono-numeric font-semibold text-[#111827]">
                  {stats ? stats.widgetCount : '—'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#6b7280]">
                  Export Payload
                </span>
                <span className="mono-numeric font-semibold text-[#111827]">
                  {stats ? formatBytes(stats.payloadBytes) : '—'}
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#6b7280]">
            All widget data lives strictly on your device. Export a portable
            JSON archive before clearing browser data or migrating to a new
            phone.
          </p>

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                feedback.type === 'success'
                  ? 'border-[#15803d]/30 bg-[#15803d]/10 text-[#15803d]'
                  : 'border-[#c2410c]/40 bg-[#c2410c]/10 text-[#c2410c]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span className="font-medium">{feedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#c2410c] px-4 text-xs font-semibold text-[#ffffff] hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Export JSON
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#e5e7eb] bg-[#ffffff] px-4 text-xs font-semibold text-[#111827] hover:border-[#111827] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              Import JSON
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
