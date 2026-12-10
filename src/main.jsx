import React, { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import './index.css';

function RootShell() {
  const [swCached, setSwCached] = useState(() => {
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        return Boolean(navigator.serviceWorker.controller);
      }
    } catch {
      // Ignore restricted ServiceWorker access
    }
    return false;
  });

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined;
    }

    let updateSW;
    try {
      updateSW = registerSW({
        immediate: true,
        onOfflineReady() {
          setSwCached(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration?.active) {
            setSwCached(true);
          }
        },
      });

      navigator.serviceWorker.ready
        .then(() => setSwCached(true))
        .catch(() => {});
    } catch {
      // Ignore Service Worker registration failures in unsupported contexts
    }

    return () => {
      void updateSW;
    };
  }, []);

  return <App swCached={swCached} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootShell />
  </StrictMode>
);
