import assert from "node:assert/strict";
import { test } from "node:test";
import { datasetMatches } from "../lib/dataset-matches.ts";
import { datasetLink } from "../lib/dataset-links.ts";
import { directoryPage, measurementType } from "../lib/dataset-directory.ts";
import indicators from "../lib/public-indicators.json" with { type: "json" };
import atmosphere from "../lib/atmosphere-datasets.json" with { type: "json" };
import eurostat from "../lib/eurostat-datasets.json" with { type: "json" };
const catalog = [...indicators, ...atmosphere, ...eurostat];
const directory = catalog.map((d, i) => ({
  ...d,
  type: measurementType(d.unit),
  publisher: d.publisher || (d.filters ? "Eurostat" : "World Bank Group"),
  organization: "",
  rows: i + 10,
  firstYear: 1980 + (i % 20),
  lastYear: 2020 + (i % 6),
}));
const page = (query) => directoryPage(directory, new URLSearchParams(query));
const matches = (question, previous = "", project = "") =>
  datasetMatches(catalog, question, previous, project).map((i) => i.file);

test("all registered datasets have a measurement type and appear once across 15-row pages", () => {
  assert.ok(directory.every((d) => d.type !== "Other measure"));
  const first = page(""),
    last = page("page=9999999999999999999");
  assert.equal(first.rows.length, 15);
  assert.equal(last.page, Math.ceil(directory.length / 15));
  assert.equal(last.rows.length, ((directory.length - 1) % 15) + 1);
  const all = Array.from(
    { length: last.pages },
    (_, i) => page("page=" + (i + 1)).rows,
  ).flat();
  assert.deepEqual(
    new Set(all.map((d) => d.file)),
    new Set(directory.map((d) => d.file)),
  );
  assert.equal(all.length, directory.length);
  assert.equal(page("page=-1").page, 1);
  assert.equal(page("page=junk").page, 1);
  assert.deepEqual(page("q=no-such-measure&page=2").rows, []);
});

test("search and combined facets apply to the entire catalog before sorting and paging", () => {
  const found = page(
    "q=sdg_05&subject=Employment&type=Percentage&publisher=Eurostat&page=3",
  );
  assert.equal(found.page, 1);
  assert.deepEqual(
    found.rows.map((d) => d.file),
    ["eurostat-gender-pay-gap.csv"],
  );
  assert.deepEqual(page("q=sdg_05&type=Index").rows, []);
  const desc = page("sort=name-desc");
  assert.equal(desc.rows[0].file, page("page=999").rows.at(-1).file);
  assert.equal(
    page("sort=most-rows").rows[0].rows,
    Math.max(...directory.map((d) => d.rows)),
  );
  assert.equal(
    page("sort=fewest-rows").rows[0].rows,
    Math.min(...directory.map((d) => d.rows)),
  );
  assert.equal(
    page("sort=newest").rows[0].lastYear,
    Math.max(...directory.map((d) => d.lastYear)),
  );
  assert.equal(
    page("sort=oldest").rows[0].firstYear,
    Math.min(...directory.map((d) => d.firstYear)),
  );
  assert.deepEqual(
    page("sort=type")
      .rows.slice(0, 2)
      .map((d) => d.type),
    ["Count", "Count"],
  );
});

test("new indicators can be found by measurement type and by research question", () => {
  assert.equal(
    page("type=Physical+measurement&q=IS.SHP.GOOD.TU").rows[0]?.file,
    "wb-container-port-traffic.csv",
  );
  assert.equal(
    page("type=Monetary+value&q=SL.GDP.PCAP.EM.KD").rows[0]?.file,
    "wb-output-per-worker.csv",
  );
  assert.equal(
    matches("How many firms provide formal training to employees?")[0],
    "wb-formal-workplace-training.csv",
  );
  assert.equal(
    matches("What share of rural homes have high-capacity broadband?")[0],
    "eurostat-rural-broadband-coverage.csv",
  );
});

test("suggestions use the question, follow-up context and precise indicator codes", () => {
  assert.equal(
    matches("How has atmospheric CO2 changed?")[0],
    "noaa-carbon-dioxide.csv",
  );
  assert.equal(matches("Show me SI.POV.GINI")[0], "wb-gini-index.csv");
  assert.equal(
    matches("Can we use SDG_05_20?")[0],
    "eurostat-gender-pay-gap.csv",
  );
  assert.ok(
    matches(
      "Which datasets could help?",
      "",
      "Youth literacy in Nigeria",
    ).includes("wb-youth-literacy.csv"),
  );
  assert.ok(
    matches(
      "What data would help?",
      "I am studying youth unemployment.",
    ).includes("wb-youth-unemployment.csv"),
  );
  assert.deepEqual(
    matches("Write me a sonnet about capybaras.", "", "Youth literacy"),
    [],
  );
  assert.deepEqual(
    matches("Thanks!", "", "Atmospheric methane concentrations"),
    [],
  );
  assert.deepEqual(
    datasetMatches([], "Atmospheric carbon dioxide", "", ""),
    [],
  );
});

test("publisher links use a canonical public dataset origin and strip query credentials", () => {
  assert.equal(
    datasetLink("https://www.kaggle.com/datasets/uciml/iris?select=Iris.csv")
      ?.ref,
    "uciml/iris",
  );
  assert.equal(
    datasetLink(
      "https://huggingface.co/datasets/stanfordnlp/imdb/viewer/plain_text/train?token=private",
    )?.url,
    "https://huggingface.co/datasets/stanfordnlp/imdb",
  );
  for (const url of [
    "https://huggingface.co.example.net/datasets/a/b",
    "https://user:pw@kaggle.com/datasets/a/b",
    "http://kaggle.com/datasets/a/b",
    "https://huggingface.co/user/model",
    "https://kaggle.com/datasets",
  ])
    assert.equal(datasetLink(url), null);
});
