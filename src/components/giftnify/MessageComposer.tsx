import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Video, Mic, Type, Sparkles, Square, Upload, Circle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Btn, Chip } from "./ui";
import { Icon3D } from "./Icon3D";
import { writeMessage } from "@/lib/ai.functions";
import type { MessageType } from "@/lib/gifts";
import { useContent } from "@/lib/content";
import { cn } from "@/lib/utils";
import { MessageRecorder } from "./recorder/MessageRecorder";

export interface MessageState { type: MessageType; text: string; mediaUrl?: string | undefined; duration?: number | undefined }

const TONES = ["Heartfelt", "Funny", "Romantic", "Deep", "Professional", "Playful"];
const LANGS = ["English", "Yoruba", "Pidgin", "French", "German", "Spanish"];
const LENGTHS = ["Short", "Medium", "Long"];

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function MessageComposer({ value, onChange, recipient, occasion }: { value: MessageState; onChange: (m: MessageState) => void; recipient: string; occasion: string }) {
  const { features } = useContent();
  const tabs = [
    { id: "video" as const, icon: Video, label: "Video", on: features.video_messages },
    { id: "audio" as const, icon: Mic, label: "Audio", on: features.voice_messages },
    { id: "text" as const, icon: Type, label: "Text", on: true },
  ].filter((t) => t.on);
  return (
    <div>
      <div className="grid gap-1 rounded-2xl bg-muted p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ id, icon: Icon, label }) => (
          <button key={id} onClick={() => onChange({ ...value, type: id, mediaUrl: undefined, duration: undefined })}
            className={cn("flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition", value.type === id ? "bg-card text-primary shadow-soft" : "text-muted-foreground")}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      <div className="mt-5">
        {value.type === "text" ? (
          <TextMessage value={value} onChange={onChange} recipient={recipient} occasion={occasion} />
        ) : (
          <Recorder key={value.type} kind={value.type} value={value} onChange={onChange} />
        )}
      </div>
    </div>
  );
}

function Recorder({ kind, value, onChange }: { kind: "video" | "audio"; value: MessageState; onChange: (m: MessageState) => void }) {
  const { music } = useContent();
  return (
    <div className="space-y-4">
      <MessageRecorder
        kind={kind}
        maxSeconds={120}
        music={music}
        value={value.mediaUrl ? { url: value.mediaUrl, duration: value.duration } : null}
        onRecorded={(r) => onChange({ ...value, mediaUrl: r.url, duration: r.duration })}
        onReset={() => onChange({ ...value, mediaUrl: undefined, duration: undefined })}
      />
      <textarea value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} rows={2} placeholder="Add a short note (shown after the reveal)…"
        className="w-full resize-none rounded-2xl border border-input bg-card p-4 text-[15px] outline-none focus:border-primary focus:ring-4 focus:ring-primary/15" />
    </div>
  );
}

function TextMessage({ value, onChange, recipient, occasion }: { value: MessageState; onChange: (m: MessageState) => void; recipient: string; occasion: string }) {
  const [open, setOpen] = useState(false);
  const [tone, setTone] = useState("Heartfelt");
  const [lang, setLang] = useState("English");
  const [len, setLen] = useState("Short");
  const [busy, setBusy] = useState(false);
  const write = writeMessage;

  async function generate() {
    setBusy(true);
    try {
      const r = await write({ data: { draft: value.text, recipient, occasion, tone, language: lang, length: len } });
      onChange({ ...value, text: r.text });
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't write the message");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <textarea value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} rows={7}
        placeholder={`Write something from the heart for ${recipient || "them"}…`}
        className="w-full resize-none rounded-3xl border border-input bg-card p-5 text-[16px] leading-relaxed outline-none focus:border-primary focus:ring-4 focus:ring-primary/15" />
      <button onClick={() => setOpen(!open)} className="grid w-full grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-2xl bg-blush p-4 text-left">
        <Icon3D name="sparkle" size={40} motion="shimmer" />
        <span className="min-w-0"><span className="block text-[15px] font-bold">Not sure what to say?</span><span className="block text-xs text-muted-foreground">AI Writing Assistant · tone, language, length</span></span>
        <span className="col-start-2 justify-self-start rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">Help me write it</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="space-y-4 rounded-3xl border border-border p-4">
              {[["Tone", TONES, tone, setTone], ["Language", LANGS, lang, setLang], ["Length", LENGTHS, len, setLen]].map(([label, opts, cur, set]) => (
                <div key={label as string}>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{label as string}</p>
                  <div className="flex flex-wrap gap-2">
                    {(opts as string[]).map((o) => <Chip key={o} active={cur === o} onClick={() => (set as (v: string) => void)(o)}>{o}</Chip>)}
                  </div>
                </div>
              ))}
              <Btn onClick={generate} disabled={busy} className="w-full">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {value.text ? "Improve my message" : "Write it for me"}
              </Btn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
