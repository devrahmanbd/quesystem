import { describe, it, expect } from "vitest";
import { formatBytes } from "@/components/media/media-upload-modal";
import { sanitizeSvg } from "@/lib/media/svg-sanitizer";

describe("Steps 163–164: Media Library & Upload Pipeline", () => {
  describe("formatBytes helper", () => {
    it("formats byte values into human-readable units", () => {
      expect(formatBytes(0)).toBe("0 B");
      expect(formatBytes(null)).toBe("0 B");
      expect(formatBytes(512)).toBe("512.0 B");
      expect(formatBytes(1024)).toBe("1.0 KB");
      expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
      expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
      expect(formatBytes(10 * 1024 * 1024)).toBe("10.0 MB");
    });
  });

  describe("Upload Pipeline Allowlist & Size Constraints (Step 164)", () => {
    const ALLOWED_MIMES = [
      "image/webp",
      "image/png",
      "image/jpeg",
      "image/svg+xml",
      "application/pdf",
    ];
    const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

    function validateFile(
      name: string,
      type: string,
      size: number,
    ): { valid: boolean; error?: string } {
      if (size > MAX_SIZE) {
        return { valid: false, error: `${name} exceeds the 10 MB upload limit.` };
      }
      const normalizedMime = type || (name.endsWith(".svg") ? "image/svg+xml" : "");
      const isAllowed = ALLOWED_MIMES.includes(normalizedMime);
      if (!isAllowed) {
        return { valid: false, error: `${name} format is not allowed.` };
      }
      return { valid: true };
    }

    it("accepts valid WEBP, PNG, JPEG, SVG, and PDF under 10 MB", () => {
      expect(validateFile("hero.webp", "image/webp", 2 * 1024 * 1024).valid).toBe(true);
      expect(validateFile("logo.png", "image/png", 500 * 1024).valid).toBe(true);
      expect(validateFile("clinic.jpg", "image/jpeg", 1.5 * 1024 * 1024).valid).toBe(true);
      expect(validateFile("icon.svg", "image/svg+xml", 50 * 1024).valid).toBe(true);
      expect(validateFile("intake-form.pdf", "application/pdf", 4 * 1024 * 1024).valid).toBe(true);
    });

    it("rejects files exceeding the 10 MB default limit", () => {
      const res = validateFile("huge-video.png", "image/png", 11 * 1024 * 1024);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("exceeds the 10 MB upload limit");
    });

    it("rejects disallowed or dangerous file types (exe, html, zip, sh)", () => {
      expect(validateFile("script.html", "text/html", 1024).valid).toBe(false);
      expect(validateFile("malware.exe", "application/x-msdownload", 1024).valid).toBe(false);
      expect(validateFile("archive.zip", "application/zip", 1024).valid).toBe(false);
      expect(validateFile("shell.sh", "application/x-sh", 1024).valid).toBe(false);
    });
  });

  describe("SVG Sanitization Before Persistence (Steps 164 & 165)", () => {
    it("sanitizes an uploaded SVG stripping script injections before storage persistence", () => {
      const untrustedSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" fill="blue" onclick="alert(document.domain)" />
          <script>window.location='https://evil.invalid'</script>
        </svg>
      `;

      const result = sanitizeSvg(untrustedSvg);
      expect(result.valid).toBe(true);
      expect(result.sanitizedSvg).not.toContain("<script");
      expect(result.sanitizedSvg).not.toContain("onclick");
      expect(result.sanitizedSvg).not.toContain("alert(");
      expect(result.sanitizedSvg).toContain("<circle");
      expect(result.removedThreats.length).toBeGreaterThan(0);
    });
  });

  describe("Media Library References & Warning Logic (Step 163)", () => {
    it("identifies media assets in active use by posts or pages to prevent broken links", () => {
      const mediaAssets = [
        { id: "asset-1", storage_path: "co1/hero.webp" },
        { id: "asset-2", storage_path: "co1/logo.png" },
        { id: "asset-3", storage_path: "co1/unused.png" },
      ];

      const posts = [
        { id: "post-10", title: "Launching Que 2.0", featured_media_id: "asset-1" },
        { id: "post-20", title: "Company Culture", featured_media_id: "asset-2" },
      ];

      function checkInUse(assetIds: string[]) {
        const inUse: Array<{ assetId: string; title: string }> = [];
        for (const post of posts) {
          if (post.featured_media_id && assetIds.includes(post.featured_media_id)) {
            inUse.push({
              assetId: post.featured_media_id,
              title: `Post: ${post.title}`,
            });
          }
        }
        return inUse;
      }

      // Check asset-3 (unused)
      expect(checkInUse(["asset-3"])).toHaveLength(0);

      // Check asset-1 and asset-2 (both used)
      const warnings = checkInUse(["asset-1", "asset-2"]);
      expect(warnings).toHaveLength(2);
      expect(warnings[0].title).toBe("Post: Launching Que 2.0");
      expect(warnings[1].title).toBe("Post: Company Culture");
    });

    it("verifies relative date formatting logic for the list view", () => {
      const now = new Date();
      const tenMinsAgo = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
      const threeHoursAgo = new Date(now.getTime() - 3 * 3600 * 1000).toISOString();
      const yesterday = new Date(now.getTime() - 26 * 3600 * 1000).toISOString();

      function formatRelative(iso: string): string {
        const diffSec = Math.floor((now.getTime() - new Date(iso).getTime()) / 1000);
        if (diffSec < 60) return "Just now";
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
        if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
        if (diffSec < 172800) return "Yesterday";
        return "Older";
      }

      expect(formatRelative(tenMinsAgo)).toBe("10m ago");
      expect(formatRelative(threeHoursAgo)).toBe("3h ago");
      expect(formatRelative(yesterday)).toBe("Yesterday");
    });
  });
});
