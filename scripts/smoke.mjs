import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import indicators from "../lib/public-indicators.json" with { type: "json" };

const base = new URL(process.env.MOXIE_TEST_ORIGIN || "http://localhost:3000");
async function api(path, { method = "GET", cookie, body } = {}) {
  return fetch(new URL(path, base), {
    method,
    headers: {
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
assert.equal(datasets.filter((d) => d.kind === "education").length, 4);
const catalog = datasets.filter((d) => d.kind === "public");
assert.deepEqual(
  catalog.map((d) => d.file).sort(),
  indicators.map((d) => d.file).sort(),
  "Refresh the public collection with pnpm datasets:import",
);
assert.deepEqual(
  new Set(catalog.map((d) => d.category)),
  new Set(indicators.map((d) => d.category)),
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
assert.match(directoryHtml, /Lower secondary school completion/);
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
const series = await api(
  "/api/datasets?file=learning_adjusted_years.csv&entity=Nigeria",
);
const data = await series.json();
assert.equal(data.rows.find((row) => row.year === 2017).values[0], 4.25);
const missing = await api(
  "/api/datasets?file=gender_edu_gap.csv&entity=Afghanistan",
);
const gender = await missing.json();
const blank = gender.rows.find((row) => row.values.includes(null));
assert.ok(blank, "Missing measurements remain null");
assert.equal((await api("/api/workspaces")).status, 401);
let path;
const observation = {
  file: data.file,
  entity: "Nigeria",
  year: 2018,
  indicator: data.metrics[0],
};
try {
  const invalid = await api("/api/workspaces", {
    method: "POST",
    cookie,
    body: {
      title: "Unavailable observation",
      activeDataset: gender.file,
      observation: {
        file: gender.file,
        entity: gender.entity,
        year: blank.year,
        indicator: gender.metrics[blank.values.indexOf(null)],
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
  assert.match(evidence.content, /5\.0383425 years in 2018/);
  const download = evidence.content.match(/\]\((\/datasets\/[^)]+)\)/)?.[1];
  assert.ok(download, "Saved note contains a download link");
  const csv = await api(download);
  assert.equal(csv.status, 200);
  assert.match(await csv.text(), /Nigeria,NGA,2018,5\.0383425/);
  const prior = await api(path + "/notes", {
    method: "POST",
    cookie,
    body: { observation: { ...observation, year: 2017 } },
  });
  assert.equal(prior.status, 201);
  assert.match((await prior.json()).note.content, /4\.25 years in 2017/);
  const saved = await api(path + "/notes", {
    method: "POST",
    cookie,
    body: {
      title: "Observed years",
      content: "Nigeria, 2017: 4.25 learning-adjusted years.",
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
      "-dataset catalog, anonymous browsing, public CSV, source precision, missing-data, file limits, ownership and notebook persistence checks.",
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
  }
} finally {
  if (path)
    assert.equal((await api(path, { method: "DELETE", cookie })).status, 200);
}
