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


def keyboard(page: Page, height: int | None) -> None:
    # An emulated phone has no OS keyboard. Reproduce the visual-only resize
    # used by browsers that keep the layout viewport at its original height.
    page.evaluate(
        """height => {
            const view = window.visualViewport;
            if (height === null) delete view.height;
            else Object.defineProperty(view, "height", {configurable: true, value: height});
            view.dispatchEvent(new Event("resize"));
        }""",
        height,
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
    expect(dialog.locator(".form-observation")).to_be_visible()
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


def notebook(page: Page, path: str) -> None:
    page.goto(path + "?tab=chat")
    message = page.get_by_role("textbox", name="Message Moxie")
    expect(message).to_be_enabled(timeout=30_000)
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
        visible_in_viewport(page, ".composer")
        assert page.locator(".chat-feed").bounding_box()["height"] > 40
        fits_page(page)

    viewport(page, 375, 667)
    message.tap()
    keyboard(page, 325)
    visible_in_viewport(page, ".composer")
    assert page.locator(".chat-feed").bounding_box()["height"] > 40
    keyboard(page, None)
    menu = page.get_by_role("navigation", name="Project sections", exact=True)
    # The disclosure and the list of destinations have independent focus states.
    trigger = page.locator(".project-menu summary")
    trigger.tap()
    expect(menu.get_by_role("link", name="Field notes")).to_be_visible()
    trigger.press("Escape")
    expect(trigger).to_be_focused()
    trigger.tap()
    page.get_by_role("link", name="Field notes", exact=True).tap()
    expect(page.get_by_role("heading", level=1)).to_have_text("Field notes")
    expect(page.locator(".project-menu")).not_to_have_attribute("open", "")
    fits_page(page)


def project_dialog(page: Page) -> None:
    page.goto("/dashboard")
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
