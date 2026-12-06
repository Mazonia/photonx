"""
Capture real screenshots of PhotonX for the README and the slide deck.

    cd frontend && npm run build && npx vite preview --port 4173
    pip install playwright && playwright install chromium
    python scripts/capture_screenshots.py            # uses http://localhost:4173/

Images go to frontend/public/docs/screenshots/, which is deployed with the
site and referenced by presentation.html and the README.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "public" / "docs" / "screenshots"
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173/"

# (file name, URL hash, steps). Steps are ("click", selector), ("key", key) or ("wait", ms).
SHOTS = [
    ("photonx.png", "#ra=269.4521&dec=4.6933&fov=1.20&t=Barnard's Star", []),
    ("constellations_orion.png", "#ra=83.8221&dec=-1.0&fov=35.00&t=Orion", []),
    ("spectrum_tab.png", "#ra=269.4521&dec=4.6933&fov=1.20&t=Barnard's Star", [("click", "[role=tab] >> text=Spectrum"), ("wait", 1500)]),
    ("diff_tab_active.png", "#ra=269.4521&dec=4.6933&fov=1.20&t=Barnard's Star", [("click", "[role=tab] >> text=Movers"), ("wait", 1200)]),
    ("hunt_mode_active.png", "#ra=133.7933&dec=-7.2451&fov=1.20&t=WISE 0855-0714", [("click", "[aria-label='Workspace mode'] >> text=Hunt"), ("wait", 800)]),
    ("observability_radar.png", "#ra=83.8221&dec=-5.3911&fov=10.00&t=Orion Nebula (M42)", [("click", "[data-tour=observability-btn]"), ("wait", 1200)]),
    ("light_theme.png", "#ra=56.6011&dec=24.1141&fov=10.00&t=Pleiades (M45)", [("key", "t"), ("wait", 800)]),
]
MOBILE = ("mobile.png", "#ra=269.4521&dec=4.6933&fov=1.20&t=Barnard's Star", [])


async def capture(page, name: str, hash_: str, steps) -> None:
    await page.goto(BASE + hash_, wait_until="networkidle")
    await page.wait_for_timeout(1500)
    for kind, arg in steps:
        if kind == "click":
            await page.click(arg, timeout=5000)
        elif kind == "key":
            await page.keyboard.press(arg)
        elif kind == "wait":
            await page.wait_for_timeout(arg)
        # Park the pointer on the sky so no tooltip stays open.
        await page.mouse.move(300, 500)
    await page.wait_for_timeout(400)
    await page.screenshot(path=str(OUT / name))
    print("saved", OUT / name)


async def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        errors: list[str] = []

        async def new_page(**kwargs):
            ctx = await browser.new_context(**kwargs)
            # Skip the first-visit welcome card.
            await ctx.add_init_script("localStorage.setItem('photonx_tutorial_completed','true');")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            return page

        for name, hash_, steps in SHOTS:
            page = await new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            await capture(page, name, hash_, steps)
            await page.context.close()

        page = await new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        await capture(page, *MOBILE)
        await browser.close()

    if errors:
        print("page errors:", *errors, sep="\n  ")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
