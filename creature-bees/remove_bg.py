"""
White background removal for pixel art bee frames.
Uses flood-fill from corners + tolerance threshold.
Pixel art has hard edges so tolerance can be tight.
"""
from PIL import Image
import os

INPUT_DIR = r"C:\Users\RG\.openclaw\workspace\projects\garden-planner\creature-bees"
OUTPUT_DIR = os.path.join(INPUT_DIR, "transparent")
os.makedirs(OUTPUT_DIR, exist_ok=True)

TOLERANCE = 30  # RGB distance from white to treat as background

def is_near_white(r, g, b, tol):
    return r >= 255 - tol and g >= 255 - tol and b >= 255 - tol

def remove_white_bg(path_in, path_out):
    img = Image.open(path_in).convert("RGBA")
    pixels = img.load()
    w, h = img.size

    # Flood-fill from all 4 corners to find connected white background
    visited = [[False] * h for _ in range(w)]
    stack = []
    for cx, cy in [(0,0), (w-1,0), (0,h-1), (w-1,h-1)]:
        r, g, b, a = pixels[cx, cy]
        if is_near_white(r, g, b, TOLERANCE):
            stack.append((cx, cy))

    while stack:
        x, y = stack.pop()
        if x < 0 or x >= w or y < 0 or y >= h:
            continue
        if visited[x][y]:
            continue
        visited[x][y] = True
        r, g, b, a = pixels[x, y]
        if not is_near_white(r, g, b, TOLERANCE):
            continue
        pixels[x, y] = (255, 255, 255, 0)  # make transparent
        stack.extend([(x+1,y),(x-1,y),(x,y+1),(x,y-1)])

    img.save(path_out, "PNG")
    print(f"  OK {os.path.basename(path_in)}")

files = [f for f in os.listdir(INPUT_DIR) if f.endswith(".png") and f != "remove_bg.py"]
print(f"Processing {len(files)} files...")
for fname in sorted(files):
    remove_white_bg(
        os.path.join(INPUT_DIR, fname),
        os.path.join(OUTPUT_DIR, fname)
    )
print("Done. Output in: transparent/")
