/**
 * Image Processing Pipeline (TODO.md step 166).
 *
 * Implements:
 * - Dimension extraction (width, height, aspect ratio string)
 * - Standardized client-side resize presets (thumbnail, medium, large, full)
 * - Alt-text accessibility validation & enforcement
 * - Preserves storage-backed originals while providing responsive preset dimensions
 */

export interface ImageDimensions {
  width: number;
  height: number;
  aspectRatio: number;
  aspectRatioLabel: "16:9" | "4:3" | "1:1" | "3:2" | "9:16" | "custom";
}

export type ResizePreset = "thumbnail" | "medium" | "large" | "full";

export interface PresetConfig {
  preset: ResizePreset;
  maxWidth: number;
  maxHeight: number;
  crop: boolean;
  label: string;
}

export const RESIZE_PRESETS: Record<ResizePreset, PresetConfig> = {
  thumbnail: {
    preset: "thumbnail",
    maxWidth: 150,
    maxHeight: 150,
    crop: true,
    label: "Thumbnail (150×150)",
  },
  medium: {
    preset: "medium",
    maxWidth: 600,
    maxHeight: 600,
    crop: false,
    label: "Medium (max 600px)",
  },
  large: {
    preset: "large",
    maxWidth: 1200,
    maxHeight: 1200,
    crop: false,
    label: "Large (max 1200px)",
  },
  full: {
    preset: "full",
    maxWidth: 0,
    maxHeight: 0,
    crop: false,
    label: "Full Size (Original)",
  },
};

const GENERIC_ALT_PATTERNS = [
  /^image$/i,
  /^photo$/i,
  /^picture$/i,
  /^img$/i,
  /^untitled$/i,
  /^screenshot$/i,
  /\.(png|jpe?g|webp|svg|gif|avif)$/i,
  /^dsc_\d+$/i,
  /^img_\d+$/i,
];

/**
 * Calculates aspect ratio and human-readable label.
 */
export function determineAspectRatio(
  width: number,
  height: number,
): { aspectRatio: number; label: "16:9" | "4:3" | "1:1" | "3:2" | "9:16" | "custom" } {
  if (!width || !height || width <= 0 || height <= 0) {
    return { aspectRatio: 1, label: "1:1" };
  }

  const ratio = width / height;

  if (Math.abs(ratio - 16 / 9) < 0.05) return { aspectRatio: ratio, label: "16:9" };
  if (Math.abs(ratio - 4 / 3) < 0.05) return { aspectRatio: ratio, label: "4:3" };
  if (Math.abs(ratio - 1) < 0.05) return { aspectRatio: ratio, label: "1:1" };
  if (Math.abs(ratio - 3 / 2) < 0.05) return { aspectRatio: ratio, label: "3:2" };
  if (Math.abs(ratio - 9 / 16) < 0.05) return { aspectRatio: ratio, label: "9:16" };

  return { aspectRatio: ratio, label: "custom" };
}

/**
 * Calculates target pixel dimensions for a given preset while preserving aspect ratio.
 */
export function calculateTargetDimensions(
  origWidth: number,
  origHeight: number,
  preset: ResizePreset,
): { width: number; height: number } {
  if (preset === "full" || !origWidth || !origHeight) {
    return { width: origWidth, height: origHeight };
  }

  const config = RESIZE_PRESETS[preset];

  if (config.crop) {
    return { width: config.maxWidth, height: config.maxHeight };
  }

  const widthRatio = config.maxWidth / origWidth;
  const heightRatio = config.maxHeight / origHeight;
  const scale = Math.min(widthRatio, heightRatio, 1); // Never upscale

  return {
    width: Math.round(origWidth * scale),
    height: Math.round(origHeight * scale),
  };
}

/**
 * Validates alternative text quality for accessibility and SEO.
 */
export function validateAltText(alt?: string | null): {
  valid: boolean;
  score: "missing" | "poor" | "good";
  message: string;
} {
  if (!alt || !alt.trim()) {
    return {
      valid: false,
      score: "missing",
      message: "Missing alt text. Add a concise description for screen readers and search engines.",
    };
  }

  const trimmed = alt.trim();

  for (const pattern of GENERIC_ALT_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        valid: false,
        score: "poor",
        message: `Generic alt text "${trimmed}" is uninformative. Describe what the image depicts.`,
      };
    }
  }

  if (trimmed.length < 5) {
    return {
      valid: false,
      score: "poor",
      message: "Alt text is very brief. Provide sufficient context.",
    };
  }

  return {
    valid: true,
    score: "good",
    message: "Alt text is descriptive and accessible.",
  };
}

/**
 * Resizes an image client-side via HTML5 Canvas.
 */
export async function resizeImageClient(
  file: Blob,
  preset: ResizePreset,
  targetMime = "image/webp",
): Promise<{ blob: Blob; width: number; height: number; sizeBytes: number }> {
  if (preset === "full") {
    return {
      blob: file,
      width: 0,
      height: 0,
      sizeBytes: file.size,
    };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width: targetW, height: targetH } = calculateTargetDimensions(
        img.naturalWidth,
        img.naturalHeight,
        preset,
      );

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        reject(new Error("Failed to get 2D canvas context"));
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      if (RESIZE_PRESETS[preset].crop) {
        // Center-crop to square
        const minDim = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - minDim) / 2;
        const sy = (img.naturalHeight - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetW, targetH);
      } else {
        ctx.drawImage(img, 0, 0, targetW, targetH);
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Canvas toBlob failed"));
            return;
          }
          resolve({
            blob,
            width: targetW,
            height: targetH,
            sizeBytes: blob.size,
          });
        },
        targetMime,
        0.88,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode image for resizing"));
    };

    img.src = url;
  });
}
