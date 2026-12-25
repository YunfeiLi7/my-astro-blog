"""Exercise the built courtyard or point WORLD_BASE_URL at an Astro server."""

import functools
import http.server
import os
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
# A point inside the landscape of each seal, independent of the SVG hit areas.
ROOMS = {
    "/home/": ("近况", "gate", 225, 842),
    "/blog/": ("博客", "library", 892, 304),
    "/chores/making/": ("造物树", "willow", 492, 382),
    "/willow/": ("折柳", "bough", 716, 519),
    "/chores/garden/": ("语义花园", "rocks", 181, 342),
    "/backyard/": ("会客间", "pavilion", 1364, 569),
    "/friend/": ("友链", "bridge", 971, 594),
    "/about/": ("居士自序", "hut", 1351, 208),
    "/chores/": ("别苑杂务", "boat", 1065, 817),
    "/pond/": ("临水选文", "lotus", 626, 872),
}
SEASONS = {"spring": "春", "summer": "夏", "autumn": "秋", "winter": "冬"}


class Static(http.server.SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (ConnectionResetError, BrokenPipeError):
            # Navigating away cancels outstanding image requests.
            pass

    def log_message(self, *args):
        pass


@contextmanager
def visit(browser, width=1280, height=800, *, touch=False, motion=False, **options):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        has_touch=touch,
        reduced_motion="no-preference" if motion else "reduce",
        timezone_id="America/Los_Angeles",  # A visitor in another time zone
        **options,
    )
    # File changes on a live development server must not reload a test in progress.
    if os.getenv("WORLD_BASE_URL"):
        page.route_web_socket("ws://**", lambda socket: None)
    errors = []
    page.on("pageerror", lambda error: errors.append((urlsplit(page.url).path, str(error))))
    page.route("https://**", lambda route: route.abort())
    try:
        yield page
        assert not errors, errors
    finally:
        page.close()


def load(page, url):
    response = page.goto(url, wait_until="domcontentloaded")
    assert response.ok, (url, response.status)
    # The local development toolbar sits directly over the bottom entry link.
    if os.getenv("WORLD_BASE_URL"):
        page.add_style_tag(content="astro-dev-toolbar { display: none !important; }")


def expect_painting(page, season):
    page.wait_for_function("""season => getComputedStyle(document.querySelector('.paper'))
        .backgroundImage.includes('/world/ink/' + season + '.webp')""", arg=season, timeout=10000)


def xuzhou_date(month, hour, minute=0):
    return datetime(2027, month, 5, hour, minute, tzinfo=timezone(timedelta(hours=8)))


def set_time(page, month, hour, minute=0):
    page.clock.set_fixed_time(xuzhou_date(month, hour, minute))
    # Exercise the same update used when a reader returns to a background tab.
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")


def map_point(page, x, y):
    bounds = page.locator(".paper").bounding_box()
    return (bounds["x"] + bounds["width"] * x / 1536,
            bounds["y"] + bounds["height"] * y / 1024)


def check_rooms(page, touch):
    rooms = page.locator(".room")
    expect(rooms).to_have_count(len(ROOMS))
    assert rooms.evaluate_all("""links => {
        const map = document.querySelector('.paper').getBoundingClientRect();
        const seals = links.map(link => link.querySelector('.seal').getBoundingClientRect());
        return links.every((link, index) => {
            const box = seals[index];
            return box.top >= map.top && box.bottom <= map.bottom
                && box.left >= map.left && box.right <= map.right
                && seals.every(other => other === box || box.right < other.left || box.left > other.right
                    || box.bottom < other.top || box.top > other.bottom)
                && link.dataset.astroPrefetch === 'false'
                && link.querySelector('path').getTotalLength() > 0;
        });
    }""")

    for href, (name, subject, x, y) in ROOMS.items():
        room = page.locator(f'.room[href="{href}"]')
        expect(room).to_have_attribute("data-subject", subject)
        seal = room.locator(".seal")
        expect(seal).to_be_visible()
        assert seal.evaluate("span => span.firstChild.textContent.trim()") == name
        assert seal.evaluate("""span => {
            const box = span.getBoundingClientRect();
            return document.elementFromPoint(box.x+box.width/2, box.y+box.height/2)?.closest('.seal') === span;
        }"""), name
        point = map_point(page, x, y)
        hit = page.evaluate("""([x,y]) =>
            document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href')""", point)
        assert hit == href, (name, x, y, hit)
        if not touch:
            page.mouse.move(*point)
            expect(page.locator(".caption .detail")).to_have_text(room.get_attribute("aria-description"))

    page.mouse.move(1, 1)
    rooms.first.focus()
    page.keyboard.press("Tab")
    page.keyboard.press("Shift+Tab")
    for room in rooms.all():
        expect(room).to_be_focused()
        expect(page.locator(".caption .detail")).to_have_text(room.get_attribute("aria-description"))
        page.keyboard.press("Tab")
    expect(page.locator(".caption .default")).to_be_visible()


