# Release source export

Requires Python 3.10+, Git and Gitleaks 8.18+ (`detect --no-git`). The exporter
never initializes a repository, creates a tag, pushes, or runs a build script.
It reads committed objects, including executable modes and symlinks; uncommitted
files and Git history are not copied. Submodules and external symlinks fail closed.

```sh
python3 tooling/fintaro/export-source/export_source.py \
  --source-ref <release-commit> \
  --deploy-repo <local-deploy-clone> --deploy-ref <deploy-commit> \
  --denylist ~/.config/fintaro/export-denylist.txt \
  --output <new-directory-outside-any-git-worktree>
```

The denylist is mandatory, nonempty, private (mode 600), and outside the repo.
Each line is a case-insensitive Python regular expression; blank lines and `#`
comments are ignored. Maintain internal host and customer rules locally. Line
numbers are stable rule IDs; never print values in logs or review reports.

The source snapshot includes tracked build, install and runtime inputs, Docker
and local infrastructure recipes, lockfiles, SQLx caches, patches and vendored
code. `PRIVATE_ROOTS` and `include_source` omit internal reports and agent
instructions, while retaining embedded starter-agent and Nix guest runtime guides.
Licensing files in included source paths remain byte-identical. A recognized
license in an excluded source path aborts for inventory review, instead of
copying private content or silently discarding licensing inputs. License names
never override path exclusions. Original README content is retained in
`README.upstream.md`. Build-only adaptations are recorded in `transformed`:
web semver uses the source commit without requiring private Git history;
private denylist matches in deploy build files become `example.invalid`.
The trusted scanner configuration is copied to `release-build/.gitleaks.toml`,
leaving any source scanner configuration intact.
Licensing files, copyright lines and application source are never sanitized.

`DEPLOY_FILES` is the explicit reviewed inventory with a reason per file.
Missing inventory entries abort. New deploy files are not silently included.
Unlisted deploy license/notice files abort for inventory review; add required
licensing inputs to the fixed list with a reason. The legacy `build-rust`,
`build-others`, `build-bump`, `build-recording-images` and desktop release scripts
are omitted: they mix building with image pushes, obsolete checkout paths or
release changes. Their build inputs remain in the Dockerfiles and source
recipes. Internal build notes and desktop release notes are omitted. No cluster,
overlay, environment, secret or deployment configuration is copied.

Exit codes:

- `0`: all checks passed; still requires human review before publication.
- `1`: content findings; the private output is available for diagnosis/builds.
- `2`: input, tool or export error; output may be incomplete. Do not publish it.

Checks cover Gitleaks defaults (repository ignore comments/files cannot suppress
them), local denylist matches in paths and contents, emails except anchored
copyright/SPDX attributions, labeled author/contributor lines in recognized
license files, and the two public product contact addresses in `CONTACTS`, and
binary files over 10 MiB. License filenames alone never exempt email content.
Findings contain only paths and rule IDs. A denylist match in a selected path
aborts before output creation, identifying the path by SHA-256 and the rule ID
so private path values cannot enter logs or the manifest. Missing tools
or invalid denylist rules abort. No export is proof that its denylist is complete.

`manifest.json` records resolved source/deploy commits, source commit date,
reviewed deploy inventory, transformations, findings and SHA-256/size/mode for
every exported file except the manifest itself. Symlink checksums cover link
text. Dates come from the source commit so identical inputs are reproducible.
`checks_passed` stays false on scanner errors. Preserve this manifest as the
release record. Build outputs are not part of it; build in a separate copy.

From the export root, install pinned dependencies (`bun install --frozen-lockfile`),
build WASM per `apps/web/justfile` (`bun run --cwd apps/web dev:prepare`), then:

```sh
GIT_SHA=<source-commit> MODE=development NODE_ENV=production \
  VITE_LOCAL_SERVERS=ALL VITE_LOCAL_BACKEND_ORIGIN=same-origin \
  bun run --cwd apps/web build
SQLX_OFFLINE=true cargo build -p image_proxy_service --bin image_proxy_service
```

These commands need the pinned Rust/Bun toolchains, native libraries and WASM
tools. Deployment build scripts may contain image pushes; the exporter never
executes them. Supply your own origin/registry/configuration, replace placeholders,
and review all scripts before running them. See `README.upstream.md` and the
retained local-stack recipes for installation and startup.

For each release, first run the exporter against the exact shipped source and
pinned deploy commit, resolve every finding, build from its output, and verify the
source SHA matches the version shown in About. Only after separate publication
authorization, copy the checked snapshot into the public mirror without private
`.git` objects, make exactly one new snapshot commit, and tag it
`v<YYYY-MM-DD>-<source-short-SHA>`. Keep prior release tags; never merge the mirror
back into the private repo. Publication and repository creation are separate,
manual steps. This tool supplies no publishing command.

## Checks

```sh
python3 -m unittest discover -s tooling/fintaro/export-source -p 'test_*.py'
just check
```
