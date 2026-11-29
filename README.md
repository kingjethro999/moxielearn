<p align="center">
  <img src="public/banner.jpeg" alt="Moxie Learn" width="100%">
</p>

# Moxie Learn

Moxie Learn is a research notebook for students. Start with a question, inspect a public dataset or bring your own table. Keep the source, discuss the evidence and turn your findings into study material. Researchers can keep a thesis brief, methodology and reading notes together.

**Moxie Study** opens an assignment, **Moxie Learn** opens a personal learning project and **Moxie R&D** opens a research project. [Product brief](PRODUCT.md)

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

1. On the landing page, find **Who gets the next classroom set?** Inspect Nigeria’s latest reported lower secondary completion rates and choose **Explore the completion data**.
2. Pick a year or country. The tooltip and **View source rows** show the World Bank’s published value. **Start a project** saves your selection and its source in the first field note.
3. In **Conversation**, ask “How could I compare youth literacy and secondary school completion?” After the reply, use **Add** beside a relevant public dataset. Open **Data explorer** to inspect it. The same dataset is saved in **Source library**.
4. Under **Data explorer → Add your own dataset**, upload a CSV or TSV, or paste a Kaggle or Hugging Face dataset page. Ask about the active dataset in your next message.
5. In **Study room**, generate flashcards, a practice quiz or a study guide from your project. Return to **My desk** to rename or delete the project.

Sign in from the same guest browser to keep its projects under your account. Account projects reopen from another browser. **Forgot password?** requests a recovery code through Neon Auth. A guest who clears the access cookie loses access to those projects. Project creation and note saving also work when a model provider is unavailable.

![Moxie Learn landing page](docs/landing.webp)

## Public and project datasets

Open **Browse public datasets** or visit `/datasets`. Browse 15 datasets per page. Search by name or indicator code and combine subject, measurement type and publisher filters. Sort by name, type, subject, publisher, coverage year or number of observations. The URL keeps your filters and page when you share it or return from a dataset. Open a record to see the original definition and download the CSV. For example, `/datasets?file=nasa-surface-temperature.csv` opens the global and hemispheric temperature record.

As of November 29, 2026, the public catalog contains **140 datasets across 30 subjects, with 754,048 observations**. You can browse, chart and download them without an account.

| Publisher                                   | Coverage                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World Bank World Development Indicators     | 113 indicators and 741,251 observations across 217 economies in the November 16 archive. Subjects include migration, tourism, fisheries, food security, entrepreneurship and education. Coverage varies by indicator and economy. Survey-based series contain observations only for reported years. |
| Eurostat sustainable development indicators | 22 series and 12,217 observations for EU-27 member countries. Explore housing costs, adult learning, workplace safety, recycling and rural broadband. Chart readings and CSVs retain the publisher’s flags for estimates, provisional figures and breaks in a time series. |
| NASA GISS                                   | 438 global and hemispheric January–December temperature anomalies, 1880–2025. Values are relative to the 1951–1980 average.                                                                                                                                                                               |
| NOAA Global Monitoring Laboratory           | 142 annual global mean concentrations of carbon dioxide (ppm), methane and nitrous oxide (ppb), and sulfur hexafluoride (ppt). The publisher files also report uncertainty.                                                                                                                               |

For a workplace research project, search for **Firms offering formal employee training** (`IC.FRM.TRNG.ZS`). It contains 552 survey observations from 181 economies between 2002 and 2025. For a regional infrastructure comparison, **Rural high-capacity broadband coverage** (`sdg_17_60`) has 184 observations from 27 EU countries between 2019 and 2025. Choose a country and year, then select **Start a project** to keep the reading and its citation.

