"""
Fix transparent artifacts (alpha < 30 → 0) and convert PNGs to WebP Q85.
Output goes to C:\Users\RG\webp-stickers\output\
"""
import os, sys
import numpy as np
from PIL import Image

STICKER_DIR = r"C:\Users\RG\.openclaw\workspace\projects\garden-planner\app\public\stickers"
OUTPUT_DIR  = r"C:\Users\RG\webp-stickers\output"

STICKERS = [
    "aquatic_water-mint_M_CA-US-FR-GB-AU",
    "brand_gm-text_M",
    "tree-fruit_greengage_M_CA-US-FR-GB-AU",
    "vegetable-leafy_lettuce_M_CA-US-FR-GB-AU",
    "vegetable-root_garlic_S_CA-US-FR-GB-AU",
    "vegetable-root_beet_S_CA-US-FR-GB-AU",
    "vegetable-root_radish_S_CA-US-FR-GB-AU",
    "vegetable-root_scorzonera_M_CA-US-FR-GB-AU",
]

os.makedirs(OUTPUT_DIR, exist_ok=True)

results = []
for key in STICKERS:
    png_path  = os.path.join(STICKER_DIR, key + ".png")
    webp_path = os.path.join(OUTPUT_DIR,  key + ".webp")

    if not os.path.exists(png_path):
        print(f"MISSING: {png_path}")
        continue

    img = Image.open(png_path).convert("RGBA")
    arr = np.array(img, dtype=np.uint8)

    # Count near-transparent artifact pixels (alpha 1-29)
    artifact_px = int(((arr[:,:,3] > 0) & (arr[:,:,3] < 30)).sum())

    # Zero out those pixels
    mask = arr[:,:,3] < 30
    arr[mask, 3] = 0

    cleaned = Image.fromarray(arr, "RGBA")
    png_kb  = os.path.getsize(png_path) // 1024
    cleaned.save(webp_path, "WEBP", quality=85, method=6)
    webp_kb = os.path.getsize(webp_path) // 1024

    results.append((key, png_kb, webp_kb, artifact_px))
    print(f"OK  {key}")
    print(f"    {png_kb}KB PNG → {webp_kb}KB WebP  |  artifacts zeroed: {artifact_px} px")

print("\n--- SUMMARY ---")
print(f"{'Filename':<55} | {'PNG KB':>6} | {'WebP KB':>7} | {'Artifacts':>12}")
print("-" * 90)
for key, pkg, wkg, apx in results:
    cleaned_flag = "YES" if apx > 0 else "no"
    print(f"{key:<55} | {pkg:>6} | {wkg:>7} | {cleaned_flag:>5} ({apx:,} px)")

print(f"\nDone. {len(results)}/{len(STICKERS)} stickers written to {OUTPUT_DIR}")
