import type { Collection } from "./collections";

const stop = new Set(
  "a about across after all also among an and any are as at available be before between by can change changed changes compare comparison could countries country data dataset datasets do does each evidence explore file for from give global has have help how i in increased indicator indicators information inspect investigation is it learn like many me much my need of on or our over per people percentage population project proportion question rate rates record research share some study than that the their them there these this time to topic total track trend trends understand use used using values want we what when where which who with work world would year years".split(
    " ",
  ),
);
const aliases: Record<string, string> = {
  schooling: "school",
  schools: "school",
  teachers: "teacher",
  teaching: "teacher",
  literacy: "literacy",
  literate: "literacy",
  enrollment: "enrolment",
  enrolled: "enrolment",
  enrolleds: "enrolment",
  graduation: "completion",
  graduates: "completion",
  joblessness: "unemployment",
  jobless: "unemployment",
  unemployed: "unemployment",
  labour: "labor",
  teenagers: "youth",
  adolescent: "youth",
  youths: "youth",
  teenage: "youth",
  warming: "temperature",
  temperatures: "temperature",
  co2: "carbon",
  ch4: "methane",
  n2o: "nitrous",
  sf6: "hexafluoride",
  internet: "internet",
  broadband: "broadband",
  inflationary: "inflation",
  inequality: "inequality",
  vaccinations: "immunization",
  vaccination: "immunization",
  vaccinated: "immunization",
  mfa: "multifactor",
  cybersec: "cybersecurity",
};
function terms(input: string) {
  return new Set(
    (
      input
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/\bmulti[- ]factor\b/g, "multifactor")
        .match(/[\p{L}\p{N}]+/gu) ?? []
    )
      .map((word) => aliases[word] ?? word)
      .filter(
        (word) => word.length > 1 && !/^\d+$/.test(word) && !stop.has(word),
      ),
  );
}

/** Weight distinctive title and indicator matches above incidental words in descriptions. */
export function datasetMatches(
  catalog: Collection[],
  question: string,
  previous: string,
  project: string,
) {
  if (
    !question.trim() ||
    /^(thanks?|thank you|ok(?:ay)?|hello|hi|great)[.!\s]*$/i.test(
      question.trim(),
    )
  )
    return [];
  const followUp =
    /\b(datasets?|data(?: sets?)?|sources?|evidence|figures?|indicators?|tell me more|continue|compare (them|those)|what about|which (one|series)|show me)\b/i.test(
      question,
    );
  const current = terms(question),
    context = terms(previous + " " + project);
  const records = catalog.map((item) => ({
    item,
    title: terms(item.title),
    subject: terms(item.category),
    body: terms(item.description + " " + item.question),
  }));
  const frequency = new Map<string, number>();
  for (const r of records) {
    for (const word of new Set([...r.title, ...r.subject, ...r.body]))
      frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  function score(r: (typeof records)[number], words: Set<string>) {
    let sum = 0;
    for (const word of words) {
      const weight = r.title.has(word)
        ? 4
        : r.subject.has(word)
          ? 2.5
          : r.body.has(word)
            ? 1
            : 0;
      sum += weight * Math.log(1 + records.length / (frequency.get(word) ?? 1));
    }
    return sum;
  }
  const normalized = question.normalize("NFKC").toLowerCase();
  const codes = new Set<string>(
    normalized.match(/[a-z0-9]+(?:[._/-][a-z0-9]+)*/g) ?? [],
  );
  const ranked = records
    .map((r) => {
      const exact = codes.has(r.item.indicator.toLowerCase());
      const direct = score(r, current),
        related = score(r, context);
      const eligible = exact || direct >= 6 || (followUp && related >= 8);
      return {
        item: r.item,
        score: eligible
          ? (exact ? 60 : 0) +
            direct +
            (followUp ? related * 0.64 : Math.min(related, 12) * 0.14)
          : 0,
      };
    })
    .filter((r) => r.score > 0)
    .sort(
      (a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title),
    );
  return ranked
    .filter((r) => r.score >= ranked[0].score * 0.55)
    .slice(0, 3)
    .map((r) => r.item);
}
