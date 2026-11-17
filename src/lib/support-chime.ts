/**
 * Support-queue chime + incoming-message detection (TODO 10.2).
 *
 * The chime asset is a generated two-tone MP3 at public/audio/support-chime.mp3.
 * Playback is fail-soft: no audio environment, autoplay blocks, and play()
 * rejections all resolve to silence — the queue must never break over a sound.
 */
export const SUPPORT_CHIME_URL = "/audio/support-chime.mp3";

export interface ChimeAudio {
  play(): Promise<void> | void;
}

export function playSupportChime(
  createAudio: () => ChimeAudio | undefined = defaultCreateAudio,
): void {
  try {
    const audio = createAudio();
    if (!audio) return;
    const result = audio.play();
    if (result && typeof (result as Promise<void>).catch === "function") {
      (result as Promise<void>).catch(() => {
        /* autoplay blocked: fail soft */
      });
    }
  } catch {
    /* no audio in this environment: fail soft */
  }
}

function defaultCreateAudio(): ChimeAudio | undefined {
  if (typeof window === "undefined" || typeof Audio === "undefined") return undefined;
  return new Audio(SUPPORT_CHIME_URL);
}

export interface IncomingMessageLike {
  id: string;
  role: string;
  sessionId: string;
}

/** Unseen customer messages only: assistant and human_agent traffic never chimes. */
export function findNewUserMessages(
  seenIds: ReadonlySet<string>,
  incoming: IncomingMessageLike[],
): IncomingMessageLike[] {
  return incoming.filter((m) => m.role === "user" && !seenIds.has(m.id));
}
