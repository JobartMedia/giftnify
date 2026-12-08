import React from 'react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { Glyph, type GlyphName } from '../icons/Glyph';

/**
 * Shared motion helpers. Every animation respects "reduce motion".
 * Framework-free; keep both copies identical:
 *   resources/js/Components/motion/Motion.tsx
 *   src/components/giftnify/motion/Motion.tsx
 */

const EASE = [0.22, 1, 0.36, 1] as const;

/** Fades and lifts its children in when scrolled into view. */
export function Reveal({ children, delay = 0, y = 24, className, as = 'div' }: {
  children: React.ReactNode; delay?: number; y?: number; className?: string; as?: 'div' | 'section' | 'li';
}) {
  const reduce = useReducedMotion();
  const M = motion[as];
  return (
    <M className={className} initial={reduce ? false : { opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, ease: EASE, delay }}>
      {children}
    </M>
  );
}

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item: Variants = { hidden: { opacity: 0, y: 18, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, ease: EASE } } };

/** A list whose items cascade in, one after another. */
export function Stagger({ children, className, as = 'ul' }: { children: React.ReactNode; className?: string; as?: 'ul' | 'ol' | 'div' }) {
  const reduce = useReducedMotion();
  const M = motion[as];
  return (
    <M className={className} variants={list} initial={reduce ? false : 'hidden'} whileInView="show" viewport={{ once: true, margin: '-40px' }}>
      {children}
    </M>
  );
}
export function StaggerItem({ children, className, as = 'li' }: { children: React.ReactNode; className?: string; as?: 'li' | 'div' }) {
  const M = motion[as];
  return <M className={className} variants={item}>{children}</M>;
}

/** Glyph that bobs gently, for heroes and empty states. */
export function FloatGlyph({ name, size = 48, delay = 0, className }: { name: GlyphName; size?: number; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span aria-hidden className={`inline-block ${className ?? ''}`}
      animate={reduce ? undefined : { y: [0, -8, 0], rotate: [0, -4, 0] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay }}>
      <Glyph name={name} size={size} />
    </motion.span>
  );
}

/** Message bubbles that drift up and fade, cycling through short lines. */
export function WhisperBubbles({ lines, className }: { lines: { text: string; icon: GlyphName }[]; className?: string }) {
  const reduce = useReducedMotion();
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % lines.length), 2600);
    return () => window.clearInterval(t);
  }, [reduce, lines.length]);
  const shown = [0, 1, 2].map((k) => lines[(i + k) % lines.length]);
  return (
    <div className={`pointer-events-none flex flex-col items-end gap-2.5 ${className ?? ''}`} aria-hidden>
      {shown.map((l, k) => (
        <motion.div key={`${i}-${k}`} layout
          initial={reduce ? false : { opacity: 0, y: 24, scale: 0.9 }}
          animate={{ opacity: k === 0 ? 0.55 : 1, y: 0, scale: k === 0 ? 0.94 : 1 }}
          transition={{ duration: 0.6, ease: EASE }}
          className={`flex max-w-[16rem] items-center gap-2 rounded-2xl rounded-br-md bg-white/95 px-3.5 py-2.5 text-left text-sm font-semibold text-ink shadow-glow ${k === 1 ? 'mr-6' : ''}`}>
          <Glyph name={l.icon} size={22} /> <span className="line-clamp-2">{l.text}</span>
        </motion.div>
      ))}
    </div>
  );
}

/** Tap/hover feedback for cards and buttons. */
export const press = { whileHover: { y: -3 }, whileTap: { scale: 0.97 }, transition: { type: 'spring', stiffness: 400, damping: 25 } } as const;
