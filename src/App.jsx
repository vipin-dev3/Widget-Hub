import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AppHeader from './components/AppHeader';
import WidgetHubGrid from './components/WidgetHubGrid';
import DataBackupModal from './components/DataBackupModal';
import { getWidgetById } from './core/widgetRegistry';
import { setWidgetSummary, subscribeToStorage } from './core/db';
import { consumePendingNativeWidgetRoute } from './core/nativeWidgetBridge';
import { syncAllHomeScreenWidgets } from './core/widgetSync';

function readWidgetIdFromUrl() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('widget');
}

export default function App({ swCached = false }) {
  const [activeWidgetId, setActiveWidgetId] = useState(() =>
    readWidgetIdFromUrl()
  );
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [importRevision, setImportRevision] = useState(0);

  const activeWidget = useMemo(
    () => (activeWidgetId ? getWidgetById(activeWidgetId) : null),
    [activeWidgetId]
  );

  // Keep URL (?widget=<id>) and browser history synchronized
  const navigateToWidget = useCallback((widgetId) => {
    const url = new URL(window.location.href);
    if (widgetId) {
      url.searchParams.set('widget', widgetId);
    } else {
      url.searchParams.delete('widget');
    }
    window.history.pushState({ widgetId }, '', url.toString());
    setActiveWidgetId(widgetId || null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveWidgetId(readWidgetIdFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Capture Android Chrome / Desktop PWA install prompt safely
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleBeforeInstall = (e) => {
      try {
        if (typeof e?.preventDefault === 'function') {
          e.preventDefault();
        }
        setDeferredPrompt(e);
      } catch {
        // Ignore unsupported install prompt environments
      }
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Remount active widget cleanly if a full JSON backup import occurs & re-sync all Android home widgets
  useEffect(() => {
    syncAllHomeScreenWidgets();

    const unsub = subscribeToStorage((detail) => {
      if (detail?.widgetId === null) {
        setImportRevision((r) => r + 1);
        syncAllHomeScreenWidgets();
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncAllHomeScreenWidgets();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncAllHomeScreenWidgets);

    return () => {
      unsub();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncAllHomeScreenWidgets);
    };
  }, []);

  // Handle deep-links from Android Home Screen AppWidget taps
  useEffect(() => {
    consumePendingNativeWidgetRoute().then((widgetId) => {
      if (widgetId) {
        navigateToWidget(widgetId);
      }
    });

    const onNativeWidgetEvent = (event) => {
      const widgetId = event?.detail?.widgetId || event?.widgetId;
      if (widgetId) {
        navigateToWidget(widgetId);
      }
    };
    window.addEventListener('pocketvaultOpenWidget', onNativeWidgetEvent);
    return () => {
      window.removeEventListener('pocketvaultOpenWidget', onNativeWidgetEvent);
    };
  }, [navigateToWidget]);

  const handleInstallClick = async () => {
    if (!deferredPrompt || typeof deferredPrompt.prompt !== 'function') return;
    try {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      // Ignore install prompt cancellation/errors
    } finally {
      setDeferredPrompt(null);
    }
  };

  const handleUpdateSummary = useCallback((widgetId, summary) => {
    if (!widgetId) return;
    setWidgetSummary(widgetId, summary).catch(() => {});
  }, []);

  const ActiveWidgetComponent = activeWidget?.component || null;

  return (
    <div className="min-h-dvh bg-[#f8f9fa] text-[#111827] flex flex-col">
      <AppHeader
        activeWidget={activeWidget}
        onBackToHub={() => navigateToWidget(null)}
        isOnline={isOnline}
        swCached={swCached}
        canInstall={Boolean(deferredPrompt)}
        onInstallClick={handleInstallClick}
        onOpenBackup={() => setBackupOpen(true)}
      />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 sm:px-6 sm:py-7">
        {ActiveWidgetComponent ? (
          <ActiveWidgetComponent
            key={`${activeWidget.id}-${importRevision}`}
            widgetId={activeWidget.id}
            onUpdateSummary={(summary) =>
              handleUpdateSummary(activeWidget.id, summary)
            }
          />
        ) : (
          <WidgetHubGrid
            onSelectWidget={navigateToWidget}
            onOpenBackup={() => setBackupOpen(true)}
          />
        )}
      </main>

      <DataBackupModal
        isOpen={backupOpen}
        onClose={() => setBackupOpen(false)}
      />
    </div>
  );
}
