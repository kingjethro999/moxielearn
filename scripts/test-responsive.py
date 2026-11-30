# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright==1.65.2"]
# ///
"""Check phone layouts and keyboard interactions against a running Moxie instance."""

import argparse
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import Page, expect, sync_playwright


def viewport(page: Page, width: int, height: int) -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.wait_for_function(
        "([w, h]) => matchMedia(`(width: ${w}px) and (height: ${h}px)`).matches",
        arg=[width, height],
    )


def fits_page(page: Page) -> None:
    assert page.evaluate(
        "document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"
    ), f"Horizontal overflow at {page.viewport_size}"


def keyboard(page: Page, height: int | None, offset_top: int = 0) -> None:
    # An emulated phone has no OS keyboard. Reproduce the visual-only resize
    # used by browsers that keep the layout viewport at its original height.
    page.evaluate(
        """([height, offset]) => {
            const view = window.visualViewport;
            if (height === null) {
                delete view.height;
                delete view.offsetTop;
            } else {
                Object.defineProperty(view, "height", {configurable: true, value: height});
                Object.defineProperty(view, "offsetTop", {configurable: true, value: offset});
            }
            view.dispatchEvent(new Event("resize"));
        }""",
        [height, offset_top],
    )


def visible_in_viewport(page: Page, selector: str) -> None:
    page.wait_for_function(
        """selector => {
            const box = document.querySelector(selector)?.getBoundingClientRect();
            const view = window.visualViewport;
            return box && box.height > 0 && box.width > 0 &&
                box.top >= view.offsetTop - 1 && box.bottom <= view.offsetTop + view.height + 1 &&
                box.left >= view.offsetLeft - 1 && box.right <= view.offsetLeft + view.width + 1;
        }""",
        arg=selector,
    )


def landing(page: Page) -> None:
    page.goto("/")
    funding = page.get_by_role("region", name="Fund the project.")
    expect(funding).to_be_visible()
    assert funding.evaluate("el => el.previousElementSibling.id") == "team"
    funding_file = Path(__file__).resolve().parents[1] / ".github" / "FUNDING.yml"
    accounts = dict(line.split(": ", 1) for line in funding_file.read_text().splitlines() if ": " in line)
    expect(funding.get_by_role("link", name="Sponsor on GitHub")).to_have_attribute("href", "https://github.com/sponsors/" + accounts["github"])
    expect(funding.get_by_role("link", name="Support on Thanks.dev")).to_have_attribute("href", "https://thanks.dev/" + accounts["thanks_dev"])
    trigger = page.locator(".mobile-index summary")
    trigger.tap()
    links = page.get_by_role("navigation", name="Main navigation")
    expect(links.get_by_role("link", name="Compare tools")).to_be_visible()
    trigger.press("Escape")
    expect(trigger).to_be_focused()
    for width in [320, 720, 721, 820]:
        viewport(page, width, 667)
        fits_page(page)
    viewport(page, 375, 667)
    footer = page.locator(".site-foot")
    expect(footer).to_be_visible()
    left = footer.get_by_role("link", name="Privacy", exact=True).bounding_box()
    right = footer.get_by_role("link", name="Terms", exact=True).bounding_box()
    assert abs(left["y"] - right["y"]) < 2 and left["x"] < right["x"]


def mobile_auth(page: Page) -> None:
    page.goto("/auth")
    for width in (320, 390, 720):
        viewport(page, width, 700)
        expect(page.locator(".access-form")).to_be_visible()
        expect(page.locator(".auth-art")).to_be_hidden()
        fits_page(page)
    viewport(page, 1024, 768)
    expect(page.locator(".auth-art")).to_be_visible()
    viewport(page, 375, 667)


