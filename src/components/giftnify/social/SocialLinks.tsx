import React from 'react';

/**
 * Giftnify's social media icons (links come from Admin → Site content; an icon
 * shows only when its link is set). Simple line icons drawn for Giftnify.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/social/SocialLinks.tsx
 *   src/components/giftnify/social/SocialLinks.tsx
 */

export const SOCIAL_LABELS: Record<string, string> = {
  instagram: 'Instagram', tiktok: 'TikTok', x: 'X', facebook: 'Facebook', youtube: 'YouTube',
  whatsapp: 'WhatsApp', snapchat: 'Snapchat', threads: 'Threads', linkedin: 'LinkedIn', telegram: 'Telegram',
};

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function SocialIcon({ name, className = 'size-5' }: { name: string; className?: string }) {
  const svg = (children: React.ReactNode) => <svg viewBox="0 0 24 24" className={className} aria-hidden {...S}>{children}</svg>;
  switch (name) {
    case 'instagram':
      return svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="3.9" /><circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" /></>);
    case 'tiktok':
      return svg(<path d="M14 3.5v11.2a3.8 3.8 0 1 1-3.8-3.8M14 3.5c.4 2.6 2.2 4.4 5 4.6" />);
    case 'x':
      return svg(<><path d="M4.5 4h4.2l10.8 16h-4.2z" /><path d="M19.2 4l-6.1 7M10.9 13.1L4.8 20" /></>);
    case 'facebook':
      return svg(<path d="M14.5 21v-7.5h2.7l.4-3.2h-3.1V8.4c0-.9.3-1.6 1.6-1.6h1.6V4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.3H8.6v3.2h2.7V21" />);
    case 'youtube':
      return svg(<><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10.2 9.2v5.6l4.8-2.8z" fill="currentColor" /></>);
    case 'whatsapp':
      return svg(<><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.3-4.2a8.5 8.5 0 1 1 15.7-4.5z" /><path d="M9 8.6c.2-.5.5-.6.8-.6h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .5-.1.6l-.5.6c-.1.2-.1.4 0 .6.6 1 1.4 1.8 2.4 2.4.2.1.4.1.6 0l.6-.5c.2-.2.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3-.1.6-.6.8-.6.3-1.6.4-3-.2a9 9 0 0 1-4.2-4.2c-.6-1.4-.5-2.4-.2-3z" fill="currentColor" stroke="none" /></>);
    case 'snapchat':
      return svg(<path d="M12 3.5c2.9 0 4.8 2.1 4.8 4.8v2.2l1.5-.5c.6-.1 1 .5.5.9l-1.9 1.2c.6 1.7 1.8 2.9 3.4 3.4-.2.7-1.3 1-2.4 1.1-.2.5-.2 1.2-.8 1.2-.7 0-1.4-.4-2.3 0-.9.4-1.5 1.5-2.8 1.5s-1.9-1.1-2.8-1.5c-.9-.4-1.6 0-2.3 0-.6 0-.6-.7-.8-1.2-1.1-.1-2.2-.4-2.4-1.1 1.6-.5 2.8-1.7 3.4-3.4l-1.9-1.2c-.5-.4-.1-1 .5-.9l1.5.5V8.3c0-2.7 1.9-4.8 4.8-4.8z" />);
    case 'threads':
      return svg(<path d="M16.6 11.2c-.3-2.7-2-4-4.4-4-2.2 0-3.6 1.2-4 2.9M16.6 11.2c-3.6-.6-7.5.1-7.5 3 0 1.6 1.4 2.5 3 2.5 2.7 0 4.5-1.9 4.5-5.5 0 0 0 0 0 0M16.6 11.2c2.3.9 3.3 2.7 3 4.5-.6 3-3.6 4.8-7.4 4.8-5 0-8.2-3.3-8.2-8.5S7.2 3.5 12.2 3.5c3.8 0 6.6 1.8 7.7 5" />);
    case 'linkedin':
      return svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="3.5" /><path d="M8 10.5V16M8 7.8v.1M11.5 16v-3.2c0-1.4.9-2.3 2.1-2.3s1.9.9 1.9 2.3V16M11.5 10.5V16" /></>);
    case 'telegram':
      return svg(<path d="M20.5 4.5L3.6 11.1c-.8.3-.8 1.4 0 1.7l4 1.4 1.6 4.8c.2.6 1 .8 1.4.3l2.3-2.4 4.2 3.1c.6.4 1.4.1 1.5-.6L21.5 5.6c.2-.8-.5-1.4-1-1.1zM7.6 14.2l9.6-6.4-7 7.4" />);
    default:
      return svg(<circle cx="12" cy="12" r="8" />);
  }
}

/** A row of icon links. tone: light (dark icons) or dark (white icons). */
export function SocialLinks({ links, tone = 'light', className = '', label = 'Follow Giftnify' }: { links: Record<string, string> | null | undefined; tone?: 'light' | 'dark'; className?: string; label?: string }) {
  const entries = Object.entries(links || {}).filter(([k, u]) => u && SOCIAL_LABELS[k]);
  if (!entries.length) return null;
  const btn = tone === 'dark'
    ? 'bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/20'
    : 'border border-[#EADCE4] bg-white text-[#22101D] hover:border-[#E5007D] hover:text-[#E5007D]';
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap items-center gap-2">
        {entries.map(([k, url]) => (
          <li key={k}>
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Giftnify on ${SOCIAL_LABELS[k]}`} title={SOCIAL_LABELS[k]}
              className={`grid size-10 place-items-center rounded-full transition ${btn}`}>
              <SocialIcon name={k} />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
