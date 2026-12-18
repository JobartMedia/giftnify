import React, { useState, useRef, useEffect } from 'react';
import { Glyph } from '../../Components/icons/Glyph';
import { Head, router, usePage } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { Icon3D } from '../../Components/Icon3D';
import { MessageRecorder, type MusicTrack } from '../../Components/recorder/MessageRecorder';
import { CurrencyPicker, convertAmount, niceAmount, presetsFor } from '../../Components/currency/CurrencyPicker';
import { 
  ChevronLeft, ArrowRight, MessageSquare, Video, Mic, 
  Sparkles, Check, Gift as GiftIcon, DollarSign, Lock, 
  Smartphone, Mail, Link as LinkIcon, AlertCircle, Loader2,
  HelpCircle, EyeOff, CalendarClock, Eye
} from 'lucide-react';
import { toast } from 'sonner';
import { PersonSearch, type Person } from '../../Components/profile/PersonSearch';
import { jsonFetch } from '../../lib/http';
import { PhysicalGiftPicker, appendPhysical, emptyPhysical, physicalError, type PhysicalCatalog, type PhysicalChoice } from '../../Components/physical/PhysicalGiftPicker';

const loadCatalog = async (state: string, category: string | null): Promise<PhysicalCatalog> => {
  const q = new URLSearchParams({ state, ...(category ? { category } : {}) });
  const res = await fetch(`/gifts/catalog?${q}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};

/** Next midnight in the sender's own time, as a datetime-local value. */
function nextMidnightLocal() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return toLocalInput(d);
}
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Create({ contacts, preselected, creator }: any) {
  const { cms, auth } = usePage().props as any;
  const currencies = cms?.currencies || [];
  const occasions = cms?.occasions || [];

  const [step, setStep] = useState(0);

  // Form states
  const [recipientName, setRecipientName] = useState(creator ? creator.name : (preselected?.to || ''));
  // Only channels that can really deliver right now (set up on the server)
  const channels: string[] = cms?.delivery_channels?.length ? cms.delivery_channels : ['Link'];
  // From a birthday reminder: reach them the way we know how.
  const pre = String(preselected?.contact || '');
  const preChannel = pre.includes('@') ? 'Email' : pre ? (channels.includes('WhatsApp') ? 'WhatsApp' : 'SMS') : '';
  const [delivery, setDelivery] = useState(channels.includes(preChannel) ? preChannel : channels[0]);
  const [contact, setContact] = useState(channels.includes(preChannel) ? pre : '');
  const [occasion, setOccasion] = useState(preselected?.occasion || (creator ? 'Just Because' : 'Birthday'));

  // How the mystery plays out
  // Sorry Whisper: an apology is owned or whispered, never a guessing game.
  const isSorry = occasion === 'Sorry';
  const [revealMode, setRevealMode] = useState<'classic' | 'guess' | 'anonymous'>(
    preselected?.mode || (creator || preselected?.occasion === 'Sorry' ? 'classic' : 'guess'));
  const [revealOnForgive, setRevealOnForgive] = useState<boolean>(preselected?.reveal_on_forgive ?? true);
  const sorryLevel: string | null = preselected?.sorry_level ?? null;
  const [guessHints, setGuessHints] = useState<string[]>(['', '', '']);
  const [guessNames, setGuessNames] = useState('');
  const [valueTeaser, setValueTeaser] = useState<'mystery' | 'figures'>('mystery');
  const opensAt = preselected?.opens && new Date(`${preselected.opens}T00:00`).getTime() > Date.now() + 10 * 60_000 ? `${preselected.opens}T00:00` : null;
  const [schedule, setSchedule] = useState<'now' | 'later'>(opensAt ? 'later' : 'now');
  const [unlockLocal, setUnlockLocal] = useState(opensAt || nextMidnightLocal());
  // Creator link extras
  const [wallNote, setWallNote] = useState('');
  const [onWall, setOnWall] = useState(true);
  
  // Message state
  const [messageType, setMessageType] = useState<'text' | 'audio' | 'video'>('text');
  const [messageText, setMessageText] = useState<string>(preselected?.message || '');
  const [aiTone, setAiTone] = useState('warm');
  const [aiGenerating, setAiGenerating] = useState(false);

  // Gift state
  const [giftMode, setGiftMode] = useState<'money' | 'item' | 'physical'>(preselected?.type === 'physical' ? 'physical' : preselected?.item ? 'item' : 'money');
  const [physical, setPhysical] = useState<PhysicalChoice>(() => emptyPhysical());
  // Currency: the visitor's own (detected from where they are) unless they picked one before.
  const preferred = auth?.user?.currency_chosen ? auth?.user?.preferred_currency : null;
  const has = (code?: string | null) => !!code && currencies.some((c: any) => c.code === code);
  const [currency, setCurrency] = useState<string>(
    has(preselected?.currency) ? preselected.currency
      : creator && has(creator.currency) ? creator.currency
      : has(preferred) ? preferred
      : has(cms?.geo_currency) ? cms.geo_currency
      : has(auth?.user?.preferred_currency) ? auth.user.preferred_currency : (currencies[0]?.code ?? 'NGN')
  );
  const [amount, setAmount] = useState<number>(() => {
    if (preselected?.amount) return Number(preselected.amount);
    const cur = currencies.find((c: any) => c.code === currency);
    const perUsd = Number(cur?.per_usd ?? 1);
    if (preselected?.price_usd) return Math.max(1, niceAmount(preselected.price_usd * perUsd, cur?.decimals ?? 2));
    return presetsFor(cur)[1];
  });
  const [selectedItem, setSelectedItem] = useState(preselected?.item || '');

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);


  const [isSubmitting, setIsSubmitting] = useState(false);

  // Mystery hint — the one line the recipient reads before the reveal
  const RELATIONSHIPS = ['Family', 'Partner', 'Friend', 'Old friend', 'Colleague', 'Mentor', 'Other'];
  const [relationship, setRelationship] = useState('');
  const [hint, setHint] = useState('');
  const [hintLoading, setHintLoading] = useState(false);

  const fetchHint = async (rel = relationship) => {
    setHintLoading(true);
    try {
      const res = await fetch('/gift-hint', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
        },
        body: JSON.stringify({ relationship: rel || 'Other', occasion, recipient_name: recipientName }),
      });
      const data = await res.json();
      if (data.hint) setHint(data.hint);
    } catch {
      toast.error('Could not write a hint right now. You can type your own.');
    } finally {
      setHintLoading(false);
    }
  };

  useEffect(() => {
    if (step === 3 && !hint && !hintLoading) fetchHint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const STEPS = ['Recipient', 'Message', 'Gift', 'Review'];

  // AI draft generator
  const generateAiMessage = async () => {
    setAiGenerating(true);
    try {
      const res = await fetch('/giftsense/write-message', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
        },
        body: JSON.stringify({
          recipient: recipientName,
          occasion,
          tone: aiTone,
          draft: messageText,
        }),
      });
      const data = await res.json();
      if (data.text) {
        setMessageText(data.text);
        toast.success('AI message crafted!');
      }
    } catch {
      toast.error('Could not generate message at this moment.');
    } finally {
      setAiGenerating(false);
    }
  };

  const currentCurrency = currencies.find((c: any) => c.code === currency) || { symbol: '$', code: 'USD' };
  const feeRate = cms?.fee_rate || 0.02;
  // A physical gift is priced by the vendor, in naira.
  const isPhysical = giftMode === 'physical' && !creator;
  const giftAmount = isPhysical ? (physical.product?.total ?? 0) : amount;
  const sym = isPhysical ? '₦' : currentCurrency.symbol;
  const fee = Math.round(giftAmount * feeRate * 100) / 100;
  const total = giftAmount + fee;

  const validateCurrentStep = () => {
    if (step === 0 && !creator) {
      if (!recipientName.trim() || recipientName.length < 2) {
        toast.error("Please enter the recipient's name.");
        return false;
      }
      if (delivery !== 'Link' && !contact.trim()) {
        toast.error(`Please provide the recipient's ${delivery === 'Email' ? 'email' : 'phone number'}.`);
        return false;
      }
    }
    if (step === 1) {
      if (messageType === 'text' && messageText.trim().length < 4) {
        toast.error('Please write a short heartfelt message.');
        return false;
      }
    }
    if (step === 2 && isPhysical) {
      const err = physicalError(physical);
      if (err) { toast.error(err); return false; }
    } else if (step === 2) {
      if (amount <= 0) {
        toast.error('Please enter a valid gift amount.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setStep((s) => Math.min(s + 1, 3));
    }
  };

  const resetRecording = () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordSeconds(0);
  };

  const handleCurrencyChange = (newCode: string) => {
    const target = currencies.find((c: any) => c.code === newCode);
    setAmount(niceAmount(convertAmount(amount, currentCurrency as any, target), target?.decimals ?? 2));
    setCurrency(newCode);
    // Remember it, so they don't have to switch again.
    if (auth?.user) {
      const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
      void fetch('/account/currency', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(m ? { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) } : {}) }, body: JSON.stringify({ currency: newCode }) }).catch(() => undefined);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (schedule === 'later') {
      const t = new Date(unlockLocal).getTime();
      if (!unlockLocal || Number.isNaN(t) || t < Date.now() + 60_000) {
        toast.error('Pick an opening time at least a minute from now.');
        return;
      }
    }
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('recipient_name', recipientName);
      formData.append('delivery', delivery);
      if (contact) formData.append('recipient_contact', contact);
      formData.append('occasion', occasion);
      formData.append('message_type', messageType);
      formData.append('message_text', messageText || '');
      formData.append('currency', isPhysical ? 'NGN' : currency);
      formData.append('amount', String(giftAmount));
      if (isPhysical) appendPhysical(formData, physical);
      if (relationship) formData.append('relationship', relationship);
      if (hint.trim()) formData.append('sender_hint', hint.trim());
      if (giftMode === 'item' && selectedItem) formData.append('item', selectedItem);
      formData.append('reveal_mode', isSorry && revealMode === 'guess' ? 'classic' : revealMode);
      if (isSorry) {
        if (sorryLevel) formData.append('sorry_level', sorryLevel);
        formData.append('reveal_on_forgive', revealMode === 'anonymous' && revealOnForgive ? '1' : '0');
      }
      if (revealMode === 'guess') {
        const hints = guessHints.map((h, i) => (i === 0 ? (h.trim() || hint.trim()) : h.trim()));
        hints.forEach((h) => formData.append('guess_hints[]', h));
        if (guessNames.trim()) formData.append('guess_names', guessNames.trim());
      }
      formData.append('value_teaser', valueTeaser);
      if (schedule === 'later') formData.append('unlock_at', new Date(unlockLocal).toISOString());
      if (creator) {
        formData.append('creator', creator.username);
        if (wallNote.trim()) formData.append('wall_note', wallNote.trim());
        formData.append('on_wall', onWall ? '1' : '0');
      }
      if (recordedBlob) {
        const t = recordedBlob.type || (messageType === 'video' ? 'video/webm' : 'audio/webm');
        const ext = t.includes('mp4') ? (messageType === 'video' ? 'mp4' : 'm4a') : t.includes('ogg') ? 'ogg' : t.includes('mpeg') ? 'mp3' : t.includes('wav') ? 'wav' : 'webm';
        formData.append('media', recordedBlob, `greeting.${ext}`);
      }

      const res = await fetch('/create', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
        },
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.token) {
        router.visit(`/checkout/${data.token}`);
      } else if (res.status === 401 && data.needs_account) {
        toast.error(data.message);
        router.visit('/register?redirect=%2Fcreate');
      } else if (res.status === 419) {
        toast.error('Your session expired. Refresh the page and try again.');
      } else {
        const first = data.errors ? (Object.values(data.errors)[0] as string[])[0] : null;
        toast.error(first || data.message || "The gift couldn't be saved. Check each step and try again.");
      }
    } catch {
      toast.error('Connection error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <Head title="Create a Mystery Gift — Giftnify" />

      <div className="max-w-2xl mx-auto space-y-6 pb-20">
        {!auth?.user && (cms?.site?.features?.require_account ?? true) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E5007D]/20 bg-[#FFF0F7] px-5 py-4">
            <p className="text-sm font-semibold text-[#251522]">You're looking around. <span className="text-[#7B6674]">Create a free account to send a gift.</span></p>
            <a href="/register?redirect=%2Fcreate" className="rounded-full bg-gradient-primary px-4 py-2 text-sm font-extrabold text-white shadow-glow">Create account</a>
          </div>
        )}
        
        {/* Step Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => step > 0 && setStep(step - 1)}
            disabled={step === 0}
            className={`p-2.5 rounded-2xl border border-[#EADDE5] bg-white shadow-soft hover:bg-[#FFF0F7] transition ${
              step === 0 ? 'opacity-30 cursor-not-allowed' : 'opacity-100'
            }`}
          >
            <ChevronLeft className="w-5 h-5 text-[#251522]" />
          </button>

          {/* Stepper Progress */}
          <div className="flex items-center gap-2">
            {STEPS.map((sName, idx) => (
              <div key={sName} className="flex items-center gap-2">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    idx <= step
                      ? 'bg-gradient-primary text-white shadow-glow'
                      : 'bg-[#FFF0F7] text-[#7B6674] border border-[#EADDE5]'
                  }`}
                >
                  {idx + 1}
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`w-6 h-1 rounded-full ${
                      idx < step ? 'bg-[#E5007D]' : 'bg-[#EADDE5]'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>

          <span className="text-xs font-extrabold uppercase tracking-wider text-[#E5007D]">
            {STEPS[step]}
          </span>
        </div>

        {isSorry && (
          <div className="flex items-center gap-3 rounded-2xl bg-gradient-plum px-5 py-4 text-white">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/95"><Glyph name="sorry" size={30} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">Apology Whisper{recipientName ? ` to ${recipientName}` : ''}</p>
              <p className="text-sm text-white/75">Your apology and gift are ready. Add how to reach them, then pay.</p>
            </div>
            <a href={`/sorry${recipientName ? `?to=${encodeURIComponent(recipientName)}` : ''}`} className="shrink-0 text-sm font-bold text-[#FFD27A] hover:underline">Change words</a>
          </div>
        )}

        {/* STEP 0 (creator link): who it's for is already decided */}
        {step === 0 && creator && (
          <div className="p-7 sm:p-9 rounded-3xl bg-white border border-[#EADDE5] shadow-soft space-y-6">
            <div className="flex items-center gap-4">
              {creator.avatar_url
                ? <img src={creator.avatar_url} alt="" className="size-16 rounded-full object-cover ring-4 ring-[#FFF0F7]" />
                : <span className="grid size-16 place-items-center rounded-full bg-gradient-primary font-display text-2xl font-extrabold text-white">{creator.name.slice(0, 1)}</span>}
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#251522]">Giftnify {creator.name}</h2>
                <p className="text-sm text-[#7B6674]">@{creator.username}. Your gift lands in their Giftnify wallet when they open it.</p>
                <a href="/create" className="mt-1 inline-block text-xs font-bold text-[#B4005E] hover:underline">Gift someone else</a>
              </div>
            </div>
            <div>
              <label htmlFor="occasion-creator" className="block text-xs font-bold text-[#7B6674] mb-2">What's it for?</label>
              <select id="occasion-creator" value={occasion} onChange={(e) => setOccasion(e.target.value)}
                className="w-full px-4 py-3.5 rounded-2xl border border-[#EADDE5] bg-white text-sm font-semibold text-[#251522] focus:border-[#E5007D] outline-none">
                {['Just Because', 'Birthday', 'New Job', 'Congratulations', 'Thank You', 'Wedding', 'Graduation'].map((o) => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="wall-note" className="block text-xs font-bold text-[#7B6674] mb-2">A short public note (optional)</label>
              <input id="wall-note" maxLength={140} value={wallNote} onChange={(e) => setWallNote(e.target.value)} placeholder="e.g. Happy birthday! Keep creating"
                className="w-full px-4 py-3.5 rounded-2xl border border-[#EADDE5] bg-white text-sm text-[#251522] placeholder:text-[#A898A3] focus:border-[#E5007D] outline-none" />
              <label className="mt-3 flex items-center gap-2.5 text-sm font-semibold text-[#251522]">
                <input type="checkbox" checked={onWall} onChange={(e) => setOnWall(e.target.checked)} className="size-4 accent-[#E5007D]" />
                Show my note on {creator.name.split(' ')[0]}'s page (the amount is never shown)
              </label>
            </div>
            <button type="button" onClick={handleNext} className="w-full py-4 rounded-2xl font-bold bg-gradient-primary text-white shadow-glow flex items-center justify-center gap-2">
              Next: your message <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* STEP 0: RECIPIENT */}
        {step === 0 && !creator && (
          <div className="p-7 sm:p-9 rounded-3xl bg-white border border-[#EADDE5] shadow-soft space-y-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-[#251522]">Who is this gift for?</h2>
              <p className="text-sm text-[#7B6674]">Choose your recipient and how they will receive the reveal link.</p>
            </div>

            {/* Already on Giftnify? Gift them by username. */}
            <div className="rounded-2xl bg-[#FFF5FA] p-4">
              <p className="mb-2.5 text-sm font-extrabold text-[#251522]">Already on Giftnify? Find them by username</p>
              <PersonSearch
                search={async (q) => { const r = await jsonFetch<{ people: Person[] }>(`/people/search?q=${encodeURIComponent(q)}`); return r.ok ? r.data.people : []; }}
                onPick={(p) => router.visit(`/create?creator=${encodeURIComponent(p.username)}${occasion ? `&occasion=${encodeURIComponent(occasion)}` : ''}`)}
              />
              <p className="mt-2 text-xs font-semibold text-[#7B6674]">Or fill in their name and phone or email below.</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#7B6674] mb-2">
                  Recipient's Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Mimi Ada, David, Mom"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl border border-[#EADDE5] bg-white text-sm text-[#251522] placeholder:text-[#A898A3] focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10 outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#7B6674] mb-2">
                  Occasion
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {occasions.map((occ: any) => (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() => setOccasion(occ.id)}
                      className={`p-3.5 rounded-2xl border text-center flex flex-col items-center gap-2 transition ${
                        occasion === occ.id
                          ? 'border-2 border-[#E5007D] bg-[#FFF0F7] text-[#251522] font-bold shadow-sm'
                          : 'border-[#EADDE5] bg-white text-[#7B6674] hover:border-[#E5007D]/40 hover:bg-[#FFF0F7]/40'
                      }`}
                    >
                      <Icon3D name={occ.icon || 'gift'} size="xs" />
                      <span className="text-xs">{occ.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#7B6674] mb-2">
                  Delivery Channel
                </label>
                <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(channels.length, 4)}, minmax(0, 1fr))` }}>
                  {[
                    { id: 'WhatsApp', icon: Smartphone },
                    { id: 'SMS', icon: Smartphone },
                    { id: 'Email', icon: Mail },
                    { id: 'Link', icon: LinkIcon },
                  ].filter((ch) => channels.includes(ch.id)).map((ch) => {
                    const IconComp = ch.icon;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setDelivery(ch.id)}
                        className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 transition text-xs font-bold ${
                          delivery === ch.id
                            ? 'border-2 border-[#E5007D] bg-[#FFF0F7] text-[#E5007D]'
                            : 'border-[#EADDE5] bg-white text-[#7B6674] hover:bg-[#FFF0F7]/40'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                        <span>{ch.id}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {delivery !== 'Link' && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#7B6674] mb-2">
                    {delivery === 'Email' ? "Recipient's Email" : "Recipient's Phone (with country code)"}
                  </label>
                  <input
                    type={delivery === 'Email' ? 'email' : 'tel'}
                    placeholder={delivery === 'Email' ? 'name@example.com' : '+234 803 555 0142'}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    className="w-full px-4 py-3.5 rounded-2xl border border-[#EADDE5] bg-white text-sm text-[#251522] placeholder:text-[#A898A3] focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10 outline-none transition"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="w-full py-4 rounded-2xl font-bold bg-gradient-primary text-white shadow-glow hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2"
            >
              <span>Continue to Message</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 1: MESSAGE */}
        {step === 1 && (
          <div className="p-7 sm:p-9 rounded-3xl bg-white border border-[#EADDE5] shadow-soft space-y-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-[#251522]">Record your mystery message</h2>
              <p className="text-sm text-[#7B6674]">The recipient must open this to find out who sent the gift and unlock the surprise.</p>
            </div>

            {/* Type tabs */}
            <div className="flex gap-2 p-1.5 rounded-2xl bg-[#FFF0F7] border border-[#EADDE5]">
              {[
                { id: 'text', label: 'Written Note', icon: MessageSquare },
                { id: 'video', label: 'Video Greeting', icon: Video },
                { id: 'audio', label: 'Voice Note', icon: Mic },
              ].map((t) => {
                const IconComp = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMessageType(t.id as any)}
                    className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
                      messageType === t.id
                        ? 'bg-white text-[#251522] shadow-sm'
                        : 'text-[#7B6674] hover:text-[#251522]'
                    }`}
                  >
                    <IconComp className="w-4 h-4 text-[#E5007D]" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {messageType === 'text' && (
              <div className="space-y-3">
                <textarea
                  rows={5}
                  placeholder={`Write your heartfelt ${occasion} message to ${recipientName || 'them'}...`}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  className="w-full p-4 rounded-2xl border border-[#EADDE5] bg-white text-sm text-[#251522] placeholder:text-[#A898A3] focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10 outline-none leading-relaxed transition"
                />

                {/* AI Assistant Pill */}
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#FFF0F7] border border-[#EADDE5]">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#E5007D]">
                    <Sparkles className="w-4 h-4" />
                    <span>GiftGenie Writer</span>
                  </div>
                  <button
                    type="button"
                    onClick={generateAiMessage}
                    disabled={aiGenerating}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-primary text-white text-xs font-bold shadow-sm hover:opacity-95 transition flex items-center gap-1.5"
                  >
                    {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Polish / Generate</span>
                  </button>
                </div>
              </div>
            )}

            {messageType !== 'text' && (
              <MessageRecorder
                key={messageType}
                kind={messageType === 'video' ? 'video' : 'audio'}
                maxSeconds={120}
                music={(cms?.site?.music ?? []) as MusicTrack[]}
                value={recordedUrl ? { url: recordedUrl, duration: recordSeconds } : null}
                onRecorded={(r) => { setRecordedBlob(r.blob); setRecordedUrl(r.url); setRecordSeconds(r.duration); }}
                onReset={resetRecording}
              />
            )}

            <button
              type="button"
              onClick={handleNext}
              className="w-full py-4 rounded-2xl font-bold bg-gradient-primary text-white shadow-glow hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2"
            >
              <span>Continue to Gift Selection</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2: GIFT SELECTION */}
        {step === 2 && (
          <div className="p-7 sm:p-9 rounded-3xl bg-white border border-[#EADDE5] shadow-soft space-y-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-[#251522]">Attach cash or a real gift</h2>
              <p className="text-sm text-[#7B6674]">{isPhysical ? 'Cakes, perfume, hampers and more, delivered to their door.' : 'Choose the value to be discovered inside the mystery box.'}</p>
            </div>

            {!creator && (
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#FFF5FA] p-1.5" role="tablist" aria-label="Gift type">
                {([['money', DollarSign, 'Cash'], ['physical', GiftIcon, 'Physical gift']] as const).map(([m, Icon, l]) => {
                  const on = m === 'physical' ? isPhysical : !isPhysical;
                  return (
                    <button key={m} type="button" role="tab" aria-selected={on} onClick={() => setGiftMode(m === 'money' && preselected?.item ? 'item' : m)}
                      className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold transition ${on ? 'bg-white text-[#E5007D] shadow-sm' : 'text-[#7B6674] hover:text-[#251522]'}`}>
                      <Icon className="size-4" aria-hidden /> {l}
                    </button>
                  );
                })}
              </div>
            )}

            {isPhysical ? (
              <PhysicalGiftPicker value={physical} onChange={setPhysical} loadCatalog={loadCatalog} recipientName={recipientName} />
            ) : (<>

            {/* Currency Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#7B6674]">
                Currency
              </span>
              <CurrencyPicker value={currency} currencies={currencies} detected={cms?.geo_currency} popular={cms?.popular_currencies ?? []} onChange={handleCurrencyChange} />
            </div>

            {/* Quick chips */}
            <div className="grid grid-cols-4 gap-2">
              {presetsFor(currentCurrency as any).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(preset)}
                  className={`py-3 rounded-2xl border text-sm font-bold transition ${
                    amount === preset
                      ? 'border-2 border-[#E5007D] bg-[#FFF0F7] text-[#E5007D] shadow-sm font-black'
                      : 'border-[#EADDE5] bg-white text-[#251522] hover:border-[#E5007D]/40'
                  }`}
                >
                  {currentCurrency.symbol}{preset.toLocaleString()}
                </button>
              ))}
            </div>

            {/* Custom Amount Input */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#7B6674] mb-2">
                Custom Amount
              </label>
              <div className="flex items-center rounded-2xl border border-[#EADDE5] bg-white transition focus-within:border-[#E5007D] focus-within:ring-4 focus-within:ring-[#E5007D]/10">
                <span className="shrink-0 pl-4 pr-2 text-lg font-bold text-[#7B6674]">{currentCurrency.symbol}</span>
                <input
                  type="number"
                  min="1"
                  inputMode="decimal"
                  aria-label={`Amount in ${currentCurrency.code}`}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="min-w-0 flex-1 bg-transparent py-3.5 pr-4 text-lg font-bold text-[#251522] outline-none"
                />
                <span className="shrink-0 pr-4 text-xs font-bold text-[#7B6674]">{currentCurrency.code}</span>
              </div>
            </div>
            </>)}

            <button
              type="button"
              onClick={handleNext}
              className="w-full py-4 rounded-2xl font-bold bg-gradient-primary text-white shadow-glow hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2"
            >
              <span>Review Mystery Gift</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 3: REVIEW & CONTINUE */}
        {step === 3 && (
          <div className="p-7 sm:p-9 rounded-3xl bg-white border border-[#EADDE5] shadow-soft space-y-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-[#251522]">Review your surprise</h2>
              <p className="text-sm text-[#7B6674]">Confirm everything looks perfect before proceeding to checkout.</p>
            </div>

            {/* Live Gift Preview Card */}
            <div className="p-6 rounded-2xl bg-gradient-to-br from-[#FFF0F7] to-[#FCE2EF] border border-[#EADDE5] space-y-4">
              <div className="flex items-center justify-between border-b border-[#EADDE5] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white shadow-soft flex items-center justify-center">
                    <Icon3D name="gift-open" size="xs" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#251522]">{isPhysical && physical.product ? physical.product.name : `${occasion} Mystery Gift`}</h4>
                    <p className="text-xs text-[#7B6674]">{creator ? `For @${creator.username}'s gift link` : `For ${recipientName} via ${delivery}`}</p>
                  </div>
                </div>
                <span className="text-xl font-black text-[#E5007D]">
                  {sym}{giftAmount.toLocaleString()}
                </span>
              </div>

              <div className="text-xs text-[#251522] italic line-clamp-3 bg-white/80 p-3.5 rounded-xl border border-[#EADDE5]">
                "{messageText || 'Heartfelt personal note.'}"
              </div>
            </div>

            {/* How the mystery plays out */}
            <div className="space-y-3 rounded-2xl border border-[#EADDE5] p-5">
              <div>
                <h3 className="text-base font-extrabold text-[#251522]">{isSorry ? 'Own it, or whisper it?' : 'How should the reveal play out?'}</h3>
                <p className="text-xs text-[#7B6674]">{isSorry ? 'They read your apology first, then see who it is from.' : 'Your name and the gift stay hidden until the end either way.'}</p>
              </div>
              <div className={`grid gap-2 ${isSorry ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`} role="radiogroup" aria-label="Reveal style">
                {(isSorry ? ([
                  ['classic', Eye, 'Named', "They see it's you after reading your apology."],
                  ['anonymous', EyeOff, 'Anonymous', 'They feel the sincerity without seeing your name.'],
                ] as const) : ([
                  ['guess', HelpCircle, 'Guess who', 'They get 3 tries, with a new hint each time. They can skip.'],
                  ['classic', Eye, 'Reveal after the message', 'A hint, your message, then your name.'],
                  ['anonymous', EyeOff, 'Stay anonymous', 'They never find out it was you.'],
                ] as const)).map(([m, Ico, title, desc]) => (
                  <button key={m} type="button" role="radio" aria-checked={revealMode === m} onClick={() => setRevealMode(m)}
                    className={`rounded-2xl border p-3.5 text-left transition ${revealMode === m ? 'border-[#E5007D] bg-[#FFF0F7] ring-4 ring-[#E5007D]/10' : 'border-[#EADDE5] bg-white hover:border-[#E5007D]/40'}`}>
                    <Ico className={`size-5 ${revealMode === m ? 'text-[#E5007D]' : 'text-[#7B6674]'}`} aria-hidden />
                    <span className="mt-2 block text-sm font-extrabold text-[#251522]">{title}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[#7B6674]">{desc}</span>
                  </button>
                ))}
              </div>

              {isSorry && revealMode === 'anonymous' && (
                <label className="flex items-start gap-3 rounded-2xl bg-[#FFF8E6] p-3.5 text-sm">
                  <input type="checkbox" checked={revealOnForgive} onChange={(e) => setRevealOnForgive(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#E5007D]" />
                  <span><b className="text-[#251522]">Show my name if they forgive me</b><br /><span className="text-xs text-[#7A4B00]">If they tap Forgive, they see it was you. Otherwise you stay anonymous.</span></span>
                </label>
              )}

              {revealMode === 'guess' && !isSorry && (
                <div className="space-y-2.5 pt-1">
                  {guessHints.map((h, i) => (
                    <div key={i}>
                      <label htmlFor={`guess-hint-${i}`} className="block text-xs font-bold text-[#7B6674] mb-1">
                        Hint {i + 1} {i === 0 ? '(shown first)' : `(after ${i} wrong ${i === 1 ? 'guess' : 'guesses'})`}
                      </label>
                      <input id={`guess-hint-${i}`} maxLength={120} value={i === 0 && !h ? hint : h}
                        onChange={(e) => setGuessHints((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))}
                        placeholder={['We met in school', 'I have dreads', 'I called you last week'][i]}
                        className="w-full rounded-xl border border-[#EADDE5] bg-[#FFF8FB] px-3.5 py-2.5 text-sm font-semibold text-[#251522] outline-none focus:border-[#E5007D]" />
                    </div>
                  ))}
                  <div>
                    <label htmlFor="guess-names" className="block text-xs font-bold text-[#7B6674] mb-1">Other names they might call you (optional)</label>
                    <input id="guess-names" maxLength={120} value={guessNames} onChange={(e) => setGuessNames(e.target.value)}
                      placeholder="e.g. Bayo, Big Sis, Mummy T"
                      className="w-full rounded-xl border border-[#EADDE5] bg-[#FFF8FB] px-3.5 py-2.5 text-sm font-semibold text-[#251522] outline-none focus:border-[#E5007D]" />
                    <p className="mt-1 text-[11px] text-[#7B6674]">Your account name always counts as a right answer. Don't put your name in a hint.</p>
                  </div>
                </div>
              )}
            </div>

            {/* Value teaser + schedule */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-[#EADDE5] p-5">
                <h3 className="text-sm font-extrabold text-[#251522]">What they know about the value</h3>
                {([['mystery', 'Total mystery', 'Nothing until the reveal.'], ['figures', isPhysical ? 'Tease it' : 'Tease how big', isPhysical ? `"It's not cash. It's something you'll love."` : `"It's a ${String(Math.floor(amount)).length}-figure ${currentCurrency.symbol} gift"`]] as const).map(([v, t, d]) => (
                  <label key={v} className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 ${valueTeaser === v ? 'border-[#E5007D] bg-[#FFF0F7]' : 'border-[#EADDE5]'}`}>
                    <input type="radio" name="teaser" checked={valueTeaser === v} onChange={() => setValueTeaser(v)} className="mt-0.5 accent-[#E5007D]" />
                    <span><span className="block text-sm font-bold text-[#251522]">{t}</span><span className="block text-[11px] text-[#7B6674]">{d}</span></span>
                  </label>
                ))}
              </div>
              <div className="space-y-2 rounded-2xl border border-[#EADDE5] p-5">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#251522]"><CalendarClock className="size-4 text-[#E5007D]" aria-hidden /> When it opens</h3>
                {([['now', 'As soon as it\'s paid'], ['later', 'At a set time (e.g. midnight on their birthday)']] as const).map(([v, t]) => (
                  <label key={v} className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 ${schedule === v ? 'border-[#E5007D] bg-[#FFF0F7]' : 'border-[#EADDE5]'}`}>
                    <input type="radio" name="schedule" checked={schedule === v} onChange={() => setSchedule(v)} className="mt-0.5 accent-[#E5007D]" />
                    <span className="text-sm font-bold text-[#251522]">{t}</span>
                  </label>
                ))}
                {schedule === 'later' && (
                  <div className="space-y-1.5">
                    <label htmlFor="unlock-at" className="sr-only">Opening time</label>
                    <input id="unlock-at" type="datetime-local" value={unlockLocal} min={toLocalInput(new Date(Date.now() + 5 * 60_000))} onChange={(e) => setUnlockLocal(e.target.value)}
                      className="w-full rounded-xl border border-[#EADDE5] bg-white px-3 py-2.5 text-sm font-semibold text-[#251522] outline-none focus:border-[#E5007D]" />
                    <p className="text-[11px] text-[#7B6674]">They get a "something is coming" message now, and a countdown until it opens. Your time zone.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Mystery hint */}
            {revealMode !== 'guess' && <div className="space-y-3 rounded-2xl border border-[#EADDE5] p-5">
              <div>
                <h3 className="text-base font-extrabold text-[#251522]">The hint they'll see first</h3>
                <p className="text-xs text-[#7B6674]">It should make them curious without giving you away. Pick how they know you and we'll write one, or type your own.</p>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="How do they know you?">
                {RELATIONSHIPS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={relationship === r}
                    onClick={() => { setRelationship(r); fetchHint(r); }}
                    className={`rounded-full border px-3.5 py-2 text-xs font-bold transition ${relationship === r ? 'border-[#251522] bg-[#251522] text-white' : 'border-[#EADDE5] bg-white text-[#251522] hover:border-[#251522]/30'}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <label htmlFor="sender-hint" className="sr-only">Hint</label>
              <textarea
                id="sender-hint"
                rows={2}
                maxLength={180}
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder={hintLoading ? 'Writing a hint…' : 'Someone who…'}
                className="w-full resize-none rounded-2xl border border-[#EADDE5] bg-[#FFF8FB] p-3.5 text-sm font-semibold text-[#251522] outline-none focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10"
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-[#7B6674]">Don't include your name. If it gives you away, we'll replace it.</p>
                <button type="button" onClick={() => fetchHint()} disabled={hintLoading} className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#B4005E] disabled:opacity-50">
                  {hintLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} Write another
                </button>
              </div>
            </div>}

            {/* Price Breakdown */}
            <div className="space-y-2.5 pt-2 text-sm border-t border-[#EADDE5]">
              <div className="flex justify-between text-[#7B6674]">
                <span>{isPhysical ? 'Gift + delivery' : 'Gift Amount'}</span>
                <span className="font-semibold text-[#251522]">{sym}{giftAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#7B6674]">
                <span>Platform Delivery & Guarantee (2%)</span>
                <span className="font-semibold text-[#251522]">{sym}{fee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-[#251522] pt-2 border-t border-[#EADDE5]">
                <span>Total to Pay</span>
                <span className="text-xl font-black text-[#E5007D]">{sym}{total.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full py-4 rounded-2xl font-bold bg-gradient-primary text-white shadow-glow hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Securing Gift...</span>
                </>
              ) : (
                <>
                  <Lock className="w-5 h-5" />
                  <span>Continue to Secure Payment</span>
                </>
              )}
            </button>
          </div>
        )}

      </div>
    </AppLayout>
  );
}