def check_clock(browser, base, width, height):
    touch = width < 1000
    with visit(browser, width, height, touch=touch) as page:
        weather = []
        paintings = set()
        page.on("request", lambda req: paintings.add(req.url)
                if "/world/ink/" in req.url and req.url.endswith(".webp") else None)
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
        load(page, base + path)
        select = page.locator
        world = select(".world")

        def expect_map(season, light):
            expect(world).to_have_attribute("data-light", light)
            expect(world).to_have_attribute("data-season", season)
            expect_painting(page, season)
            expect(select('.seasons [aria-pressed=true]')).to_have_attribute("data-season", season)
            assert SEASONS[season] + "景" in select(".paper").get_attribute("aria-label")

        expect_map("spring", "day")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert len(paintings) == 1, paintings
        assert select(".paper").evaluate("""paper => {
            const {width, height} = paper.getBoundingClientRect();
            return width > 0 && Math.abs(width * 2 / 3 - height) < 1;
        }""")

        check_rooms(page, touch)
        select(".dial").click()
        expect(select("#garden-weather .date")).to_contain_text("10:00")
        expect(select("#garden-weather .daylight")).to_contain_text("日出")
        expect(select(".forecast")).to_contain_text("暂不可用" if width < 500 else "雪")
        expect(world).to_have_attribute("data-weather", "unknown" if width < 500 else "snow")
        assert len(weather) == 1, weather
        location = parse_qs(urlsplit(weather[0]).query)
        assert location["latitude"] == ["34.26"] and location["longitude"] == ["117.19"]
        select('#garden-weather [popovertargetaction="hide"]').click()

        # Previewing another painting must not change the real date or time.
        for season in ("summer", "autumn", "winter", "spring"):
            button = select(f'.seasons [data-season="{season}"]')
            button.tap() if touch else button.click()
            expect_map(season, "day")
            expect(select("#garden-weather .date")).to_contain_text("春昼")
        winter = select('.seasons [data-season="winter"]')
        winter.click()
        expect_map("winter", "day")
        winter.click()
        expect_map("spring", "day")
        for month, season in [(4, "spring"), (7, "summer"), (10, "autumn"), (12, "winter")]:
            # At 05:30 in Xuzhou the sun has risen in July but not in December.
            day = (5, 30) if month == 7 else (10, 0)
            night = (5, 30) if month == 12 else (22, 0)
            for (hour, minute), light in [(day, "day"), (night, "night")]:
                now = xuzhou_date(month, hour, minute)
                set_time(page, month, hour, minute)
                expect_map(season, light)
        assert len(paintings) == 4, paintings
    print(f"PASS {path} {len(ROOMS)} seals, captions, season controls and clock {width}x{height}")


def check_loading(browser, base):
    with visit(browser) as page:
        page.clock.set_fixed_time(xuzhou_date(4, 10))
        load(page, base + "/world/")
        expect_painting(page, "spring")
        # A late response must not replace a newer map after the tab resumes.
        pending = []
        page.route("**/ink/summer.webp", lambda route: pending.append(route))
        with page.expect_request("**/ink/summer.webp"):
            set_time(page, 7, 10)
        expect_painting(page, "spring")
        set_time(page, 10, 10)
        expect_painting(page, "autumn")
        page.unroute("**/ink/summer.webp")
        pending[0].continue_()
        page.wait_for_load_state("networkidle")
        expect_painting(page, "autumn")

        page.route("**/ink/winter.webp", lambda route: route.abort())
        set_time(page, 12, 10)
        expect_painting(page, "summer")
        page.unroute("**/ink/winter.webp")
        set_time(page, 12, 22)
        expect_painting(page, "winter")
    print("PASS late response, missing map and recovery")


