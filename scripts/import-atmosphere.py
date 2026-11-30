"""Read NASA and NOAA's published annual values, retaining their printed precision."""

import csv
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import urlopen

from dataset_snapshot import dataset_snapshot

CATALOG = Path(__file__).resolve().parents[1] / "lib" / "atmosphere-datasets.json"


def download(url):
    with urlopen(url, timeout=45) as response:
        updated = parsedate_to_datetime(response.headers["Last-Modified"]).astimezone(
            timezone.utc
        )
        return response.read().decode("utf-8-sig"), updated


def annual_points(rows):
    points = []
    for label, value in rows:
        if len(label) != 4 or not label.isdecimal():
            raise ValueError("Unexpected year in published annual series")
        year = int(label)
        if points and year <= points[-1][0]:
            raise ValueError(f"Duplicate or unordered year {year}")
        points.append([year, value])
    if not points:
        raise ValueError("Empty annual series")
    return points


def nasa(entry, profile):
    series, urls, dates = {}, {}, []
    for code, area, file_label in [
        ("GLB", "World", "Global"),
        ("NH", "Northern Hemisphere", "Northern Hemispheric"),
        ("SH", "Southern Hemisphere", "Southern Hemispheric"),
    ]:
        url = f"https://data.giss.nasa.gov/gistemp/tabledata_v4/{code}.Ts+dSST.csv"
        text, updated = download(url)
        source = io.StringIO(text)
        if source.readline().strip() != f"Land-Ocean: {file_label} Means":
            raise ValueError(f"Unexpected GISTEMP region in {code}")
        rows = csv.DictReader(source)
        if "J-D" not in rows.fieldnames or "Year" not in rows.fieldnames:
            raise ValueError("Missing GISTEMP January-December column")
        points = annual_points(
            (row["Year"], row["J-D"].strip())
            for row in rows
            if row["J-D"].strip() not in ("", "***")
        )
        urls[area] = url
        dates.append(updated)
        series[area] = {"code": code, "points": points}
    profile.update(
        dataUrl=urls["World"],
        entityDataUrls=urls,
        sourceUnit="degrees Celsius relative to 1951-1980",
        sourceOrganization="NASA GISS GISTEMP Team. See the GISTEMP v4 page for the recommended dataset and methods citations.",
        license="NASA data use and citation guidance",
        licenseUrl="https://www.earthdata.nasa.gov/engage/open-data-services-software-policies/data-use-guidance",
    )
    return dataset_snapshot(entry["file"], profile, series, max(dates))


def noaa(entry, profile):
    gas, unit = entry["indicator"], entry["unit"]
    url = f"https://gml.noaa.gov/webdata/ccgg/trends/{gas.lower()}/{gas.lower()}_annmean_gl.txt"
    text, updated = download(url)
    if (
        f"{gas} expressed as a mole fraction" not in text
        or f"abbreviated as {unit}" not in text
    ):
        raise ValueError(f"{gas}: NOAA file has an unexpected gas or unit")
    if not any(
        line.lstrip("# ").split() == ["year", "mean", "unc"]
        for line in text.splitlines()
    ):
        raise ValueError(f"{gas}: unexpected annual mean columns")
    rows = [
        line.split()
        for line in text.splitlines()
        if line.strip() and not line.startswith("#")
    ]
    points = annual_points((year, mean) for year, mean, _ in rows)
    if any(float(mean) <= 0 for _, mean in points):
        raise ValueError(f"{gas}: invalid concentration")
    profile.update(
        dataUrl=url,
        sourceUnit=unit,
        sourceOrganization="NOAA Global Monitoring Laboratory, Global Greenhouse Gas Reference Network.",
        license="NOAA data-use guidance",
        licenseUrl="https://gml.noaa.gov/about/disclaimer.html",
        definition=entry["description"]
        + " The publisher’s file also reports the uncertainty for each annual mean.",
    )
    return dataset_snapshot(
        entry["file"], profile, {"World": {"code": "GLB", "points": points}}, updated
    )


def load(entry):
    profile = {
        key: entry[key]
        for key in ["title", "category", "indicator", "unit", "publisher", "sourceUrl"]
    }
    profile.update(metric=entry["title"], definition=entry["description"])
    return (
        nasa(entry, profile)
        if entry["indicator"] == "GISTEMP-v4"
        else noaa(entry, profile)
    )


if __name__ == "__main__":
    try:
        with ThreadPoolExecutor(max_workers=3) as pool:
            snapshots = list(
                pool.map(load, json.loads(CATALOG.read_text(encoding="utf-8")))
            )
        json.dump(
            snapshots,
            sys.stdout,
            sort_keys=True,
            separators=(",", ":"),
            allow_nan=False,
        )
    except Exception as exc:
        sys.exit(f"Atmospheric data import: {exc}")
