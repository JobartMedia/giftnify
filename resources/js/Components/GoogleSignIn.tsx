import React from 'react';
import { usePage } from '@inertiajs/react';
import { motion, useReducedMotion } from 'motion/react';
import { GoogleMark } from './contacts/ContactImport';

/** "Continue with Google" + "or" divider, for the sign-in and sign-up pages. */
export function GoogleSignIn({ redirect, label = 'Continue with Google' }: { redirect?: string; label?: string }) {
  const { cms } = usePage().props as any;
  const reduce = useReducedMotion();
  if (!cms?.google_login) return null;
  const href = `/auth/google${redirect && redirect !== '/' ? `?redirect=${encodeURIComponent(redirect)}` : ''}`;
  return (
    <div>
      <motion.a href={href} whileHover={reduce ? undefined : { y: -2 }} whileTap={reduce ? undefined : { scale: 0.98 }}
        className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-full border border-line bg-white px-5 text-[15px] font-extrabold text-ink shadow-soft transition-shadow hover:shadow-glow">
        <GoogleMark className="size-5" /> {label}
      </motion.a>
      <div className="my-6 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-ink-soft" role="separator">
        <span className="h-px flex-1 bg-line" /> or use your email <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