def expect_cover(page, subject):
    scroll = page.locator("ink-scroll")
    expect(scroll).to_have_attribute("data-subject", subject)
    expect(scroll).to_have_attribute("data-view", "cover", timeout=10000)
    expect(scroll.locator("canvas")).to_be_in_viewport()
    expect(scroll.locator(".inscription .title")).to_be_visible()
    expect(scroll.locator(".inscription p")).to_be_visible()
    expect(scroll.locator(".enter")).to_be_in_viewport()
    assert page.evaluate("""() => {
        const root = document.scrollingElement;
        const content = document.getElementById('ink-content');
        content.querySelector('a,button,input')?.focus({preventScroll:true});
        return content.inert && !content.contains(document.activeElement)
            && !scrollY && root.scrollWidth <= innerWidth
            && !!document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('ink-scroll')
            && (root.scrollHeight <= innerHeight + 1 || ['hidden','clip'].includes(getComputedStyle(root).overflowY));
    }"""), subject


def expect_collection(page):
    scroll = page.locator("ink-scroll")
    expect(scroll).to_have_attribute("data-view", "collection", timeout=10000)
    expect(scroll).to_be_hidden()
    expect(page.locator("#ink-content")).to_be_visible()
    assert page.evaluate("""!document.getElementById("ink-content").inert
        && document.documentElement.scrollWidth <= innerWidth""")


def check_entrances(browser, base, touch):
    size = (390, 844) if touch else (1280, 800)
    with visit(browser, *size, touch=touch) as page:
        load(page, base + "/")
        page.wait_for_selector(".world[data-season]")
        # One click or one tap on the seal must navigate, without a hover step.
        for href, (_, subject, _, _) in ROOMS.items():
            seal = page.locator(f'.room[href="{href}"] .seal')
            seal.tap() if touch else seal.click()
            expect(page).to_have_url(base + href, timeout=10000)
            if href == "/willow/":
                expect(page.locator("ink-scroll")).to_have_count(0)
                expect(page.get_by_role("heading", name="折柳", exact=True)).to_be_visible()
                # Exercise the hydrated tree before leaving this static shell.
                page.locator("astro-island:not([ssr]) .w-paper").first.wait_for()
                page.get_by_role("button", name="按年份").click()
                expect(page.locator(".w-branches")).to_contain_text("2026")
            else:
                expect_cover(page, subject)
                page.keyboard.press("PageDown")
                expect_collection(page)
                expect(page.locator("[data-ink-return]")).to_be_visible()
            page.evaluate("history.back()")
            page.wait_for_selector(".world[data-season]")
            expect(page.locator("ink-scroll")).to_have_count(0)
        if not touch:
            # Keyboard activation of the pond follows the same real link.
            page.locator('.room[href="/pond/"]').press("Enter")
            expect_cover(page, "lotus")
            page.locator('ink-scroll a[href="/"]').click()
            page.wait_for_selector(".world[data-season]")
    print("PASS all seals, chapter entry and Back by", "touch" if touch else "mouse")


