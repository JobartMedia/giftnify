import { api, ApiError, getToken } from "./api";
import { startGiftPayment } from "./payments.functions";
import type { WhisperPayload, WhisperResult } from "@/components/giftnify/whisper/WhisperComposer";

/** Send a whisper through the website. Free ones go now; with a gift, the app's own checkout starts. */
export async function sendWhisper(p: WhisperPayload): Promise<WhisperResult> {
  if (!getToken()) return { ok: false, error: "Please sign in first.", signIn: true };
  try {
    const r = await api<{ token: string; free: boolean; link: string; delivered: boolean }>("/whispers", { body: { ...p } });
    if (r.free) return { ok: true, free: true, link: r.link, delivered: r.delivered };
    const pay = await startGiftPayment({ data: { token: r.token, origin: window.location.origin } });
    if (pay.status === "redirect") return { ok: true, free: false, link: r.link, delivered: false, redirect: pay.redirectUrl };
    return { ok: true, free: true, link: r.link, delivered: p.delivery !== "Link" };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return { ok: false, error: "Please sign in again.", signIn: true };
    return { ok: false, error: e instanceof ApiError ? e.message : "That did not send. Check your connection and try again." };
  }
}