Run `pnpm datasets:import` to refresh the catalog. To refresh specific collections, pass their names, for example `pnpm datasets:import world-bank eurostat`. The third collection, `atmosphere`, reads NASA and NOAA. The importer reads the official WDI glossary and data archive, the Eurostat Statistics API, NASA’s annual temperature column and NOAA’s reported annual means. It validates the selected collections and publishes them together in one Neon transaction. Only registered public series are available through the directory, download API, and chat suggestions. [World Bank](https://databank.worldbank.org/source/world-development-indicators) · [Eurostat sustainable development indicators](https://ec.europa.eu/eurostat/web/sdi/database) · [NASA GISTEMP](https://data.giss.nasa.gov/gistemp/) · [NOAA atmospheric trends](https://gml.noaa.gov/ccgg/trends/)

Dataset suggestions match the learner’s question and project topic against the available catalog. Selecting **Add** saves the reference and makes the dataset active for the next turn. Projects can keep several datasets and switch between them.

**Bring your own data.** Project owners can upload CSV and TSV tables up to 20 MiB, view a row preview and discuss a bounded sample with the assistant. The original is available to the owner when object storage is configured. Kaggle and Hugging Face links save the publisher’s public metadata when available. A gated or unreachable publisher can still be kept as a link. Upload a table to work with its observations. Project uploads and links stay outside the public directory.

For an SDG 12 classroom project, completion or youth literacy rates can help identify where to investigate reusable books. Evaluating whether books improved learning also requires local distribution, use and outcome records.

![Explorer showing a public education indicator](docs/education-explorer.webp)

## Asking a question with files

Select **Attach files** above the send button. Add up to ten PDFs, CSVs, TSVs, text, Markdown, JSON, supported images or audio files per message, up to 20 MiB each. The tray shows each filename and its progress. Open a preview, remove an item with its × button, or retry a failed upload. Image and audio attachments can take longer while the configured provider reads or transcribes them. Files already saved remain accessible in **Source library** when removed from a message.

Every submitted chat message starts a web search and attempts to read relevant public pages. **Research activity** shows actual search, page reading, evidence preparation, generation and save events, with timings and partial failures. The source references distinguish extracted text from search snippets. Reopen the conversation to inspect the same activity or follow an attachment back to its project. Search queries are built from the submitted message. Attached file contents are sent to the configured analysis or inference providers as required.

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
| `HF_TOKEN`                                                                                                | Optional authenticated read of public Hugging Face model metadata                                                                              |
| `MOXIE_SELF_HOSTED_URL`, `MOXIE_SELF_HOSTED_MODEL`, `MOXIE_SELF_HOSTED_API_KEY`                           | Optional private inference server                                                                                                              |
| `APP_ORIGIN`                                                                                              | Canonical public origin for a proxied deployment                                                                                               |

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

The smoke check verifies the public directory, every registered dataset in the catalog, CSV downloads, signed numeric values, source precision, project dataset ownership, file limits, project isolation and notebook persistence. It creates disposable guest data and removes its project. Set `MOXIE_TEST_ORIGIN` to check another local port. To exercise live third-party research, file storage, hosted inference and message replay, run `MOXIE_TEST_CHAT=1 pnpm test:smoke`.

To check the phone layout in Chromium and WebKit, start the app with a populated test database and run the following commands. The browser check creates and removes a guest project. It exercises touch navigation, directory filters, dialog focus and the chat composer with both a shortened window and a simulated on-screen keyboard. Pass `--origin` to test another instance.

```sh
uvx --from 'playwright==1.65.2' playwright install chromium webkit
uv run scripts/test-responsive.py
```

Run `periderm scan --local` from the project root to review reliability, accessibility and deployment concerns. It writes its findings to `.periderm/last-report.md`. Check reported fetch failures at their call sites, where the reader and model fallback logic lives. Public policies describe how the MVP handles notebook data and copyright requests. [Privacy](app/privacy/page.tsx) · [Terms](app/terms/page.tsx)

## Coming next

The roadmap starts with evaluating and hosting the Qwen3-14B fine-tune. The next infrastructure step is an isolated CPU or GPU session a learner can launch from the browser, with quotas, progress, cancellation and saved code, inputs and outputs. A thesis student could then rerun an education analysis and trace each figure back to its job. Longer literature-review jobs and multi-dataset research are planned.

The current MVP supplies dataset inspection, provider-assisted reasoning and study generation. It measures no intervention impact and does not run student code on remote compute. [Design and image credits](DESIGN.md)
