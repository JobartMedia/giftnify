import { api, ApiError } from "./api";
import type { LinkProfile, LinkSendResult } from "@/components/giftnify/whisper/WhisperLink";
import type { InboxItem, InboxLink } from "@/components/giftnify/whisper/WhisperInbox";

/** Personal whisper links (/w/name), like NGL, and the whisper inbox. */

export async function getWhisperLink(username: string): Promise<{ profile: LinkProfile; prompts: string[]; is_owner: boolean } | null> {
  try {
    return await api(`/w/${encodeURIComponent(username)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function sendToWhisperLink(username: string, input: { message: string; hints: string[]; prompt: string }): Promise<LinkSendResult> {
  try {
    const d = await api<{ count?: number }>(`/w/${encodeURIComponent(username)}`, { body: input });
    return { ok: true, count: d.count };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return { ok: false, error: "Create a free account to send.", needsAccount: true };
      return { ok: false, error: e.message };
    }
    return { ok: false, error: "No connection. Check your internet and try again." };
  }
}

export interface InboxData { link: InboxLink; prompts: string[]; items: InboxItem[]; reveal_price: string | null }

export async function getInbox(): Promise<InboxData> {
  return api<InboxData>("/me/inbox");
}

export async function saveWhisperLink(v: { prompt?: string | null; open?: boolean }): Promise<boolean> {
  try {
    await api("/me/whisper-link", { method: "PATCH", body: v });
    return true;
  } catch {
    return false;
  }
}
