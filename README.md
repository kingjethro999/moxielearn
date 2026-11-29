# Moxie Learn

Moxie Learn is a research notebook for the **10alytics Hackathon Education Track**. A student can start with a question about school access, check a value in the supplied data, save it as evidence, discuss it with Moxie and build a study set from the same project. Researchers can keep a thesis brief, methodology and reading notes together.

**Moxie Study** opens an assignment, **Moxie Learn** opens a personal learning project and **Moxie R&D** opens a research project. The landing page explains the challenge, compares NotebookLM, Colab and Zotero, and identifies which capabilities are planned. [Product brief](PRODUCT.md) · [Education Track brief and judging criteria](public/datasets/ABOUT.md)

## Run locally

Use Node.js 24 LTS, pnpm 12.23.0 and a Neon Postgres database. Refreshing the public dataset collection also uses Python 3 and approximately 300 MB of temporary disk space. A GPU is unnecessary for the web app.

```sh
pnpm install --frozen-lockfile
cp -n .env.example .env.local
openssl rand -base64 32
```

Put the generated value in `NEON_AUTH_COOKIE_SECRET`. Set `DATABASE_URL` to your pooled connection and `DATABASE_URL_UNPOOLED` to the direct connection. Set at least one hosted model key for AI. If you already have a configured `.env`, keep it and put local overrides in `.env.local`. Empty local variables override the corresponding values in `.env`.

On a **new database**, create the application schema with `pnpm db:push`, then run `pnpm datasets:import`. When upgrading an existing notebook database, run the [chat activity migration](drizzle/0001_chat_activity.sql) in the Neon SQL Editor for that branch before starting the new server. The importer creates its own public snapshots table. The configured hackathon database already has the migration and imported data. For email accounts, enable Neon Auth email/password for the same branch, set its base URL, and configure localhost or your deployed HTTPS origin as trusted. Guest notebooks work with Postgres alone. For private file originals, create a private bucket named `uploads` in Neon Object Storage or configure an existing private bucket with `MOXIE_STORAGE_BUCKET`.

```sh
pnpm dev
# Open http://localhost:3000
```

For production, run `pnpm build` and `pnpm start` on a Node host. Set the same server environment at runtime. Supply HTTPS and set `APP_ORIGIN` when using a reverse proxy. The proxy should preserve the public host and forward streaming responses without buffering. Configure the host’s upload body limit for the app’s 20 MB file limit.

## Demo in two minutes

1. On the landing page, scroll to **Who gets the next classroom set?** Hover over or tap the 2018 bar and select **Investigate the 2018 result**. This opens the original observation as a guest.
2. In the explorer, **Learning-adjusted schooling**, **Nigeria** and **2018** are selected. To change them, open a selector and type part of a name or year. The chart reads 5.04 learning-adjusted years. Open **View source rows** to see the full value of 5.0383425. The CSV records the same value in 2020.
3. Select **Start a project**, give it a title and create it. Open **Field notes** to find the 2018 observation with its original precision and a link to the CSV. In the **Data explorer**, select **2017** and save the 4.25-year observation for comparison.
4. In **Conversation**, ask “What can I conclude from the two identical observations, and what would I need to test a shared-textbook pilot?” Expand **Research activity** while the answer streams. It shows which search ran, which pages were read, what reached the answer and whether it was saved. Open a numbered reference and save the reply to field notes.
5. Generate **Flashcards**, a **Practice quiz** or a **Study guide** in the **Study room**. Try revealing a card, answering a question or downloading Markdown. Return to **My desk** to rename or delete the project.

Sign in from the same guest browser to keep its projects under your account. Account projects reopen from another browser. **Forgot password?** requests a recovery code through Neon Auth. A guest who clears the access cookie loses access to those projects. Project creation and note saving also work when a model provider is unavailable.

![Moxie Learn landing page](docs/landing.webp)

## Supplied data and SDG 12

| Education Track file | What to investigate |
| --- | --- |
| `basic_edu_share.csv` | Share with some or no formal education, by place and year |
| `gender_edu_gap.csv` | Female and male enrolment indicators at primary, secondary and tertiary levels |
| `learning_adjusted_years.csv` | How schooling translates into learning-adjusted years |
| `out_of_school_children.csv` | Reported male and female counts of people of primary and secondary school age who are out of school |

