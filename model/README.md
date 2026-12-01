# Moxie models

| Model | Base | Status | Capability | Downloads / mo |
| --- | --- | --- | --- | ---: |
| [Moxie0.1](https://huggingface.co/KingJet999/Moxie0.1) | Qwen2.5-Coder-7B | Published | Text: software development and technical research | 42 |
| [Moxie0.2 preview](https://huggingface.co/KingJet999/Moxie0.2-14B-T4-preview) | Qwen3-14B | Preview published; stable retrain in progress | Text: code, evidence research, SDGs, defensive security | 0 |
| Moxie0.3-VL | Qwen3-VL-8B | **In training** | Vision + text: charts, tables, forms, documents | — |

Download counts are Hugging Face monthly figures as of December 1, 2026.

## Moxie0.3-VL (in training)

Moxie0.3-VL fine-tunes **Qwen3-VL** — a vision-language model — on a free Colab T4 for reading charts, tables, forms and documents. Unlike 0.2, the curriculum needs no external dataset: a deterministic matplotlib renderer produces bar, line, scatter, pie, table and form figures with exact answers, plus identity and evidence text rows. [Training notebook](./Moxie_0.3.0_T4_Vision_QLoRA_Training.ipynb) · [Release notebook](./Moxie_0.3.0_Release.ipynb)

| Training profile | Base | Training window | LoRA rank | Hardware |
| ---------------- | ---- | --------------: | --------: | -------- |
| `4B` (fallback)  | Qwen3-VL-4B  |           1,280 |        16 | Free T4  |
| `8B` (default)   | Qwen3-VL-8B  |           1,280 |        16 | Free T4  |

Set `FINETUNE_VISION = True` on a larger GPU to also adapt the vision encoder; the default trains language layers only. Export produces two files: the Q4_K_M language GGUF and an F16 `mmproj` projector. Ollama attaches the projector through a two-`FROM` Modelfile (`FROM` the GGUF, then `FROM` the mmproj). The release notebook evaluates 47 held-out cases — 36 unseen synthetic charts plus evidence, security, research and identity checks — against the same-size `unsloth/Qwen3-VL` Q4_K_M baseline, then publishes both files with dual checksums.

```text
MyDrive/Moxie/releases/moxie-0.3.0/8B/run-01/
  Moxie0.3-VL-8B-Instruct-Visual-Research-and-Development-Q4_K_M.gguf
  mmproj-Moxie0.3-VL-8B-F16.gguf
```

## Start Moxie0.2 on a free Colab T4

Upload the training notebook to Google Colab, choose the T4 GPU runtime, enable notebook access to the Colab secret `HF_TOKEN`, and run sections 1–8. Keep the profile and run name for the release notebook. [Training notebook](./Moxie_0.2.0_T4_QLoRA_Training.ipynb) · [Release notebook](./Moxie_0.2.0_Release.ipynb)

| Training profile | Base      | Training window | LoRA rank | Hardware                           |
| ---------------- | --------- | --------------: | --------: | ---------------------------------- |
| `8B` (default)   | Qwen3-8B  |           1,024 |        16 | Free T4                            |
| `14B-T4`         | Qwen3-14B |             768 |         8 | T4 capacity trial                  |
| `14B`            | Qwen3-14B |           2,048 |        16 | Approximately 24 GiB GPU or larger |
| `32B`            | Qwen3-32B |           2,048 |        16 | Approximately 48 GiB GPU or larger |

The `14B-T4` profile produced the published preview `KingJet999/Moxie0.2-14B-T4-preview` (91/117 on the acceptance suite; `overall_correct`, `per_suite` and `critical_cases` gates open). The stable retrain uses the `14B` profile on a larger GPU. [Preview model card](https://huggingface.co/KingJet999/Moxie0.2-14B-T4-preview)

Moxie0.1 starts from the 7.61B-parameter Qwen2.5-Coder instruction model. Qwen3-8B has 8.2B parameters and broader instruction and reasoning training. Moxie0.2 uses Qwen3’s non-thinking chat mode consistently for fine-tuning and release. Four-bit weights reduce the memory needed to load a model. Fine-tuning also needs activations, gradients and optimizer state. To try 14B, set `PROFILE = "14B-T4"` and run only sections **1–2** first. Section 2 measures full-window forward and backward passes plus an 8-bit optimizer update before downloading training data, then restores the original adapter weights. If the section 2 training probe runs out of GPU memory, restart and try `8B`. If training already finished, keep the original profile for export. [Qwen2.5-Coder-7B](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) · [Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B) · [Qwen3-14B](https://huggingface.co/Qwen/Qwen3-14B)

The curriculum includes the ten programming languages in GitHub’s 2026 contributor chart, 54 research fields and the 17 UN Sustainable Development Goals. Section 3 maps all 29 distinct requested dataset links. Supported sources contribute bounded summaries of real records, including detection metrics, class balance and feature measurements. The manifest identifies the license, revision or file fingerprint, projected fields, actual split counts, and why any source was skipped. Exercism reference solutions and World Bank observations supplement the authored tasks when available. Review the printed counts before training. [GitHub Octoverse](https://github.blog/news-insights/octoverse/octoverse-commits-pushes-reach-new-highs-in-2026-as-developers-build-with-agents/) · [UN goals](https://sdgs.un.org/goals)

The default GGUF lands at this path in Google Drive.

```text
MyDrive/Moxie/releases/moxie-0.2.0/8B/run-01/Moxie0.2-8B-Instruct-Research-and-Development-Q4_K_M.gguf
```

If training disconnects, reopen with the same profile and run name. The training notebook resumes from its last completed Drive checkpoint. Section 8 normally reuses the model in GPU memory and verifies its restored adapter against Drive.

**Recover a completed 14B run after an export CUDA out-of-memory error.** In Colab choose **Runtime → Restart session**, select the exact training `PROFILE` and `RUN`, then run training sections **1, 2 and 8**. Section 1 prints the run directory. Section 2 should print `Completed adapter receipt found on Drive`. If it starts the training probe, stop and check that `training.json` is in the selected Drive directory. Section 8 loads the saved adapter in the fresh session and prints the branded GGUF path and SHA-256. Its scratch figure measures disk space, while the CUDA figure measures GPU memory.

Open the release notebook in Colab with the same profile and run name. Run sections **1–4** to compare both exact Q4_K_M files in Ollama. The **117 cases** cover code tracing and short expressions, research measurements, SDGs, evidence handling, defensive security and identity. The report includes each prompt, expected result, raw response, both models’ scores and the project’s stability criteria. If it passes, enable `PUBLISH` in section **5** to upload the branded GGUF, model card, sources, checksums, report and Ollama settings. The successful upload prints the public Hub URL and verified `ollama run` command. Drive retains `Moxie0.2.model.json` with the measured parameter count and evaluation status.

## Moxie0.1

Moxie0.1 is King Jethro’s instruction-tuned language model for software development and technical research. Its Qwen2.5-Coder-7B-Instruct base has 7.61 billion parameters. The November QLoRA run trained 40,370,176 adapter parameters and saved the merged Q4_K_M export to Google Drive. [Base model specifications](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) · [Training notebook](./Moxie_0.1.0_T4_QLoRA_Training.ipynb)

The release filename is `Moxie0.1-7B-Instruct-Research-and-Development-Q4_K_M.gguf`. The companion `Moxie0.1.model.json` and Hugging Face model card identify the base model, parameter class, fine-tuning method, intended use and quantization.

## Release the completed Colab run

Upload the **release notebook** to Colab, select a **CPU** runtime, and choose **Runtime → Run all**. This notebook works with the saved weights. [Moxie release notebook](./Moxie_0.1.0_Release.ipynb)

1. **Section 1** mounts the Google account used for training. The original export log gives this path in My Drive.

   ```text
   Moxie/releases/moxie-0.1.0/gguf_gguf/Qwen2.5-Coder-7B-Instruct.Q4_K_M.gguf
   ```

2. **Section 2** renames the Qwen-named file in its Drive folder, prints its final path, size and SHA-256, and writes the model information JSON and `Modelfile.moxie` beside it. The rename reuses the existing weights and disk space. If you moved the file, enter its path in `GGUF_OVERRIDE` in section 1 and rerun both sections.
3. **Section 3** opens the GGUF on CPU and generates an introduction. It scores four held-out tasks covering source selection, experiment analysis, insufficient evidence and debugging. Drive retains the prompts, actual answers and scores in `gguf_evaluation.json`.
4. **Section 4** publishes the experimental preview to `YOUR-HF-USERNAME/Moxie0.1`. Add a Hugging Face write token to the Colab secret `HF_TOKEN` and enable notebook access, or use the masked prompt. The model card reports how many responses passed the original standalone-JSON check and how many had the correct fields in their leading JSON object. It uses the saved responses for both counts. The cell uploads the branded GGUF, model information, card, original evaluation, checksum, upstream license and Ollama settings. After checking the publicly visible weight against the Drive checksum, it prints the listing URL and exact run command.

If Colab disconnects after evaluation, rerun release sections **1, 2 and 4** with the same file. If the GGUF itself is missing and `MyDrive/Moxie/releases/moxie-0.1.0/adapter/` is present, open the **training notebook**, select a T4, and run sections **1, 2, 3 and 12** to regenerate it from the saved adapter. Then open the release notebook again. [Training notebook](./Moxie_0.1.0_T4_QLoRA_Training.ipynb) · [Colab](https://colab.research.google.com/) · [Hugging Face access tokens](https://huggingface.co/settings/tokens)

## Run Moxie

After publication, replace `YOUR-HF-USERNAME` with the account printed by release section 4.

```sh
ollama run hf.co/YOUR-HF-USERNAME/Moxie0.1:Q4_K_M
```

For an offline import, copy the GGUF and its adjacent `Modelfile.moxie` from Drive into one directory, then run these commands there.

```sh
ollama create moxie0.1 -f Modelfile.moxie
ollama run moxie0.1
```

For a separate listing on ollama.com, sign in to your Ollama account, link your public key as described in the sharing guide, and publish the local model under your username. [Running Hugging Face models with Ollama](https://huggingface.co/docs/hub/en/ollama) · [Ollama model sharing](https://docs.ollama.com/import#sharing-your-model-on-ollamacom)

```sh
ollama cp moxie0.1 YOUR-OLLAMA-USERNAME/moxie0.1
ollama push YOUR-OLLAMA-USERNAME/moxie0.1
```

## Training and research

The project dataset contains 2,930 conversations, including 137 categorized as Research AI. The builder generates engineering tasks and answers, checks their format and selected code syntax, and adds authored identity and creator examples. The notebook can mix these with up to 1,000 public Magicoder examples. Its T4 training path saves checkpoints to Drive every 40 steps. [Dataset manifest](./moxie_manifest.json) · [Dataset builder](./build_moxie_dataset.py)

For research questions, give Moxie the documents or measurements you want it to use. The distributed GGUF takes text as input. Live source retrieval and running experiments require tools supplied by the application. The release checks measure performance on four specific tasks. Their individual results are available on the model page once published.

The Debian desktop and ISO builder are a separate project in this workspace. [Moxie OS](./moxie-os/README.md)
