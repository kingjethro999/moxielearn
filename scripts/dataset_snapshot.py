"""Build the metadata consumed by the public explorer and CSV exporter."""

import math
import time
from http.client import IncompleteRead
from urllib.error import HTTPError
from urllib.request import urlopen


def publisher_file(url):
    """Retry transient transport failures while reading a publisher's small files."""
    for attempt in range(3):
        try:
            with urlopen(url, timeout=45) as response:
                return response.read(), response.headers
        except HTTPError as exc:
            if exc.code not in (408, 429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (OSError, IncompleteRead):
            if attempt == 2:
                raise
        time.sleep(2**attempt)


def dataset_snapshot(file, profile, series, source_updated_at):
    points = [p for entity in series.values() for p in entity["points"]]
    if not points:
        raise ValueError(f"{file}: publisher supplied no observations")
    values = [float(value) for _, value in points]
    if not all(math.isfinite(value) for value in values):
        raise ValueError(f"{file}: non-finite observation")
    years = [year for year, _ in points]
    return {
        "file": file,
        "profile": {
            **profile,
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
        },
        "series": series,
        "sourceUpdatedAt": source_updated_at.isoformat(),
    }


def table_snapshot(entry, columns, rows, updated, details):
    if (
        not rows
        or not all(columns)
        or len(set(columns)) != len(columns)
        or any(len(row) != len(columns) for row in rows)
    ):
        raise ValueError("The source table has missing records or inconsistent columns")
    return {
        "file": entry["file"],
        "profile": {
            **{k: entry[k] for k in ("title", "category", "indicator", "task")},
            **details,
            "format": "table",
            "columns": columns,
            "observationCount": len(rows),
        },
        "series": {"rows": rows},
        "sourceUpdatedAt": updated.isoformat(),
    }
