export const paths = {
  study: {
    name: "Moxie Study",
    category: "Assignment",
    title: "Prepare for an assessment",
    task: "Turn class readings into a study set.",
    body: "Bring your lecture notes or a textbook excerpt. Ask Moxie to explain a difficult passage, then practice with flashcards and a quiz drawn from that material.",
    action: "Start a study project",
  },
  learn: {
    name: "Moxie Learn",
    category: "Personal learning",
    title: "Explore a subject",
    task: "Follow a question at your own pace.",
    body: "Build a reading list around one idea. Keep questions beside the sources that answer them and return to the same notebook next session.",
    action: "Start a learning project",
  },
  research: {
    name: "Moxie R&D",
    category: "Research project",
    title: "Investigate a research question",
    task: "Build a thesis from traceable evidence.",
    body: "Choose an education indicator, inspect a country’s reported values and save an observation. Use it to discuss a method, an alternative explanation or the next measurement.",
    action: "Start a research project",
  },
} as const;
export type ProjectPath = keyof typeof paths;
export function pathFor(value: string | null): ProjectPath | null {
  return value === "study" || value === "learn" || value === "research"
    ? value
    : null;
}
export function projectIdentity(category: string) {
  if (/assignment|study/i.test(category)) return paths.study.name;
  if (/personal|general|learning/i.test(category)) return paths.learn.name;
  return paths.research.name;
}
