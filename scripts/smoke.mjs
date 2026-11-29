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
assert.ok(
  (await missing.json()).rows.some((row) => row.values.includes(null)),
  "Missing measurements remain null",
);
assert.equal((await api("/api/workspaces")).status, 401);
let path;
try {
  const created = await api("/api/workspaces", {
    method: "POST",
    cookie,
    body: { title: "Disposable Moxie smoke test", activeDataset: data.file },
  });
  assert.equal(created.status, 201);
  path = "/api/workspaces/" + (await created.json()).workspace.id;
  assert.equal((await api(path, { cookie: otherGuest })).status, 404);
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
    "Passed dataset, ownership, project persistence and note checks.",
  );
} finally {
  if (path)
    assert.equal((await api(path, { method: "DELETE", cookie })).status, 200);
}