def check_pond(browser, base, touch):
    size = (390, 844) if touch else (1280, 800)
    with visit(browser, *size, touch=touch) as page:
        load(page, base + "/")
        page.wait_for_selector(".world[data-season]")
        posts = page.locator("reading-trail").evaluate("el => JSON.parse(el.dataset.books)")
        _, _, x, y = ROOMS["/pond/"]
        click = page.touchscreen.tap if touch else page.mouse.click
        click(*map_point(page, x, y))
        expect_cover(page, "lotus")
        page.locator("ink-scroll .enter").press("Enter")
        expect_collection(page)
        books = page.locator("#pond-books")
        expect(books).to_be_in_viewport()
        assert books.evaluate("""(panel, posts) => {
            const links = [...panel.querySelectorAll('li a')];
            const dates = [...panel.querySelectorAll('time')].map(t => t.dateTime);
            return posts.length > 0 && links.length === posts.length && links.every((a, i) =>
                a.getAttribute('href') === '/blog/' + posts[i].id + '/'
                && a.querySelector('strong').textContent === posts[i].title
                && dates[i] && (!i || dates[i] <= dates[i-1]));
        }""", posts)
        expect(books.locator("output")).to_have_text(f"共 {len(posts)} 篇")
        expect(books.locator("img").first).to_be_visible()
        page.wait_for_function("document.querySelector('#pond-books img')?.naturalWidth > 0", timeout=10000)
        category = books.locator("[data-category]").nth(1)
        category.click()
        expect(category).to_have_attribute("aria-pressed", "true")
        visible = books.locator("li:visible")
        name = category.inner_text()
        assert visible.count() and all(name in c for c in visible.locator("em").all_text_contents())
        expect(books.locator("output")).to_have_text(f"共 {visible.count()} 篇")
        query = books.locator("input")
        title = visible.first.locator("strong").inner_text()
        query.fill("__no_such_article__")
        expect(visible).to_have_count(0)
        expect(books.locator("p")).to_be_visible()
        expect(books.locator("output")).to_have_text("共 0 篇")
        query.fill(title)
        expect(visible.first.locator("strong")).to_have_text(title)
        visible.first.locator("a").click()
        page.wait_for_selector("#content[data-reading-id]")
        page.evaluate("history.back()")
        expect_collection(page)
        expect(category).to_have_attribute("aria-pressed", "true")
        expect(query).to_have_value(title)
        expect(visible.first.locator("strong")).to_have_text(title)
        query.fill("")
        books.locator("[data-category]").first.click()
        expect(visible).to_have_count(len(posts))
        expect(books.locator("p")).to_be_hidden()
        books.locator("[data-ink-return]").click()
        expect_cover(page, "lotus")
        page.keyboard.press("PageDown")
        expect_collection(page)
        link = visible.nth(6).locator("a")
        link.scroll_into_view_if_needed()
        href = link.get_attribute("href")
        link.click()
        page.wait_for_selector("#content[data-reading-id]")
        expect(page).to_have_url(base + href)
        expect(page.locator("ink-scroll")).to_have_count(0)
        page.evaluate("history.back()")
        expect_collection(page)
        expect(link).to_be_in_viewport()
    print("PASS pond index, filters, article and Back", size)


def check_reading(browser, base):
    with visit(browser) as page:
        load(page, base + "/")
        page.wait_for_selector(".world[data-season]")
        select = page.locator
        select(".trail-toggle").click()
        expect(select(".shortcuts a")).to_have_count(3)
        expect(select("[data-daily]")).to_be_visible()
        select("[data-fetch]").click()
        article = select("[data-pick]")
        first = article.get_attribute("href")
        select("[data-fetch]").click()
        href = article.get_attribute("href")
        assert first != href
        article.click()
        page.wait_for_selector("#content[data-reading-id]")
        expect(select("ink-scroll")).to_have_count(0)
        page.wait_for_function('localStorage.getItem("garden.read.v1") !== null')
        page.evaluate("history.back()")
        page.wait_for_selector(".world[data-season]")
        select(".trail-toggle").click()
        expect(select("#garden-trail ol a").first).to_have_attribute("href", href)
        select("[data-pause]").click()
        select("[data-clear]").click()
        assert page.evaluate('localStorage.getItem("garden.read.v1")') is None
        page.keyboard.press("Escape")

        # Model one message, with the same timestamp before and after the visit.
        stamp = page.evaluate("new Date(Date.now() - 1000).toISOString()")

        def new_message():
            page.evaluate("""stamp => {
                const lamp = document.querySelector('.lantern');
                lamp.dataset.last = stamp;
                document.dispatchEvent(new Event('astro:page-load'));
            }""", stamp)

        new_message()
        expect(select(".lantern")).to_be_visible()
        _, _, x, y = ROOMS["/backyard/"]
        page.mouse.click(*map_point(page, x, y))
        expect_cover(page, "pavilion")
        assert page.evaluate('localStorage.getItem("garden.parlor")') is None
        page.keyboard.press("PageDown")
        page.wait_for_function('localStorage.getItem("garden.parlor") !== null')
        page.evaluate("history.back()")
        page.wait_for_selector(".world[data-season]")
        new_message()
        expect(select(".lantern")).to_be_hidden()
    print("PASS reading history, suggestions, and guestbook indicator")


