import assert from "node:assert/strict";
import Papa from "papaparse";
import { randomUUID } from "node:crypto";
import indicators from "../lib/public-indicators.json" with { type: "json" };
import atmosphere from "../lib/atmosphere-datasets.json" with { type: "json" };
import eurostat from "../lib/eurostat-datasets.json" with { type: "json" };
import security from "../lib/security-indicators.json" with { type: "json" };
import benchmarks from "../lib/benchmark-datasets.json" with { type: "json" };
import protocols from "../lib/protocol-datasets.json" with { type: "json" };

const base = new URL(process.env.MOXIE_TEST_ORIGIN || "http://localhost:3000");
async function api(path, { method = "GET", cookie, body, headers } = {}) {
  return fetch(new URL(path, base), {
    method,
    headers: {
      ...headers,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function guest() {
  const r = await api("/api/access", {
    method: "POST",
    body: { action: "guest" },
  });
  assert.equal(r.status, 200);
  const token = r.headers
    .getSetCookie()
    .find((value) => value.startsWith("moxie_learn_guest="));
  assert.ok(token, "Guest cookie issued");
  return token.split(";")[0];
}
const cookie = await guest();
const otherGuest = await guest();
async function originCheck(origin) {
  return fetch(new URL("/api/access", base), {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "guest" }),
  });
}
assert.equal((await originCheck(base.origin)).status, 200);
assert.equal((await originCheck("https://outside.example")).status, 403);
const listing = await api("/api/datasets");
const { datasets } = await listing.json();
assert.ok(datasets.every((d) => d.kind === "public"));
const catalog = datasets.filter((d) => d.kind === "public");
const expectedDatasets = [
  ...indicators,
  ...atmosphere,
  ...eurostat,
  ...security,
  ...benchmarks,
  ...protocols,
];
assert.deepEqual(
  catalog.map((d) => d.file).sort(),
  expectedDatasets.map((d) => d.file).sort(),
  "Refresh the public collection with pnpm datasets:import",
);
assert.deepEqual(
  new Set(catalog.map((d) => d.category)),
  new Set(expectedDatasets.map((d) => d.category)),
);
assert.ok(
  catalog.every(
    (d) => d.rows > 0 && d.sourceUrl.startsWith("https://") && d.retrievedAt,
  ),
);
const directory = await api("/datasets");
assert.equal(directory.status, 200);
const directoryHtml = await directory.text();
assert.match(directoryHtml, /Search datasets/);
const rowCount = (html) =>
  (html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1].match(/<tr>/g) ?? []).length;
assert.equal(rowCount(directoryHtml), 15);
const lastPage = await api("/datasets?page=" + Math.ceil(catalog.length / 15));
assert.equal(rowCount(await lastPage.text()), ((catalog.length - 1) % 15) + 1);
const tablePath = "/api/datasets?file=uci-iris.csv";
const iris = await (await api(tablePath)).json();
assert.equal(iris.format, "table");
assert.equal(iris.firstYear, null);
const irisCSV = Papa.parse(
  await (await api(tablePath + "&format=csv")).text(),
).data;
assert.deepEqual(iris.columns, irisCSV[0]);
assert.equal(iris.total, irisCSV.length - 1);
assert.deepEqual(iris.rows, irisCSV.slice(1, 9));
assert.deepEqual(
  (await (await api(tablePath + "&offset=8")).json()).rows,
  irisCSV.slice(9, 17),
);
assert.equal((await api(tablePath + "&offset=-1")).status, 400);
const euroView = await (
  await api("/api/datasets?file=eurostat-gender-pay-gap.csv&entity=Germany")
).json();
assert.equal(euroView.entity, "Germany");
assert.equal(euroView.entities.length, 27);
assert.ok(
  euroView.hasObservationStatus && euroView.rows.some((row) => row.status),
);
const hemisphere = await (
  await api(
    "/api/datasets?file=nasa-surface-temperature.csv&entity=Southern+Hemisphere",
  )
).json();
assert.equal(hemisphere.entity, "Southern Hemisphere");
assert.match(hemisphere.dataUrl, /\/SH\.Ts\+dSST\.csv$/);
assert.ok(hemisphere.rows.some((row) => row.values[0] < 0));
const methane = await (await api("/api/datasets?file=noaa-methane.csv")).json();
assert.deepEqual(methane.entities, ["World"]);
assert.equal(methane.unit, "ppb");
assert.match(methane.sourceUrl, /noaa\.gov/);
const inflation = await (
  await api("/api/datasets?file=wb-consumer-price-inflation.csv&entity=Japan")
).json();
assert.ok(
  inflation.rows.some(
    (r) => r.values[0] < 0 && Number(r.rawValues[0]) === r.values[0],
  ),
);
const sample = catalog.find((d) => d.file === "wb-life-expectancy.csv");
const health = await (
  await api("/api/datasets?file=" + sample.file + "&entity=Nigeria")
).json();
const point = health.rows.at(-1);
assert.ok(
  point.values[0] > 0 && Number(point.rawValues[0]) === point.values[0],
);
const exportFile = await api("/api/datasets?format=csv&file=" + sample.file);
assert.match(
  exportFile.headers.get("Content-Disposition"),
  /wb-life-expectancy.csv/,
);
assert.ok((await exportFile.text()).includes(point.rawValues[0]));
const data = await (
  await api(
    "/api/datasets?file=wb-lower-secondary-completion.csv&entity=Nigeria",
  )
).json();
const current = data.rows.at(-1),
  earlier = data.rows.at(-2);
assert.ok(current && earlier);
assert.equal(
  (await api("/api/datasets?file=unpublished.csv&format=csv")).status,
  404,
);
assert.equal((await api("/api/workspaces")).status, 401);
let path;
const observation = {
  file: data.file,
  entity: "Nigeria",
  year: current.year,
  indicator: data.metrics[0],
};
try {
  const invalid = await api("/api/workspaces", {
    method: "POST",
    cookie,
    body: {
      title: "Unavailable observation",
      activeDataset: data.file,
      observation: {
        ...observation,
        year: data.firstYear - 1,
      },
    },
  });
  assert.equal(invalid.status, 400);
  assert.equal(
    (await (await api("/api/workspaces", { cookie })).json()).workspaces.length,
    0,
  );
  const created = await api("/api/workspaces", {
    method: "POST",
    cookie,
    body: {
      title: "Disposable Moxie smoke test",
      activeDataset: data.file,
      observation,
    },
  });
  assert.equal(created.status, 201);
  path = "/api/workspaces/" + (await created.json()).workspace.id;
  assert.equal((await api(path, { cookie: otherGuest })).status, 404);
  const [evidence] = (await (await api(path + "/notes", { cookie })).json())
    .notes;
  assert.ok(
    evidence.content.includes(current.rawValues[0] + "% in " + current.year),
  );
  const download = evidence.content.match(
    /\]\((\/api\/datasets\?[^)]+)\)/,
  )?.[1];
  assert.ok(download, "Saved note contains a download link");
  const csv = await api(download);
  assert.equal(csv.status, 200);
  assert.ok(
    (await csv.text()).includes(
      ["Nigeria", "NGA", current.year, current.rawValues[0]].join(","),
    ),
  );
  const prior = await api(path + "/notes", {
    method: "POST",
    cookie,
    body: { observation: { ...observation, year: earlier.year } },
  });
  assert.equal(prior.status, 201);
  assert.ok(
    (await prior.json()).note.content.includes(
      earlier.rawValues[0] + "% in " + earlier.year,
    ),
  );
  const saved = await api(path + "/notes", {
    method: "POST",
    cookie,
    body: {
      title: "Observed years",
      content:
        "Nigeria, " +
        earlier.year +
        " completion rate: " +
        earlier.rawValues[0] +
        "%.",
    },
  });
  assert.equal(saved.status, 201);
  const note = (await saved.json()).note;
  const edited = await api(path + "/notes/" + note.id, {
    method: "PATCH",
    cookie,
    body: { title: "Checked observation" },
  });
  assert.equal(edited.status, 200);
  const notes = await api(path + "/notes", { cookie });
  assert.equal((await notes.json()).notes[0].title, "Checked observation");
  const publicNote = await api(path + "/notes", {
    method: "POST",
    cookie,
    body: {
      observation: {
        file: sample.file,
        entity: health.entity,
        indicator: health.metrics[0],
        year: point.year,
      },
    },
  });
  assert.equal(publicNote.status, 201);
  const publicNoteText = (await publicNote.json()).note.content;
  assert.ok(publicNoteText.includes(sample.sourceUrl));
  assert.ok(
    publicNoteText.includes(
      "/api/datasets?file=" + sample.file + "&format=csv",
    ),
  );
  const datasetsPath = path + "/datasets";
  assert.equal((await api(datasetsPath, { cookie: otherGuest })).status, 404);
  const addDataset = (input, who = cookie) =>
    api(datasetsPath, { method: "POST", cookie: who, body: input });
  assert.equal((await addDataset({ file: iris.file })).status, 200);
  assert.equal(
    (await (await api(path, { cookie })).json()).workspace.activeDataset,
    iris.file,
  );
  assert.equal((await addDataset({ file: "unpublished.csv" })).status, 404);
  assert.equal(
    (await addDataset({ url: "https://example.org/files/iris.csv" })).status,
    400,
  );
  const repeated = await Promise.all([
    addDataset({ file: methane.file }),
    addDataset({ file: methane.file }),
  ]);
  for (const response of repeated) assert.equal(response.status, 200);
  const shelf = await (await api(datasetsPath, { cookie })).json();
  assert.equal(shelf.saved.filter((s) => s.file === methane.file).length, 1);
  assert.equal(
    (await (await api(path, { cookie })).json()).workspace.activeDataset,
    methane.file,
  );
  const form = new FormData();
  form.set(
    "file",
    new Blob(["district,books\nNorth,17\nSouth,9\n"], { type: "text/csv" }),
    "project-reading.csv",
  );
  const upload = await fetch(new URL(path + "/upload", base), {
    method: "POST",
    headers: { Cookie: cookie },
    body: form,
  });
  assert.equal(upload.status, 201);
  const table = (await upload.json()).source;
  assert.deepEqual(table.metadata.table.rows, [
    ["North", "17"],
    ["South", "9"],
  ]);
  assert.equal(
    (await addDataset({ sourceId: table.id }, otherGuest)).status,
    404,
  );
  assert.equal(
    (await api(datasetsPath + "?sourceId=" + table.id, { cookie: otherGuest }))
      .status,
    404,
  );
  assert.equal(
    (await (await addDataset({ sourceId: table.id })).json()).workspace
      .activeDataset,
    "source:" + table.id,
  );
  assert.equal(
    (
      await (
        await api(datasetsPath + "?sourceId=" + table.id, { cookie })
      ).json()
    ).source.metadata.table.totalRows,
    2,
  );
  assert.equal((await api("/api/datasets?file=" + table.id)).status, 404);
  if (process.env.MOXIE_TEST_CHAT === "1") {
    for (const link of [
      "https://www.kaggle.com/datasets/uciml/iris",
      "https://huggingface.co/datasets/stanfordnlp/imdb",
    ]) {
      const res = await addDataset({ url: link });
      assert.equal(res.status, 200);
      const linked = await res.json();
      const info = (
        await (
          await api(datasetsPath + "?sourceId=" + linked.sourceId, { cookie })
        ).json()
      ).source;
      assert.equal(info.url, link);
      assert.equal(
        info.metadata.access,
        "metadata",
        "Expected a live publisher response for " + link,
      );
      assert.equal(
        (await (await addDataset({ url: link })).json()).sourceId,
        linked.sourceId,
      );
    }
  }
  await addDataset({ sourceId: table.id });
  assert.equal(
    (
      await api(path + "/sources?sourceId=" + table.id, {
        method: "DELETE",
        cookie,
      })
    ).status,
    200,
  );
  assert.equal(
    (await (await api(path, { cookie })).json()).workspace.activeDataset,
    null,
  );
  assert.equal((await addDataset({ sourceId: table.id })).status, 404);
  assert.equal((await addDataset({ file: data.file })).status, 200);
  const unknown = randomUUID();
  for (const ids of [
    Array.from({ length: 11 }, () => randomUUID()),
    [unknown, unknown],
    [unknown],
  ]) {
    const rejected = await api(path + "/messages", {
      method: "POST",
      cookie,
      body: { content: "Summarize the files.", attachmentIds: ids },
    });
    assert.equal(rejected.status, 400);
  }
  assert.deepEqual(
    (await (await api(path + "/messages", { cookie })).json()).messages,
    [],
  );
  assert.equal(
    (await api(path + "/notes", { cookie: otherGuest })).status,
    404,
  );
  console.log(
    "Passed the " +
      datasets.length +
      "-dataset catalog, anonymous browsing, public CSV, source precision, project table uploads, dataset deduplication, file limits, ownership and notebook persistence checks.",
  );
  if (process.env.MOXIE_TEST_CHAT === "1") {
    const form = new FormData();
    form.set(
      "file",
      new Blob(["The library pilot distributed 37 reusable atlases."], {
        type: "text/plain",
      }),
      "pilot.txt",
    );
    const upload = await fetch(new URL(path + "/upload", base), {
      method: "POST",
      headers: { Cookie: cookie },
      body: form,
    });
    assert.equal(upload.status, 201);
    const { source } = await upload.json();
    const body = {
      requestId: randomUUID(),
      attachmentIds: [source.id],
      content:
        "How many atlases did our pilot distribute? Cite the attached file. Check https://sdgs.un.org/goals/goal12 for context.",
    };
    const send = () =>
      api(path + "/messages", { method: "POST", cookie, body });
    const response = await send();
    assert.equal(response.status, 200);
    const events = (await response.text())
      .split("\n\n")
      .filter((s) => s.startsWith("data:"))
      .map((s) => JSON.parse(s.slice(5)));
    const reply = events.find((e) => e.type === "done")?.message;
    assert.ok(reply, "Live hosted inference completed");
    assert.match(reply.content, /37|thirty-seven/i);
    assert.ok(reply.citations.some((c) => c.sourceId === source.id));
    for (const stage of ["search", "read", "parse", "generate", "save"])
      assert.ok(
        reply.activity.some((s) => s.stage === stage && s.finishedAt),
        stage,
      );
    assert.ok(
      events.some((e) => e.type === "activity" && e.step.status === "running"),
    );
    const replay = await send();
    assert.equal(replay.status, 200);
    await replay.text();
    const history = (await (await api(path + "/messages", { cookie })).json())
      .messages;
    assert.equal(history.length, 2);
    assert.equal(history[0].attachments[0].sourceId, source.id);
    assert.deepEqual(history[1].activity, reply.activity);
    console.log(
      "Passed live web research, attached evidence, activity replay and duplicate-send checks.",
    );
    if (process.env.MOXIE_TEST_DEEP === "1") {
      const deep = {
        ...body,
        requestId: randomUUID(),
        deep: true,
        content:
          "How many atlases did the library pilot distribute? Cite the attachment. Compare the evidence we would need to measure a change in school attendance.",
      };
      const accepted = await api(path + "/messages", {
        method: "POST",
        cookie,
        body: deep,
        headers: { Prefer: "respond-async" },
      });
      assert.equal(accepted.status, 202);
      const statusUrl = accepted.headers.get("Location");
      assert.equal(
        new URL(statusUrl, base).searchParams.get("requestId"),
        deep.requestId,
      );
      assert.equal((await api(statusUrl, { cookie: otherGuest })).status, 404);
      const mismatch = await api(path + "/messages", {
        method: "POST",
        cookie,
        body: { ...deep, deep: false },
      });
      assert.equal(mismatch.status, 409);
      assert.equal((await mismatch.json()).code, "request_mismatch");
      const until = Date.now() + 265000;
      let reply;
      do {
        const state = await api(statusUrl, { cookie });
        assert.equal(state.status, 200);
        const { messages } = await state.json();
        assert.equal(messages.length, 2);
        reply = messages.find((row) => row.replyTo === deep.requestId);
        if (reply?.runStatus !== "running") break;
        await new Promise((resolve) => setTimeout(resolve, 1100));
      } while (Date.now() < until);
      assert.equal(reply?.runStatus, "complete");
      assert.match(reply.content, /37|thirty-seven/i);
      assert.ok(reply.citations.some((c) => c.sourceId === source.id));
      for (const step of [
        "plan",
        "judge",
        "draft",
        "review",
        "generate",
        "save",
        "file-" + source.id,
      ])
        assert.ok(
          reply.activity.some((s) => s.id === step && s.finishedAt),
          step,
        );
      assert.ok(
        reply.toolTraces.some(
          (t) => t.tool === "model" && t.query === "final answer" && t.ms >= 0,
        ),
      );
      assert.ok(reply.activity.every((s) => s.status !== "running"));
      const replay = await api(path + "/messages", {
        method: "POST",
        cookie,
        body: deep,
      });
      assert.equal(replay.status, 200);
      const events = (await replay.text())
        .split("\n\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)));
      assert.deepEqual(
        events.map((e) => e.type),
        ["user_message", "done"],
      );
      assert.deepEqual(events[1].message.activity, reply.activity);
      console.log(
        "Passed background Deep research, mode conflicts, owner-only progress, draft review, attachment citations and exact replay.",
      );
    }
  }
} finally {
  if (path)
    assert.equal((await api(path, { method: "DELETE", cookie })).status, 200);
}