Country, indicator and year selectors, the chart, the accessible table and the downloadable CSV use the same bundled observations. Saving a measurement reads the value from the source row on the server. When a question names a country in the active dataset, chat can reference its reported series. Blanks stay missing. Counts need denominators before they can be compared as rates. The files can help an educator choose where to investigate reusable books or sustainability curricula. Measuring the impact of that choice would require a baseline, a follow-up and evidence of which resources learners received. [Datasets](public/datasets)

## Public dataset library

Open **Browse public datasets** on the landing page or visit `/datasets`. Anyone can search by subject or publisher, open a dataset, inspect the country-year chart and download a CSV. Each series has a shareable URL, such as `/datasets?file=wb-lower-secondary-completion.csv`. **Start a project** carries the selected observation and its source into the first field note.

The collection has **28 datasets**. Four are the supplied Education Track files. The other **24 World Development Indicators** contain **161,751 reported country-year observations across 217 economies**, from the World Bank’s November 16, 2026 release. Coverage varies by series. Regional aggregates are excluded.

| Subject | Available World Bank series |
| --- | --- |
| Education | Public spending on education, lower secondary completion, adult literacy |
| Employment | Unemployment, youth outside work, education or training |
| Research | R&D spending as a share of GDP, researchers per million people |
| Technology | Internet use, fixed broadband subscriptions |
| Health | Life expectancy, measles immunization, out-of-pocket health spending |
| Economy | Real GDP per capita, consumer price inflation |
| Energy | Access to electricity, renewable share of final energy use |
| Water | Basic drinking water, freshwater stress |
| Environment | Forest cover |
| Air quality | Population exposure to PM2.5 |
| Agriculture | Cereal yield |
| Demography | Urban population share |
| Industry | Manufacturing share of GDP |
| Transport | Air passengers carried by registered airlines |