def check_making(browser, base, touch):
    width, height = (390, 844) if touch else (1230, 800)
    with visit(browser, width, height, touch=touch, motion=not touch) as page:
        load(page, base + "/chores/making/")
        scroll = page.locator("ink-scroll")
        projects = page.locator("#experiments")

        def directory():
            expect_collection(page)
            expect(projects).to_be_in_viewport()
            expect(page.locator("#making-title")).to_be_in_viewport()
            expect(projects.locator('a[href^="/blog/"]').first).to_be_visible()

        expect_cover(page, "willow")
        if touch:
            scroll.locator(".enter").press("Enter")
            directory()
            page.keyboard.press("Escape")
            expect_cover(page, "willow")
            # Playwright's touchscreen helper only supports taps. Chromium's
            # native input events let us exercise swipes without page handlers.
            session = page.context.new_cdp_session(page)
            for dy in (-120, 120):
                for kind, offset in [("touchStart", 0), ("touchMove", dy), ("touchEnd", None)]:
                    points = [] if offset is None else [{"x": width // 2, "y": height // 2 + offset}]
                    session.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})
                if dy < 0:
                    directory()
                else:
                    expect_cover(page, "willow")
            session.detach()
        else:
            page.mouse.move(width / 2, height / 2)
            page.mouse.wheel(0, 96)
            expect(scroll).to_have_attribute("data-view", "flying")
            directory()
            page.mouse.wheel(0, 360)
            page.wait_for_function("scrollY > 100", timeout=5000)
            page.evaluate("scrollTo({top: 0, behavior: 'instant'})")
            page.locator("#return-willow").click()
            expect_cover(page, "willow")
            # An upward scroll can also enter, then return from the top.
            page.wait_for_timeout(250)  # Allow the trackpad inertia guard to release.
            page.mouse.wheel(0, -96)
            directory()
            page.wait_for_timeout(250)
            page.mouse.wheel(0, -96)
            expect_cover(page, "willow")
    print(f"PASS willow flight, directory and return {width}x{height}")


def check_willow_links(browser, base):
    # Include the narrowest desktop header as well as the mobile navigation.
    for width, touch in [(993, False), (320, True)]:
        with visit(browser, width, 700, touch=touch) as page:
            load(page, base + "/chores/making/#experiments")
            expect_collection(page)
            link = page.locator('#experiments a[href^="/willow/"]')
            expect(link).to_be_in_viewport()
            assert unquote(link.get_attribute("href")) == "/willow/#branch/同行"
            assert page.locator("#navbar .nameplate").evaluate("""el =>
                el.getBoundingClientRect().height <= el.closest('.bar').getBoundingClientRect().height""")
            if touch:
                page.locator("#menu-toggle").tap()
            entry = page.get_by_role("navigation", name="主导航").get_by_role("link", name="折柳")
            expect(entry).to_be_in_viewport()
            assert entry.get_attribute("href").rstrip("/") == "/willow"
            if touch:
                page.locator("#menu-toggle").tap()
            else:
                assert page.locator("#navbar .bar").evaluate("bar => bar.scrollWidth <= bar.clientWidth + 1")
            link.tap() if touch else link.click()
            branches = page.get_by_role("group", name="选一枝")
            expect(branches.get_by_role("button", name="同行")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("ink-scroll")).to_have_count(0)
    print("PASS willow navigation and shared-work branch")


def check_letters(browser, base):
    # Seed excerpts are available even without an account or a network.
    for width, height, touch in [(1360, 820, False), (390, 844, True)]:
        with visit(browser, width, height, touch=touch) as page:
            load(page, base + "/willow/")
            page.locator("astro-island:not([ssr]) .w-paper").first.wait_for()
            expect(page.locator(".w-ring")).to_have_count(2)
            expect(page.locator(".w-paper")).to_have_count(9)
            for paper in page.locator(".w-paper").all():
                assert paper.evaluate("""el => {
                    const b = el.getBoundingClientRect();
                    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
                }"""), "An overlapping control blocks a paper"
            def click(name):
                item = page.get_by_role("button", name=name, exact=True)
                item.tap() if touch else item.click()
            click("放大")
            expect(page.get_by_role("button", name="回到全景")).not_to_have_text("1×")
            click("回到全景")
            click("按年份")
            page.locator(".w-branches button", has_text="2025").click()
            click("起风了")
            expect(page.locator("dialog h2")).to_have_text("操场上看星星")
            click("关闭")
            click("折柳集")
            click("2026")
            page.get_by_role("searchbox").fill("南易")
            page.locator("dialog .w-row", has_text="南易停下来").click()
            expect(page.locator("dialog .w-entry")).to_have_count(2)
            page.keyboard.press("Escape")
            expect(page.locator("dialog")).to_have_count(0)
            click("按关系")
            page.get_by_role("button", name="独享一场雪").click()
            expect(page.locator("dialog .w-attribution a")).to_have_attribute(
                "href", "/chores/map/?station=34.26,117.19#dog-map-frame")
            page.locator("dialog .w-source").click()
            page.locator('.willow-links a[href$="#note/seed-snow"]').click()
            expect(page.locator("dialog h2")).to_have_text("独享一场雪")
    print("PASS willow papers, wind, yearbook, continuations and article roundtrip")


