"""Read the official WDI bulk release and its indicator glossary pages."""

import csv
import io
import json
import math
import re
import shutil
import sys
import tempfile
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen

CATALOG = Path(__file__).resolve().parents[1] / "lib" / "public-indicators.json"
BULK_URL = "https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip"
GLOSSARY = "https://databank.worldbank.org/metadataglossary/world-development-indicators/series/"


class Glossary(HTMLParser):
    """Read labeled cells in the DataBank glossary and the publisher credit."""

    def __init__(self):
        super().__init__()
        self.fields = {}
        self.publisher = ""
        self.cell = ""
        self.label = ""
        self.fragments = []

    def handle_starttag(self, tag, attrs):
        if tag == "td":
            self.cell = dict(attrs).get("class", "")
            self.fragments = []
        if tag == "br" and self.cell:
            self.fragments.append(" ")

    def handle_data(self, text):
        if self.cell:
            self.fragments.append(text)
        if "World Bank Group, All Rights Reserved" in text:
            self.publisher = "World Bank Group"

    def handle_endtag(self, tag):
        if tag == "td":
            text = " ".join("".join(self.fragments).split())
            if self.cell == "glossary-1":
                self.label = text
            elif self.cell == "glossary-2":
                self.fields[self.label] = text
            self.cell = ""


def read_glossary(entry):
    indicator = entry["indicator"]
    url = GLOSSARY + indicator
    page = Glossary()
    with urlopen(url, timeout=60) as response:
        page.feed(response.read().decode("utf-8"))
    fields = page.fields
    if fields.get("Code") != indicator or fields.get("Dataset") != "WB_WDI":
        raise ValueError(f"{indicator}: glossary does not identify this WDI series")
    required = [
        "Indicator Name",
        "Long definition",
        "Unit of measure",
        "Source",
        "License Type",
        "License URL",
    ]
    if not page.publisher or not all(fields.get(key) for key in required):
        raise ValueError(f"{indicator}: incomplete glossary metadata")
    return {
        "title": entry["title"],
        "category": entry["category"],
        "indicator": indicator,
        "metric": fields["Indicator Name"],
        "unit": entry["unit"],
        "sourceUnit": fields["Unit of measure"],
        "definition": fields["Long definition"],
        "sourceOrganization": fields["Source"],
        "publisher": page.publisher,
        "sourceUrl": url,
        "dataUrl": BULK_URL,
        "license": fields["License Type"],
        "licenseUrl": fields["License URL"],
    }


def csv_stream(archive, name):
    return io.TextIOWrapper(archive.open(name), encoding="utf-8-sig", newline="")


def read_observations(archive, indicators):
    with csv_stream(archive, "WDICountry.csv") as source:
        countries = {
            row["Country Code"]
            for row in csv.DictReader(source)
            if row["Region"].strip()
        }
    if not countries:
        raise ValueError("WDI country metadata is empty")
    series = {code: {} for code in indicators}
    seen = {code: set() for code in indicators}
    with csv_stream(archive, "WDICSV.csv") as source:
        reader = csv.reader(source)
        headers = next(reader)
        if headers[:4] != [
            "Country Name",
            "Country Code",
            "Indicator Name",
            "Indicator Code",
        ]:
            raise ValueError("Unexpected WDI observation headers")
        years = [
            (index, int(label))
            for index, label in enumerate(headers)
            if re.fullmatch(r"\d{4}", label)
        ]
        if not years or len({year for _, year in years}) != len(years):
            raise ValueError("Missing or duplicate WDI year headers")
        for row in reader:
            name, code, _, indicator = row[:4]
            # WDI also publishes aggregate rows outside the geographic country metadata.
            if indicator not in series or code not in countries:
                continue
            if code in seen[indicator] or name in series[indicator]:
                raise ValueError(f"{indicator}: duplicate economy {code}")
            seen[indicator].add(code)
            points = []
            for index, year in years:
                value = row[index].strip()
                if value:
                    if not math.isfinite(float(value)):
                        raise ValueError(
                            f"{indicator}: invalid value for {code} in {year}"
                        )
                    points.append([year, value])
            if points:
                series[indicator][name] = {"code": code, "points": sorted(points)}
    for indicator, observed in seen.items():
        if observed != countries or not series[indicator]:
            raise ValueError(f"{indicator}: incomplete WDI country matrix")
    return series


def main():
    entries = json.loads(CATALOG.read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=2) as workers:
        metadata = list(workers.map(read_glossary, entries))
    with tempfile.TemporaryFile() as copy:
        with urlopen(BULK_URL, timeout=120) as response:
            updated = parsedate_to_datetime(
                response.headers["Last-Modified"]
            ).astimezone(timezone.utc)
            shutil.copyfileobj(response, copy, length=1024 * 1024)
            length = response.headers.get("Content-Length")
            if length and copy.tell() != int(length):
                raise ValueError("Incomplete WDI archive download")
        with zipfile.ZipFile(copy) as archive:
            all_series = read_observations(
                archive, [entry["indicator"] for entry in entries]
            )

    snapshots = []
    for entry, profile in zip(entries, metadata):
        series = all_series[entry["indicator"]]
        points = [point for place in series.values() for point in place["points"]]
        values = [float(value) for _, value in points]
        years = [year for year, _ in points]
        profile.update(
            {
                "entities": sorted(series),
                "observationCount": len(points),
                "firstYear": min(years),
                "lastYear": max(years),
                "stats": {
                    "min": min(values),
                    "max": max(values),
                    "mean": math.fsum(values) / len(values),
                    "observed": len(values),
                },
            }
        )
        snapshots.append(
            {
                "file": entry["file"],
                "profile": profile,
                "series": series,
                "sourceUpdatedAt": updated.isoformat(),
            }
        )
    json.dump(
        snapshots, sys.stdout, sort_keys=True, separators=(",", ":"), allow_nan=False
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit(f"World Bank import: {error}")
