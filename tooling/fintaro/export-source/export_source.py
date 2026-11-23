#!/usr/bin/env python3
"""Build and check a history-free release snapshot. Never publish it."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import sys
import tempfile

# Reviewed files, never a directory glob. Missing files require a new review.
DEPLOY_FILES = {
    'build/ai-editing-worker.Dockerfile': 'Install and run the editing worker',
    'build/ai-editing-worker.Dockerfile.dockerignore': 'Editing worker build context',
    'build/canvas-chromium.Dockerfile': 'Canvas browser runtime',
    'build/desktop-updates.Dockerfile': 'Desktop update server runtime',
    'build/frontend.Dockerfile': 'Serve the self-hosted web bundle',
    'build/frontend.Dockerfile.dockerignore': 'Exclude web source maps',
    'build/frontend/build-web.sh': 'Web WASM modules and release build flags',
    'build/init-search.Dockerfile': 'Initialize search indices',
    'build/init-search.Dockerfile.dockerignore': 'Search initialization context',
    'build/migrate.Dockerfile': 'Database installation and migrations',
    'build/rust-service.Dockerfile': 'Compile and run Rust services',
    'build/rust-service.Dockerfile.dockerignore': 'Keep required Rust build sources',
    'build/search-processing-service.Dockerfile': 'Search service feature selection',
    'build/search-processing-service.Dockerfile.dockerignore': 'Search service context',
    'build/patches/ai-editing-worker-claude-models.patch': 'Worker changes for upstream source',
    'build/patches-fork/ai-editing-worker-claude-models.patch': 'Worker patch context for fork source',
    'build/desktop/build-desktop.sh': 'Linux desktop build',
    'build/desktop/build-desktop-macos.sh': 'macOS desktop build',
    'build/desktop/macro.desktop.hbs': 'Linux desktop launcher template',
    'build/voice-agent/Dockerfile': 'Voice agent runtime',
    'build/voice-agent/README.md': 'Voice agent build and runtime inputs',
}
# Excluded deploy files: build-{bump,others,rust,recording-images}.sh and
# desktop/release-desktop.sh combine old checkout paths with registry pushes or
# release changes. Dockerfiles above and source build recipes retain their build
# inputs. BUILD-NOTES.md and RELEASE-NOTES-* contain internal operations history.
PRIVATE_ROOTS = {'.agents', '.claude', '.cursor', '.pi', '.mcp.json',
                 'Backlog.md', 'FINTARO.md', 'PERF_REPORT.md', 'PROGRESS.md',
                 'RESULT.json', 'reports', 'evidence', 'backups', 'proposals'}
LICENSE_NAME = re.compile(
    r'(?i)^(?:licen[cs]e(?:-(?:MIT|APACHE(?:-2[.]0)?|BSD-[23]-Clause|'
    r'(?:A?GPL|LGPL)-[23][.]0(?:-only|-or-later)?))?|'
    r'copying(?:[.-](?:lesser|lib|gpl|lgpl))?|copyright|notice|authors|third_party_licenses)$')
COPYRIGHT_LINE = re.compile(
    r'(?i)^\s*(?:(?://|/\*+|\*|#|<!--)\s*)?'
    r'(?:copyright\s+(?:(?:\(c\)|©)\s*)?[12]\d{3}\b|'
    r'SPDX-FileCopyrightText:)')
AUTHOR_LINE = re.compile(r'(?i)^\s*(?:authors?|contributors?):\s+\S')
EMAIL = re.compile(r'(?<![\w@])[\w.!#$%&\x27*+/=?^`{|}~-]{1,64}@[a-zA-Z0-9.-]{1,253}\.[a-zA-Z]{2,63}')
CONTACTS = re.compile(r'^(?:support|info)@fintaro[.]ai$', re.IGNORECASE)
MAX_BINARY = 10 * 1024 * 1024


class ExportError(Exception):
    """A fail-closed export error whose message contains no source values."""


def git(repo: Path, *args: str) -> bytes:
    result = subprocess.run(['git', '-C', str(repo), *args], capture_output=True)
    if result.returncode:
        raise ExportError('git operation failed')
    return result.stdout


def resolve(repo: Path, ref: str) -> str:
    return git(repo, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}').decode().strip()


def entries(repo: Path, commit: str) -> list[tuple[str, str, str]]:
    result = []
    for record in git(repo, 'ls-tree', '-rz', commit).split(b'\0'):
        if not record:
            continue
        metadata, name = record.split(b'\t', 1)
        mode, kind, oid = metadata.decode().split()
        path = name.decode('utf-8')
        if kind != 'blob':
            raise ExportError('gitlink requires a separately reviewed source snapshot')
        pure = PurePosixPath(path)
        if pure.is_absolute() or '..' in pure.parts or any(ord(c) < 32 for c in path):
            raise ExportError('unsafe repository path')
        result.append((mode, oid, path))
    return result


def is_license(path: str) -> bool:
    name = PurePosixPath(path).name
    if name.lower().endswith(('.txt', '.md', '.rst', '.markdown', '.html')):
        name = name.rsplit('.', 1)[0]
    return bool(LICENSE_NAME.fullmatch(name))


def include_source(path: str) -> bool:
    parts = PurePosixPath(path).parts
    if parts[0] in PRIVATE_ROOTS:
        return False
    if parts[-1] in {'AGENTS.md', 'CLAUDE.md'}:
        # agent_git embeds the starter template, including its runtime guides.
        return path.startswith(('packages/starter-agent/', 'agent-teammates/starter-agent/',
                                'nix/macro-box/files/'))
    if path.startswith('tooling/fintaro/export-source/'):
        return False
    if any(part in {'.git', 'node_modules', 'target'} for part in parts):
        return False
    return True


def load_denylist(path: Path) -> list[tuple[int, re.Pattern[str]]]:
    if not path.is_file() or path.is_symlink() or stat.S_IMODE(path.stat().st_mode) != 0o600:
        raise ExportError('denylist must be a regular file with mode 600')
    rules = []
    for line, value in enumerate(path.read_text().splitlines(), 1):
        if value.strip() and not value.lstrip().startswith('#'):
            try:
                pattern = re.compile(value, re.IGNORECASE)
            except re.error:
                raise ExportError(f'denylist:{line}: invalid regex') from None
            if pattern.search(''):
                raise ExportError(f'denylist:{line}: empty match')
            rules.append((line, pattern))
    if not rules:
        raise ExportError('denylist must contain rules')
    return rules


def copy_blobs(repo: Path, selected: list[tuple[str, str, str]], output: Path,
               prefix: str = '', rules: list[tuple[int, re.Pattern[str]]] | None = None) -> list[str]:
    transformed = []
    with subprocess.Popen(['git', '-C', str(repo), 'cat-file', '--batch'],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
        assert process.stdin is not None and process.stdout is not None
        for mode, oid, name in selected:
            process.stdin.write((oid + '\n').encode())
            process.stdin.flush()
            header = process.stdout.readline().split()
            if len(header) != 3 or header[1] != b'blob':
                raise ExportError('unable to read source blob')
            data = process.stdout.read(int(header[2]))
            if process.stdout.read(1) != b'\n':
                raise ExportError('truncated source blob')
            destination = output / prefix / name
            if name == 'README.md' and not prefix:
                destination = output / 'README.upstream.md'
            if destination.exists() or destination.is_symlink():
                raise ExportError('export path collision')
            destination.parent.mkdir(parents=True, exist_ok=True)
            if mode == '120000':
                link = data.decode('utf-8')
                target = destination.parent / link
                if Path(link).is_absolute() or not target.resolve().is_relative_to(output.resolve()):
                    raise ExportError('external symlink rejected')
                destination.symlink_to(link)
            elif mode in {'100644', '100755'}:
                if rules and not is_license(name):
                    text = data.decode('utf-8')
                    original = text
                    # Only reviewed deploy build files are rewritten. Source and
                    # licensing text stay byte-identical. All changes are listed.
                    lines = text.splitlines(keepends=True)
                    for index, line in enumerate(lines):
                        if re.search(r'(?i)copyright|SPDX-FileCopyrightText', line):
                            continue
                        for _, pattern in rules:
                            line = pattern.sub('example.invalid', line)
                        lines[index] = line
                    text = ''.join(lines)
                    if original != text:
                        transformed.append(prefix + '/' + name)
                    data = text.encode()
                destination.write_bytes(data)
                destination.chmod(0o755 if mode == '100755' else 0o644)
            else:
                raise ExportError('unsupported file mode')
        process.stdin.close()
        if process.wait():
            raise ExportError('unable to read source objects')
    return transformed


def scan(output: Path, rules: list[tuple[int, re.Pattern[str]]],
         files: list[Path] | None = None) -> list[tuple[str, str]]:
    findings = []
    # A single prefilter avoids rereading large binary/text assets for every
    # literal rule. Expressions with groups keep their independent semantics.
    grouped = [pattern for _, pattern in rules
               if '(' in re.sub(r'\\.', '', pattern.pattern)]
    prefilter = None if grouped else re.compile(
        '|'.join('(?:' + pattern.pattern + ')' for _, pattern in rules), re.IGNORECASE)
    for path in files if files is not None else sorted(output.rglob('*')):
        relative = path.relative_to(output).as_posix()
        if path.is_symlink():
            if not path.resolve().is_relative_to(output.resolve()) or not path.exists():
                findings.append((relative, 'symlink'))
            data = os.readlink(path).encode()
        elif path.is_file():
            data = path.read_bytes()
        else:
            continue
        text = data.decode('utf-8', errors='replace')
        if prefilter is None or prefilter.search(relative) or prefilter.search(text):
            for line, pattern in rules:
                if pattern.search(relative) or pattern.search(text):
                    findings.append((relative, f'denylist:{line}'))
        for line in text.splitlines():
            if '@' not in line:
                continue
            for match in EMAIL.finditer(line):
                if (not CONTACTS.fullmatch(match.group())
                        and not COPYRIGHT_LINE.match(line)
                        and not (is_license(relative) and
                                 AUTHOR_LINE.match(line))):
                    findings.append((relative, 'email'))
        if len(data) > MAX_BINARY:
            try:
                data.decode('utf-8')
            except UnicodeDecodeError:
                findings.append((relative, 'large-binary'))
            else:
                if b'\0' in data:
                    findings.append((relative, 'large-binary'))
    return sorted(set(findings))


def secret_scan(output: Path, config: Path) -> list[tuple[str, str]]:
    scanner = shutil.which('gitleaks')
    if not scanner or not config.is_file():
        raise ExportError('gitleaks and .gitleaks.toml are required')
    # Reports contain only redacted values and never go into the export tree.
    with tempfile.TemporaryDirectory(prefix='.scan-', dir=output.parent) as directory:
        report = Path(directory) / 'report.json'
        command = [scanner, 'detect', '--no-git', '--source', str(output),
                   '--ignore-gitleaks-allow', '--gitleaks-ignore-path', '/dev/null',
                   '--config', str(config), '--redact=100',
                   '--no-banner', '--report-format', 'json', '--report-path', str(report)]
        result = subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if result.returncode not in {0, 1}:
            raise ExportError('gitleaks scan failed')
        if result.returncode == 0:
            return []
        if not report.is_file():
            raise ExportError('gitleaks did not produce a report')
        findings = []
        for item in json.loads(report.read_text()):
            path = Path(item['File'])
            if path.is_absolute():
                path = path.relative_to(output)
            rule = item['RuleID']
            if not re.fullmatch(r'[a-zA-Z0-9_-]+', rule):
                raise ExportError('invalid gitleaks rule identifier')
            findings.append((path.as_posix(), 'gitleaks:' + rule))
        return findings


def write_manifest(output: Path, source: str, deploy: str | None, date: str,
                   findings: list[tuple[str, str]], transformed: list[str], complete: bool = True) -> None:
    files = []
    for path in sorted(output.rglob('*')):
        if path == output / 'manifest.json':
            continue
        if path.is_symlink():
            data = os.readlink(path).encode()
            mode = '120000'
        elif path.is_file():
            data = path.read_bytes()
            mode = '100755' if os.access(path, os.X_OK) else '100644'
        else:
            continue
        files.append({'path': path.relative_to(output).as_posix(), 'mode': mode,
                      'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)})
    manifest = {'schema_version': 1, 'source_commit': source, 'deploy_commit': deploy,
                'source_date': date, 'checks_passed': complete and not findings,
                'deploy_files': DEPLOY_FILES if deploy else {}, 'transformed': transformed,
                'findings': [{'path': p, 'rule': r} for p, r in sorted(set(findings))], 'files': files}
    (output / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-repo', type=Path, default=Path(__file__).resolve().parents[3])
    parser.add_argument('--source-ref', required=True)
    parser.add_argument('--deploy-repo', type=Path, required=True)
    parser.add_argument('--deploy-ref', required=True)
    parser.add_argument('--denylist', type=Path, default=Path.home() / '.config/fintaro/export-denylist.txt')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    try:
        source_repo = Path(git(args.source_repo, 'rev-parse', '--show-toplevel').decode().strip())
        deploy_repo = Path(git(args.deploy_repo, 'rev-parse', '--show-toplevel').decode().strip())
        denylist = args.denylist.resolve()
        if any(denylist.is_relative_to(repo.resolve()) for repo in
               (source_repo, deploy_repo, Path(__file__).resolve().parents[3])):
            raise ExportError('denylist must be outside repositories')
        args.source_repo = source_repo
        args.deploy_repo = deploy_repo
        rules = load_denylist(args.denylist)
        if args.output.exists() or args.output.is_symlink():
            raise ExportError('output must not exist')
        output = args.output.absolute()
        source = resolve(args.source_repo, args.source_ref)
        deploy = resolve(args.deploy_repo, args.deploy_ref)
        all_source = entries(args.source_repo, source)
        source_entries = [entry for entry in all_source if include_source(entry[2])]
        all_deploy = entries(args.deploy_repo, deploy)
        deploy_entries = [entry for entry in all_deploy if entry[2] in DEPLOY_FILES]
        # Fail before writing paths or metadata if a path contains a private value.
        exported_names = ['README.upstream.md' if name == 'README.md' else name
                          for _, _, name in source_entries]
        exported_names += ['release-build/' + name for _, _, name in deploy_entries]
        for name in exported_names:
            for line, pattern in rules:
                if pattern.search(name):
                    digest = hashlib.sha256(name.encode()).hexdigest()
                    raise ExportError(f'path-sha256:{digest}: denylist:{line}')
        # Excluding a licensing input silently could make the snapshot incomplete.
        # Require an explicit inventory decision rather than copying private files.
        if any(is_license(name) and not include_source(name) for _, _, name in all_source):
            raise ExportError('excluded source license requires inventory review')
        if any(is_license(name) and name not in DEPLOY_FILES for _, _, name in all_deploy):
            raise ExportError('unlisted deploy license requires inventory review')
        if set(DEPLOY_FILES) - {entry[2] for entry in deploy_entries}:
            raise ExportError('reviewed deploy build file missing')
        names = {entry[2] for entry in source_entries}
        if ({'README.upstream.md', 'manifest.json', 'release-build'} & names
                or any(name.startswith('release-build/') for name in names)):
            raise ExportError('reserved export path already present')
        date = git(args.source_repo, 'show', '-s', '--format=%cI', source).decode().strip()
        # An existing .git directory cannot be inherited from a parent checkout.
        ancestor = output.parent
        while not ancestor.exists():
            ancestor = ancestor.parent
        if subprocess.run(['git', '-C', str(ancestor), 'rev-parse', '--show-toplevel'],
                          capture_output=True).returncode == 0:
            raise ExportError('output must be outside a Git working tree')
        output.mkdir(parents=True, mode=0o700)
        copy_blobs(args.source_repo, source_entries, output)
        transformed = copy_blobs(args.deploy_repo, deploy_entries, output, 'release-build', rules)
        readme = ('# Fintaro Workspace\n\nRelease source, licensed under AGPL-3.0; see LICENSE.txt and retained third-party notices.\n\n'
                  'Build and installation recipes: justfile, apps/web/justfile, docker/, infra/local/,\n'
                  'and release-build/build/ (additional Dockerfiles, WASM and desktop build scripts).\n'
                  'README.upstream.md contains the upstream instructions. Supply your own service configuration.\n'
                  'Build scripts may push images; review them before running. Replace example.invalid placeholders.\n\n'
                  f'Source: `{source}`. Build with `GIT_SHA={source}` so the About dialog identifies this release.\n')
        (output / 'README.md').write_text(readme)
        # Bun's semver postbuild otherwise invokes Git, absent from this snapshot.
        package = output / 'apps/web/package.json'
        if package.is_symlink():
            raise ExportError('web package metadata must not be a symlink')
        if package.is_file():
            original = package.read_text()
            replacement = original.replace('$(git rev-parse --short HEAD)', source[:12])
            if original != replacement:
                package.write_text(replacement)
                transformed.append('apps/web/package.json')
        config = Path(__file__).resolve().parents[3] / '.gitleaks.toml'
        if not config.is_file():
            raise ExportError('trusted .gitleaks.toml is required')
        exported_config = output / 'release-build/.gitleaks.toml'
        if exported_config.exists() or exported_config.is_symlink():
            raise ExportError('scanner config export path collision')
        exported_config.write_bytes(config.read_bytes())
        findings = scan(output, rules)
        # Scan the generated metadata too, including paths and transformation lists.
        write_manifest(output, source, deploy, date, findings, transformed, complete=False)
        findings += secret_scan(output, config)
        findings += scan(output, rules, [output / 'manifest.json'])
        write_manifest(output, source, deploy, date, sorted(set(findings)), transformed)
        for path, rule in sorted(set(findings)):
            print(f'{json.dumps(path)}: {rule}')
        print(f'files={len(json.loads((output / "manifest.json").read_text())["files"])} findings={len(set(findings))}')
        return 1 if findings else 0
    except (ExportError, OSError, UnicodeError, ValueError) as error:
        # OS/decoder errors can contain source bytes or private paths.
        print(str(error) if isinstance(error, ExportError) else 'export operation failed', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
