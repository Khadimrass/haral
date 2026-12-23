"""Captures d'écran du site en ligne, pour le README.

Usage : python scripts/captures.py https://haral.onrender.com docs/
"""

import json
import sys
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

base, out = sys.argv[1].rstrip("/"), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
events = json.load(urllib.request.urlopen(f"{base}/api/events?hours=72", timeout=120))
pick = next((e for kind in ("attente", "tour", "remise_des_gaz") for e in events if e["kind"] == kind), None)
pages = [("carte", "/", 1440, 1100), ("statistiques", "/statistiques", 1440, 1000), ("mobile", "/", 390, 844)]
if pick:
    pages.insert(1, ("fiche", f"/evenement/{pick['id']}", 1440, 1100))
with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, path, w, h in pages:
        page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
        page.goto(base + path, timeout=120_000)
        page.wait_for_load_state("networkidle", timeout=120_000)
        page.wait_for_timeout(1500)
        page.screenshot(path=str(out / f"{name}.png"), full_page=name != "mobile")
        print(name, path)
    browser.close()