def directory(page: Page) -> None:
    page.goto("/datasets")
    filters = page.get_by_role("button", name="Filters", exact=True)
    search_field = page.locator(".library-search").bounding_box()
    assert search_field["x"] + search_field["width"] <= filters.bounding_box()["x"]
    filters.tap()
    subject = page.get_by_label("Subject", exact=True)
    subject.tap()
    search = page.get_by_role("combobox", name="Search subject")
    search.fill("Atmosphere")
    keyboard(page, 350)
    visible_in_viewport(page, ".select-popup")
    search.press("Enter")
    keyboard(page, None)
    expect(subject).to_contain_text("Atmosphere")
    page.get_by_role("button", name="Filters (1)").tap()
    expect(subject).to_be_hidden()
    page.get_by_role("link", name="Atmospheric methane", exact=True).tap()
    viewport(page, 1024, 768)
    page.locator(".metric-plot button").last.focus()
    expect(page.get_by_role("tooltip")).to_be_visible()
    viewport(page, 320, 568)
    page.wait_for_function("""() => {
        const tip = document.querySelector('.metric-tip')?.getBoundingClientRect();
        const plot = document.querySelector('.metric-chart')?.getBoundingClientRect();
        return tip && plot && tip.right <= plot.right + 1 && tip.left >= plot.left - 1;
    }""")
    fits_page(page)
    viewport(page, 375, 667)


def observation_project(page: Page) -> None:
    file = parse_qs(urlsplit(page.url).query)["file"][0]
    page.get_by_role("button", name="Start a project").tap()
    dialog = page.get_by_role("dialog")
    expect(dialog.locator(".form-observation")).to_be_visible(timeout=30_000)
    with page.expect_response(lambda response: urlsplit(response.url).path == "/api/workspaces" and response.request.method == "POST") as creation:
        dialog.get_by_role("button", name="Start notebook").tap()
    response = creation.value
    assert response.status == 201, f"Observation-backed notebook returned HTTP {response.status}"
    workspace = response.json()["workspace"]
    path = "/api/workspaces/" + workspace["id"]
    try:
        page.wait_for_url("**/workspace/" + workspace["id"] + "**")
        notes = page.context.request.get(path + "/notes").json()["notes"]
        assert workspace["activeDataset"] == file
        assert any(file in note["content"] and "[Download the dataset CSV]" in note["content"] for note in notes)
    finally:
        assert page.context.request.delete(path).ok


def chat_geometry(page: Page, height: int) -> tuple:
    visible_in_viewport(page, ".composer")
    feed = page.locator(".chat-feed").bounding_box()
    composer = page.locator(".composer").bounding_box()
    assert feed["height"] >= height * 0.52, (height, feed)
    assert feed["y"] + feed["height"] <= composer["y"] + 1
    if page.viewport_size["width"] <= 720:
        assert feed["width"] >= page.viewport_size["width"] - 36
        assert composer["height"] <= 104
    fits_page(page)
    return (feed["y"], feed["width"], feed["height"], composer["y"], composer["height"])


def restored_history(page: Page, path: str) -> None:
    # Hold both independent reads so we can compare the same shell before,
    # during and after history restoration without calling a model.
    api = path.replace("/workspace/", "/api/workspaces/")
    pending = {}
    def hold(route):
        pending[urlsplit(route.request.url).path] = route
    page.route("**" + api, hold)
    page.route("**" + api + "/messages", hold)
    try:
        with page.expect_request(lambda r: urlsplit(r.url).path == api + "/messages"), page.expect_request(lambda r: urlsplit(r.url).path == api):
            page.goto(path + "?tab=chat", wait_until="domcontentloaded")
        message = page.get_by_role("textbox", name="Message Moxie")
        expect(message).to_be_disabled()
        before = chat_geometry(page, page.viewport_size["height"])
        with page.expect_response(lambda r: urlsplit(r.url).path == api):
            pending[api].continue_()
        expect(page.locator(".desk-location > span")).not_to_have_text("Project notebook")
        assert chat_geometry(page, page.viewport_size["height"]) == before
        messages = []
        for i in range(4):
            messages.extend([
                {"id": f"q{i}", "role": "user", "content": "Which measurements changed over time?"},
                {"id": f"a{i}", "role": "assistant", "replyTo": f"q{i}", "runStatus": "complete",
                 "citations": [], "content": "The observations cover several school years. " * 20,
                 "activity": [{"id": "read", "stage": "read", "label": "Read the report",
                               "status": "completed", "startedAt": "2026-01-01T00:00:00Z",
                               "finishedAt": "2026-01-01T00:00:01Z"}]},
            ])
        pending[api + "/messages"].fulfill(json={"messages": messages})
        expect(message).to_be_enabled()
        expect(page.locator(".model-turn")).to_have_count(4)
        assert chat_geometry(page, page.viewport_size["height"]) == before
        feed = page.locator(".chat-feed")
        assert feed.evaluate("el => el.scrollHeight > el.clientHeight")
        page.locator(".research-activity summary").last.tap()
        expect(page.locator(".research-activity[open]")).to_contain_text("Read the report")
        assert chat_geometry(page, page.viewport_size["height"]) == before
    finally:
        page.unroute("**" + api, hold)
        page.unroute("**" + api + "/messages", hold)


