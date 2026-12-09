import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, getToken } from "@/lib/api";
import { AppShell, PageHeader } from "@/components/giftnify/ui";
import { ProfileForm, type ProfileData } from "@/components/giftnify/profile/ProfileForm";

export const Route = createFileRoute("/profile_/edit")({
  head: () => ({ meta: [{ title: "Profile settings — Giftnify" }] }),
  component: EditProfile,
});

function EditProfile() {
  const [profile, setProfile] = useState<ProfileData | null | undefined>(undefined);

  useEffect(() => {
    if (!getToken()) { setProfile(null); return; }
    api<{ profile: ProfileData }>("/me/profile").then((d) => setProfile(d.profile)).catch(() => setProfile(null));
  }, []);

  const check = useCallback(async (u: string) => {
    try { return await api<{ ok: boolean; message: string }>(`/username/check?username=${encodeURIComponent(u)}`); }
    catch { return { ok: false, message: "Could not check that username." }; }
  }, []);

  const save = async (fd: FormData) => {
    try {
      const d = await api<{ profile: ProfileData }>("/me/profile", { body: fd });
      return { ok: true as const, profile: d.profile };
    } catch (e) {
      return { ok: false as const, error: e instanceof ApiError ? e.message : "That did not save. Try again." };
    }
  };

  return (
    <AppShell>
      <PageHeader title="Profile settings" back="/profile" />
      {profile === undefined && <div className="h-96 animate-pulse rounded-3xl bg-muted" aria-busy="true" />}
      {profile === null && (
        <div className="rounded-3xl bg-blush p-6 text-center">
          <p className="font-extrabold">Sign in to edit your profile</p>
          <Link to="/auth" search={{ redirect: "/profile/edit" }} className="mt-4 inline-flex h-12 items-center rounded-full bg-primary px-6 font-extrabold text-primary-foreground">Sign in</Link>
        </div>
      )}
      {profile && (
        <div className="mx-auto max-w-lg rounded-[2rem] border border-border bg-card p-5">
          <ProfileForm initial={profile} save={save} check={check} />
        </div>
      )}
    </AppShell>
  );
}
