"""Capture frames of index.html with the system Chrome. Usage: capture.py stills t1 t2 ... | capture.py frames"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

WORK = Path(__file__).resolve().parent
FPS, DURATION = 30, 22.0

def main():
    mode = sys.argv[1]
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--force-color-profile=srgb", "--hide-scrollbars"])
        page = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.goto((WORK / "index.html").as_uri())
        page.evaluate("window.ready")
        page.wait_for_timeout(300)
        if mode == "stills":
            out = WORK / "stills"; out.mkdir(exist_ok=True)
            for s in sys.argv[2:]:
                page.evaluate(f"render({float(s)})")
                page.screenshot(path=str(out / f"t{float(s):05.2f}.png"))
        else:
            out = WORK / "frames"; out.mkdir(exist_ok=True)
            n = int(round(FPS * DURATION))
            for i in range(n):
                page.evaluate(f"render({i / FPS})")
                page.screenshot(path=str(out / f"f{i:04d}.jpg"), type="jpeg", quality=95)
                if i % 60 == 0:
                    print(f"frame {i}/{n}", flush=True)
        b.close()

main()
