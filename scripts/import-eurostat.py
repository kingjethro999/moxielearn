"""Read registered EU-27 indicators from Eurostat's JSON-stat API."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlencode

from dataset_snapshot import dataset_snapshot, publisher_file

REGISTRY = Path(__file__).resolve().parents[1] / "lib"
API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
EU27 = "AT BE BG CY CZ DE DK EE EL ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split()


class DefinitionText(HTMLParser):
    """Keep readable publisher text, including subscripts inside a word."""

    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, text):
        self.parts.append(text)

    def handle_starttag(self, tag, attrs):
        if tag in ("p", "div", "li", "br"):
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in ("p", "div", "li"):
            self.parts.append(" ")


def load(entry):
    code, filters = entry.get("table", entry["indicator"]), entry["filters"]
    query = urlencode({"lang": "en", **filters, "geo": EU27}, doseq=True)
    url = API + code + "?" + query
    content, _ = publisher_file(url)
    data = json.loads(content, parse_float=str)

    dimensions = data["dimension"]
    ids = data["id"]
    info = data["extension"]
    if data["source"] != "ESTAT" or info["id"].lower() != code:
        raise ValueError(f"{code}: unexpected dataset")
    # Once the measure is fixed, JSON-stat's last dimension (time) varies fastest.
    if ids[-2:] != ["geo", "time"] or set(ids[:-2]) != set(filters):
        raise ValueError(f"{code}: unexpected dimensions")
    for dim, selected in filters.items():
        if dimensions[dim]["category"]["index"] != {selected: 0}:
            raise ValueError(f"{code}: unexpected selection for {dim}")
    geo = dimensions["geo"]["category"]
    years = dimensions["time"]["category"]["index"]
    if set(geo["index"]) != set(EU27) or not all(len(y) == 4 and y.isdecimal() for y in years):
        raise ValueError(f"{code}: unexpected geography or time dimension")

    values = data["value"]
    statuses = data.get("status", {})
    labels = info.get("status", {}).get("label", {})
    series = {}
    for place, geo_index in geo["index"].items():
        name = geo["label"][place]
        points, flags = [], {}
        for year, year_index in sorted(years.items()):
            cell = str(geo_index * len(years) + year_index)
            value = values.get(cell)
            if value is None:
                continue
            points.append([int(year), str(value)])
            if cell in statuses:
                flags[year] = labels[statuses[cell]]
        if points:
            if name in series:
                raise ValueError(f"{code}: duplicate country name")
            series[name] = {"code": place, "points": points, "statusByYear": flags}
    if sum(len(s["points"]) for s in series.values()) != len(values):
        raise ValueError(f"{code}: unaccounted observations")
    definition = DefinitionText()
    definition.feed(info.get("description", ""))
    definition.close()
    publisher_text = " ".join("".join(definition.parts).split())
    profile = {k: entry[k] for k in ("title", "category", "indicator", "unit")}
    profile.update(
        metric=entry["title"],
        definition=(entry["description"] + " This extract covers EU-27 member countries. " + publisher_text).strip(),
        sourceUnit=dimensions["unit"]["category"]["label"][filters["unit"]],
        publisher="Eurostat",
        sourceOrganization="Eurostat, " + data["label"] + " (" + code + ").",
        sourceUrl="https://ec.europa.eu/eurostat/databrowser/view/" + code + "/default/table?lang=en",
        dataUrl=url,
        license="Eurostat reuse and attribution policy",
        licenseUrl="https://ec.europa.eu/eurostat/help/copyright-notice",
        hasObservationStatus=True,
    )
    updated = datetime.fromisoformat(data["updated"])
    return dataset_snapshot(entry["file"], profile, series, updated)


if __name__ == "__main__":
    try:
        with ThreadPoolExecutor(max_workers=3) as pool:
            entries = [
                entry
                for file in ("eurostat-datasets.json", "security-indicators.json")
                for entry in json.loads((REGISTRY / file).read_text(encoding="utf-8"))
            ]
            results = list(pool.map(load, entries))
        json.dump(results, sys.stdout, sort_keys=True, separators=(",", ":"), allow_nan=False)
    except Exception as exc:
        sys.exit(f"Eurostat import: {exc}")