def notebook(page: Page, path: str) -> None:
    page.goto(path + "?tab=chat")
    message = page.get_by_role("textbox", name="Message Moxie")
    expect(message).to_be_enabled(timeout=30_000)
    expect(page.locator(".conversation-start")).to_be_visible()
    viewport(page, 360, 760)
    empty_layout = chat_geometry(page, 760)
    restored_history(page, path)
    assert chat_geometry(page, 760) == empty_layout
    deep = page.get_by_role("button", name="Deep research")
    deep.focus()
    deep.press("Space")
    expect(deep).to_have_attribute("aria-pressed", "true")
    expect(deep).to_be_focused()
    deep.tap()
    expect(deep).to_have_attribute("aria-pressed", "false")
    assert deep.bounding_box()["height"] >= 44
    for width, height in [(320, 568), (375, 340), (667, 375), (720, 480), (721, 480), (1024, 768)]:
        viewport(page, width, height)
        chat_geometry(page, height)

    viewport(page, 375, 667)
    message.tap()
    keyboard(page, 325)
    chat_geometry(page, 325)
    keyboard(page, 325, offset_top=48)
    visible_in_viewport(page, ".desk-bar")
    _, _, _, top, height = chat_geometry(page, 325)
    assert 360 <= top + height <= 373
    keyboard(page, None)
    trigger = page.get_by_role("button", name="Open navigation")
    drawer = page.get_by_role("dialog", name="Navigation")
    trigger.tap()
    expect(drawer.get_by_role("button", name="Close navigation")).to_be_focused()
    expect(drawer.get_by_role("link", name="Conversation")).to_have_attribute("aria-current", "page")
    expect(drawer.get_by_text("Guest notebook")).to_be_visible()
    drawer.press("Escape")
    expect(trigger).to_be_focused()
    trigger.tap()
    width = page.viewport_size["width"]
    page.touchscreen.tap(width - 4, 80)
    expect(drawer).to_be_hidden()
    trigger.tap()
    viewport(page, 1024, 768)
    expect(drawer).to_be_hidden()
    rail = page.get_by_role("complementary", name="Sidebar")
    initial_width = rail.bounding_box()["width"]
    rail.get_by_role("button", name="Collapse navigation").click()
    assert rail.bounding_box()["width"] < initial_width
    rail.get_by_role("button", name="Expand navigation").click()
    viewport(page, 375, 667)
    trigger.tap()
    drawer.get_by_role("link", name="Field notes").tap()
    expect(page.get_by_role("heading", level=1)).to_have_text("Field notes")
    expect(drawer).to_be_hidden()
    fits_page(page)


def collection(page: Page) -> None:
    page.goto("/dashboard?view=collection")
    viewport(page, 360, 760)
    plot = page.locator(".metric-plot")
    last = plot.get_by_role("button").last
    expect(last).to_have_attribute("aria-pressed", "true", timeout=30_000)
    fits_page(page)
    assert plot.bounding_box()["y"] < 0.7 * 760
    assert last.bounding_box()["width"] >= 44
    assert page.locator(".chart-years").bounding_box()["height"] < 24
    scroller = page.locator(".metric-scroll")
    assert scroller.evaluate("el => el.scrollLeft > 0 && el.scrollWidth > el.clientWidth")
    scroller.evaluate("el => el.scrollLeft = 0")
    first = plot.get_by_role("button").first
    first.tap()
    expect(first).to_have_attribute("aria-pressed", "true")
    year = page.get_by_label("Observation year", exact=True)
    expect(year).to_contain_text(first.get_attribute("aria-label").split(" · ")[0])
    page.get_by_role("button", name="Next observation").tap()
    expect(plot.get_by_role("button").nth(1)).to_have_attribute("aria-pressed", "true")
    year.tap()
    latest_year = last.get_attribute("aria-label").split(" · ")[0]
    page.get_by_role("combobox", name="Search observation year").fill(latest_year)
    page.get_by_role("option", name=latest_year, exact=True).tap()
    expect(last).to_have_attribute("aria-pressed", "true")
    assert scroller.evaluate("el => el.scrollLeft > 0")
    filters = page.get_by_role("button", name="Chart filters")
    filters.tap()
    expect(page.get_by_label("Country or region", exact=True)).to_be_visible()
    expect(page.get_by_label("Indicator", exact=True)).to_be_visible()
    filters.tap()
    for width in (320, 421, 720, 768):
        viewport(page, width, 667)
        fits_page(page)
    viewport(page, 375, 667)


