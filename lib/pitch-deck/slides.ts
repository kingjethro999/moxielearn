export const artwork = {
  spiraea: "Anna Atkins's blue cyanotype of Spiraea aruncus",
  sargassum: "Anna Atkins's cyanotype of branching Sargassum bacciferum",
  explorer:
    "Moxie's education data explorer with a country selector, chart and source rows",
  mark: "Moxie Learn",
} as const;

export type Art = keyof typeof artwork;
type Entry = { heading: string; text: string };
type Panel =
  | { kind: "plate"; art: "spiraea" | "sargassum"; species: string }
  | { kind: "entries"; entries: Entry[] }
  | {
      kind: "chart";
      heading: string;
      unit: string;
      points: { year: number; value: number }[];
    }
  | { kind: "product"; art: "explorer"; caption: string }
  | {
      kind: "figures";
      figures: { value: string; label: string }[];
      date: string;
    };

export interface PitchSlide {
  id: string;
  section: string;
  title: string;
  body: string;
  note: string;
  source: { label: string; url: string };
  action?: { label: string; url: string };
  panel: Panel;
  dark?: boolean;
}

export const educationExplorer =
  "/datasets?file=wb-lower-secondary-completion.csv";
const repository = "https://github.com/kingjethro999/moxielearn";
const demo = {
  label: "Demo walkthrough",
  url: repository + "#demo-in-two-minutes",
};
const worldBank = {
  label: "World Bank indicator and definition",
  url: "https://databank.worldbank.org/metadataglossary/world-development-indicators/series/SE.SEC.CMPT.LO.ZS",
};

