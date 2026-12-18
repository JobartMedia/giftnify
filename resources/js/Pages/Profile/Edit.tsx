import React, { useCallback } from 'react';
import { Head, Link } from '@inertiajs/react';
import { ChevronRight, Gift, Wallet } from 'lucide-react';
import { AppLayout } from '../../Layouts/AppLayout';
import { ProfileForm, type ProfileData } from '../../Components/profile/ProfileForm';
import { Glyph } from '../../Components/icons/Glyph';
import { jsonFetch } from '../../lib/http';
import { ThemeChooser } from '../../Components/theme/ThemeToggle';

export default function ProfileEdit({ profile }: { profile: ProfileData }) {
  const check = useCallback(async (u: string) => {
    const r = await jsonFetch<{ ok: boolean; message: string }>(`/username/check?username=${encodeURIComponent(u)}`);
    return r.ok ? r.data : { ok: false, message: 'Could not check that username.' };
  }, []);

  const save = async (fd: FormData) => {
    const r = await jsonFetch<any>('/profile', { body: fd });
    if (r.ok) return { ok: true as const, profile: r.data.profile as ProfileData };
    const first = r.data?.errors ? (Object.values(r.data.errors)[0] as string[])[0] : r.data?.message;
    return { ok: false as const, error: first || 'That did not save. Try again.' };
  };

  return (
    <AppLayout>
      <Head title="Profile settings — Giftnify" />
      <div className="mx-auto max-w-lg pb-16">
        <h1 className="font-display text-3xl font-extrabold text-ink">Profile settings</h1>
        <p className="mt-1 text-ink-soft">How people see you, and the username they find you by.</p>
        <div className="mt-6 rounded-[2rem] border border-line bg-white p-5 sm:p-7">
          <ProfileForm initial={profile} save={save} check={check} />
        </div>
        <div className="mt-5 rounded-[2rem] border border-line bg-white p-5 sm:p-7">
          <p className="mb-3 font-bold text-ink">Appearance</p>
          <ThemeChooser />
        </div>
        <div className="mt-5 grid gap-2">
          {[
            { href: '/creator', label: 'Gift link page, amounts and fan wall', icon: <Gift className="size-5 text-magenta" aria-hidden /> },
            { href: '/inbox', label: 'Whisper inbox and question', icon: <Glyph name="whisper" size={22} /> },
            { href: '/wallet', label: 'Wallet', icon: <Wallet className="size-5 text-magenta" aria-hidden /> },
          ].map((r) => (
            <Link key={r.href} href={r.href} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 font-bold text-ink transition hover:border-ink/20">
              <span className="grid size-10 place-items-center rounded-xl bg-[#FFF0F7]">{r.icon}</span>
              <span className="flex-1">{r.label}</span>
              <ChevronRight className="size-4 text-ink-soft" aria-hidden />
            </Link>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
