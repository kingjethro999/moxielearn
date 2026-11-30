import { FaqAccordion } from "./faq-accordion";

export const faqs = [
  {
    q: "What is Moxie Learn?",
    a: "Moxie Learn is a research notebook for students, independent learners and researchers. Bring a question, a paper or a dataset, discuss it with an AI assistant and keep the evidence beside your thinking. Moxie Study supports assignment work, Moxie Learn supports personal learning projects and Moxie R&D supports thesis and research development.",
  },
  {
    q: "Where can I find public datasets for research and learning?",
    a: "The public dataset library at /datasets collects published observations you can inspect, cite and download as CSV. It includes World Bank development and education indicators, Eurostat statistics, AI and machine learning benchmarks from UCI and Hugging Face, and IANA protocol datasets — all free to browse.",
  },
  {
    q: "Does Moxie Learn include SDG 12 data?",
    a: "Yes. Moxie Learn was built for the 10alytics hackathon Education Track around SDG 12 — making educational resource waste visible and actionable. The catalog carries education indicators such as school completion, enrolment and literacy series that help learners compare countries and formulate local research questions.",
  },
  {
    q: "Who is Moxie Learn for?",
    a: "Students preparing for an assignment use Moxie Study, independent learners investigating a subject use Moxie Learn, and researchers working on a thesis, data analysis or long-running project use Moxie R&D. All three paths share the same project notebook, notes, source library and study tools.",
  },
  {
    q: "Can I try Moxie Learn without an account?",
    a: "Yes. A guest notebook lets you explore public data, carry a measured observation into a project, discuss it and build flashcards, quizzes or study guides — no sign-up required. Signing in keeps your projects across browsers.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="faq">
      <div>
        <h2>
          Questions
          <br />
          <em>learners ask.</em>
        </h2>
        <p>
          The short version of what Moxie Learn does, who it serves and where
          the public datasets come from.
        </p>
      </div>
      <FaqAccordion />
    </section>
  );
}
