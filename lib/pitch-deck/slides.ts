export const artwork = {
  demoCode:
    "QR code opening the primary-age out-of-school indicator in Moxie Learn",
  explorer:
    "Moxie Learn's education explorer showing Ghana's school completion chart, year selector and source rows",
  mark: "Moxie Learn",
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

// Line breaks set the widescreen composition. The mobile reader reflows the same copy.
export const slides: PitchSlide[] = [
  {
    id: "moxie-learn",
    section: "What is Moxie Learn?",
    title:
      "Moxie Learn is a sourced\nresearch notebook that\nturns global education\ndata into decisions.",
    body: "Policymakers, NGOs, researchers and students\nask the AI assistant a question in plain language.\nThey can check its sources and use the answer\nin a policy brief or a lesson.",
    panel: {
      kind: "product",
      art: "explorer",
      caption: "Inside Moxie Learn · Ghana’s school completion data",
    },
    source: {
      label: "Explore the public education datasets",
      url: site + "/datasets?subject=Education",
    },
    note: "Moxie Learn is a sourced research notebook that turns global education data into decisions. An education team can start with a funding question, bring in its district records and hand over a brief whose figures a colleague can check.",
  },
  {
    id: "decision",
    section: "The education problem",
    title: "Who is education\nspending reaching?",
    body: "Millions of children miss school. Others attend\nfor years and still struggle to read. Budgets,\nattendance registers and reading assessments\noften sit in separate reports.\n\nA district trying to prevent waste needs to see\nwhich supplies reach learners before it buys more.",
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
    note: "UNESCO counted 273 million children and youth out of school in 2024. In 2022 the World Bank estimated that 70% of ten-year-olds in low- and middle-income countries struggled to read a simple text. Districts need both access and learning data to plan spending.",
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
          text: "Next.js and TypeScript power the notebook.\nDrizzle stores projects and sources in Neon Postgres.",
        },
        {
          heading: "Search and inference",
          text: "Tavily searches and Firecrawl reads pages.\nGroq, Gemini or NVIDIA serves the live assistant.",
        },
        {
          heading: "In development",
          text: "We’re training Moxie 0.2 on Qwen3-14B.\nWe plan to let users run CPU or GPU analyses\nfrom the notebook and save the results.",
        },
      ],
    },
    source: {
      label: "Download Moxie 0.1 on Hugging Face",
      url: "https://huggingface.co/KingJet999/Moxie0.1",
    },
    note: "We fine-tuned Qwen and published Moxie 0.1 as a downloadable research preview. Hosted providers serve the live notebook while we develop our 14-billion-parameter successor. We want students on ordinary laptops to run larger analyses from the browser.",
  },
  {
    id: "try-moxie",
    section: "Try it with your data",
    title: "Bring a funding\nquestion.",
    body: "Open the school-access data as a guest. Pick a\ncountry and year, start a project and add your\ndistrict’s CSV. Draft a brief for your next meeting.\n\nCan a colleague trace each figure to its source?",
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
