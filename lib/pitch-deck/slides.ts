export const artwork = {
  demoCode:
    "QR code opening the primary-age out-of-school indicator in Moxie Learn",
  explorer:
    "Moxie Learn's education explorer showing Ghana's school completion chart, year selector and source rows",
  mark: "Moxie Learn",
  teamJethro: "King Jethro Jerry, team lead, in a photo",
  teamHaku: "Haku Clement, backend and data engineer, in a photo",
} as const;

export type Art = keyof typeof artwork;
type Link = { label: string; url: string };
type Panel =
  | { kind: "demo"; art: "demoCode"; caption: string }
  | { kind: "entries"; entries: { heading: string; text: string }[] }
  | {
      kind: "chart";
      heading: string;
      unit: string;
      points: { country: string; percent: number }[];
      axisEnd: number;
    }
  | { kind: "product"; art: "explorer"; caption: string }
  | {
      kind: "figures";
      figures: { value: string; label: string; source?: Link }[];
      date?: string;
    }
  | {
      kind: "team";
      members: { name: string; role: string; bio: string; art: Art }[];
    };

export interface PitchSlide {
  id: string;
  section: string;
  title: string;
  body: string;
  note: string;
  source: Link;
  action?: Link;
  panel: Panel;
  dark?: boolean;
}

export const deckTitle =
  "Moxie Learn | A sourced research notebook for education";
// The closing slide's QR code opens this indicator on the public site.
const educationExplorer = "/datasets?file=wb-primary-age-out-of-school.csv";
const site = "https://moxielearn.vercel.app";
const goal12 = {
  label: "United Nations · SDG 12",
  url: "https://sdgs.un.org/goals/goal12",
};
const educationCatalog = {
  label: "Browse the education datasets",
  url: site + "/datasets?subject=Education",
};

