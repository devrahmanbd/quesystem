#!/usr/bin/env python3
"""Derive marketing image assets from genuine sources (round 3).

Inputs (all repo-shipped or captured from the disposable stack):
  - public/studios/front-desk.webp      salon reception photograph
                                        (bottom "LIVE" overlay cropped out;
                                        crops also avoid the prop tablet)
  - public/marketing/que-audience-consultation.jpg
                                        team discussion photograph
  - $QUE_CAPTURE_OUT/raw-*.png          genuine product captures from
                                        scripts/qa/marketing-capture.ts
                                        (fictional sample salon, disposable
                                        loopback stack only)

Outputs (public/marketing/*.webp + public/og-preview.jpg), web-sized
and compressed. No constructed/fake-UI illustration is used.

Usage: python3 scripts/qa/marketing-assets.py [raw-capture-dir]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.environ.get(
    "QUE_CAPTURE_OUT", "/tmp/que-marketing-captures"
)
OUT = os.path.join(ROOT, "public", "marketing")


def crop_frac(im, x0, y0, x1, y1):
    w, h = im.size
    return im.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))


def save_webp(im, name, width=None, quality=82):
    im = im.convert("RGB")
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    path = os.path.join(OUT, name)
    im.save(path, "WEBP", quality=quality, method=6)
    print(f"{name}: {im.size[0]}x{im.size[1]} {os.path.getsize(path) // 1024} KiB")


def main():
    os.makedirs(OUT, exist_ok=True)
    salon = Image.open(os.path.join(ROOT, "public/studios/front-desk.webp")).convert("RGB")

    # Photography: distinct crops of the one clean salon photograph in
    # the repo, plus the consultation photograph. The source's fake
    # "LIVE" overlay sits at the bottom edge and is excluded by every
    # crop; crops also keep the prop tablet screen out of frame.
    save_webp(crop_frac(salon, 0.545, 0.02, 1.0, 0.86), "photo-salon-arrivals.webp", 1200)
    save_webp(crop_frac(salon, 0.0, 0.0, 1.0, 0.50), "photo-salon-reception-wide.webp", 1680)
    save_webp(crop_frac(salon, 0.0, 0.02, 0.375, 0.88), "photo-salon-desk.webp", 1100)

    consult = Image.open(
        os.path.join(ROOT, "public/marketing/que-audience-consultation.jpg")
    ).convert("RGB")
    save_webp(consult, "photo-team-consultation.webp", None, quality=85)

    # Genuine product captures (sample data). Crops remove the app
    # sidebar / empty page margins so text stays legible at marketing
    # display size; nothing inside the product UI is altered.
    def raw(name):
        return Image.open(os.path.join(RAW, name)).convert("RGB")

    save_webp(crop_frac(raw("raw-booking-services.png"), 0.235, 0.045, 0.765, 0.86),
              "capture-booking-services.webp", 1100)
    save_webp(crop_frac(raw("raw-booking-times.png"), 0.235, 0.045, 0.765, 0.86),
              "capture-booking-times.webp", 1100)
    save_webp(crop_frac(raw("raw-booking-narrow.png"), 0.04, 0.04, 0.96, 0.72),
              "capture-booking-narrow.webp", 900)
    save_webp(crop_frac(raw("raw-workspace-bookings.png"), 0.165, 0.035, 1.0, 0.80),
              "capture-workspace-bookings.webp", 1600, quality=80)
    save_webp(crop_frac(raw("raw-workspace-calendar.png"), 0.165, 0.035, 1.0, 0.94),
              "capture-workspace-calendar.webp", 1600, quality=80)
    save_webp(crop_frac(raw("raw-workspace-day.png"), 0.165, 0.035, 1.0, 0.82),
              "capture-workspace-day.webp", 1600, quality=80)

    # Open Graph image: Qubickle persona (warm off-white, ink
    # grotesque, lime accent) with the salon photograph. Replaces the
    # previous serif/slogan card at the same path.
    og = Image.new("RGB", (1200, 630), "#f7f5ef")
    photo = crop_frac(salon, 0.545, 0.0, 1.0, 0.86)
    scale = max(500 / photo.width, 630 / photo.height)
    photo = photo.resize(
        (round(photo.width * scale), round(photo.height * scale)), Image.LANCZOS
    )
    og.paste(photo.crop((0, 0, 500, 630)), (700, 0))
    draw = ImageDraw.Draw(og)
    fonts = os.path.join(ROOT, "public/fonts")
    sora = ImageFont.truetype(os.path.join(fonts, "sora-700.ttf"), 84)
    head = ImageFont.truetype(os.path.join(fonts, "manrope-600.ttf"), 43)
    small = ImageFont.truetype(os.path.join(fonts, "manrope-500.ttf"), 27)
    draw.rectangle((64, 78, 150, 90), fill="#d3e84e")
    draw.text((64, 116), "QUE", font=sora, fill="#0a1728")
    lines = ["Appointment booking", "software for salons,", "studios and clinics"]
    y = 258
    for line in lines:
        draw.text((64, y), line, font=head, fill="#0a1728")
        y += 56
    draw.text((64, 512), "que.qubickle.com", font=small, fill="#46566b")
    og_path = os.path.join(ROOT, "public/og-preview.jpg")
    og.save(og_path, "JPEG", quality=86)
    print(f"og-preview.jpg: 1200x630 {os.path.getsize(og_path) // 1024} KiB")


if __name__ == "__main__":
    main()
