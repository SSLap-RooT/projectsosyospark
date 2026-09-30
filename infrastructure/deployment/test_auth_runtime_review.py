"""Auth runtime review bağlaması: manifest, doğruladığı ağacı tanımlar."""
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import deploy
import detached
import diagnostics

RUNTIME = [
    'apps/api/dist/auth/session.service.js',
    'apps/api/dist/auth/lib/session-token.js',
    'apps/api/dist/auth/lib/session-expiry.js',
]
MANIFEST = 'infrastructure/deployment/auth-runtime-review.json'


def compiled_tree(root, manifest=None):
    """Derlenmiş auth runtime + review manifesti içeren gerçek bir ağaç üretir."""
    for index, relative in enumerate(RUNTIME):
        path = root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('compiled-%d\n' % index)
    reviewed = manifest or {relative: hashlib.sha256((root / relative).read_bytes()).hexdigest()
                            for relative in RUNTIME}
    target = root / MANIFEST
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(reviewed, sort_keys=True))
    return dict(reviewed)


class AuthRuntimeBindingTests(unittest.TestCase):
    def test_binding_accepts_release_whose_manifest_matches_its_own_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            compiled_tree(root)
            detached.auth_runtime_binding(root)

    def test_binding_rejects_manifest_that_does_not_match_its_own_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            reviewed = compiled_tree(root)
            reviewed[RUNTIME[0]] = '0' * 64
            (root / MANIFEST).write_text(json.dumps(reviewed, sort_keys=True))
            with self.assertRaises(diagnostics.Failure) as caught:
                detached.auth_runtime_binding(root)
            self.assertEqual(caught.exception.reason_code, 'AUTH_RUNTIME_UNREVIEWED')
            self.assertNotIn(tmp, str(caught.exception))

    def test_missing_compiled_runtime_is_rejected_not_silently_accepted(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            compiled_tree(root)
            (root / RUNTIME[1]).unlink()
            with self.assertRaises(diagnostics.Failure) as caught:
                detached.auth_runtime_binding(root)
            self.assertEqual(caught.exception.reason_code, 'AUTH_RUNTIME_UNREVIEWED')

    def test_child_token_maps_to_closed_reason_only(self):
        self.assertIn('AUTH_RUNTIME_UNREVIEWED', diagnostics.REASONS)
        self.assertEqual(
            diagnostics.classify(b'AUTH_RUNTIME_UNREVIEWED private-password'),
            'AUTH_RUNTIME_UNREVIEWED')

    def test_event_logger_accepts_the_reason(self):
        stream = io.StringIO()
        detached.Events(stream)('build', 'FAIL',
                                reason_code='AUTH_RUNTIME_UNREVIEWED', exit_code=1)
        self.assertEqual(json.loads(stream.getvalue())['reason_code'], 'AUTH_RUNTIME_UNREVIEWED')

    def test_build_phase_binds_the_new_release(self):
        seen = []
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        with patch.object(detached, 'resource_gate'), \
                patch.object(deploy.Production, 'build', return_value=None), \
                patch.object(detached, 'auth_runtime_binding', side_effect=seen.append):
            ops.build(Path('/fixture/release'))
        self.assertEqual(seen, [Path('/fixture/release')])

    def test_preflight_diagnostic_does_not_bind_candidate_manifest_to_live_dist(self):
        # Adayın manifestini canlı dist ile karşılaştırmak, auth runtime'ını
        # değiştiren hiçbir adayın preflight'ı geçememesi demekti. Bağlama artık
        # yalnızca build zamanında, release'in kendi build'ine karşı yapılır.
        source = Path(__file__).with_name('credential-diagnostic.mjs').read_text()
        self.assertNotIn('assertReviewed', source)
        self.assertNotIn('auth-runtime-review.json', source)


if __name__ == '__main__':
    unittest.main()
