import hashlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from importlib.machinery import ModuleSpec
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]


def notebook_code(filename):
    notebook = json.loads((ROOT / filename).read_text())
    return {
        cell["id"]: "".join(cell["source"])
        for cell in notebook["cells"]
        if cell["cell_type"] == "code"
    }


RELEASE = notebook_code("Moxie_0.1.0_Release.ipynb")
TRAINING = notebook_code("Moxie_0.1.0_T4_QLoRA_Training.ipynb")


class ModelReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.workspace = Path(temp.name)
        self.state = {"test_workspace": self.workspace}
        # Substitute only the Drive mount. Run the subsequent notebook cells as written.
        setup = RELEASE["89852f6c"].replace(
            "USE_GOOGLE_DRIVE = True", "USE_GOOGLE_DRIVE = False"
        )
        self.run_cell(setup.replace('Path("/content/moxie")', "test_workspace"))
        self.output = self.state["OUTPUT_DIR"]
        self.raw_quant = (
            self.output / "gguf_gguf" / "Qwen2.5-Coder-7B-Instruct.Q4_K_M.gguf"
        )
        self.quant = self.raw_quant.with_name(
            "Moxie0.1-7B-Instruct-Research-and-Development-Q4_K_M.gguf"
        )

    def run_cell(self, source):
        with redirect_stdout(io.StringIO()) as output:
            exec(source, self.state)
        return output.getvalue()

    def write_fixture(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"GGUF unit test fixture")

    def prepare(self):
        self.write_fixture(self.raw_quant)
        self.run_cell(RELEASE["5a020839"])

    def test_both_notebooks_use_the_same_drive_and_ollama_code(self):
        for key in ["89852f6c", "5a020839"]:
            self.assertEqual(TRAINING[key], RELEASE[key])

    def test_both_unsloth_layouts_ignore_intermediate_f16(self):
        self.write_fixture(self.output / "gguf" / "base.F16.gguf")
        self.run_cell(RELEASE["5a020839"])
        self.assertIsNone(self.state["gguf_path"])
        self.quant.parent.mkdir()
        upstream_file = self.quant.with_name("Modelfile")
        upstream_file.write_text(
            f'# exporter template\nFROM "./{self.raw_quant.name}"\nPARAMETER top_p 0.9\n'
        )
        self.prepare()
        self.assertEqual(self.state["gguf_path"], self.quant)
        self.assertFalse(self.raw_quant.exists())
        self.assertIn(self.quant.name, self.state["local_modelfile"].read_text())
        self.assertEqual(
            upstream_file.read_text(),
            f'# exporter template\nFROM "./{self.quant.name}"\nPARAMETER top_p 0.9\n',
        )
        info = json.loads(self.quant.with_name("Moxie0.1.model.json").read_text())
        self.assertEqual(
            (info["name"], info["filename"], info["base_parameters_billions"]),
            ("Moxie0.1", self.quant.name, 7.61),
        )
        self.assertEqual(
            info["november_colab_run"]["trainable_adapter_parameters"], 40_370_176
        )
        self.state["GGUF_OVERRIDE"] = self.raw_quant.relative_to(self.output)
        self.run_cell(RELEASE["5a020839"])
        self.assertEqual(self.state["gguf_path"], self.quant)
        self.state["GGUF_OVERRIDE"] = ""
        legacy = self.output / "gguf" / "unsloth.Q4_K_M.gguf"
        self.quant.rename(legacy)
        self.run_cell(RELEASE["5a020839"])
        self.assertEqual(self.state["gguf_path"], legacy.with_name(self.quant.name))
        self.assertIn(self.quant.name, legacy.with_name("Modelfile").read_text())
        self.assertEqual(
            self.state["gguf_sha256"],
            hashlib.sha256(b"GGUF unit test fixture").hexdigest(),
        )

    def test_same_name_collision_preserves_distinct_weights_and_accepts_an_identical_retry(
        self,
    ):
        self.prepare()
        self.raw_quant.write_bytes(b"GGUF different weights")
        with self.assertRaisesRegex(FileExistsError, "Different weights"):
            self.run_cell(RELEASE["5a020839"])
        self.assertEqual(self.quant.read_bytes(), b"GGUF unit test fixture")
        self.assertEqual(self.raw_quant.read_bytes(), b"GGUF different weights")
        self.write_fixture(self.raw_quant)
        self.run_cell(RELEASE["5a020839"])
        self.assertFalse(self.raw_quant.exists())
        self.assertEqual(self.state["gguf_path"], self.quant)

    def test_multiple_quants_require_selection_and_bad_headers_fail(self):
        self.prepare()
        self.write_fixture(self.output / "gguf" / "another.q4_k_m.gguf")
        with self.assertRaisesRegex(ValueError, "GGUF_OVERRIDE"):
            self.run_cell(RELEASE["5a020839"])
        self.state["GGUF_OVERRIDE"] = self.quant.relative_to(self.output)
        self.run_cell(RELEASE["5a020839"])
        self.assertEqual(self.state["gguf_path"], self.quant)
        self.quant.write_bytes(b"truncated")
        with self.assertRaisesRegex(ValueError, "header"):
            self.run_cell(RELEASE["5a020839"])

    def test_override_preserves_explicitly_named_f16_intermediate(self):
        intermediate = self.quant.with_name("Qwen2.5-Coder-7B-Instruct.F16.gguf")
        self.write_fixture(intermediate)
        self.state["GGUF_OVERRIDE"] = intermediate
        with self.assertRaisesRegex(ValueError, "labelled F16"):
            self.run_cell(RELEASE["5a020839"])
        self.assertTrue(intermediate.exists())
        self.assertFalse(self.quant.exists())

    def test_export_after_disconnect_loads_saved_adapter(self):
        adapter = self.output / "adapter"
        adapter.mkdir()
        (adapter / "adapter_config.json").write_text("{}")
        model = Mock()
        model.save_pretrained_gguf.side_effect = lambda *a, **kw: self.write_fixture(
            self.raw_quant
        )
        load = Mock(return_value=(model, "tokenizer"))
        module = SimpleNamespace(
            FastLanguageModel=SimpleNamespace(from_pretrained=load)
        )
        with patch.dict(sys.modules, {"unsloth": module}):
            self.run_cell(TRAINING["1a75cdde"])
        self.assertEqual(load.call_args.kwargs["model_name"], str(adapter))
        model.save_pretrained_gguf.assert_called_once_with(
            str(self.output / "gguf"), "tokenizer", quantization_method="q4_k_m"
        )
        self.assertEqual(self.state["exported"], self.quant)

    def test_rd_scores_use_evidence_and_record_incorrect_answers(self):
        self.prepare()
        self.run_cell(RELEASE["a17ee6ee"])
        score = self.state["score_response"]
        self.assertTrue(
            score('```json\n{"median_drop_ms": 20}\n```', {"median_drop_ms": 20})
        )
        self.assertFalse(score("{}", {"account_accessed": None}))
        self.assertFalse(
            score('{"account_accessed": false}', {"account_accessed": None})
        )
        model = Mock()
        model.metadata = {
            "general.architecture": "qwen2",
            "general.file_type": "15",
            "tokenizer.chat_template": "fixture",
        }
        answers = [
            "Fixture introduction",
            '{"workers":12,"source":"B"}',
            '{"median_drop_ms":40}',
            '{"account_accessed":null}',
            '{"exception":"ReferenceError"}',
        ]
        model.create_chat_completion.side_effect = [
            {"choices": [{"message": {"content": answer}}]} for answer in answers
        ]
        runtime = ModuleType("llama_cpp")
        runtime.__spec__ = ModuleSpec("llama_cpp", loader=None)
        runtime.__version__ = "fixture"
        runtime.Llama = Mock(return_value=model)
        with patch.dict(sys.modules, {"llama_cpp": runtime}):
            self.run_cell(RELEASE["rd-gguf-inference"])
        report = json.loads((self.output / "gguf_evaluation.json").read_text())
        self.assertEqual((report["passed"], report["total"]), (3, 4))
        self.assertEqual(report["sha256"], self.state["gguf_sha256"])
        self.assertEqual(report["results"][1]["answer"], answers[2])
        model.close.assert_called_once()

    @unittest.skipUnless(
        importlib.util.find_spec("huggingface_hub"), "requires huggingface_hub"
    )
    def test_publication_verifies_actual_commit_bytes_and_uses_public_files_only(self):
        self.prepare()
        digest = self.state["gguf_sha256"]
        # All four completions have trailing prose. Two leading objects are correct.
        cases = [
            (
                "source_selection",
                {"workers": 12, "source": "B"},
                {"workers": 12, "source": "B"},
            ),
            ("experiment_analysis", {"median_drop_ms": 20}, {"median_drop_ms": 8}),
            (
                "insufficient_evidence",
                {"account_accessed": None},
                {"account_accessed": None},
            ),
            (
                "javascript_debugging",
                {"exception": "ReferenceError"},
                {"exception": "TypeError"},
            ),
        ]
        results = [
            dict(
                task=name,
                expected=expected,
                passed=False,
                answer=f"```json\n{json.dumps(actual)}\n```\n\nExplanation mentions {expected}.",
            )
            for name, expected, actual in cases
        ]
        (self.output / "gguf_evaluation.json").write_text(
            json.dumps(
                {
                    "system": self.state["PUBLIC_SYSTEM"],
                    "sha256": digest,
                    "runtime": "fixture",
                    "passed": 0,
                    "total": 4,
                    "results": results,
                }
            )
        )
        license_file = self.workspace / "LICENSE"
        license_file.write_text("fixture upstream license")
        (self.output / "private-training.log").write_text("training-only fixture")
        signed_in, anonymous = Mock(), Mock()
        signed_in.whoami.return_value = {"name": "test-author"}
        signed_in.model_info.return_value.private = False
        signed_in.create_commit.return_value = SimpleNamespace(
            oid="fixture-commit", commit_url="fixture-url"
        )
        remote = SimpleNamespace(
            size=self.quant.stat().st_size, lfs=SimpleNamespace(sha256=digest)
        )
        anonymous.get_paths_info.return_value = [remote]
        with (
            patch(
                "huggingface_hub.HfApi",
                side_effect=lambda token: anonymous if token is False else signed_in,
            ),
            patch("huggingface_hub.hf_hub_download", return_value=str(license_file)),
            patch("huggingface_hub.get_token", return_value="fixture"),
        ):
            result = self.run_cell(RELEASE["hf-publish"])
            name = self.state["PUBLIC_FILENAME"]
            self.assertIn("ollama run hf.co/test-author/Moxie0.1:Q4_K_M", result)
            published = {
                op.path_in_repo: op
                for op in signed_in.create_commit.call_args.kwargs["operations"]
            }
            self.assertEqual(published[name].upload_info.sha256.hex(), digest)
            self.assertIn(name.encode(), published["Modelfile"].path_or_fileobj)
            self.assertEqual(
                set(published),
                {
                    name,
                    "Moxie0.1.model.json",
                    "README.md",
                    "LICENSE-QWEN",
                    "system",
                    "params",
                    "Modelfile",
                    "SHA256SUMS",
                    "gguf_evaluation.json",
                },
            )
            self.assertIn(b"# Moxie0.1", published["README.md"].path_or_fileobj)
            self.assertIn(b"7.61 billion", published["README.md"].path_or_fileobj)
            card = published["README.md"].path_or_fileobj.decode()
            self.assertIn("**0/4** responses met the original check", card)
            self.assertIn("**2/4** responses contained the expected values", card)
            self.assertIn("| javascript debugging | Miss | Miss |", card)
            self.assertIn("| insufficient evidence | Miss | Pass |", card)
            self.assertEqual(
                json.loads(
                    Path(published["gguf_evaluation.json"].path_or_fileobj).read_text()
                )["results"],
                results,
            )
            anonymous.get_paths_info.assert_called_once_with(
                "test-author/Moxie0.1", [name], revision="fixture-commit"
            )
            remote.lfs.sha256 = "wrong"
            with self.assertRaisesRegex(RuntimeError, "verification"):
                self.run_cell(RELEASE["hf-publish"])
            self.quant.write_bytes(b"GGUF changed between cells")
            signed_in.create_commit.reset_mock()
            with self.assertRaisesRegex(ValueError, "changed after evaluation"):
                self.run_cell(RELEASE["hf-publish"])
            signed_in.create_commit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