// Line breaks are the authored widescreen layout. The mobile reader uses running prose.
export const slides: PitchSlide[] = [
  {
    id: "classroom-set",
    section: "The classroom question",
    title: "Who gets the next\nclassroom set?",
    body: "An AI research notebook for students\nfollowing a question from public data\nto a decision at school.",
    panel: { kind: "plate", art: "spiraea", species: "Spiraea aruncus" },
    source: {
      label: "Anna Atkins · The Met Open Access",
      url: "https://www.metmuseum.org/art/collection/search/285421",
    },
    note: "A district has one shared set of books to lend. A student helping the planner needs evidence they can bring back to a particular classroom.",
  },
  {
    id: "decision",
    section: "The problem",
    title: "One set of books.\nTwo schools asking.",
    body: "Enrolment tells the planner how many pupils\nstarted school. Choosing where books will help\ntakes evidence about what happens in class.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "A national indicator",
          text: "Completion and literacy figures can help a\nstudent decide where to investigate.",
        },
        {
          heading: "A classroom decision",
          text: "Which pupils share a copy? Which lessons\nneed the books? Ask the schools directly.",
        },
      ],
    },
    source: worldBank,
    note: "A national average can hide differences between classrooms. An enrolment count alone cannot tell a planner whether a textbook lending scheme will improve learning.",
  },
  {
    id: "evidence",
    section: "A published observation",
    title: "Read the figure\nbefore using it.",
    body: "Nigeria reported 44.2% in 2010. The indicator\ncounts new entrants to the final grade against\nthe population at its official entrance age.\n\nThat gives the student a historical starting\npoint for a local question.",
    panel: {
      kind: "chart",
      heading: "Lower secondary school completion",
      unit: "Nigeria · Percent, rounded to one decimal",
      points: [
        { year: 2000, value: 24.5 },
        { year: 2001, value: 26.4 },
        { year: 2003, value: 36.2 },
        { year: 2010, value: 44.2 },
      ],
    },
    source: worldBank,
    note: "Open the World Bank source rows for Nigeria. These are the four reported years in Moxie's snapshot. A planner would need recent school records to make a decision today.",
  },
  {
    id: "notebook",
    section: "Inside the notebook",
    title: "Keep the source\nwith the question.",
    body: "Choose a year and select Start a project.\nThe figure and citation become a field note.\n\nAsk how youth literacy compares. Open a\ncitation, save the reply, then turn the notes\ninto a practice quiz in the Study room.",
    panel: {
      kind: "product",
      art: "explorer",
      caption: "The education data explorer in Moxie Learn",
    },
    source: demo,
    note: "In Conversation, expand Research activity to see the web search and pages read. Reopen the project later to find the same notes, sources and study materials.",
  },
  {
    id: "collection",
    section: "The public collection",
    title: "Start with data\nyou can inspect.",
    body: "Browse as a guest, check a row and download\nthe CSV. Students can also add their own\nclassroom survey to a project.\n\nThe library spans education, employment,\nmachine learning and other research fields.",
    panel: {
      kind: "figures",
      date: "Public catalog · 29 November 2026",
      figures: [
        { value: "231", label: "public datasets" },
        { value: "32", label: "subjects" },
        { value: "970,511", label: "published rows in the catalog" },
      ],
    },
    source: {
      label: "Public catalog and publisher credits",
      url: repository + "#public-and-project-datasets",
    },
    note: "The catalog counts are a dated snapshot. Some entries are country indicators, some are benchmark examples and some are standards registries. Each entry identifies its publisher.",
  },
  {
    id: "pilot",
    section: "How to measure impact",
    title: "Did the books\nreach their readers?",
    body: "For a proposed textbook reuse pilot, a\nstudent and a district planner could keep\nlocal observations beside the public data.\n\nThese measures would help the district\ndecide whether to expand the programme.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "Before lending",
          text: "Record access to books and take a baseline\nreading assessment.",
        },
        {
          heading: "During the term",
          text: "Count books lent again and check which\nclassrooms actually used them.",
        },
        {
          heading: "After the term",
          text: "Compare learning outcomes and examine\nother changes that could explain them.",
        },
      ],
    },
    source: {
      label: "Pilot rationale in the product brief",
      url: repository + "/blob/main/PRODUCT.md",
    },
    note: "This proposed pilot connects textbook reuse to Sustainable Development Goal 12, responsible consumption. A baseline, follow-up and suitable comparison classrooms would help the district evaluate the results.",
  },
  {
    id: "roadmap",
    section: "The research roadmap",
    title: "From a field note\nto a thesis.",
    body: "A student on a basic laptop should be able\nto revisit the data, the method and the\nresult behind a thesis figure.",
    dark: true,
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "Available today",
          text: "Hosted models answer in the notebook. Our\nMoxie 0.1 research weights are on Hugging Face.",
        },
        {
          heading: "In development",
          text: "Moxie 0.2 uses Qwen3 with 14 billion\nparameters. Evaluation and hosting come next.",
        },
        {
          heading: "Planned",
          text: "Launch a private CPU or GPU job in the browser\nand save the code, inputs and results together.",
        },
      ],
    },
    source: {
      label: "Moxie 0.1 on Hugging Face",
      url: "https://huggingface.co/KingJet999/Moxie0.1",
    },
    note: "The published model is a downloadable research preview. The live workspace uses hosted inference. Browser-launched compute and longer research jobs are future work.",
  },
  {
    id: "try-moxie",
    section: "Try the demo",
    title: "Open a notebook.\nFollow one figure.",
    action: {
      label: "Try Moxie at moxielearn.vercel.app",
      url: "https://moxielearn.vercel.app" + educationExplorer,
    },
    body: "Find Lower secondary school completion\nin the public catalog. Select Nigeria and\nstart a guest project with a source row.\n\nWhat would you ask the school next?",
    panel: { kind: "plate", art: "sargassum", species: "Sargassum bacciferum" },
    source: {
      label: "Anna Atkins · The Met Open Access",
      url: "https://www.metmuseum.org/art/collection/search/291504",
    },
    note: "Give the audience the data explorer to try themselves. Pick a country and year, then use Start a project to carry the exact observation into a notebook.",
  },
];
