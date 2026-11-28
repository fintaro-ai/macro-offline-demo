"""Exercise exports using real Git objects and the installed secret scanner."""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import sys
from unittest.mock import patch
import unittest

SCRIPT = Path(__file__).with_name('export_source.py')



class ExportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.repo = self.root / 'source'
        self.repo.mkdir()
        self.git('init', '-q')
        self.git('config', 'user.name', 'Fixture')
        self.git('config', 'user.email', 'fixture@example.com')
        (self.repo / 'LICENSE.txt').write_text('Copyright 2026 Fixture <fixture@example.com>\n')
        (self.repo / 'main.rs').write_text('fn main() {}\n')
        (self.repo / 'README.md').write_text('Upstream copyright and build instructions\n')
        (self.repo / 'Backlog.md').write_text('private notes\n')
        (self.repo / '.gitleaks.toml').write_text('[extend]\nuseDefault = true\n')
        self.denylist = self.root / 'denylist'
        self.denylist.write_text('private\\.example\\.invalid\nExample Customer\n')
        self.denylist.chmod(0o600)
        self.commit()
        self.deploy = self.root / 'deploy'
        self.deploy.mkdir()
        subprocess.run(['git', '-C', str(self.deploy), 'init', '-q'], check=True)
        # Load the reviewed inventory for fixture setup; assertions exercise the
        # exported bytes and security boundaries, not this mapping.
        import runpy
        inventory = runpy.run_path(str(SCRIPT))['DEPLOY_FILES']
        for name in inventory:
            path = self.deploy / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('# build input\n')
        subprocess.run(['git', '-C', str(self.deploy), 'add', '.'], check=True)
        subprocess.run(['git', '-C', str(self.deploy), '-c', 'user.name=Fixture',
                        '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture'], check=True)

    def git(self, *args):
        return subprocess.check_output(['git', '-C', str(self.repo), *args], stderr=subprocess.PIPE).decode().strip()

    def commit(self):
        self.git('add', '--', '.')
        self.git('commit', '-qm', 'fixture')

    def export(self, *extra):
        return subprocess.run(['python3', str(SCRIPT), '--source-repo', str(self.repo),
                               '--source-ref', 'HEAD', '--output', str(self.root / 'export'),
                               '--denylist', str(self.denylist), '--deploy-repo', str(self.deploy),
                               '--deploy-ref', 'HEAD', *extra],
                              capture_output=True, text=True)

    def test_snapshot_preserves_license_and_manifest_checksums(self):
        result = self.export()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        tree = self.root / 'export'
        self.assertTrue((tree / 'manifest.json').exists(), 'successful export must produce a manifest')
        manifest = json.loads((tree / 'manifest.json').read_text())
        self.assertEqual(manifest['source_commit'], self.git('rev-parse', 'HEAD'))
        self.assertFalse((tree / '.git').exists())
        self.assertFalse((tree / 'Backlog.md').exists())
        self.assertEqual((tree / 'LICENSE.txt').read_bytes(), (self.repo / 'LICENSE.txt').read_bytes())
        self.assertEqual((tree / 'README.upstream.md').read_bytes(), (self.repo / 'README.md').read_bytes())
        for entry in manifest['files']:
            self.assertEqual(entry['sha256'], hashlib.sha256((tree / entry['path']).read_bytes()).hexdigest())
        self.assertTrue(manifest['checks_passed'])

    def test_denylist_fails_without_printing_value(self):
        (self.repo / 'main.rs').write_text('// private.example.invalid\n')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 1)
        self.assertIn('\"main.rs\": denylist:1', result.stdout)
        self.assertNotIn('private.example.invalid', result.stdout + result.stderr)
        manifest = json.loads((self.root / 'export/manifest.json').read_text())
        self.assertFalse(manifest['checks_passed'])

    def test_missing_denylist_creates_no_export(self):
        self.denylist.unlink()
        result = self.export()
        self.assertEqual(result.returncode, 2)
        self.assertFalse((self.root / 'export').exists())

    def test_external_symlink_is_rejected(self):
        (self.repo / 'escape').symlink_to('/etc/passwd')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 2)
        self.assertNotIn('root:', result.stdout + result.stderr)

    def test_email_and_large_binary_fail(self):
        (self.repo / 'data.bin').write_bytes(b'\0' * (10 * 1024 * 1024 + 1))
        (self.repo / 'main.rs').write_text('// user@example.com\n')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 1)
        self.assertIn('\"data.bin\": large-binary', result.stdout)
        self.assertIn('\"main.rs\": email', result.stdout)
        self.assertNotIn('user@example.com', result.stdout + result.stderr)

    def test_dirty_worktree_cannot_change_snapshot(self):
        (self.repo / 'main.rs').write_text('private.example.invalid')
        result = self.export()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual((self.root / 'export/main.rs').read_text(), 'fn main() {}\n')

    def test_gitleaks_rejects_secret_without_printing_it(self):
        secret = 'AKIA' + 'IOSFODNN7EXAMPLE'
        (self.repo / 'credentials.txt').write_text('aws_access_key_id = "' + secret + '"\n')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 1)
        self.assertIn('\"credentials.txt\": gitleaks:', result.stdout)
        self.assertNotIn(secret, result.stdout + result.stderr)

    def test_existing_destination_is_untouched(self):
        out = self.root / 'export'
        out.mkdir()
        (out / 'keep').write_text('keep')
        result = self.export()
        self.assertEqual(result.returncode, 2)
        self.assertEqual((out / 'keep').read_text(), 'keep')

    def test_private_license_requires_review_before_any_output(self):
        directory = self.repo / 'reports'
        directory.mkdir()
        (directory / 'NOTICE').write_text('Copyright Fixture\n')
        (directory / 'private.md').write_text('private notes\n')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
        self.assertFalse((self.root / 'export').exists())
        self.assertIn('excluded source license requires inventory review', result.stderr)

    def test_missing_deploy_input_fails_before_output(self):
        path = next(self.deploy.rglob('*.Dockerfile'))
        path.unlink()
        subprocess.run(['git', '-C', str(self.deploy), 'add', '-u'], check=True)
        subprocess.run(['git', '-C', str(self.deploy), '-c', 'user.name=Fixture',
                        '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture'], check=True)
        result = self.export()
        self.assertEqual(result.returncode, 2)
        self.assertFalse((self.root / 'export').exists())

    def test_scanner_failure_leaves_manifest_unapproved(self):
        import shutil
        tools = self.root / 'tools'
        tools.mkdir()
        (tools / 'python3').symlink_to(sys.executable)
        (tools / 'git').symlink_to(shutil.which('git'))
        scanner = tools / 'gitleaks'
        scanner.write_text('#!/bin/sh\nexit 2\n')
        scanner.chmod(0o755)
        with patch.dict('os.environ', {'PATH': str(tools)}):
            result = self.export()
        self.assertEqual(result.returncode, 2)
        manifest = json.loads((self.root / 'export/manifest.json').read_text())
        self.assertFalse(manifest['checks_passed'])

    def test_executable_mode_is_preserved(self):
        path = self.repo / 'build.sh'
        path.write_text('#!/bin/sh\nexit 0\n')
        path.chmod(0o755)
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual((self.root / 'export/build.sh').stat().st_mode & 0o777, 0o755)

    def test_denylist_inside_repository_is_rejected(self):
        local = self.repo / 'local-denylist.txt'
        local.write_bytes(self.denylist.read_bytes())
        local.chmod(0o600)
        result = self.export('--denylist', str(local))
        self.assertEqual(result.returncode, 2)
        self.assertFalse((self.root / 'export').exists())

    def test_package_symlink_cannot_rewrite_license(self):
        (self.repo / 'LICENSE.txt').write_text('Copyright $(git rev-parse --short HEAD)\n')
        directory = self.repo / 'apps/web'
        directory.mkdir(parents=True)
        (directory / 'package.json').symlink_to('../../LICENSE.txt')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 2)
        self.assertEqual((self.root / 'export/LICENSE.txt').read_bytes(), (self.repo / 'LICENSE.txt').read_bytes())

    def test_license_substrings_cannot_bypass_checks_or_exclusions(self):
        (self.repo / 'license_service.rs').write_text('// user@example.com\n')
        (self.repo / 'reports').mkdir()
        (self.repo / 'reports/noticeboard.md').write_text('private notes\n')
        (self.deploy / 'build/release-notice-internal.md').write_text('private notes\n')
        self.commit()
        subprocess.run(['git', '-C', str(self.deploy), 'add', '.'], check=True)
        subprocess.run(['git', '-C', str(self.deploy), '-c', 'user.name=Fixture',
                        '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture'], check=True)
        result = self.export()
        self.assertEqual(result.returncode, 1)
        self.assertIn('"license_service.rs": email', result.stdout)
        self.assertFalse((self.root / 'export/reports/noticeboard.md').exists())
        self.assertFalse((self.root / 'export/release-build/build/release-notice-internal.md').exists())

    def test_license_bait_cannot_escape_private_roots_or_deploy_inventory(self):
        source_names = ['reports/license-review.md', '.claude/AUTHORS',
                        'evidence/license-audit.md', 'reports/NOTICE']
        deploy_names = ['evidence/license-audit.md', 'env/prod.license',
                        'env/LICENSE_KEYS.txt', 'k8s/NOTICE', 'overlays/test/COPYING',
                        'backups/licenses_2026.txt', 'scripts/third-party-notices.md',
                        'proposals/test-LICENSE.md', 'build/LICENSE']
        import shutil
        for repo, names in [(self.repo, source_names), (self.deploy, deploy_names)]:
            for name in names:
                with self.subTest(repository=repo.name, path=name):
                    path = repo / name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_text('Private note: user@example.com\n')
                    subprocess.run(['git', '-C', str(repo), 'add', '.'], check=True)
                    subprocess.run(['git', '-C', str(repo), '-c', 'user.name=Fixture',
                                    '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture'], check=True)
                    result = self.export()
                    tree = self.root / 'export'
                    prefix = tree if repo == self.repo else tree / 'release-build'
                    self.assertFalse((prefix / name).exists(), result.stdout + result.stderr)
                    self.assertIn(result.returncode, {0, 2})
                    self.assertNotIn('user@example.com', result.stdout + result.stderr)
                    if tree.exists():
                        manifest = json.loads((tree / 'manifest.json').read_text())
                        self.assertTrue(manifest['checks_passed'])
                        shutil.rmtree(tree)
                    path.unlink()
                    subprocess.run(['git', '-C', str(repo), 'add', '-u'], check=True)
                    subprocess.run(['git', '-C', str(repo), '-c', 'user.name=Fixture',
                                    '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture'], check=True)

    def test_license_email_exception_only_covers_attribution(self):
        (self.repo / 'LICENSE.txt').write_text(
            'Copyright 2026 Fixture <fixture@example.com>\nPrivate note: user@example.com\n')
        (self.repo / 'main.rs').write_text(
            '// copyright check: user@example.com\n'
            '"copyright_contact": "user@example.com"\n')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 1)
        self.assertIn('"LICENSE.txt": email', result.stdout)
        self.assertIn('"main.rs": email', result.stdout)
        self.assertEqual((self.root / 'export/LICENSE.txt').read_bytes(),
                         (self.repo / 'LICENSE.txt').read_bytes())

    def test_private_path_is_not_printed_or_written_to_manifest(self):
        (self.repo / 'Example Customer.txt').write_text('source input\n')
        self.commit()
        result = self.export()
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn('Example Customer', result.stdout + result.stderr)
        self.assertFalse((self.root / 'export').exists())
        self.assertIn('denylist:2', result.stderr)

    def test_prefixed_deploy_path_is_checked_before_output(self):
        with self.denylist.open('a') as stream:
            stream.write('^release-build/build/frontend\n')
        result = self.export()
        self.assertEqual(result.returncode, 2)
        self.assertFalse((self.root / 'export').exists())
        self.assertIn('path-sha256:', result.stderr)
        self.assertIn('denylist:3', result.stderr)
        self.assertNotIn('release-build/build/frontend', result.stdout + result.stderr)

    def test_deploy_sanitization_retains_copyright_and_records_transformation(self):
        path = self.deploy / 'build/frontend/build-web.sh'
        original = '// Copyright Fixture private.example.invalid\nregistry=private.example.invalid\n'
        path.write_text(original)
        subprocess.run(['git', '-C', str(self.deploy), 'add', '.'], check=True)
        subprocess.run(['git', '-C', str(self.deploy), '-c', 'user.name=Fixture',
                        '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture'], check=True)
        result = self.export()
        self.assertEqual(result.returncode, 1, 'retained copyright still matches the denylist')
        name = 'release-build/build/frontend/build-web.sh'
        self.assertEqual((self.root / 'export' / name).read_text(),
                         '// Copyright Fixture private.example.invalid\nregistry=example.invalid\n')
        manifest = json.loads((self.root / 'export/manifest.json').read_text())
        self.assertIn(name, manifest['transformed'])
        self.assertFalse(manifest['checks_passed'])
        self.assertEqual(path.read_text(), original)

    def test_nix_guest_build_guide_is_preserved(self):
        directory = self.repo / 'nix/macro-box/files/etc/claude-code'
        directory.mkdir(parents=True)
        (directory / 'CLAUDE.md').write_text('Guest runtime instructions\n')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        path = self.root / 'export/nix/macro-box/files/etc/claude-code/CLAUDE.md'
        self.assertTrue(path.is_file())
        self.assertEqual(path.read_text(), 'Guest runtime instructions\n')

    def test_runtime_template_guides_are_preserved(self):
        directory = self.repo / 'packages/starter-agent'
        directory.mkdir(parents=True)
        (directory / 'AGENTS.md').write_text('Runtime agent instructions\n')
        (directory / 'CLAUDE.md').symlink_to('AGENTS.md')
        self.commit()
        result = self.export()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((self.root / 'export/packages/starter-agent/CLAUDE.md').is_symlink())
        self.assertEqual((self.root / 'export/packages/starter-agent/CLAUDE.md').read_text(),
                         'Runtime agent instructions\n')


if __name__ == '__main__':
    unittest.main()
