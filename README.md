<p align="center">
  <img src="public/banner.jpeg" alt="Moxie Learn" width="100%">
</p>

# Moxie Learn

Moxie Learn is a research notebook for students. Start with a question, inspect a public dataset or bring your own table. Keep the source, discuss the evidence and turn your findings into study material. Researchers can keep a thesis brief, methodology and reading notes together.

**Moxie Study** opens an assignment, **Moxie Learn** opens a personal learning project and **Moxie R&D** opens a research project. [Product brief](PRODUCT.md)

## The Education Track pitch

Moxie Learn is our entry for the 10alytics hackathon's Education Track. The track's problem: hundreds of millions of children are out of school or attend without learning, so educational spending (textbooks, teacher hours, infrastructure) produces zero return where need is greatest. The target is SDG 12: make educational resource waste visible and actionable.

The four datasets supplied for the track (out-of-school children split by sex, gender enrolment gaps, learning-adjusted years of schooling and the share of adults with no formal education) framed the product's education indicators and served as build inputs for the Moxie model. They are not catalog entries; the public catalog carries the publisher series described below.

- [Live demo](https://moxielearn.vercel.app) · [Pitch deck](/pitch-deck) (web viewer, PDF and PPTX) · [Demo narration](script.txt)

## Run locally

Use Node.js 24 LTS, pnpm 12.23.0 and a Neon Postgres database. Refreshing the public catalog uses Python 3 and about 300 MB of temporary space for the World Bank archive. The benchmark importer also uses PyArrow to read publisher Parquet files. A GPU is unnecessary for the web app.

```sh
pnpm install --frozen-lockfile
cp -n .env.example .env.local
openssl rand -base64 32
```

Put the generated value in `NEON_AUTH_COOKIE_SECRET`. Set `DATABASE_URL` to your pooled connection and `DATABASE_URL_UNPOOLED` to the direct connection. Set at least one hosted model key for AI. If you already have a configured `.env`, keep it and put local overrides in `.env.local`. Empty local variables override the corresponding values in `.env`.

To import public benchmarks, set up Python from the repository root. The importer detects this virtual environment automatically.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/dataset-requirements.txt
```

On a **new database**, create the application schema with `pnpm db:push`, then run `pnpm datasets:import`. When upgrading an existing notebook database, run the [chat activity migration](drizzle/0001_chat_activity.sql) in the Neon SQL Editor for that branch before starting the new server. The importer creates its own public snapshots table. The configured hackathon database already has the migration and imported data. For email accounts, enable Neon Auth email/password for the same branch, set its base URL, and configure localhost or your deployed HTTPS origin as trusted. Guest notebooks work with Postgres alone. For private file originals, create a private bucket named `uploads` in Neon Object Storage or configure an existing private bucket with `MOXIE_STORAGE_BUCKET`.

```sh
pnpm dev
# Open http://localhost:3000
```

For production, run `pnpm build` and `pnpm start` on a Node host. Set the same server environment at runtime. Supply HTTPS and set `APP_ORIGIN` when using a reverse proxy. The proxy should preserve the public host and forward streaming responses without buffering. Configure the host’s upload body limit for the app’s 20 MB file limit.

## Demo in two minutes

Open `/pitch-deck` for the Education track pitch. It shows how an education team can turn a question about school access into a cited finding, using the World Bank’s 2024 figures for Ghana and Senegal. The deck covers the public catalog, Study Room, the team’s Moxie model and the hosted providers behind the live notebook. Choose a slide from Contents, use the arrow keys, or select **Present**. Guests can download the same slides as a PDF or an editable PowerPoint with presenter notes.

1. Open **Primary-age children out of school** in the public data explorer. Select **Ghana** and **2024**, then **Senegal** and **2024**. The rates were 4.77% and 24.53%. [Open the indicator](https://moxielearn.vercel.app/datasets?file=wb-primary-age-out-of-school.csv)
2. Open **View source rows** to check the observation. **Start a project** saves the selected country, year, value and source in the first field note.
3. In **Conversation**, ask “What district enrolment and population data would help explain the school-access gap?” Expand **Research activity**, follow a citation and save the reply as a note. Use **Add** on a relevant dataset suggestion to keep it in the **Source library**.
4. Under **Data explorer → Add your own dataset**, upload a CSV or TSV, or paste a Kaggle or Hugging Face dataset page. Ask about the active dataset in your next message.
5. In **Study room**, generate flashcards, a practice quiz or a study guide from your project. Return to **My desk** to rename or delete the project.

Sign in from the same guest browser to keep its projects under your account. Account projects reopen from another browser. **Forgot password?** requests a recovery code through Neon Auth. A guest who clears the access cookie loses access to those projects. Project creation and note saving also work when a model provider is unavailable.

![Moxie Learn landing page](docs/landing.webp)

## Public and project datasets

Open **Browse public datasets** or visit `/datasets`. Browse 15 datasets per page. Search by name or indicator code and combine subject, measurement type and publisher filters. Sort by name, type, subject, publisher, coverage year or number of observations. The URL keeps your filters and page when you share it or return from a dataset. Open a record to see the original definition and download the CSV. For example, `/datasets?file=nasa-surface-temperature.csv` opens the global and hemispheric temperature record.

As of November 29, 2026, the public catalog contains **231 datasets across 32 subjects, with 970,511 rows**. These include 755,637 indicator observations, 213,816 benchmark examples and 1,058 security protocol registry entries. You can browse and download the collection without an account.

| Publisher                               | Coverage                                                                                                                                                                                                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World Bank World Development Indicators | 113 indicators and 741,251 observations across 217 economies. The November 16 archive supplies the rows. Survey dates vary by indicator and economy.                                                                                                       |
| Eurostat                                | 46 series and 13,806 observations. These include 22 sustainable development indicators and 24 measures from five enterprise and household ICT survey tables. Each series retains its survey population, denominator, years and publisher status flags.     |
| UCI Machine Learning Repository         | 39 complete publisher tables and 204,795 examples. Subjects include classification, regression, computer vision, clustering, spam detection, phishing detection and firewall traffic classification.                                                       |
| Hugging Face dataset publishers         | 10 complete named evaluation splits and 9,021 examples. Each entry links to the original file and dataset card at the imported revision. Structured fields such as answer choices use JSON inside the CSV.                                                 |
| IANA                                    | 18 complete protocol registries with 1,058 entries. Compare TLS cipher suites, DNSSEC algorithm identifiers, OAuth client authentication methods, WebAuthn attestation formats and other standards. Registered ranges and source references are preserved. |
| NASA GISS                               | 438 global and hemispheric January-December temperature anomalies, 1880-2025, relative to the 1951-1980 average.                                                                                                                                           |
| NOAA Global Monitoring Laboratory       | 142 annual global mean concentrations of carbon dioxide, methane, nitrous oxide and sulfur hexafluoride.                                                                                                                                                   |

Choose **AI, ML & LLMs** for 35 UCI machine learning datasets and 10 language-model benchmarks. Try **GSM8K** for worked arithmetic problems or **Belebele** for 900 Yorùbá reading-comprehension examples. Choose **Cybersecurity** for 46 datasets. Four labeled UCI tables cover spam, phishing and firewall decisions. Another 18 tables contain IANA security protocol registrations and 24 contain Eurostat survey measures on defensive practices and incident outcomes. **Coverage** identifies a complete table, an evaluation split, a standards registry or the survey years. On a benchmark page, use **Next rows** to inspect more examples and **Download CSV** to get the entire listed table or split. [IANA protocol registries](https://www.iana.org/protocols) · [UCI Repository](https://archive.ics.uci.edu/) · [GSM8K](https://huggingface.co/datasets/openai/gsm8k) · [Belebele](https://huggingface.co/datasets/facebook/belebele) · [Eurostat ICT security](https://ec.europa.eu/eurostat/databrowser/view/isoc_cisce_ra/default/table?lang=en)

For a workplace research project, search for **Firms offering formal employee training** (`IC.FRM.TRNG.ZS`). It contains 552 survey observations from 181 economies between 2002 and 2025. For a regional infrastructure comparison, **Rural high-capacity broadband coverage** (`sdg_17_60`) has 184 observations from 27 EU countries between 2019 and 2025. Choose a country and year, then select **Start a project** to keep the reading and its citation.

Run `pnpm datasets:import` to refresh the full catalog. Pass one or more collection names (`world-bank`, `eurostat`, `atmosphere`, `benchmarks`, `protocols`) for a targeted refresh, for example `pnpm datasets:import benchmarks eurostat`. The importer validates the selected publisher records before publishing them in one Neon transaction. The public directory, download API and chat suggestions use the public registry. [World Bank](https://databank.worldbank.org/source/world-development-indicators) · [Eurostat](https://ec.europa.eu/eurostat/web/main/data/database) · [NASA GISTEMP](https://data.giss.nasa.gov/gistemp/) · [NOAA atmospheric trends](https://gml.noaa.gov/ccgg/trends/)

Dataset suggestions match the learner’s question and project topic against the available catalog. Selecting **Add** saves the reference and makes the dataset active for the next turn. Projects can keep several datasets and switch between them.

**Bring your own data.** Project owners can upload CSV and TSV tables up to 20 MiB, view a row preview and discuss a bounded sample with the assistant. The original is available to the owner when object storage is configured. Kaggle and Hugging Face links save the publisher’s public metadata when available. A gated or unreachable publisher can still be kept as a link. Upload a table to work with its observations. Project uploads and links stay outside the public directory.

For an SDG 12 classroom project, completion or youth literacy rates can help identify where to investigate reusable books. Evaluating whether books improved learning also requires local distribution, use and outcome records.

![Explorer showing a public education indicator](docs/education-explorer.webp)

## Asking a question with files

Select **Attach files** above the send button. Add up to ten PDFs, CSVs, TSVs, text, Markdown, JSON, supported images or audio files per message, up to 20 MiB each. The tray shows each filename and its progress. Open a preview, remove an item with its × button, or retry a failed upload. Image and audio attachments can take longer while the configured provider reads or transcribes them. Files already saved remain accessible in **Source library** when removed from a message.

Every submitted chat message starts a web search and attempts to read relevant public pages. **Research activity** shows actual search, page reading, evidence preparation, generation and save events, with timings and partial failures. The source references distinguish extracted text from search snippets. Reopen the conversation to inspect the same activity or follow an attachment back to its project. Standard research searches across available providers, compares the results, and can investigate one evidence gap. Deep research also plans distinct angles, can choose further page reads, searches, dataset queries or notebook notes, then drafts and checks an answer before streaming the revision. The activity disclosure records the work performed and partial results. Reopening the notebook resumes observing an active turn. Clients can also request a background response with `Prefer: respond-async` and poll the owner-scoped `Location` returned with HTTP 202.

Public discovery uses the submitted public topic, earlier public searches and public evidence. Private notebook contents are available to the answer model. The tool selector can choose only server-supplied public search queries and URLs. Attached file contents are sent to the configured analysis or inference providers as required.

## Application and services

Next.js App Router and TypeScript serve the UI and same-origin API. Drizzle accesses the existing Neon schema. The authorization layer resolves a guest capability or Neon Auth identity and scopes projects, notes, conversations, sources, private files and study artifacts to that owner. Project queries for Realtime are sealed on the server.

Chat streams over SSE. It includes recent messages, the project plan, the active dataset, saved sources and notes. A reply stores its numbered source mapping and provider. Snippets, extracted pages and model responses remain separately identifiable. Flashcards, quizzes and plans are validated before being saved. Text-based PDFs, tabular files, text and Markdown can contribute extracted content. Image analysis persists with the source. Audio transcription also creates a note. Scanned PDFs may require separate page images for vision analysis.

| Server variables                                                                                          | Use                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` or `DB`, `DATABASE_URL_UNPOOLED`                                                           | Pooled runtime access and direct schema management                                                                                             |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `NEON_AUTH_JWKS_URL`                                     | Managed sign-in, signed-session handling and verification of Neon bearer JWTs                                                                  |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_VISION_MODEL`, `GROQ_TRANSCRIPTION_MODEL`                             | Streaming chat, image analysis and speech transcription                                                                                        |
| `GEMINI_API_KEY`, `GEMINI_MODEL`                                                                          | Preferred structured study generation and text fallback                                                                                        |
| `NVIDIA_API_KEY`, `NVIDIA_BASE_URL`, `NVIDIA_MODEL`, `NVIDIA_VISION_MODEL`                                | Text and vision fallbacks                                                                                                                      |
| `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `NEON_AI_GATEWAY_MODEL`                              | Optional OpenAI-compatible text fallback                                                                                                       |
| `TAVILY_API_KEY`, `YOU_API_KEY`                                                                           | Search discovery for web research                                                                                                              |
| `FIRECRAWL_API_KEY`, `JINA_API_KEY`, `ZENROWS_API_KEY`, `TINYFISH_API_KEY`                                | Page extraction. Browser-based reading is reserved for links a user adds directly.                                                             |
| `CONTEXT7_API_KEY`                                                                                        | Optional authentication for technical documentation lookups when public access is limited                                                      |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `MOXIE_STORAGE_BUCKET` | Private uploads and short-lived download links. If original storage fails, text imports can still save extracted text and report that outcome. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET`                                        | Optional authenticated image-storage fallback. Private notebook images use signed server uploads.                                              |
| `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`                                                               | Owner-scoped cross-tab desk updates, with ordinary reads and foreground refresh available                                                      |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`                                                                        | Email a saved study set to the account’s verified address on request                                                                           |
| `MOXIE_PLANNING_PROVIDER`, `MOXIE_LONG_CONTEXT_PROVIDER`, `MOXIE_SYNTHESIS_PROVIDER` | Optional preferred providers for research decisions, long conversations and synthesis. Configured providers handle fallback. |
| `HF_TOKEN`                                                                                                | Optional authenticated read of public Hugging Face model metadata                                                                              |
| `MOXIE_SELF_HOSTED_URL`, `MOXIE_SELF_HOSTED_MODEL`, `MOXIE_SELF_HOSTED_API_KEY`                           | Optional private inference server                                                                                                              |
| `APP_ORIGIN`                                                                                              | Canonical public origin for a proxied deployment                                                                                               |

The installed environment can also contain Neon branch-management metadata and public asset-upload presets. The application needs the service bindings above. Credentials stay in the server environment. [Environment template](.env.example) · [Data handling](app/privacy/page.tsx)

## Custom research models

King Jethro trains and publishes open-weight GGUFs under `model/`. Three releases cover different capabilities:

| Model | Base | Status | Capability | Downloads / mo |
| --- | --- | --- | --- | ---: |
| [Moxie 0.1](https://huggingface.co/KingJet999/Moxie0.1) | Qwen2.5-Coder-7B-Instruct | Published | Text: software development and technical research | 42 |
| [Moxie 0.2 preview](https://huggingface.co/KingJet999/Moxie0.2-14B-T4-preview) | Qwen3-14B | Preview published, stable retrain in progress | Text: code, evidence-based research, SDGs, defensive security | 0 |
| Moxie 0.3-VL | Qwen3-VL-8B-Instruct | In training | Vision + text: charts, tables, forms and document understanding | — |

Download counts are Hugging Face monthly figures as of December 1, 2026.

**Moxie 0.1** is a 4.36 GiB Q4_K_M GGUF. Its published evaluation records 0/4 passes on the original strict response-format checks, so it remains a research preview. [Hugging Face model and files](https://huggingface.co/KingJet999/Moxie0.1)

**Moxie 0.2** published `KingJet999/Moxie0.2-14B-T4-preview`, a Q4_K_M GGUF trained on a free Colab T4. It scored 91/117 on the acceptance suite with `overall_correct`, `per_suite` and `critical_cases` gates still open, so it is labeled a preview. A stable 14B retrain on a larger GPU is planned. [Preview model card](https://huggingface.co/KingJet999/Moxie0.2-14B-T4-preview)

**Moxie 0.3-VL** fine-tunes Qwen3-VL for visual research. The training curriculum is fully synthetic — deterministic matplotlib charts with exact answers — so no external dataset is required. Export produces a Q4_K_M language GGUF plus an F16 `mmproj` vision projector, which Ollama attaches through a two-`FROM` Modelfile. Training and release notebooks are in place; the model is still in training. None of these models requires hosting for this hackathon demo. [Model notebooks](model/README.md)

To run the published Moxie 0.1 artifact on a suitable local machine with Ollama and the Hugging Face CLI installed:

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
node --test scripts/*.test.mjs
pnpm build
# With the app running and a test database configured:
pnpm test:smoke
```

The smoke check verifies the public directory, every registered dataset in the catalog, CSV downloads, signed numeric values, source precision, project dataset ownership, file limits, project isolation and notebook persistence. It creates disposable guest data and removes its project. Set `MOXIE_TEST_ORIGIN` to check another local port. To exercise live third-party research, file storage, hosted inference and message replay, run `MOXIE_TEST_CHAT=1 pnpm test:smoke`. Add `MOXIE_TEST_DEEP=1` to verify background Deep research, per-turn status and replay.

To check the phone layout in Chromium and WebKit, start the app with a populated test database and run the following commands. The browser check creates and removes a guest project. It exercises touch navigation, directory filters, dialog focus and the chat composer with both a shortened window and a simulated on-screen keyboard. Pass `--origin` to test another instance.

```sh
uvx --from 'playwright==1.65.2' playwright install chromium webkit
uv run scripts/test-responsive.py
```

Run `periderm scan --local` from the project root to review reliability, accessibility and deployment concerns. It writes its findings to `.periderm/last-report.md`. Check reported fetch failures at their call sites, where the reader and model fallback logic lives. Public policies describe how the MVP handles notebook data and copyright requests. [Privacy](app/privacy/page.tsx) · [Terms](app/terms/page.tsx)

## Coming next

The roadmap starts with evaluating and hosting the published Moxie 0.2 14B preview once its stable retrain lands, then the Moxie 0.3-VL vision model. The next infrastructure step is an isolated CPU or GPU session a learner can launch from the browser, with quotas, progress, cancellation and saved code, inputs and outputs. A thesis student could then rerun an education analysis and trace each figure back to its job. Longer literature-review jobs and multi-dataset research are planned.

The current MVP supplies dataset inspection, provider-assisted reasoning and study generation. It measures no intervention impact and does not run student code on remote compute. [Design and image credits](DESIGN.md)
