"""Negative checks against disposable copies. Run python -B eval/audit_test.py."""
import contextlib
import io
import json
import shutil
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

import audit


class CorpusAuditTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "T7-timorion"
        shutil.copytree(audit.ROOT / self.folder.name, self.folder)

    def rejects(self, filename, change):
        path = self.folder / filename
        before = audit.read(path)
        after = change(before)
        self.assertNotEqual(before, after)
        path.write_bytes(after.encode())
        with self.assertRaises(AssertionError):
            audit.audit(self.folder, 8)

    def test_rejects_syntax_in_intent(self):
        self.rejects("intent.md", lambda s: s + " {{bind:result}}")

    def test_rejects_wrong_sign_without_using_manifest(self):
        def invert(text):
            oracle = json.loads(text)
            oracle["claims"][0]["value"] *= -1
            return json.dumps(oracle)
        self.rejects("oracle.json", invert)

    def test_rejects_stale_target_without_using_manifest(self):
        def stale(text):
            edit = json.loads(text)
            edit["revisedValue"] = 0
            return json.dumps(edit)
        self.rejects("mutations.json", stale)

    def test_rejects_unlisted_answer_sheet(self):
        root = self.folder.parent / "benchmarks"
        shutil.copytree(audit.ROOT, root)
        shutil.copy2(self.folder / "oracle.json", root / "extra.json")
        with patch.object(audit, "ROOT", root), patch.object(audit, "MANIFEST", root / "MANIFEST.sha256"):
            with contextlib.redirect_stderr(io.StringIO()), self.assertRaisesRegex(AssertionError, "manifest"):
                audit.main([])

    def test_rejects_bad_source_join_even_with_updated_checksums(self):
        folder = self.folder.parent / "T12-fisheries"
        shutil.copytree(audit.ROOT / folder.name, folder)
        path = folder / "data" / "2024.geojson"
        old = audit.digest(path)
        document = json.loads(audit.read(path))
        a, b = document["features"][:2]
        a["geometry"], b["geometry"] = b["geometry"], a["geometry"]
        path.write_bytes(json.dumps(document).encode())
        note = folder / "DATA_PROVENANCE.md"
        note.write_bytes(audit.read(note).replace(old, audit.digest(path)).encode())
        with self.assertRaises(AssertionError):
            audit.audit(folder, 6)

    def test_rejects_bad_polygon_join_even_with_updated_checksums(self):
        folder = self.folder.parent / "T19-forests"
        shutil.copytree(audit.ROOT / folder.name, folder)
        path = folder / "data" / "2023.geojson"
        old = audit.digest(path)
        document = json.loads(audit.read(path))
        a, b = document["features"][:2]
        a["geometry"], b["geometry"] = b["geometry"], a["geometry"]
        path.write_bytes(json.dumps(document).encode())
        note = folder / "DATA_PROVENANCE.md"
        note.write_bytes(audit.read(note).replace(old, audit.digest(path)).encode())
        with self.assertRaises(AssertionError):
            audit.audit(folder, 6)


if __name__ == "__main__":
    unittest.main()
