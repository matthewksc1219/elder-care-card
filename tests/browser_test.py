#!/usr/bin/env python3
"""Browser test + screenshots (mobile/tablet/desktop + print preview).
Uses Playwright Chromium; serves index.html via file:// with ?demo=1."""
import pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
SHOTS.mkdir(exist_ok=True)
URL = (ROOT / "index.html").as_uri() + "?demo=1"

checks = []
def ok(cond, name):
    checks.append((bool(cond), name))
    print(("  ok - " if cond else "  FAIL - ") + name)

with sync_playwright() as p:
    browser = p.chromium.launch()
    # --- desktop ---
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(URL)
    page.wait_for_timeout(400)
    ok(page.locator(".med").count() == 3, "demo: 3 meds shown today")
    ok("陳婆婆" in page.locator("#heroWho").inner_text(), "demo elder name in hero")
    ok(page.locator("a.call").count() == 1, "emergency tel card present")
    ok(page.locator("a.call").get_attribute("href") == "tel:00000000", "tel: link correct")
    # tick taken + persistence
    page.locator("[data-taken]").first.click()
    page.wait_for_timeout(200)
    ok(page.locator("[data-taken]").first.get_attribute("aria-pressed") == "true", "taken toggle aria-pressed")
    page.reload(); page.wait_for_timeout(400)
    ok(page.locator("[data-taken]").first.get_attribute("aria-pressed") == "true", "taken persists after reload (localStorage)")
    page.locator("[data-taken]").first.click()  # undo for clean screenshot
    page.wait_for_timeout(200)
    # language switch x3
    page.locator("[data-lang='en']").click(); page.wait_for_timeout(200)
    ok("Medicine today" in page.locator("#simpleView").inner_text(), "EN switch works")
    page.locator("[data-lang='zh-CN']").click(); page.wait_for_timeout(200)
    ok("今日服药" in page.locator("#simpleView").inner_text(), "zh-CN switch works")
    page.locator("[data-lang='zh-HK']").click(); page.wait_for_timeout(200)
    ok("今日食藥" in page.locator("#simpleView").inner_text(), "zh-HK switch back works")
    # font / contrast / motion toggles
    page.locator("[data-font='3']").click(); page.wait_for_timeout(150)
    ok(page.evaluate("getComputedStyle(document.documentElement).fontSize") != "19px", "font A++ enlarges")
    page.locator("[data-font='1']").click()
    page.locator("#contrastBtn").click(); page.wait_for_timeout(150)
    ok(page.evaluate("document.body.classList.contains('contrast')"), "high contrast on")
    page.locator("#contrastBtn").click()
    page.locator("#motionBtn").click()
    ok(page.evaluate("document.body.classList.contains('reduce-motion')"), "reduce motion on")
    page.locator("#motionBtn").click()
    page.screenshot(path=str(SHOTS / "desktop.png"), full_page=True)
    # advanced mode
    page.locator("#modeBtn").click(); page.wait_for_timeout(300)
    ok(page.locator("#advancedView").is_visible(), "advanced (caregiver) view shows")
    ok(page.locator("#medForm").count() == 1, "med form present")
    # add a med via form
    page.fill("#medName", "測試藥 D"); page.fill("#medDose", "2 粒"); page.fill("#medTime", "15:30")
    page.locator("#medForm button[type=submit]").click(); page.wait_for_timeout(300)
    ok("測試藥 D" in page.locator("#advancedBody").inner_text(), "add med via caregiver form")
    page.screenshot(path=str(SHOTS / "desktop-advanced.png"), full_page=True)
    page.locator("#modeBtn").click(); page.wait_for_timeout(300)
    ok(page.locator(".med").count() == 4, "new med appears in today list")
    # ICS / JSON export logic in-page
    ics = page.evaluate("window.__EMC__.buildICS(window.__EMC__.getState(), window.__EMC__.getState().currentElderId)")
    ok("BEGIN:VCALENDAR" in ics and "RRULE:FREQ=WEEKLY" in ics, "ICS generated in browser")
    # print area generation (stub window.print)
    page.evaluate("window.print = () => { window.__printed = true; }")
    page.locator("#printA4Btn").click(); page.wait_for_timeout(200)
    ok(page.evaluate("window.__printed === true"), "print A4 triggered")
    ok("食藥大字卡" in page.locator("#printArea").inner_html(), "print sheet filled")
    page.emulate_media(media="print")
    page.screenshot(path=str(SHOTS / "print-a4.png"))
    page.emulate_media(media="screen")
    ok(not errors, f"no JS console/page errors {errors}")
    page.close()

    # --- tablet ---
    page = browser.new_page(viewport={"width": 834, "height": 1112})
    page.goto(URL); page.wait_for_timeout(400)
    overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
    ok(not overflow, "tablet: no horizontal overflow")
    page.screenshot(path=str(SHOTS / "tablet.png"), full_page=True)
    page.close()

    # --- mobile ---
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.goto(URL); page.wait_for_timeout(400)
    overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
    ok(not overflow, "mobile: no horizontal overflow")
    btn_h = page.locator("[data-taken]").first.evaluate("el => el.getBoundingClientRect().height")
    ok(btn_h >= 64, f"mobile: taken button big enough ({btn_h:.0f}px)")
    page.screenshot(path=str(SHOTS / "mobile.png"), full_page=True)
    page.close()

    # --- offline: block network, page must still work from file ---
    ctx = browser.new_context()
    page = ctx.new_page()
    page.route("http://**", lambda r: r.abort())
    page.route("https://**", lambda r: r.abort())
    page.goto(URL); page.wait_for_timeout(400)
    ok(page.locator(".med").count() >= 3, "offline (network blocked): app still works")
    browser.close()

failed = [n for c, n in checks if not c]
print(f"\n{len(checks) - len(failed)}/{len(checks)} browser checks passed")
sys.exit(1 if failed else 0)
