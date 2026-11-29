"""Snapshot complete UCI tables and selected, revision-checked Hugging Face splits."""

import csv
import io
import json
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from dataset_snapshot import publisher_file, table_snapshot

CATALOG = Path(__file__).resolve().parents[1] / "lib" / "benchmark-datasets.json"
UCI = "https://archive.ics.uci.edu"
HF = "https://huggingface.co"
CC_BY = "https://creativecommons.org/licenses/by/4.0/"
LICENSES = {
    "mit": ("MIT", "https://opensource.org/license/mit"),
    "cc-by-4.0": ("CC BY 4.0", CC_BY),
    "cc-by-sa-4.0": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"),
    "cc-by-sa-3.0": ("CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0/"),
}


def uci(entry):
    dataset_id = entry["uciId"]
    metadata, _ = publisher_file(f"{UCI}/api/dataset?id={dataset_id}")
    info = json.loads(metadata)["data"]
    source = info["repository_url"]
    if info["uci_id"] != dataset_id or not source.startswith(
        f"{UCI}/dataset/{dataset_id}/"
    ):
        raise ValueError("Unexpected UCI dataset")
    page, _ = publisher_file(source)
    if ('href="' + CC_BY).encode() not in page:
        raise ValueError(
            "The source page no longer identifies the expected CC BY 4.0 license"
        )
    base = f"{UCI}/static/public/{dataset_id}/"
    if "archiveFile" in entry:
        url = base + entry["archiveFile"]
        raw, _ = publisher_file(url)
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            raw = archive.read(entry["member"])
    else:
        url = info["data_url"]
        if url != base + "data.csv":
            raise ValueError("Unexpected UCI data file")
        raw, _ = publisher_file(url)
    reader = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""))
    columns = next(reader)
    rows = [row for row in reader if row]
    creators = ", ".join(info.get("creators") or [])
    updated = datetime.strptime(info["last_updated"], "%a %b %d %Y").replace(
        tzinfo=timezone.utc
    )
    return (
        columns,
        rows,
        updated,
        {
            "publisher": "UCI Machine Learning Repository",
            "sourceOrganization": creators or "UCI Machine Learning Repository",
            "sourceUrl": source,
            "dataUrl": url,
            "definition": info["abstract"].strip(),
            "license": "CC BY 4.0",
            "licenseUrl": CC_BY,
            "coverage": "Full UCI table",
            "targetColumns": info.get("target_col") or [],
        },
    )


def csv_cell(value):
    if isinstance(value, str):
        return value
    if value is None:
        return ""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def hugging_face(entry):
    repo, config, split = entry["repository"], entry["config"], entry["split"]
    raw, _ = publisher_file(f"{HF}/api/datasets/{repo}")
    info = json.loads(raw)
    if info["id"] != repo or info["private"] or info["gated"] or info.get("disabled"):
        raise ValueError("Dataset is not publicly accessible")
    revision = info["sha"]
    license_id = info["cardData"]["license"]
    if isinstance(license_id, list):
        [license_id] = license_id
    license_name, license_url = LICENSES[license_id]
    if entry["dataFile"] not in {f["rfilename"] for f in info["siblings"]}:
        raise ValueError(
            "The complete split file is missing from the original repository"
        )
    source = f"{HF}/datasets/{repo}"
    data_url = f"{source}/resolve/{revision}/" + quote(entry["dataFile"])
    content, _ = publisher_file(data_url)
    labels = {}
    if entry["dataFile"].endswith(".jsonl"):
        examples = [json.loads(line) for line in content.splitlines() if line.strip()]
        columns = list(examples[0])
    else:
        try:
            import pyarrow.parquet as parquet
        except ImportError as exc:
            raise ValueError(
                "Install scripts/dataset-requirements.txt in the dataset Python environment"
            ) from exc
        table = parquet.read_table(io.BytesIO(content), use_threads=False)
        columns, examples = table.column_names, table.to_pylist()
        schema = json.loads((table.schema.metadata or {}).get(b"huggingface", b"{}"))
        features = schema.get("info", {}).get("features", {})
        labels = {
            k: v["names"]
            for k, v in features.items()
            if isinstance(v, dict) and "names" in v
        }
    rows = [[csv_cell(example[key]) for key in columns] for example in examples]
    configs = info["cardData"].get("dataset_info", [])
    for descriptor in configs if isinstance(configs, list) else [configs]:
        if descriptor.get("config_name", "default") == config:
            for part in descriptor.get("splits", []):
                if part["name"] == split and len(rows) != part["num_examples"]:
                    raise ValueError(
                        "The file does not contain the complete published split"
                    )
    return (
        columns,
        rows,
        datetime.fromisoformat(info["lastModified"]),
        {
            "publisher": "Hugging Face",
            "sourceOrganization": repo,
            "sourceUrl": f"{source}/blob/{revision}/README.md",
            "dataUrl": data_url,
            "definition": entry["description"],
            "license": license_name,
            "licenseUrl": license_url,
            "coverage": ("" if config == "default" else config + " · ")
            + split
            + " split",
            "classLabels": labels,
            "revision": revision,
        },
    )


def load(entry):
    try:
        columns, rows, updated, details = (
            uci(entry) if "uciId" in entry else hugging_face(entry)
        )
        return table_snapshot(entry, columns, rows, updated, details)
    except Exception as exc:
        raise ValueError(f"{entry['file']}: {exc}") from exc


if __name__ == "__main__":
    try:
        with ThreadPoolExecutor(max_workers=4) as pool:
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
        sys.exit(f"Benchmark import: {exc}")
