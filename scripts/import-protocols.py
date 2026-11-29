"""Import complete, publicly registered security protocol code tables from IANA."""

import csv
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from pathlib import Path

from dataset_snapshot import publisher_file, table_snapshot

CATALOG = Path(__file__).resolve().parents[1] / "lib" / "protocol-datasets.json"


def load(entry):
    content, headers = publisher_file(entry["dataUrl"])
    rd = csv.reader(io.StringIO(content.decode("utf-8-sig"), newline=""))
    columns = next(rd)
    if columns[0] != entry["keyColumn"]:
        raise ValueError(f"{entry['file']}: source columns changed")
    rows = [row for row in rd if row]
    updated = parsedate_to_datetime(headers["Last-Modified"])
    return table_snapshot(
        entry,
        columns,
        rows,
        updated,
        {
            "publisher": "IANA",
            "sourceOrganization": "Internet Assigned Numbers Authority",
            "sourceUrl": entry["sourceUrl"],
            "dataUrl": entry["dataUrl"],
            "license": "CC0 1.0 · IANA protocol registries",
            "licenseUrl": "https://www.iana.org/help/licensing-terms",
            "coverage": "Full IANA registry",
            "definition": entry["description"],
        },
    )


if __name__ == "__main__":
    try:
        with ThreadPoolExecutor(max_workers=3) as workers:
            records = list(
                workers.map(load, json.loads(CATALOG.read_text(encoding="utf-8")))
            )
        json.dump(
            records, sys.stdout, sort_keys=True, separators=(",", ":"), allow_nan=False
        )
    except Exception as error:
        sys.exit(f"IANA import: {error}")