def project_dialog(page: Page) -> None:
    page.goto("/dashboard")
    row = page.locator(".project-list li").first
    expect(row).to_be_visible()
    assert row.bounding_box()["y"] < page.viewport_size["height"] / 2
    assert page.locator(".desk-feature").bounding_box()["y"] > row.bounding_box()["y"]
    expect(page.get_by_role("link", name="Sign in")).to_be_hidden()
    page.get_by_role("button", name="Open navigation").tap()
    nav = page.get_by_role("dialog", name="Navigation")
    expect(nav.get_by_role("link", name="My projects")).to_have_attribute("aria-current", "page")
    expect(nav.get_by_role("link", name="Data collection")).to_be_visible()
    nav.get_by_role("button", name="Close navigation").tap()
    more = row.get_by_role("button", name="Actions for")
    more.tap()
    actions = page.get_by_role("dialog")
    actions.get_by_role("button", name="Edit project").tap()
    expect(actions.get_by_role("heading", name="Edit project")).to_be_visible()
    actions.get_by_role("button", name="Cancel").tap()
    expect(more).to_be_focused()
    create = page.get_by_role("button", name="New project", exact=True)
    create.focus()
    create.press("Enter")
    dialog = page.get_by_role("dialog")
    dialog.get_by_role("button", name="Start a blank notebook").tap()
    category = dialog.get_by_label("Project type", exact=True)
    category.tap()
    keyboard(page, 325)
    visible_in_viewport(page, ".select-popup")
    popup_search = page.get_by_role("combobox", name="Search project type")
    popup_search.fill("thesis")
    popup_search.press("Enter")
    keyboard(page, None)
    expect(category).to_contain_text("Thesis")
    expect(category).to_be_focused()
    viewport(page, 1024, 768)
    viewport(page, 320, 568)
    visible_in_viewport(page, "dialog[open]")
    fits_page(page)
    dialog.get_by_role("button", name="Close dialog").tap()
    expect(dialog).to_have_count(0)
    expect(create).to_be_focused()


def check(engine, origin: str) -> None:
    with engine.launch() as browser:
        context = browser.new_context(
            base_url=origin, viewport={"width": 375, "height": 667},
            has_touch=True, is_mobile=True, reduced_motion="reduce",
        )
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        landing(page)
        mobile_auth(page)
        directory(page)
        observation_project(page)
        assert context.request.post("/api/access", data={"action": "guest"}).ok
        project = context.request.post("/api/workspaces", data={
            "title": "Screen layout " + "observation_" * 14,
            "description": "Check readable project and dialog widths.",
        })
        assert project.ok
        project_id = project.json()["workspace"]["id"]
        try:
            notebook(page, "/workspace/" + project_id)
            project_dialog(page)
            collection(page)
            assert not errors, errors
        finally:
            deleted = context.request.delete("/api/workspaces/" + project_id)
            assert deleted.ok, f"Test project cleanup returned HTTP {deleted.status}"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default=os.getenv("MOXIE_TEST_ORIGIN", "http://localhost:3000"))
    parser.add_argument("--browser", choices=["chromium", "webkit", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for name in (["chromium", "webkit"] if args.browser == "both" else [args.browser]):
            check(getattr(playwright, name), args.origin)
            print(f"Passed responsive layout and interaction checks in {name}.", flush=True)