// Line breaks set the widescreen composition. The mobile reader reflows the same copy.
export const slides: PitchSlide[] = [
  {
    id: "moxie-learn",
    section: "What is Moxie Learn?",
    title:
      "Moxie Learn is a sourced\nresearch notebook that\nturns global education\ndata into decisions.",
    body: "Policymakers, NGOs, researchers and students\nask the AI assistant a question in plain language,\nno account needed. They can check its sources\nand use the answer in a policy brief or a lesson.",
    panel: {
      kind: "product",
      art: "explorer",
      caption: "Inside Moxie Learn · Ghana’s school completion data",
    },
    source: educationCatalog,
    note: "Moxie Learn is a sourced research notebook that turns global education data into decisions: an academic workspace where a question, its evidence and study material live in one project. Guests can start without an account; signing in keeps the same projects.",
  },
  {
    id: "decision",
    section: "The education problem",
    title: "Who is education\nspending reaching?",
    body: "The Education Track's data exposed four blind\nspots: children out of school, pupils who attend\nwithout learning, gender gaps inside averages,\nand adults who never reached a classroom.\n\nBudgets and registers sit in separate reports,\nso waste hides. A district needs to see which\nsupplies reach learners before it buys more.",
    panel: {
      kind: "figures",
      figures: [
        {
          value: "273 million",
          label: "children and youth worldwide were out of\nschool in 2024.",
          source: {
            label: "UNESCO · Out-of-school estimates",
            url: "https://www.unesco.org/en/education/view/outofschool",
          },
        },
        {
          value: "70%",
          label:
            "of ten-year-olds in low- and middle-income\ncountries could not read and understand a\nsimple text, according to a 2022 estimate.",
          source: {
            label: "World Bank · Learning poverty estimate",
            url: "https://www.worldbank.org/en/news/press-release/2022/06/23/70-of-10-year-olds-now-in-learning-poverty-unable-to-read-and-understand-a-simple-text",
          },
        },
      ],
    },
    source: goal12,
    note: "UNESCO counted 273 million children and youth out of school in 2024. In 2022 the World Bank estimated that 70% of ten-year-olds in low- and middle-income countries struggled to read a simple text. The track's datasets framed the problem as four separate questions: access, learning, parity and attainment. Enrolment alone answers none of them fully.",
  },
  {
    id: "track-data",
    section: "The track's evidence",
    title: "Four datasets,\nfour blind spots.",
    body: "The hackathon supplied four education tables.\nEach isolates a question enrolment alone can't\nanswer, and each maps to an indicator family\nin our public catalog.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "Out-of-school children",
          text: "Boys and girls outside primary and secondary\nschool, by country and year: the access gap.",
        },
        {
          heading: "Gender enrolment gaps",
          text: "Girls' and boys' net enrolment from primary\nto tertiary: the parity gap inside averages.",
        },
        {
          heading: "Learning, not attendance",
          text: "Learning-adjusted years of schooling and the\nshare of adults with no formal education show\nwhether schooling produced learning.",
        },
      ],
    },
    source: educationCatalog,
    note: "The Education Track gave us out-of-school counts split by sex, gender enrolment gaps, learning-adjusted years of schooling and the share of the population with no formal education. We used them as build inputs for the Moxie model and to frame the education indicators in the catalog: completion, enrolment, literacy and out-of-school series.",
  },
  {
    id: "classroom-decision",
    section: "The classroom decision",
    title: "Who gets the\nnext classroom set?",
    body: "A district planner must send one shared set\nof books. Enrolment says every child is in school,\nbut it can't show who finished, who is still out,\nor whether any of them are learning.\n\nThe same evidence loop that answers a research\nquestion can show the planner where need is\ndeepest before the books ship.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "The question",
          text: "Completion counts who stayed; enrolment\ncounts who entered. Out-of-school and literacy\nseries show who the system never reached.",
        },
        {
          heading: "The evidence",
          text: "A student checks a country-year figure\nagainst the publisher's rows, then traces a\ncited explanation back to its source.",
        },
        {
          heading: "The pilot",
          text: "For SDG 12, the team counts books reused\nand compares learning outcomes before and\nafter distribution, measuring the material.",
        },
      ],
    },
    source: {
      label: "See the challenge on our site",
      url: site + "/#challenge",
    },
    note: "This is the scenario on our landing page: a planner deciding where a shared set of classroom books should go. National figures guide the question; district attendance and book-use records decide the pilot, and the notebook keeps both kinds of evidence in one project.",
  },
  {
    id: "collection",
    section: "The public data",
    title: "Start with a figure\nanyone can check.",
    body: "Browse as a guest. Compare school access,\nliteracy, completion or education spending by\ncountry and year. Inspect a row, see its publisher\nand download the CSV.\n\nOne import refreshes the registered datasets,\nincluding World Bank and Eurostat indicators.",
    panel: {
      kind: "figures",
      date: "Entire public catalog · 29 November 2026",
      figures: [
        { value: "231", label: "public datasets across disciplines" },
        { value: "970,511", label: "rows available to inspect and download" },
        { value: "32", label: "subjects in the catalog" },
      ],
    },
    source: { label: "Browse the public catalog", url: site + "/datasets" },
    note: "Guests can inspect 231 public datasets across 32 subjects, with 970,511 rows in all. Each education series keeps its publisher, years and definition. One import refreshes the registered sources across countries.",
  },
  {
    id: "notebook",
    section: "How a sourced answer works",
    title: "Ask a question.\nInspect the answer.",
    body: "An NGO asks, “How does primary school\naccess differ between Ghana and Senegal?”\n\nA researcher can reopen the project and find\nthe question, the data behind the comparison\nand the notes they took.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "Search and read",
          text: "Every question starts a web search. Moxie tries\nto read the pages it finds. Research activity\nshows which pages it could open.",
        },
        {
          heading: "Choose the evidence",
          text: "Add a suggested public dataset, upload a local\nCSV, or save a Kaggle or Hugging Face link.",
        },
        {
          heading: "Follow the citation",
          text: "Open a numbered reference to check a claim.\nSave the reply beside the sources in a note.",
        },
      ],
    },
    source: {
      label: "See how the notebook handles sources",
      url: "https://github.com/kingjethro999/moxielearn#public-and-project-datasets",
    },
    note: "Ask about school access and Moxie searches the web, tries to read the pages and suggests relevant datasets. A Kaggle or Hugging Face link saves the reference. Upload a CSV to work with its rows.",
  },
  {
    id: "evidence",
    section: "Ghana and Senegal",
    title: "How did school\naccess differ in 2024?",
    body: "Senegal’s out-of-school rate was 19.76\npercentage points higher than Ghana’s.\n\nFor an NGO planning outreach, the next\nquestion is which districts account for that\ngap. Local enrolment and population records\ncan guide the choice of sites.",
    panel: {
      kind: "chart",
      heading: "Children out of school",
      unit: "Share of the primary-age population · 2024",
      points: [
        { country: "Ghana", percent: 4.77 },
        { country: "Senegal", percent: 24.53 },
      ],
      axisEnd: 30,
    },
    source: {
      label:
        "UNESCO Institute for Statistics via World Bank · 2024 source rows",
      url: "https://api.worldbank.org/v2/country/GHA;SEN/indicator/SE.PRM.UNER.ZS?date=2024&format=json",
    },
    action: {
      label: "Check the rows in Moxie Learn",
      url: site + educationExplorer,
    },
    note: "In 2024, 24.53% of primary-age children in Senegal were out of school, compared with 4.77% in Ghana. That 19.76 percentage point gap gives an outreach team a reason to examine district enrolment and population counts before choosing a site.",
  },
  {
    id: "pilot",
    section: "Who uses the findings?",
    title: "Use the finding in a\nbrief or a lesson.",
    body: "SDG 12 calls for responsible consumption and\nproduction. In education, a district can ask\nwhere its supplies go and who gets to use them.\n\nIn a pilot, we would time the work from question\nto brief and ask a second analyst to reproduce\nthe figures from the saved sources.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "Policy and NGO teams",
          text: "Bring a cited brief to an allocation meeting.\nCompare district spending with school access.",
        },
        {
          heading: "Researchers",
          text: "Save the indicator, year and local observations\nso a colleague can repeat the comparison.",
        },
        {
          heading: "Teachers and students",
          text: "Turn the same sources and notes into flashcards,\npractice quizzes or a study guide in Study Room.",
        },
      ],
    },
    source: goal12,
    note: "An NGO can take that finding to a funding meeting. A teacher can turn it into a quiz. For an SDG 12 pilot, we’d track which schools received materials and whether another analyst can reproduce the figures.",
  },
  {
    id: "methodology",
    section: "How it works",
    title: "From import\nto cited answer.",
    body: "The catalog is built, not assembled by hand:\none import script validates publisher records and\npublishes them in a single database transaction,\nso a failed refresh never breaks the live\ncollection.\n\nEvery chat message runs a real search and page\nreads; replies keep their numbered sources, and\nstudy sets are validated before they save.",
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "The catalog",
          text: "231 registered datasets across 32 subjects.\nOne import validates World Bank, Eurostat, NASA,\nNOAA, UCI, Hugging Face and IANA records, then\npublishes atomically.",
        },
        {
          heading: "Grounded answers",
          text: "Each question triggers web search and page\nextraction across several providers. Research\nactivity shows what was searched, read and\ncited on every turn.",
        },
        {
          heading: "Checked outputs",
          text: "Flashcards, quizzes and study guides are\nvalidated before saving. Projects keep\nseveral datasets, notes and sources in one\nowner-scoped notebook.",
        },
      ],
    },
    source: {
      label: "How the notebook handles sources",
      url: "https://github.com/kingjethro999/moxielearn#asking-a-question-with-files",
    },
    note: "Technical path for judges: pnpm datasets:import validates publisher records and publishes in one Neon transaction. Chat streams over SSE with per-turn research activity (searches, page reads, evidence prep and generation), and replies keep numbered source mappings. Study artifacts are schema-validated before they persist.",
  },
  {
    id: "roadmap",
    section: "Our model and technology",
    title: "We trained our own\nresearch model.",
    body: "Moxie 0.1 is our QLoRA fine-tune of\nQwen2.5-Coder-7B-Instruct for research and\ndevelopment. We published the GGUF weights\non Hugging Face so others can run it locally.\n\nThe hackathon notebook uses hosted inference.\nEach reply identifies the provider that served it.",
    dark: true,
    panel: {
      kind: "entries",
      entries: [
        {
          heading: "The live workspace",
          text: "Next.js and TypeScript serve the notebook.\nDrizzle stores projects and sources in Neon Postgres;\nNeon Auth manages accounts and guest claims.",
        },
        {
          heading: "Search and inference",
          text: "Tavily and You.com search; Firecrawl, Jina,\nZenrows and TinyFish read pages. Groq, Gemini,\nNVIDIA or the Neon AI Gateway serves each reply.",
        },
        {
          heading: "In development",
          text: "We’re training Moxie 0.2 on Qwen3-14B.\nWe plan browser-launched CPU or GPU sessions\nfor student analyses and long-running thesis\nresearch, all inside the same notebook.",
        },
      ],
    },
    source: {
      label: "Download Moxie 0.1 on Hugging Face",
      url: "https://huggingface.co/KingJet999/Moxie0.1",
    },
    note: "We fine-tuned Qwen and published Moxie 0.1 as a downloadable research preview: an owned model, not a rented API. Hosted providers serve the live notebook while we develop our 14-billion-parameter successor. The roadmap adds browser compute and long-running research so a student can carry one project to a thesis.",
  },
  {
    id: "team",
    section: "Meet the team",
    title: "Three builders,\none notebook.",
    body: "A full-stack engineer whose\nteaching shaped the problem,\na backend engineer who built the data layer,\nand a computer science student who is the\nuser the notebook is for.",
    panel: {
      kind: "team",
      members: [
        {
          name: "King Jethro Jerry",
          role: "Team Lead",
          bio: "Full-stack and AI engineer with a cybersecurity\nspecialization. Co-founder and CEO of Zelthia\nand a former React and React Native lecturer at\nLincoln University College. He trained Moxie\nhimself.",
          art: "teamJethro",
        },
        {
          name: "Haku Clement",
          role: "Backend and Data Engineer",
          bio: "Backend and data engineer on the dataset\npipeline; also a published fiction writer.",
          art: "teamHaku",
        },
        {
          name: "Hadiya",
          role: "Computer Science Student",
          bio: "Computer science student and newest builder,\nthe user Moxie Learn serves.",
          art: "mark",
        },
      ],
    },
    source: {
      label: "Moxie Learn on GitHub",
      url: "https://github.com/kingjethro999/moxielearn",
    },
    note: "King Jethro Jerry leads as a full-stack and AI engineer with a cybersecurity specialization; he co-founded Zelthia, taught React and React Native at Lincoln University College, and trained Moxie himself. Haku Clement built the data pipeline and dataset infrastructure, and writes fiction shortlisted for several African literary prizes. Hadiya is a computer science student who represents the exact user the notebook serves.",
  },
  {
    id: "try-moxie",
    section: "Try it with your data",
    title: "Bring a funding\nquestion.",
    body: "Open the school-access data as a guest.\nNo account needed. Pick a country and year, start\na project and add your district’s CSV. Draft a\nbrief for your next meeting.\n\nCan a colleague trace each figure to its source?",
    action: {
      label: "Try Moxie at moxielearn.vercel.app",
      url: site + educationExplorer,
    },
    panel: {
      kind: "demo",
      art: "demoCode",
      caption: "Scan to open the school-access data",
    },
    source: {
      label: "Browse all public datasets",
      url: site + "/datasets",
    },
    note: "Bring one funding question and a local table. Open the public indicator, pick a country and year, and start a project. We’d like to test the first brief with the team that will use it.",
  },
];
