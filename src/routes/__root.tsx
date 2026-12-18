import { THEME_BOOT_SCRIPT } from "@/components/giftnify/theme/ThemeToggle";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useNavigate,
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { getToken, onAuthChange } from "@/lib/api";
import { claimPending } from "@/components/giftnify/whisper/WhisperLink";
import { claimWhispers } from "@/lib/whisperLink.functions";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  // Branded 404 (matches the website's errors/404 page): reasons, then home in 10s.
  const navigate = useNavigate();
  const [secs, setSecs] = useState(10);
  const [stay, setStay] = useState(false);
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  useEffect(() => {
    if (stay) return;
    const t = setInterval(() => setSecs((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [stay]);
  useEffect(() => { if (secs === 0 && !stay) navigate({ to: "/" }); }, [secs, stay, navigate]);
  const isWhisper = path.startsWith("/w/");
  const isGift = path.startsWith("/gift/");
  const title = isWhisper ? "This whisper link isn't here" : isGift ? "We couldn't find this gift" : "This page wandered off";
  const lead = isWhisper ? "Nobody on Giftnify has this whisper link right now." : isGift ? "This gift link doesn't open a gift. A missing character breaks it." : "The page you're looking for doesn't exist or has moved.";
  const reasons = isWhisper
    ? ["The person changed their username, so their link changed too", "There's a typo in the link", "The account was closed"]
    : isGift
      ? ["The link was cut off when it was copied or forwarded", "The sender cancelled the gift before it was paid", "It was a preview link that has expired"]
      : ["The link has a typo", "The page was moved or renamed", "You followed an old link"];
  return (
    <div className="grid min-h-[100dvh] place-items-center px-5 py-8 text-white" style={{ background: "radial-gradient(60% 45% at 50% 0%,rgba(229,0,125,.55),transparent 70%),radial-gradient(40% 35% at 85% 100%,rgba(255,181,71,.22),transparent 70%),#1A0612" }}>
      <div className="w-full max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-2.5 font-display text-[22px] font-extrabold tracking-tight">
          <img src="/icons/icon-192.png?v=3d" alt="" className="size-9 rounded-[10px]" /> Giftnify
        </Link>
        <p aria-hidden className="mt-8 bg-gradient-to-br from-[#FFD27A] via-[#FF5DAA] to-[#B98CFF] bg-clip-text font-display text-[7.5rem] font-extrabold leading-[.9] tracking-tighter text-transparent">404</p>
        <h1 className="mt-4 font-display text-[1.75rem] font-extrabold leading-tight">{title}</h1>
        <p className="mx-auto mt-2.5 max-w-sm text-white/75">{lead}</p>
        <ul className="mt-5 rounded-[1.25rem] bg-white/[0.06] p-4 text-left ring-1 ring-inset ring-white/10">
          <li className="mb-1 text-xs font-extrabold uppercase tracking-widest text-[#FFD27A]">This can happen when</li>
          {reasons.map((r) => (
            <li key={r} className="mt-2 flex gap-2.5 text-sm text-white/80"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#FF5DAA]" />{r}</li>
          ))}
        </ul>
        <div className="mt-6 grid gap-2.5">
          <Link to="/" className="flex h-14 items-center justify-center rounded-full bg-gradient-to-r from-[#FFD27A] to-[#FF9A3D] font-extrabold text-[#2A0B1F]">Take me home</Link>
          <button type="button" onClick={() => (window.history.length > 1 ? window.history.back() : navigate({ to: "/" }))} className="h-14 rounded-full bg-white/[0.08] font-extrabold ring-1 ring-inset ring-white/15">Go back</button>
        </div>
        <p className="mt-4 text-[13px] text-white/55" aria-live="polite">
          {stay ? "Okay, staying here." : <>Taking you home in {secs}s · <button type="button" onClick={() => setStay(true)} className="underline">Stay here</button></>}
        </p>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-input bg-background px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Giftnify — More than a gift. It's a feeling." },
      { name: "description", content: "Mystery reveal gifts and AI gift recommendations." },
      { name: "theme-color", content: "#ffffff" },
      { property: "og:site_name", content: "Giftnify" },
      { property: "og:title", content: "Giftnify — More than a gift. It's a feeling." },
      { property: "og:description", content: "Mystery reveal gifts and AI gift recommendations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Giftnify" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      // Fonts ship with the app (public-app/fonts, declared in styles.css): no wait on Google.
      { rel: "preload", href: "/fonts/manrope.woff2?v=1", as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "preload", href: "/fonts/bricolage.woff2?v=1", as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Optional runtime settings for the phone app (which website to talk to). Must load before the app. */}
        <script src="/config.js" />
        {/* Light/dark: apply the saved choice before anything paints. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  // Signing in or out anywhere in the app refreshes what every page shows.
  useEffect(() => {
    const claim = () => { if (getToken()) claimPending(claimWhispers).then((n) => { if (n.length) toast.success(`Your whisper to @${n[0]} is linked to you. We'll tell you when they react.`); }); };
    claim();
    const off = onAuthChange((event) => { if (event !== "SIGNED_OUT") claim(); });
    return () => { off(); };
  }, []);
  useEffect(() => { const off = onAuthChange((event) => {
    router.invalidate();
    if (event === "SIGNED_OUT") queryClient.clear();
    else void queryClient.invalidateQueries();
  }); return () => { off(); }; }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
