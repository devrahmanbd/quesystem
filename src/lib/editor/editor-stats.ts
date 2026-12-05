export interface EditorStats {
  words: number;
  characters: number;
  readingTimeMinutes: number;
  readingTimeString: string;
}

/**
 * Step 149: Word count + reading time calculations.
 */
export function calculateEditorStats(htmlOrText: string): EditorStats {
  if (!htmlOrText || typeof htmlOrText !== "string") {
    return {
      words: 0,
      characters: 0,
      readingTimeMinutes: 1,
      readingTimeString: "1 min read",
    };
  }

  // Strip tags and decode entities
  const plainText = htmlOrText
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

  const words = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const characters = plainText.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(words / 200));

  return {
    words,
    characters,
    readingTimeMinutes,
    readingTimeString: `${readingTimeMinutes} min read`,
  };
}

/**
 * Local crash recovery storage manager.
 */
export interface LocalRecoverySnapshot {
  postId: string;
  title: string;
  html: string;
  timestamp: number;
}

function getStorage(): Storage | null {
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  if (typeof globalThis !== "undefined" && (globalThis as { localStorage?: Storage }).localStorage)
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  return null;
}

export const crashRecovery = {
  getKey(postId: string): string {
    return `que_recovery_post_${postId}`;
  },

  save(postId: string, title: string, html: string): void {
    const storage = getStorage();
    if (!storage || !postId) return;
    try {
      const snapshot: LocalRecoverySnapshot = {
        postId,
        title,
        html,
        timestamp: Date.now(),
      };
      storage.setItem(this.getKey(postId), JSON.stringify(snapshot));
    } catch {
      // Storage quota or private mode protection
    }
  },

  load(postId: string): LocalRecoverySnapshot | null {
    const storage = getStorage();
    if (!storage || !postId) return null;
    try {
      const raw = storage.getItem(this.getKey(postId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalRecoverySnapshot;
      if (parsed.postId === postId && typeof parsed.html === "string") {
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  },

  clear(postId: string): void {
    const storage = getStorage();
    if (!storage || !postId) return;
    try {
      storage.removeItem(this.getKey(postId));
    } catch {
      // Ignore
    }
  },
};
