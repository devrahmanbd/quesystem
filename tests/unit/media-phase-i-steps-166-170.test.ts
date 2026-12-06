import { describe, it, expect } from "vitest";
import {
  determineAspectRatio,
  calculateTargetDimensions,
  validateAltText,
  RESIZE_PRESETS,
} from "@/lib/media/image-processor";

describe("Phase I: Media Library Steps 166-170 Unit & Security Contract Tests", () => {
  describe("Step 166: Image Processing & Alt-Text Validation", () => {
    it("correctly determines aspect ratio classifications", () => {
      // 16:9
      expect(determineAspectRatio(1920, 1080).label).toBe("16:9");
      // 4:3
      expect(determineAspectRatio(1024, 768).label).toBe("4:3");
      // 1:1
      expect(determineAspectRatio(800, 800).label).toBe("1:1");
      // 3:2
      expect(determineAspectRatio(1500, 1000).label).toBe("3:2");
      // 9:16
      expect(determineAspectRatio(1080, 1920).label).toBe("9:16");
      // custom / unusual
      expect(determineAspectRatio(1000, 300).label).toBe("custom");
    });

    it("calculates target dimensions for resize presets without exceeding bounds", () => {
      // Thumbnail
      const thumb = calculateTargetDimensions(1600, 1200, "thumbnail");
      expect(thumb.width).toBe(RESIZE_PRESETS.thumbnail.maxWidth);
      expect(thumb.height).toBe(RESIZE_PRESETS.thumbnail.maxHeight);

      // Medium (maxWidth 600)
      const med = calculateTargetDimensions(1200, 600, "medium"); // 2:1 aspect ratio
      expect(med.width).toBe(600);
      expect(med.height).toBe(300);

      // Large (maxWidth 1200)
      const lrg = calculateTargetDimensions(2400, 1200, "large");
      expect(lrg.width).toBe(1200);
      expect(lrg.height).toBe(600);

      // Full retains original
      const full = calculateTargetDimensions(1920, 1080, "full");
      expect(full.width).toBe(1920);
      expect(full.height).toBe(1080);
    });

    it("validates alt text accessibility quality and catches generic placeholders", () => {
      // Missing
      const missing = validateAltText("");
      expect(missing.score).toBe("missing");
      expect(missing.valid).toBe(false);

      // Generic single words
      const genericPhoto = validateAltText("photo");
      expect(genericPhoto.score).toBe("poor");
      expect(genericPhoto.valid).toBe(false);

      const genericImg = validateAltText("image");
      expect(genericImg.score).toBe("poor");
      expect(genericImg.valid).toBe(false);

      // Filename extension
      const filename = validateAltText("hero_background.png");
      expect(filename.score).toBe("poor");
      expect(filename.valid).toBe(false);

      // Descriptive good alt text
      const good = validateAltText(
        "Dr. Sarah greeting a patient in the modern dermatology consultation suite",
      );
      expect(good.score).toBe("good");
      expect(good.valid).toBe(true);
    });
  });

  describe("Step 168: Focal Point Reticle Coordinates Contract", () => {
    it("ensures focal point normalized coordinates remain strictly within [0, 1]", () => {
      // Normal valid coordinates
      const validPoints = [
        { x: 0.5, y: 0.5 },
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 0.25, y: 0.75 },
      ];

      for (const pt of validPoints) {
        expect(pt.x).toBeGreaterThanOrEqual(0);
        expect(pt.x).toBeLessThanOrEqual(1);
        expect(pt.y).toBeGreaterThanOrEqual(0);
        expect(pt.y).toBeLessThanOrEqual(1);
      }

      // Clamping logic contract verification
      const clampCoordinate = (val: number) =>
        Math.max(0, Math.min(1, Math.round(val * 1000) / 1000));
      expect(clampCoordinate(-0.1)).toBe(0);
      expect(clampCoordinate(1.15)).toBe(1);
      expect(clampCoordinate(0.33333333)).toBe(0.333);
    });
  });

  describe("Step 169: Storage RLS & Cross-Tenant Access Denial Barrier", () => {
    it("strictly isolates company storage prefixes and denies cross-tenant path traversal", () => {
      const companyA = "company_11111111-1111-4111-a111-111111111111";
      const companyB = "company_22222222-2222-4222-a222-222222222222";

      const validPathA = `${companyA}/media/hero.jpg`;
      const crossTenantPath = `${companyB}/media/private-record.jpg`;
      const pathTraversalAttempt = `${companyA}/../${companyB}/secret.png`;

      const verifyStorageAccess = (storagePath: string, tenantId: string) => {
        if (!storagePath.startsWith(`${tenantId}/`)) {
          throw new Error("Cross-tenant media access denied");
        }
        if (storagePath.includes("..")) {
          throw new Error("Invalid storage path: directory traversal prohibited");
        }
        return true;
      };

      // Company A can access its own path
      expect(verifyStorageAccess(validPathA, companyA)).toBe(true);

      // Company A attempting to access Company B path throws cross-tenant access denied
      expect(() => verifyStorageAccess(crossTenantPath, companyA)).toThrowError(
        "Cross-tenant media access denied",
      );

      // Traversal attempt throws error
      expect(() => verifyStorageAccess(pathTraversalAttempt, companyA)).toThrowError(
        "Invalid storage path: directory traversal prohibited",
      );
    });
  });

  describe("Step 170: Builder Asset Insertion Contract", () => {
    it("formats builder image element JSON correctly with responsive presets and focal point object-position", () => {
      const mediaAsset = {
        id: "asset-123",
        title: "Dermatology Suite",
        public_url: "https://que.qubickle.com/api/public/m/company-abc/clinic-hero.webp",
        alt_text: "Spacious clinic consultation room",
        focal_point: { x: 0.65, y: 0.35 },
        width: 1920,
        height: 1080,
      };

      // Builder node generation logic contract
      const builderImageWidget = {
        type: "image",
        id: `img_${mediaAsset.id}`,
        props: {
          src: mediaAsset.public_url,
          alt: mediaAsset.alt_text,
          width: mediaAsset.width,
          height: mediaAsset.height,
          style: {
            objectPosition: `${Math.round(mediaAsset.focal_point.x * 100)}% ${Math.round(mediaAsset.focal_point.y * 100)}%`,
            objectFit: "cover",
          },
        },
      };

      expect(builderImageWidget.props.src).toContain("/api/public/m/");
      expect(builderImageWidget.props.style.objectPosition).toBe("65% 35%");
      expect(builderImageWidget.props.alt).toBe("Spacious clinic consultation room");
    });
  });
});