def check_sections(browser, base):
    sections = {
        "/garden/": "rocks", "/chores/map/": "boat", "/chores/changelog/": "boat",
        "/chores/heatmap/": "boat", "/humanities-archive/": "pavilion",
        "/blog/tags/": "library", "/blog/categories/": "library",
        "/blog/archives/": "library", "/blog/search/": "library",
    }
    with visit(browser) as page:
        for path, subject in sections.items():
            load(page, base + path)
            expect_cover(page, subject)
            page.keyboard.press("PageDown")
            expect_collection(page)
    print("PASS nine secondary chapter entrances")


def check_without_webgl(browser, base):
    with visit(browser, 390, 844, touch=True, motion=True) as page:
        load(page, base + "/chores/garden/")
        expect_cover(page, "rocks")
        # Check an actual inked canvas, not just the presence of the element.
        page.wait_for_function("""() => {
            const c = document.querySelector('ink-scroll canvas');
            if (c.width === 300) return false;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            return ctx && ctx.getImageData(0, 0, c.width, c.height).data.some((a,i) => i % 4 === 3 && a > 40);
        }""", timeout=15000)
        page.locator("ink-scroll .enter").tap()
        expect(page.locator("ink-scroll")).to_have_attribute("data-view", "flying")
        expect_collection(page)
        root = page.locator("semantic-garden")
        # The remote host is blocked by the fixture. Exercise the offline graph.
        expect(root.locator("iframe")).to_have_count(0)
        expect(root.locator(".node").first).to_be_visible()
        nodes = root.locator(".node").count()
        assert nodes > 1 and root.locator(".edge").count() > 0
        root.locator('[data-scope="engineering"]').tap()
        expect(root.locator(".node")).not_to_have_count(nodes)
        assert 0 < root.locator(".node").count() < nodes
        root.locator('input').fill("____no_article____")
        expect(root.locator(".node")).to_have_count(0)
        root.locator('input').fill("")
        expect(root.locator(".node").first).to_be_visible()
        root.locator('[data-scope="full"]').tap()
        expect(root.locator(".node")).to_have_count(nodes)
    print("PASS Canvas 2D ink, semantic snapshots, search and scope switches")


def check_direct(browser, base):
    with visit(browser) as page:
        load(page, base + "/chores/making/#experiments")
        expect_collection(page)
        expect(page.locator("#experiments")).to_be_in_viewport()
        load(page, base + "/blog/2/")
        expect(page.locator("ink-scroll")).to_have_count(0)

    with visit(browser, java_script_enabled=False) as page:
        load(page, base + "/")
        expect_painting(page, "summer")
        page.locator('.room[href="/pond/"] .seal').click()
        expect(page.locator("ink-scroll")).to_be_hidden()
        expect(page.locator("#pond-books li a").first).to_be_visible()
        expect(page.locator("[data-ink-return]")).to_be_hidden()
    print("PASS anchors, pagination and no-script access")


def run(base):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
        for size in [(1280, 800), (390, 844), (320, 568), (844, 390), (1105, 1280)]:
            check_clock(browser, base, *size)
        check_loading(browser, base)
        for touch in (False, True):
            check_entrances(browser, base, touch)
            check_pond(browser, base, touch)
            check_making(browser, base, touch)
        check_willow_links(browser, base)
        check_letters(browser, base)
        check_reading(browser, base)
        check_direct(browser, base)
        if not os.getenv("WORLD_BASE_URL"):
            check_sections(browser, base)
        browser.close()
        cpu = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"), args=["--disable-webgl"])
        check_without_webgl(cpu, base)
        cpu.close()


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
