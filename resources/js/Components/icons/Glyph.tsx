import React, { useId } from 'react';

/**
 * Giftnify glyphs: hand-drawn, duotone SVG icons in the brand palette, used
 * instead of emoji so every phone shows the same artwork.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/icons/Glyph.tsx
 *   src/components/giftnify/icons/Glyph.tsx
 */

export type GlyphName =
  | 'crush' | 'sorry' | 'birthday' | 'missyou' | 'thanks' | 'prayer' | 'kudos' | 'encourage'
  | 'whisper' | 'heart' | 'friends' | 'crown' | 'sparkle' | 'hourglass' | 'cake' | 'confess';

const HEART = 'M24 41s-15-9.2-15-20.2C9 15.3 13 11 18 11c3 0 5.1 1.6 6 3.6C24.9 12.6 27 11 30 11c5 0 9 4.3 9 9.8C39 31.8 24 41 24 41z';

export function Glyph({ name, size = 24, className = '', title }: { name: GlyphName; size?: number; className?: string; title?: string }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (k: string) => `g${raw}${k}`;
  const url = (k: string) => `url(#${id(k)})`;

  const defs = (
    <defs>
      <linearGradient id={id('pink')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF7AB8" /><stop offset=".55" stopColor="#E5007D" /><stop offset="1" stopColor="#9B0058" /></linearGradient>
      <linearGradient id={id('gold')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE9A3" /><stop offset=".6" stopColor="#F5B301" /><stop offset="1" stopColor="#C98200" /></linearGradient>
      <linearGradient id={id('lav')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E6DBFF" /><stop offset="1" stopColor="#8B6CFF" /></linearGradient>
      <linearGradient id={id('mint')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#A7F0D6" /><stop offset="1" stopColor="#0E9F6E" /></linearGradient>
      <linearGradient id={id('sky')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#B9E4FF" /><stop offset="1" stopColor="#5B7CFF" /></linearGradient>
      <linearGradient id={id('plum')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7A1F5C" /><stop offset="1" stopColor="#2A0B1F" /></linearGradient>
      <radialGradient id={id('shine')} cx=".3" cy=".25" r=".6"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
    </defs>
  );

  const art: Record<Exclude<GlyphName, 'confess'>, React.ReactNode> = {
    crush: (
      <>
        <path d="M7 40 41 8" stroke={url('gold')} strokeWidth="3" strokeLinecap="round" />
        <path d={HEART} fill={url('pink')} />
        <path d={HEART} fill={url('shine')} />
        <path d="M33 16 41 8" stroke={url('gold')} strokeWidth="3" strokeLinecap="round" />
        <path d="m36.5 5.5 6.5-1.5-1.5 6.5z" fill={url('gold')} />
        <path d="m7 40 2.5-6M7 40l6-2.5M10 37.5l2.5-6M10 37.5l6-2.5" stroke="#F5B301" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
    sorry: (
      <>
        <path d={HEART} fill={url('lav')} />
        <path d={HEART} fill={url('shine')} />
        <g transform="rotate(-32 24 25)">
          <rect x="12.5" y="21" width="23" height="8.5" rx="4.25" fill="#fff" />
          <rect x="20" y="21" width="8" height="8.5" fill="#FFE3F0" />
          <circle cx="22.5" cy="23.6" r=".8" fill="#E5007D" opacity=".6" /><circle cx="25.5" cy="23.6" r=".8" fill="#E5007D" opacity=".6" />
          <circle cx="22.5" cy="26.9" r=".8" fill="#E5007D" opacity=".6" /><circle cx="25.5" cy="26.9" r=".8" fill="#E5007D" opacity=".6" />
        </g>
      </>
    ),
    birthday: (
      <>
        <ellipse cx="24" cy="40.5" rx="17" ry="3" fill="#E5007D" opacity=".18" />
        <rect x="9" y="23" width="30" height="16" rx="5" fill={url('pink')} />
        <path d="M9 28c3 0 3 3 6 3s3-3 6-3 3 3 6 3 3-3 6-3 3 3 6 3v-3c0-2.8-2.2-5-5-5H14c-2.8 0-5 2.2-5 5z" fill="#FFE3F0" />
        <rect x="22.5" y="12" width="3" height="11" rx="1.5" fill={url('lav')} />
        <path d="M24 4c2.8 3 3.6 5.2 3.6 6.6a3.6 3.6 0 0 1-7.2 0C20.4 9.2 21.2 7 24 4z" fill={url('gold')} />
        <circle cx="15" cy="35" r="1.2" fill="#FFD27A" /><circle cx="24" cy="34" r="1.2" fill="#fff" /><circle cx="33" cy="35" r="1.2" fill="#FFD27A" />
      </>
    ),
    missyou: (
      <>
        <rect x="5" y="13" width="34" height="25" rx="6" fill={url('lav')} />
        <path d="m7 16 15 11.5a3.4 3.4 0 0 0 4 0L41 16" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="translate(23 2) scale(.52)"><path d={HEART} fill={url('pink')} /><path d={HEART} fill={url('shine')} /></g>
      </>
    ),
    thanks: (
      <>
        <path d="M24 44V27" stroke={url('mint')} strokeWidth="3" strokeLinecap="round" />
        <path d="M24 36c-6 0-9-3-9.5-7 5 0 8.5 2.5 9.5 7zM24 33c5 0 8-2.5 8.5-6-4.5 0-7.5 2-8.5 6z" fill={url('mint')} />
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="24" cy="10.5" rx="5" ry="7" fill={url('pink')} transform={`rotate(${a} 24 18)`} />
        ))}
        <circle cx="24" cy="18" r="5" fill={url('gold')} />
        <circle cx="22.4" cy="16.4" r="1.6" fill="#fff" opacity=".7" />
      </>
    ),
    prayer: (
      <>
        <path d="M24 2.5v4M11.5 7.5l2.6 3.2M36.5 7.5l-2.6 3.2M5.5 17l3.8 1.2M42.5 17l-3.8 1.2" stroke={url('gold')} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M23.3 9.5c-4.2 2.6-10.3 10.6-11.8 17.8-1 5 1 9.4 5.8 12.7h6z" fill={url('gold')} />
        <path d="M24.7 9.5c4.2 2.6 10.3 10.6 11.8 17.8 1 5-1 9.4-5.8 12.7h-6z" fill={url('gold')} />
        <path d="M23.3 9.5c-4.2 2.6-10.3 10.6-11.8 17.8-1 5 1 9.4 5.8 12.7h6z" fill={url('shine')} />
        <path d="M16 29.5c2.6-1.6 5.6-.6 7.3 2.4M32 29.5c-2.6-1.6-5.6-.6-7.3 2.4" fill="none" stroke="#C98200" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M20 14.5l-2.6 4.4M17.4 19.5l-2.2 3.8M28 14.5l2.6 4.4M30.6 19.5l2.2 3.8" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity=".7" />
        <path d="M24 10v30" stroke="#C98200" strokeWidth="1.2" opacity=".5" />
        <rect x="15" y="39" width="18" height="6" rx="3" fill={url('pink')} />
      </>
    ),
    kudos: (
      <>
        <path d="M14 11H9.5c0 7 3 10.5 7 10.5M34 11h4.5c0 7-3 10.5-7 10.5" fill="none" stroke={url('gold')} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M14 7h20v12c0 6-4.5 10-10 10s-10-4-10-10z" fill={url('gold')} />
        <path d="M14 7h20v12c0 6-4.5 10-10 10s-10-4-10-10z" fill={url('shine')} />
        <path d="m24 11.5 1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff" />
        <rect x="21.5" y="28.5" width="5" height="6" fill="#C98200" />
        <rect x="14" y="34" width="20" height="8" rx="2.5" fill={url('pink')} />
      </>
    ),
    encourage: (
      <>
        <path d="M18.5 32c0 6 5.5 12 5.5 12s5.5-6 5.5-12z" fill={url('gold')} />
        <path d="M15.5 24 9 33.5h7.5zM32.5 24 39 33.5h-7.5z" fill={url('pink')} />
        <path d="M24 3c7.5 5 10.5 13.5 9.5 29h-19C13.5 16.5 16.5 8 24 3z" fill={url('sky')} />
        <path d="M24 3c7.5 5 10.5 13.5 9.5 29h-19C13.5 16.5 16.5 8 24 3z" fill={url('shine')} />
        <circle cx="24" cy="17" r="4.6" fill="#fff" /><circle cx="24" cy="17" r="2.8" fill={url('pink')} />
      </>
    ),
    whisper: (
      <>
        <path d="M11 9h26a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H23l-9 7v-7h-3a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z" fill={url('pink')} />
        <path d="M11 9h26a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H23l-9 7v-7h-3a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z" fill={url('shine')} />
        <circle cx="16" cy="22" r="2.4" fill="#fff" /><circle cx="24" cy="22" r="2.4" fill="#fff" /><circle cx="32" cy="22" r="2.4" fill="#fff" />
        <path d="M41 1.5c.6 2.6 1.4 3.4 4 4-2.6.6-3.4 1.4-4 4-.6-2.6-1.4-3.4-4-4 2.6-.6 3.4-1.4 4-4z" fill={url('gold')} />
      </>
    ),
    heart: (<><path d={HEART} fill={url('pink')} /><path d={HEART} fill={url('shine')} /></>),
    friends: (
      <>
        <g transform="translate(-6 2) scale(.82)"><path d={HEART} fill={url('lav')} /></g>
        <g transform="translate(14 2) scale(.82)"><path d={HEART} fill={url('pink')} /><path d={HEART} fill={url('shine')} /></g>
      </>
    ),
    crown: (
      <>
        <path d="M7 35 5 14l10 8 9-13 9 13 10-8-2 21z" fill={url('gold')} />
        <path d="M7 35 5 14l10 8 9-13 9 13 10-8-2 21z" fill={url('shine')} />
        <rect x="7" y="35" width="34" height="6" rx="2" fill="#C98200" />
        <circle cx="24" cy="26" r="2.6" fill={url('pink')} /><circle cx="14.5" cy="28" r="1.8" fill="#fff" /><circle cx="33.5" cy="28" r="1.8" fill="#fff" />
      </>
    ),
    sparkle: (
      <>
        <path d="M22 4c1.4 7.6 4.4 10.6 12 12-7.6 1.4-10.6 4.4-12 12-1.4-7.6-4.4-10.6-12-12 7.6-1.4 10.6-4.4 12-12z" fill={url('gold')} />
        <path d="M36 26c.8 4 2.2 5.4 6 6-3.8.6-5.2 2-6 6-.8-4-2.2-5.4-6-6 3.8-.6 5.2-2 6-6z" fill={url('pink')} />
      </>
    ),
    hourglass: (
      <>
        <rect x="11" y="4" width="26" height="5" rx="2.5" fill={url('lav')} /><rect x="11" y="39" width="26" height="5" rx="2.5" fill={url('lav')} />
        <path d="M14 9h20c0 7-10 10-10 15 0-5-10-8-10-15zM14 39h20c0-7-10-10-10-15 0 5-10 8-10 15z" fill="#fff" stroke="#8B6CFF" strokeWidth="2" strokeLinejoin="round" />
        <path d="M18 36h12c-1.5-3-6-5-6-8 0 3-4.5 5-6 8z" fill={url('gold')} />
      </>
    ),
    cake: null,
  };
  art.cake = art.birthday;

  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={`shrink-0 ${className}`} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {defs}
      {art[name === 'confess' ? 'whisper' : name]}
    </svg>
  );
}
