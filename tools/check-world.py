"""Check the courtyard in dist, or set WORLD_BASE_URL to an existing Astro server."""

import functools
import http.server
import os
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"


class Static(http.server.SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (ConnectionResetError, BrokenPipeError):
            # Navigating away cancels outstanding image requests.
            pass

    def log_message(self, *args):
        pass


def expect_painting(page, name):
    page.wait_for_function("""name => getComputedStyle(document.querySelector('.paper'))
        .backgroundImage.includes('/world/' + name + '.')""", arg=name, timeout=10000)


def xuzhou_date(month, hour, minute=0):
    return datetime(2027, month, 5, hour, minute, tzinfo=timezone(timedelta(hours=8)))


def set_time(page, month, hour, minute=0):
    page.clock.set_fixed_time(xuzhou_date(month, hour, minute))
    # Exercise the same update used when a reader returns to a background tab.
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")


def check_pond(page, touch):
    pond = page.locator(".pond")
    books = page.locator("#pond-books")
    expect(pond.locator("span")).to_be_visible()
    expect(books).to_be_hidden()
    bounds = page.locator(".paper").bounding_box()

    def point(x, y):
        return (bounds["x"] + bounds["width"] * x / 1223,
                bounds["y"] + bounds["height"] * y / 800)

    click = page.touchscreen.tap if touch else page.mouse.click
    page.mouse.move(*point(610, 534))
    expect(books).to_be_hidden()
    click(*point(764, 428))  # On the stone bridge
    expect(books).to_be_hidden()
    click(*point(854, 390))  # Behind the bridge
    expect(books).to_be_visible()
    page.keyboard.press("Escape")
    expect(books).to_be_hidden()
    click(*point(610, 534))
    expect(books).to_be_visible()
    assert books.evaluate("""panel => {
        const posts = JSON.parse(document.querySelector('reading-trail').dataset.books);
        const links = [...panel.querySelectorAll('li a')];
        const dates = [...panel.querySelectorAll('time')].map(t => t.dateTime);
        return posts.length > 0 && links.length === posts.length && links.every((a, i) =>
            a.getAttribute('href') === '/blog/' + posts[i].id + '/'
            && a.querySelector('strong').textContent === posts[i].title
            && dates[i] && (!i || dates[i] <= dates[i-1]));
    }""")
    page.wait_for_function("document.querySelector('#pond-books img')?.naturalWidth > 0")
    category = books.locator("[data-category]").nth(1)
    category.click()
    visible = books.locator("li:visible")
    name = category.inner_text()
    assert visible.count() and all(name in c for c in visible.locator("em").all_text_contents())
    query = books.locator("input")
    title = visible.first.locator("strong").inner_text()
    query.fill("__no_such_article__")
    expect(visible).to_have_count(0)
    expect(books.locator("p")).to_be_visible()
    query.fill(title)
    expect(visible.first.locator("strong")).to_have_text(title)
    books.locator(".close").click()
    expect(books).to_be_hidden()
    page.locator(".room").last.focus()
    page.keyboard.press("Tab")
    expect(pond).to_be_focused()
    page.keyboard.press("Enter")
    expect(books).to_be_visible()
    page.mouse.click(2, 2)
    expect(books).to_be_hidden()
    expect(pond).to_be_focused()


def exercise(browser, base, width, height):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        has_touch=width < 1000,
        timezone_id="America/Los_Angeles",  # A visitor in another time zone
        reduced_motion="reduce",
    )
    errors = []
    weather = []
    paintings = set()
    page.on("request", lambda req: paintings.add(req.url) if "/world/seasons/" in req.url else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**", lambda route: route.abort())
    now = xuzhou_date(4, 10)

    def forecast(route):
        weather.append(route.request.url)
        if width < 500:
            route.abort()
        else:
            route.fulfill(json={"current": {
                "time": int(now.timestamp()), "weather_code": 71, "temperature_2m": -2,
                "wind_speed_10m": 3.4, "wind_direction_10m": 200, "cloud_cover": 85,
                "precipitation": 0.3, "shortwave_radiation": 120,
            }}, headers={"Access-Control-Allow-Origin": "*"})

    page.route("https://api.open-meteo.com/**", forecast)
    page.clock.set_fixed_time(now)
    path = "/" if width in (1280, 390) else "/world/"
    page.goto(base + path, wait_until="domcontentloaded")
    select = page.locator
    world = select(".world")

    def expect_map(season, light):
        key = f"{season}-{light}"
        expect(world).to_have_attribute("data-light", light)
        expect(world).to_have_attribute("data-season", season)
        expect_painting(page, "seasons/" + key)
        description = select(".paper").get_attribute("aria-label")
        assert ("夜鹭" in description) == ((season, light) != ("winter", "night"))

    expect_map("spring", "day")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert len(paintings) == 1, paintings
    assert select(".paper").evaluate("""paper => {
        const {width, height} = paper.getBoundingClientRect();
        return width > 0 && Math.abs(width * 800 / 1223 - height) < 1;
    }""")

    rooms = select(".room")
    expect(rooms).to_have_count(8)
    expect(select(".directory a")).to_have_count(8)
    if width < height:
        expect(select(".directory")).to_be_visible()
    assert rooms.evaluate_all("""links => {
        const map = document.querySelector('.paper').getBoundingClientRect();
        const index = document.querySelectorAll('.directory a');
        return links.every((link, i) => {
            const box = link.getBoundingClientRect();
            const span = link.querySelector('span');
            const mark = span.querySelector('i');
            return box.top >= map.top && box.bottom <= map.bottom
                && span.getBoundingClientRect().height > 0 && getComputedStyle(span).opacity === '1'
                && index[i].href === link.href && index[i].querySelector('i').textContent === mark.textContent
                && link.dataset.astroPrefetch === 'false';
        });
    }""")
    rooms.first.focus()
    expect(rooms.first).to_be_focused()
    rooms.first.blur()
    # Use landmarks on the supplied map, independently of the CSS hit boxes.
    assert select(".paper").evaluate("""paper => {
        const r = paper.getBoundingClientRect();
        const spots = [
            [281, 650, '/home/'], [710, 245, '/blog/'], [257, 387, '/chores/making/'],
            [359, 262, '/chores/garden/'], [955, 507, '/backyard/'],
            [203, 651, '/friend/'], [999, 280, '/about/'], [222, 465, '/chores/']
        ];
        return spots.every(([x, y, href]) => {
            const element = document.elementFromPoint(r.x + r.width*x/1223, r.y + r.height*y/800);
            return element?.closest('a')?.getAttribute('href') === href;
        });
    }""")

    select(".dial").click()
    expect(select("#garden-weather .date")).to_contain_text("10:00")
    expect(select("#garden-weather .daylight")).to_contain_text("日出")
    expect(select(".forecast")).to_contain_text("暂不可用" if width < 500 else "雪")
    expect(world).to_have_attribute("data-weather", "unknown" if width < 500 else "snow")
    assert len(weather) == 1, weather
    location = parse_qs(urlsplit(weather[0]).query)
    assert location["latitude"] == ["34.26"] and location["longitude"] == ["117.19"]
    select('#garden-weather [popovertargetaction="hide"]').click()
    for month, season in [(4, "spring"), (7, "summer"), (10, "autumn"), (12, "winter")]:
        # At 05:30 in Xuzhou the sun has risen in July but not in December.
        day = (5, 30) if month == 7 else (10, 0)
        night = (5, 30) if month == 12 else (22, 0)
        for (hour, minute), light in [(day, "day"), (night, "night")]:
            now = xuzhou_date(month, hour, minute)
            set_time(page, month, hour, minute)
            expect_map(season, light)
    assert len(paintings) == 8, paintings
    check_pond(page, width < 1000)

    select(".trail-toggle").click()
    expect(select(".shortcuts a")).to_have_count(3)
    expect(select("[data-daily]")).to_be_visible()
    select("[data-fetch]").click()
    article = select("[data-pick]")
    first = article.get_attribute("href")
    select("[data-fetch]").click()
    assert first != article.get_attribute("href")
    href = article.get_attribute("href")
    article.click()
    page.wait_for_selector("#content[data-reading-id]")
    page.wait_for_function('localStorage.getItem("garden.read.v1") !== null')
    page.go_back(wait_until="domcontentloaded")
    expect_map("winter", "night")
    select(".trail-toggle").click()
    expect(select("#garden-trail ol a").first).to_have_attribute("href", href)
    select("[data-pause]").click()
    select("[data-clear]").click()
    assert page.evaluate('localStorage.getItem("garden.read.v1")') is None
    page.keyboard.press("Escape")
    if width >= 1000:
        # Model a fresh discussion timestamp without writing to GitHub.
        page.evaluate("""() => {
            const lamp = document.querySelector('.lantern');
            lamp.dataset.last = new Date(Date.now() - 1000).toISOString();
            document.dispatchEvent(new Event('astro:page-load'));
        }""")
        expect(select(".lantern")).to_be_visible()
        select(".room[href='/backyard/']").click()
        page.wait_for_function('localStorage.getItem("garden.parlor") !== null')
        page.go_back(wait_until="domcontentloaded")
        page.wait_for_selector(".world[data-season]")
        page.evaluate("""() => {
            const lamp = document.querySelector('.lantern');
            lamp.dataset.last = new Date(Date.now() - 1000).toISOString();
            document.dispatchEvent(new Event('astro:page-load'));
        }""")
        expect(select(".lantern")).to_be_hidden()
    assert not errors, errors
    page.close()
    print(f"PASS {path} {width}x{height}")


def check_loading(browser, base):
    page = browser.new_page(timezone_id="Asia/Shanghai")
    page.route("https://**", lambda route: route.abort())
    page.clock.set_fixed_time(xuzhou_date(4, 10))
    page.goto(base + "/world/", wait_until="domcontentloaded")

    expect_painting(page, "seasons/spring-day")
    # A late response must not replace a newer map after the tab resumes.
    pending = []
    page.route("**/seasons/summer-day.*", lambda route: pending.append(route))
    with page.expect_request("**/seasons/summer-day.*"):
        set_time(page, 7, 10)
    expect_painting(page, "seasons/spring-day")
    set_time(page, 10, 10)
    expect_painting(page, "seasons/autumn-day")
    pending[0].continue_()
    page.wait_for_load_state("networkidle")
    expect_painting(page, "seasons/autumn-day")

    page.route("**/seasons/winter-day.*", lambda route: route.abort())
    set_time(page, 12, 10)
    expect_painting(page, "estate-scroll-day")
    set_time(page, 12, 22)
    expect_painting(page, "seasons/winter-night")
    page.close()
    print("PASS late response, missing map and recovery")


def check_effects(browser, base):
    page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=1.5,
                            reduced_motion="no-preference")
    page.route("https://**", lambda route: route.abort())
    page.clock.set_fixed_time(xuzhou_date(7, 22))
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.goto(base + "/", wait_until="domcontentloaded")
    expect_painting(page, "seasons/summer-night")
    canvas = page.locator("garden-air canvas")
    page.wait_for_function("document.querySelector('garden-air canvas').width > 300")
    assert canvas.evaluate("el => el.width <= 1835 && el.height <= 1200")
    # Crossing either side of the pond must not start loading articles or previews.
    page.locator(".pond").hover()
    page.wait_for_timeout(250)
    assert not any("/world/previews/" in url or "/blog/" in url for url in requests)
    # Sample only the animals, tree and lane, without the rain or night fireflies.
    set_time(page, 7, 12)
    expect_painting(page, "seasons/summer-day")
    assert canvas.evaluate("""async el => {
        const c = el.getContext('2d');
        const s = el.width / 1223;
        const sample = () => [[467, 445, 248, 64], [398, 173, 239, 205], [273, 288, 133, 260]]
            .map(rect => c.getImageData(...rect.map(x => Math.round(x*s))).data);
        const before = sample();
        await new Promise(resolve => setTimeout(resolve, 2100));
        return sample().every((pixels, i) => pixels.some((value, j) => value !== before[i][j]));
    }""")
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_timeout(250)
    assert canvas.evaluate("""async el => {
        const frame = el.toDataURL();
        await new Promise(resolve => setTimeout(resolve, 300));
        return el.toDataURL() === frame;
    }""")
    page.close()
    print("PASS canvas bounds, motion, reduced motion and pond hover")


