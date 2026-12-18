/**
 * Branded Giftnify share images for WhatsApp Status (1080×1920), drawn in the
 * browser: gift-burst artwork, title, the giver (anonymous "?" or their name),
 * and the message in a speech bubble. Never includes amounts.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/shareCard.ts
 *   src/components/giftnify/whisper/shareCard.ts
 */

export interface ShareCard {
  title: string;            // e.g. SECRET GIVER UNLOCKED
  subtitle?: string;        // small line under the title
  giver?: string | null;    // name when known; null shows the anonymous label
  anonLabel?: string;       // label under the "?" when anonymous (whispers: "Whisper"); default "Anonymous Giver"
  message?: string | null;  // speech bubble text
  footer?: string;          // call to action at the bottom
  bg?: string;
  logo?: string;
}

const W = 1080, H = 1920;
const DISPLAY = '"Bricolage Grotesque", "Manrope", system-ui, sans-serif';
const SANS = '"Manrope", system-ui, sans-serif';

const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
});

function wrap(x: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const out: string[] = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (x.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t;
    if (out.length === lines) break;
  }
  if (out.length < lines && cur) out.push(cur);
  if (out.length === lines && words.join(' ').length > out.join(' ').length) out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, '') + '…';
  return out;
}

function rr(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}

export async function drawShareCard(c: ShareCard): Promise<Blob> {
  try { await (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready; } catch { /* fine */ }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d')!;
  const [bg, logo] = await Promise.all([loadImg(c.bg ?? '/images/share/whisper-bg.webp'), loadImg(c.logo ?? '/images/brand/logo-light.webp')]);

  // Background
  if (bg) x.drawImage(bg, 0, 0, W, H);
  else { const g = x.createRadialGradient(W / 2, 700, 60, W / 2, 700, 1200); g.addColorStop(0, '#7A1F5C'); g.addColorStop(1, '#160510'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  const shade = x.createLinearGradient(0, 0, 0, 380); shade.addColorStop(0, 'rgba(10,2,8,.65)'); shade.addColorStop(1, 'rgba(10,2,8,0)'); x.fillStyle = shade; x.fillRect(0, 0, W, 380);

  // Logo + title
  if (logo) { const h = 74, w = (logo.width / logo.height) * h; x.drawImage(logo, (W - w) / 2, 70, w, h); }
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = `800 66px ${DISPLAY}`;
  const tg = x.createLinearGradient(0, 200, 0, 280); tg.addColorStop(0, '#FFF0B3'); tg.addColorStop(1, '#F5B301');
  x.fillStyle = tg; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18;
  const tl = wrap(x, c.title.toUpperCase(), 980, 2);
  tl.forEach((l, i) => x.fillText(l, W / 2, 262 + i * 76));
  x.shadowBlur = 0;
  if (c.subtitle) { x.font = `600 36px ${SANS}`; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(c.subtitle, W / 2, 262 + tl.length * 76 + 4); }

  // Giver avatar
  const ay = 1235, ar = 96;
  x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 30;
  x.beginPath(); x.arc(W / 2, ay, ar + 10, 0, Math.PI * 2); x.fillStyle = '#FFD27A'; x.fill(); x.restore();
  const ag = x.createLinearGradient(0, ay - ar, 0, ay + ar); ag.addColorStop(0, c.giver ? '#FF7AB8' : '#F4EEF3'); ag.addColorStop(1, c.giver ? '#B4005E' : '#ADA1AB');
  x.beginPath(); x.arc(W / 2, ay, ar, 0, Math.PI * 2); x.fillStyle = ag; x.fill();
  x.fillStyle = c.giver ? '#fff' : '#5B4B57'; x.font = `800 ${c.giver ? 96 : 120}px ${DISPLAY}`; x.textBaseline = 'middle';
  x.fillText(c.giver ? c.giver.trim().charAt(0).toUpperCase() : '?', W / 2, ay + 6);
  // chat badge
  x.beginPath(); x.arc(W / 2 + 72, ay + 66, 36, 0, Math.PI * 2); x.fillStyle = '#E5007D'; x.fill(); x.lineWidth = 8; x.strokeStyle = '#2A0B1F'; x.stroke();
  x.fillStyle = '#fff'; [-14, 0, 14].forEach((d) => { x.beginPath(); x.arc(W / 2 + 72 + d, ay + 66, 5, 0, Math.PI * 2); x.fill(); });
  x.textBaseline = 'alphabetic';
  x.font = `700 38px ${SANS}`; x.fillStyle = '#fff';
  x.fillText(c.giver ? c.giver : (c.anonLabel || 'Anonymous Giver'), W / 2, ay + ar + 62);

  // Speech bubble
  if (c.message && c.message.trim()) {
    x.font = `700 46px ${SANS}`;
    const lines = wrap(x, c.message, 800, 6);
    const bh = 70 + lines.length * 62, bw = 900, bx = (W - bw) / 2, by = ay + ar + 110;
    x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 40; x.shadowOffsetY = 14;
    rr(x, bx, by, bw, bh, 44); x.fillStyle = '#fff'; x.fill(); x.restore();
    x.beginPath(); x.moveTo(bx + 120, by + 2); x.lineTo(bx + 150, by - 40); x.lineTo(bx + 190, by + 2); x.closePath(); x.fillStyle = '#fff'; x.fill();
    x.fillStyle = '#251522'; x.textAlign = 'left';
    lines.forEach((l, i) => x.fillText(l, bx + 50, by + 78 + i * 62));
    x.textAlign = 'center';
  }

  // Footer pill
  const foot = c.footer ?? 'Send yours free on giftnify.app';
  x.font = `800 38px ${SANS}`;
  const fw = Math.min(980, x.measureText(foot).width + 100);
  const fg = x.createLinearGradient((W - fw) / 2, 0, (W + fw) / 2, 0); fg.addColorStop(0, '#FF4FA3'); fg.addColorStop(1, '#E5007D');
  rr(x, (W - fw) / 2, H - 170, fw, 92, 46); x.fillStyle = fg; x.fill();
  x.fillStyle = '#fff'; x.fillText(foot, W / 2, H - 110);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Could not make the image'))), 'image/png'));
}

/**
 * Shares the image (WhatsApp shows it as a Status/photo). Falls back to saving
 * the picture and opening WhatsApp with the text where file sharing isn't supported.
 * Returns how it went so the page can say "Image saved" when needed.
 */
export async function shareImage(blob: Blob, text: string, filename = 'giftnify.png'): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], text }); return 'shared'; }
    catch (e) { if ((e as { name?: string })?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  return 'saved';
}

/* ---------- Sharing a link with its picture ---------- */

const shareFiles = new Map<string, File | null>();

/**
 * Fetch a link's preview picture ahead of time, so tapping Share can attach it
 * straight away (share sheets need the tap to still be "fresh").
 */
export function preloadShareImage(src: string, filename = 'giftnify.png'): void {
  if (typeof window === 'undefined' || shareFiles.has(src)) return;
  shareFiles.set(src, null);
  fetch(src, { mode: 'cors', credentials: 'omit' })
    .then((r) => (r.ok ? r.blob() : null))
    .then((b) => { if (b && b.size > 0) shareFiles.set(src, new File([b], filename, { type: b.type || 'image/png' })); })
    .catch(() => { /* share without the picture */ });
}

/**
 * One share, one link. Phones get the share sheet with the picture attached
 * (the link rides in the caption); without a picture the link is passed once,
 * as the link. Computers copy the message and open WhatsApp.
 */
export async function shareLink(o: { text: string; url: string; title?: string; image?: string }): Promise<'shared' | 'copied' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const full = `${o.text} ${o.url}`;
  const file = o.image ? shareFiles.get(o.image) ?? null : null;
  if (nav.share) {
    try {
      if (file && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], text: full, ...(o.title ? { title: o.title } : {}) });
      else await nav.share({ text: o.text, url: o.url, ...(o.title ? { title: o.title } : {}) });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  try { await navigator.clipboard.writeText(full); } catch { /* fine */ }
  window.open(`https://wa.me/?text=${encodeURIComponent(full)}`, '_blank', 'noopener');
  return 'copied';
}