The importer reads each official DataBank glossary page and the WDI bulk archive. Neon stores the reported values alongside the definition, originating organization, published unit, license, and retrieval date. Select **How this indicator is measured** for those details. Charts, CSV downloads and saved notes all read the same snapshot. Run `pnpm datasets:import` to refresh the series in one transaction. A failed retrieval leaves the previous release available. [World Development Indicators](https://databank.worldbank.org/source/world-development-indicators) · [Indicator registry](lib/public-indicators.json)

![Dataset explorer with a country-year reading](docs/education-explorer.webp)

## Asking a question with files

Select **Attach files** above the send button. Add up to ten PDFs, CSVs, TSVs, text, Markdown, JSON, supported images or audio files per message, up to 20 MiB each. The tray shows each filename and its progress. Open a preview, remove an item with its × button, or retry a failed upload. Image and audio attachments can take longer while the configured provider reads or transcribes them. Files already saved remain accessible in **Source library** when removed from a message.

Every submitted chat message starts a web search and attempts to read relevant public pages. **Research activity** shows actual search, page reading, evidence preparation, generation and save events, with timings and partial failures. The source references distinguish extracted text from search snippets. Reopen the conversation to inspect the same activity or follow an attachment back to its project. Search queries are built from the submitted message. Attached file contents are sent to the configured analysis or inference providers as required.

## Application and services

Next.js App Router and TypeScript serve the UI and same-origin API. Drizzle accesses the existing Neon schema. The authorization layer resolves a guest capability or Neon Auth identity and scopes projects, notes, conversations, sources, private files and study artifacts to that owner. Project queries for Realtime are sealed on the server.

Chat streams over SSE. It includes recent messages, the project plan, the active dataset, saved sources and notes. A reply stores its numbered source mapping and provider. Snippets, extracted pages and model responses remain separately identifiable. Flashcards, quizzes and plans are validated before being saved. Text-based PDFs, tabular files, text and Markdown can contribute extracted content. Image analysis persists with the source. Audio transcription also creates a note. Scanned PDFs may require separate page images for vision analysis.

| Server variables | Use |
| --- | --- |
| `DATABASE_URL` or `DB`, `DATABASE_URL_UNPOOLED` | Pooled runtime access and direct schema management |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `NEON_AUTH_JWKS_URL` | Managed sign-in, signed-session handling and verification of Neon bearer JWTs |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_VISION_MODEL`, `GROQ_TRANSCRIPTION_MODEL` | Streaming chat, image analysis and speech transcription |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Preferred structured study generation and text fallback |
| `NVIDIA_API_KEY`, `NVIDIA_BASE_URL`, `NVIDIA_MODEL`, `NVIDIA_VISION_MODEL` | Text and vision fallbacks |
| `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `NEON_AI_GATEWAY_MODEL` | Optional OpenAI-compatible text fallback |
| `TAVILY_API_KEY`, `YOU_API_KEY` | Search discovery for web research |
| `FIRECRAWL_API_KEY`, `JINA_API_KEY`, `ZENROWS_API_KEY`, `TINYFISH_API_KEY` | Page extraction. Browser-based reading is reserved for links a user adds directly. |
| `CONTEXT7_API_KEY` | Optional authentication for technical documentation lookups when public access is limited |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `MOXIE_STORAGE_BUCKET` | Private uploads and short-lived download links. If original storage fails, text imports can still save extracted text and report that outcome. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET` | Optional authenticated image-storage fallback. Private notebook images use signed server uploads. |
| `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET` | Owner-scoped cross-tab desk updates, with ordinary reads and foreground refresh available |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Email a saved study set to the account’s verified address on request |
| `HF_TOKEN` | Optional authenticated read of public Hugging Face model metadata |
| `MOXIE_SELF_HOSTED_URL`, `MOXIE_SELF_HOSTED_MODEL`, `MOXIE_SELF_HOSTED_API_KEY` | Optional private inference server |
| `APP_ORIGIN` | Canonical public origin for a proxied deployment |

The installed environment can also contain Neon branch-management metadata and public asset-upload presets. The application needs the service bindings above. Credentials stay in the server environment. [Environment template](.env.example) · [Data handling](app/privacy/page.tsx)

## Custom research model · Moxie 0.1

King Jethro fine-tuned Qwen2.5-Coder-7B-Instruct using QLoRA and published a 4.36 GiB Q4_K_M GGUF. The published evaluation records 0/4 passes on its original strict response-format checks. Moxie 0.1 is a research preview. The 14B Moxie 0.2 is in development, with training and release notebooks under `model/`. Neither model requires hosting for this hackathon demo. [Hugging Face model and files](https://huggingface.co/KingJet999/Moxie0.1) · [Model notebooks](model/README.md)

To run the published artifact on a suitable local machine with Ollama and the Hugging Face CLI installed:

```sh
hf download KingJet999/Moxie0.1 Moxie0.1-7B-Instruct-Research-and-Development-Q4_K_M.gguf Modelfile SHA256SUMS --local-dir ./moxie-weights
cd moxie-weights
sha256sum --check --ignore-missing SHA256SUMS
ollama create moxie0.1 -f Modelfile
ollama run moxie0.1
```

The GGUF SHA-256 is `d3082c860a302e58c680e465efa84ae98f3b656b4302f9146ba0c86b9b66b735`. With Ollama running on the web server’s machine, set `MOXIE_SELF_HOSTED_URL=http://127.0.0.1:11434/v1` and `MOXIE_SELF_HOSTED_MODEL=moxie0.1`, then restart Next.js. A remotely deployed web app needs a reachable, authenticated inference endpoint. During the hackathon the server calls the configured model services directly.

## Verification

```sh
pnpm lint
node --test scripts/chat-research.test.mjs
pnpm build
# With the app running and a test database configured:
pnpm test:smoke
```

The smoke check verifies the public directory, every registered dataset in the catalog, CSV downloads, signed numeric values, source precision, file limits, project isolation and notebook persistence. It creates disposable guest data and removes its project. Set `MOXIE_TEST_ORIGIN` to check another local port. To exercise live third-party research, file storage, hosted inference and message replay, run `MOXIE_TEST_CHAT=1 pnpm test:smoke`.

Run `periderm scan --local` from the project root to review reliability, accessibility and deployment concerns. It writes its findings to `.periderm/last-report.md`. Check reported fetch failures at their call sites, where the reader and model fallback logic lives. Public policies describe how the MVP handles notebook data and copyright requests. [Privacy](app/privacy/page.tsx) · [Terms](app/terms/page.tsx)

## Coming next

The roadmap starts with evaluating and hosting the Qwen3-14B fine-tune. The next infrastructure step is an isolated CPU or GPU session a learner can launch from the browser, with quotas, progress, cancellation and saved code, inputs and outputs. A thesis student could then rerun an education analysis and trace each figure back to its job. Longer literature-review jobs and multi-dataset research are planned.

The current MVP supplies dataset inspection, provider-assisted reasoning and study generation. It measures no intervention impact and does not run student code on remote compute. [Design and image credits](DESIGN.md)
