"""Build the metadata consumed by the public explorer and CSV exporter."""

import math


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
