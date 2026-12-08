import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Camera, Check, Circle, Mic, Music2, Pause, Play, RotateCcw, SwitchCamera, Upload, Video, VolumeX, X } from 'lucide-react';

/**
 * Record a video or voice message:
 *  - the camera shows live before and while you record (front camera mirrored),
 *  - clear sound (echo cancellation, noise suppression, gentle compression),
 *  - optional soft background music mixed into the recording.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/recorder/MessageRecorder.tsx
 *   src/components/giftnify/recorder/MessageRecorder.tsx
 */

export interface MusicTrack { id: string; title: string; mood: string; url: string }
export interface Recording { blob: Blob; url: string; duration: number; mime: string; musicId: string | null }

interface Props {
  kind: 'video' | 'audio';
  maxSeconds?: number;
  music?: MusicTrack[];
  value?: { url: string; duration?: number } | null;
  onRecorded: (r: Recording) => void;
  onReset?: () => void;
  allowUpload?: boolean;
}

type Phase = 'idle' | 'ready' | 'countdown' | 'recording' | 'done';

const pickMime = (kind: 'video' | 'audio') => {
  if (typeof MediaRecorder === 'undefined') return '';
  const list = kind === 'video'
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return list.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? '';
};
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, sampleRate: 48000 };

export function MessageRecorder({ kind, maxSeconds = 120, music = [], value, onRecorded, onReset, allowUpload = true }: Props) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(value?.url ? 'done' : 'idle');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [secs, setSecs] = useState(0);
  const [count, setCount] = useState(3);
  const [err, setErr] = useState<string | null>(null);
  const [track, setTrack] = useState<string | null>(null);
  const [volume, setVolume] = useState(35);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState<{ url: string; duration: number } | null>(value?.url ? { url: value.url, duration: value.duration ?? 0 } : null);

  const live = useRef<HTMLVideoElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const musicSrc = useRef<AudioBufferSourceNode | null>(null);
  const previewEl = useRef<HTMLAudioElement | null>(null);
  const startedAt = useRef(0);
  const meterRaf = useRef(0);
  const buffers = useRef<Map<string, AudioBuffer>>(new Map());

  // Attach the camera to the <video> whenever either changes (the old bug: the
  // element did not exist yet when the stream arrived, so nothing showed).
  useEffect(() => {
    const v = live.current;
    if (v && stream && kind === 'video') {
      v.srcObject = stream;
      v.muted = true;
      void v.play().catch(() => undefined);
    }
  }, [stream, kind, phase]);

  const stopAll = useCallback(() => {
    stream?.getTracks().forEach((t) => t.stop());
    try { musicSrc.current?.stop(); } catch { /* already stopped */ }
    musicSrc.current = null;
    cancelAnimationFrame(meterRaf.current);
    void ctx.current?.close().catch(() => undefined);
    ctx.current = null;
  }, [stream]);
  useEffect(() => () => { stopAll(); previewEl.current?.pause(); }, [stopAll]);

  const openDevices = async (face = facing) => {
    setErr(null);
    try {
      stream?.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia(kind === 'video'
        ? { audio: AUDIO, video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }
        : { audio: AUDIO });
      setStream(s);
      setPhase('ready');
      meter(s);
      return s;
    } catch (e) {
      const name = (e as { name?: string })?.name;
      setErr(name === 'NotAllowedError'
        ? `Allow ${kind === 'video' ? 'camera and microphone' : 'microphone'} access in your browser or phone settings, then try again.`
        : name === 'NotFoundError' ? `No ${kind === 'video' ? 'camera' : 'microphone'} was found on this device.` : `Couldn't start the ${kind === 'video' ? 'camera' : 'microphone'}. Try uploading instead.`);
      return null;
    }
  };

  // Little live meter so people can see the mic is hearing them.
  const meter = (s: MediaStream) => {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = ctx.current ?? new AC();
      ctx.current = c;
      const an = c.createAnalyser(); an.fftSize = 512;
      c.createMediaStreamSource(s).connect(an);
      const data = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(data);
        let sum = 0; for (const v of data) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        meterRaf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch { /* meter is optional */ }
  };

  const loadTrack = async (c: AudioContext, t: MusicTrack) => {
    const hit = buffers.current.get(t.id);
    if (hit) return hit;
    const res = await fetch(t.url);
    const buf = await c.decodeAudioData(await res.arrayBuffer());
    buffers.current.set(t.id, buf);
    return buf;
  };

  const begin = async () => {
    const s = stream ?? (await openDevices());
    if (!s) return;
    previewEl.current?.pause(); setPreviewing(null);
    setPhase('countdown');
    for (let n = 3; n >= 1; n--) { setCount(n); await new Promise((r) => setTimeout(r, reduce ? 350 : 800)); }

    // Build the sound: clean voice (+ background music when chosen).
    let recStream: MediaStream = s;
    const chosen = music.find((m) => m.id === track) ?? null;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = ctx.current ?? new AC();
      ctx.current = c;
      await c.resume();
      const dest = c.createMediaStreamDestination();
      const mic = c.createMediaStreamSource(s);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85;
      const presence = c.createBiquadFilter(); presence.type = 'peaking'; presence.frequency.value = 3000; presence.gain.value = 2.5; presence.Q.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -24; comp.knee.value = 18; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
      const voice = c.createGain(); voice.gain.value = 1.15;
      mic.connect(hp).connect(presence).connect(comp).connect(voice).connect(dest);
      if (chosen) {
        const buf = await loadTrack(c, chosen);
        const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
        const g = c.createGain();
        const target = (volume / 100) * 0.45;
        g.gain.setValueAtTime(0, c.currentTime);
        g.gain.linearRampToValueAtTime(target, c.currentTime + 1.2);
        src.connect(g).connect(dest);
        src.start();
        musicSrc.current = src;
      }
      recStream = new MediaStream([...s.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    } catch {
      recStream = s; // fall back to the raw microphone
    }

    const mime = pickMime(kind);
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(recStream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 128000, ...(kind === 'video' ? { videoBitsPerSecond: 2_500_000 } : {}) });
    } catch {
      r = new MediaRecorder(recStream);
    }
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      const type = r.mimeType || mime || (kind === 'video' ? 'video/webm' : 'audio/webm');
      const blob = new Blob(chunks, { type });
      const duration = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      const url = URL.createObjectURL(blob);
      s.getTracks().forEach((t) => t.stop());
      try { musicSrc.current?.stop(); } catch { /* already stopped */ }
      musicSrc.current = null;
      cancelAnimationFrame(meterRaf.current);
      void ctx.current?.close().catch(() => undefined);
      ctx.current = null;
      setStream(null);
      setResult({ url, duration });
      setPhase('done');
      onRecorded({ blob, url, duration, mime: type, musicId: chosen?.id ?? null });
    };
    rec.current = r;
    startedAt.current = Date.now();
    setSecs(0);
    r.start(1000);
    setPhase('recording');
  };

  useEffect(() => {
    if (phase !== 'recording') return;
    const t = window.setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setSecs(s);
      if (s >= maxSeconds && rec.current?.state === 'recording') rec.current.stop();
    }, 250);
    return () => window.clearInterval(t);
  }, [phase, maxSeconds]);

  const stop = () => { if (rec.current?.state === 'recording') rec.current.stop(); };
  const redo = () => { if (result?.url && result.url !== value?.url) URL.revokeObjectURL(result.url); setResult(null); onReset?.(); setPhase('idle'); };
  const cancel = () => { stopAll(); setStream(null); setPhase('idle'); };
  const flip = async () => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); await openDevices(f); };

  const togglePreview = (t: MusicTrack) => {
    if (previewing === t.id) { previewEl.current?.pause(); setPreviewing(null); return; }
    previewEl.current?.pause();
    const a = new Audio(t.url); a.volume = Math.min(1, volume / 100 + 0.2); a.loop = true;
    void a.play().catch(() => undefined);
    previewEl.current = a; setPreviewing(t.id);
  };
  useEffect(() => { if (previewEl.current) previewEl.current.volume = Math.min(1, volume / 100 + 0.2); }, [volume]);

  const upload = (f: File) => {
    const url = URL.createObjectURL(f);
    const el = document.createElement(kind);
    el.preload = 'metadata';
    el.src = url;
    el.onloadedmetadata = () => {
      const duration = Math.round(el.duration) || 0;
      if (duration > maxSeconds + 1) { setErr(`Keep it under ${Math.round(maxSeconds / 60)} minutes.`); URL.revokeObjectURL(url); return; }
      setResult({ url, duration }); setPhase('done');
      onRecorded({ blob: f, url, duration, mime: f.type, musicId: null });
    };
  };

  const pct = Math.min(100, (secs / maxSeconds) * 100);
  const showLive = kind === 'video' && !!stream && phase !== 'done';

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <div className={`relative overflow-hidden rounded-[1.75rem] bg-gradient-plum ${kind === 'video' ? 'aspect-[4/5] sm:aspect-[4/3]' : 'h-56'}`}>
        {kind === 'video' && (
          <video ref={live} playsInline muted autoPlay
            className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${showLive ? 'opacity-100' : 'opacity-0'} ${facing === 'user' ? '-scale-x-100' : ''}`} />
        )}
        {phase === 'done' && result && (
          kind === 'video'
            ? <video src={result.url} controls playsInline className="absolute inset-0 size-full bg-black object-contain"
                onLoadedMetadata={(e) => {
                  // Chrome's recordings have no length until read once; this makes the time bar work.
                  const v = e.currentTarget;
                  if (v.duration === Infinity) { v.currentTime = 1e101; v.ontimeupdate = () => { v.ontimeupdate = null; v.currentTime = 0; }; }
                }} />
            : <div className="absolute inset-0 grid place-items-center px-6"><audio src={result.url} controls className="w-full" /></div>
        )}

        {/* Idle */}
        {phase === 'idle' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
            <div>
              <motion.span className="mx-auto grid size-20 place-items-center rounded-full bg-white/10 ring-1 ring-inset ring-white/20"
                animate={reduce ? undefined : { scale: [1, 1.06, 1] }} transition={{ duration: 2.4, repeat: Infinity }}>
                {kind === 'video' ? <Camera className="size-9" aria-hidden /> : <Mic className="size-9" aria-hidden />}
              </motion.span>
              <p className="mt-3 font-display text-xl font-extrabold">{kind === 'video' ? 'Record a video message' : 'Record a voice note'}</p>
              <p className="mt-1 text-sm text-white/70">Up to {Math.round(maxSeconds / 60)} min. {kind === 'video' ? 'You\'ll see yourself before you start.' : 'Find a quiet spot for the clearest sound.'}</p>
            </div>
          </div>
        )}

        {/* Audio meter */}
        {kind === 'audio' && (phase === 'ready' || phase === 'recording' || phase === 'countdown') && (
          <div className="absolute inset-0 flex items-center justify-center gap-1.5 px-8">
            {Array.from({ length: 28 }, (_, i) => {
              const h = 10 + Math.abs(Math.sin(i * 1.7)) * 70 * (0.25 + level);
              return <motion.span key={i} className="w-1.5 rounded-full bg-[#FF8AC4]" animate={{ height: phase === 'recording' || phase === 'ready' ? h : 8 }} transition={{ duration: 0.12 }} />;
            })}
          </div>
        )}

        {/* Recording HUD */}
        {phase === 'recording' && (
          <>
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-sm font-extrabold text-white backdrop-blur">
              <motion.span className="size-2.5 rounded-full bg-[#FF3B5C]" animate={reduce ? undefined : { opacity: [1, 0.25, 1] }} transition={{ duration: 1, repeat: Infinity }} />
              {fmt(secs)} / {fmt(maxSeconds)}
            </div>
            {track && <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white backdrop-blur"><Music2 className="size-3.5" aria-hidden /> {music.find((m) => m.id === track)?.title}</div>}
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/15"><div className="h-full bg-[#FF3B5C] transition-[width] duration-200" style={{ width: `${pct}%` }} /></div>
          </>
        )}

        {/* Ready: tools on the camera */}
        {phase === 'ready' && kind === 'video' && (
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
              <span className="size-2 rounded-full bg-[#3BD68C]" /> Camera on · mic {level > 0.05 ? 'hearing you' : 'ready'}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={flip} aria-label="Switch camera" className="grid size-10 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><SwitchCamera className="size-5" aria-hidden /></button>
              <button type="button" onClick={cancel} aria-label="Turn camera off" className="grid size-10 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><X className="size-5" aria-hidden /></button>
            </div>
          </div>
        )}

        {/* Countdown */}
        <AnimatePresence>
          {phase === 'countdown' && (
            <motion.div key={count} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.35 }}
              className="absolute inset-0 grid place-items-center bg-black/25">
              <span className="font-display text-8xl font-extrabold text-white drop-shadow-lg">{count}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Background music */}
      {music.length > 0 && phase !== 'done' && phase !== 'recording' && phase !== 'countdown' && (
        <div className="min-w-0 rounded-3xl border border-line bg-white p-4 shadow-soft">
          <div className="flex items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-ink"><Music2 className="size-4 shrink-0 text-[#E5007D]" aria-hidden /> Background music <span className="rounded-full bg-petal px-2 py-0.5 text-[11px] font-bold text-ink-soft">Optional</span></p>
            {track && <button type="button" onClick={() => setTrack(null)} className="text-xs font-bold text-ink-soft hover:text-ink">Remove</button>}
          </div>
          <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            <button type="button" onClick={() => setTrack(null)} aria-pressed={!track}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition ${!track ? 'bg-ink text-white' : 'bg-petal text-ink'}`}>
              <VolumeX className="size-4" aria-hidden /> None
            </button>
            {music.map((t) => (
              <div key={t.id} className={`flex shrink-0 items-center gap-1 rounded-2xl pl-1 pr-3 transition ${track === t.id ? 'bg-gradient-primary text-white shadow-glow' : 'bg-petal text-ink'}`}>
                <button type="button" onClick={() => togglePreview(t)} aria-label={previewing === t.id ? `Stop ${t.title}` : `Listen to ${t.title}`}
                  className={`grid size-9 place-items-center rounded-xl ${track === t.id ? 'bg-white/20' : 'bg-white'}`}>
                  {previewing === t.id ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                </button>
                <button type="button" onClick={() => setTrack(t.id)} aria-pressed={track === t.id} className="py-2 text-left">
                  <span className="block text-sm font-extrabold leading-tight">{t.title}</span>
                  <span className={`block text-[11px] font-semibold ${track === t.id ? 'text-white/80' : 'text-ink-soft'}`}>{t.mood}</span>
                </button>
              </div>
            ))}
          </div>
          {track && (
            <label className="mt-3 flex items-center gap-3 text-xs font-bold text-ink-soft">
              Music volume
              <input type="range" min={5} max={80} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="flex-1 accent-[#E5007D]" aria-label="Music volume" />
            </label>
          )}
          <p className="mt-2 text-[11px] text-ink-soft">The music is mixed softly under your voice. Use headphones while previewing.</p>
        </div>
      )}

      {err && <p role="alert" className="rounded-2xl bg-[#FFF1F1] px-4 py-3 text-sm font-bold text-[#A12B2B]">{err}</p>}

      {/* Controls */}
      <div className="grid grid-cols-2 gap-3">
        {phase === 'idle' && (
          <>
            <button type="button" onClick={() => (kind === 'video' ? openDevices() : begin())}
              className="col-span-2 inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-gradient-primary px-5 font-extrabold text-white shadow-glow transition active:scale-[0.98] sm:col-span-1">
              {kind === 'video' ? <><Video className="size-5" aria-hidden /> Turn on camera</> : <><Circle className="size-4 fill-current" aria-hidden /> Start recording</>}
            </button>
            {allowUpload && (
              <label className="col-span-2 inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-white px-5 font-extrabold text-ink sm:col-span-1">
                <Upload className="size-5" aria-hidden /> Upload instead
                <input type="file" accept={kind === 'video' ? 'video/*' : 'audio/*'} className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              </label>
            )}
          </>
        )}
        {phase === 'ready' && (
          <button type="button" onClick={begin} className="col-span-2 inline-flex min-h-[58px] items-center justify-center gap-2 rounded-full bg-[#FF3B5C] px-5 text-base font-extrabold text-white shadow-lg transition active:scale-[0.98]">
            <Circle className="size-5 fill-current" aria-hidden /> Start recording{track ? ' with music' : ''}
          </button>
        )}
        {phase === 'recording' && (
          <button type="button" onClick={stop} className="col-span-2 inline-flex min-h-[58px] items-center justify-center gap-2 rounded-full bg-ink px-5 text-base font-extrabold text-white transition active:scale-[0.98]">
            <span className="size-4 rounded-[4px] bg-[#FF3B5C]" aria-hidden /> Stop · {fmt(secs)}
          </button>
        )}
        {phase === 'done' && (
          <>
            <p className="col-span-2 inline-flex items-center justify-center gap-2 text-sm font-bold text-[#0B7A55]"><Check className="size-4" aria-hidden /> {kind === 'video' ? 'Video' : 'Voice note'} ready · {fmt(result?.duration ?? 0)}</p>
            <button type="button" onClick={redo} className="col-span-2 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border border-line bg-white px-5 font-extrabold text-ink">
              <RotateCcw className="size-4" aria-hidden /> Record again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
