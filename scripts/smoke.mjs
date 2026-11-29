import assert from "node:assert/strict";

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
const listing = await api("/api/datasets");
assert.equal((await listing.json()).datasets.length, 4);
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
  assert.equal(
    (await api(path + "/notes", { cookie: otherGuest })).status,
    404,
  );
  console.log(
    "Passed dataset, source precision, missing-data, ownership and notebook persistence checks.",
  );
} finally {
  if (path)
    assert.equal((await api(path, { method: "DELETE", cookie })).status, 200);
}
