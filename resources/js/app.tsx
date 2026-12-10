import './bootstrap';
import '../css/app.css';

import { createRoot } from 'react-dom/client';
import { createInertiaApp } from '@inertiajs/react';
import { Toaster } from 'sonner';
import { InstallGate } from './Components/InstallGate';

const appName = import.meta.env.VITE_APP_NAME || 'Giftnify';

createInertiaApp({
  title: (title) => title ? `${title} — ${appName}` : appName,
  // Each page loads on demand, so visitors download only what they open.
  resolve: (name) => {
    const pages = import.meta.glob('./Pages/**/*.tsx');
    const page = pages[`./Pages/${name}.tsx`];
    if (!page) {
      throw new Error(`Page ${name} not found in Pages directory`);
    }
    // Every page sits behind the install gate (it lets the installed app, staff and open pages through).
    return (page() as Promise<any>).then((mod) => {
      const Inner = mod.default.layout;
      mod.default.layout = (p: any) => <InstallGate>{Inner ? (typeof Inner === 'function' ? Inner(p) : p) : p}</InstallGate>;
      return mod;
    });
  },
  setup({ el, App, props }) {
    const root = createRoot(el);
    // Fade out the instant loading screen (app.blade.php) once the first page has painted.
    // (A timer too, because browsers pause animation frames in windows that aren't in front.)
    const hideBoot = () => {
      const boot = document.getElementById('gn-boot');
      if (boot && !boot.classList.contains('gn-gone')) { boot.classList.add('gn-gone'); setTimeout(() => boot.remove(), 300); }
    };
    requestAnimationFrame(() => requestAnimationFrame(hideBoot));
    setTimeout(hideBoot, 600);
    root.render(
      <>
        <App {...props} />
        <Toaster position="top-center" richColors theme="light" toastOptions={{ style: { borderRadius: 16, fontFamily: 'Manrope, sans-serif' } }} />
      </>
    );
  },
  progress: {
    color: '#E5007D',
    showSpinner: false,
  },
});

// Installable app: register the service worker (static files only; data always live).
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