def check_making(browser, base):
    page = browser.new_page(viewport={"width": 1230, "height": 800})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**", lambda route: route.abort())
    page.goto(base + "/", wait_until="domcontentloaded")
    page.locator('.room[href="/chores/making/"]').click()
    tree = page.locator("willow-scroll canvas")
    expect(tree).to_be_in_viewport()
    expect(page.locator("#making-title")).not_to_be_in_viewport()
    tree.hover()
    page.mouse.wheel(0, 96)
    expect(page.locator("#making-title")).to_be_in_viewport()
    expect(page.locator('#experiments a[href^="/blog/"]').first).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("window.scrollTo({top:0, behavior:'instant'})")
    expect(tree).to_be_in_viewport()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("willow-scroll .enter").press("Enter")
    expect(page.locator("#making-title")).to_be_in_viewport()
    assert not errors, errors
    page.close()
    print("PASS willow opening, wheel, keyboard and project links")


def run(base):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
        for size in [(1280, 800), (390, 844), (844, 390), (1105, 1280)]:
            exercise(browser, base, *size)
        check_loading(browser, base)
        check_effects(browser, base)
        check_making(browser, base)
        browser.close()


if __name__ == "__main__":
    if base := os.getenv("WORLD_BASE_URL"):
        run(base.rstrip("/"))
    else:
        assert (DIST / "world/index.html").exists(), "Run the Astro build first"
        handler = functools.partial(Static, directory=str(DIST))
        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                run(f"http://127.0.0.1:{server.server_port}")
            finally:
                server.shutdown()
