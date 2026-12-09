---
name: demo-brand-kit
description: Create or update a bundled brand kit (preset) for the offline demo's Branding Studio, end to end - gather the brand's assets, add it to build-presets.ts, meet the contrast and recognition rules, test it and record its revision. Use when asked for a new example kit, a customer or company brand in the demo, a refreshed website import, or a fix to a preset's colours, logo or fonts.
---

# Create a demo brand kit

A kit is one `BrandKit` JSON (`apps/web/src/demo/studio/engine/types.ts`):
name, logos, brand colours, derived light and dark themes, fonts, shape. The
studio lists bundled kits from `apps/web/src/demo/studio/presets/`. Read the
`demo-ui` skill first: kits exist only in the Branding Studio (`?demo-tools`),
and the plain demo URL always shows Original Macro.

A person in the studio does the same job with **Marke anlegen / Create brand**
(Gallery, `ui/sections/create-brand.tsx` over `import/create.ts`); this skill
is the coding-agent path that ships a kit with the build.

## 1. Decide what kind of kit it is

| Kind | Where its parts come from | Example |
|---|---|---|
| Official brand | The brand's own repository at a pinned commit, read with `git show` (`BrandSource`, `sourceReader`) | `kira`, `fintaro-workspace` |
| Website import | `scripts/brand-from-url.ts`, then a review in `IMPORT_REVIEWS` | `fintaro-website`, `servas` |
| Fictional demo company | Designed in `COMPANIES` with a mark from `scripts/company-logos.ts` | `alpenblick`, `steinbauer` |
| Fictional example brand (another industry, not in the seed) | Designed in `EXAMPLE_COMPANIES`, mark from `scripts/company-logos.ts`, group `examples` | `grauwald`, `hangweg` |

- Real brands use only their own verified files (repository logos, logos read
  from their website) or their name set as text. Never draw, trace or "improve"
  a real brand's logo; never copy third-party code, CSS or text into the repo.
- Only invented companies get designed marks. They are fictional, German-speaking
  businesses with `.example` addresses; never name real people.
- Ask the user before adding a real company's brand; record the source in
  `source.notes`.
- A kit can bring its own cast, a world pack (`seed/world/<brand>.ts`, listed
  in `DEMO_WORLD_PACKS` with the kit ids; README "World packs"). Use only
  first names and public role text, initials avatars (no photos), no surnames
  except the signed-in user's own, `.example` mailboxes and no copied phone
  numbers; map the seeds' twelve person keys with `aliases` when the cast is
  smaller, and keep the default pack's output unchanged. Add a world test
  after `seed/world/kira-world.test.ts`.

## 2. Gather the assets

- **Logo**: SVG preferred, else PNG/WebP. Inline it (sanitized SVG markup or a
  `data:` URL); a kit never links to a remote file (`presets.test.ts` checks).
  Fill `wordmark` (top left of the sidebar), `inverted` (white, for dark mode),
  `icon` (square mark, 24 px slots), `favicon`, `appIcon192`, `appIcon512`
  where the source has them. Missing inverted SVG: `recolorSvg(svg, '#ffffff')`
  from `import/create.ts` (keeps masks), only when the logo fades on the dark
  sidebar; a badge (white lettering on its own fill) keeps its original in
  dark mode, since one colour fills the lettering in; a mark that must follow the theme uses
  `currentColor`. Name every derived file in `source.notes`.
- **Colours**: the brand's own tokens. `primary` is the colour people recognise;
  `secondary`/`accent` only when the brand really uses them; `neutral` tints
  greys. Status colours are derived unless the brand defines them.
- **Fonts**: only families the studio bundles (`studio/fonts/registry-data.ts`,
  files under `studio/fonts/<id>/` with their licence). A new face needs its
  woff2 files, its OFL and a registry entry (`fonts.test.ts`); otherwise pick
  the closest bundled one (the importer's `LOOKALIKES` in `import/kit.ts`).
- **Website**: `bun apps/web/src/demo/studio/scripts/brand-from-url.ts <url>
  --id <id> --out apps/web/src/demo/studio/presets/<id>.json`. Add `--check` to
  run the Create brand checks and print each check and every automatic fix
  (exit 3 when a check still warns). `--html saved.html` reads saved source
  when the site blocks fetches. Network access is needed for this step only;
  the demo itself never fetches.

## 3. Add it to `scripts/build-presets.ts`

- Official brand: a `BrandSource` with repository, commit and root, and a build
  function like `kiraOfficial`; pass the checkout with `--<name>-repo`.
- Website import: an `IMPORT_REVIEWS` entry that fixes what the importer got
  wrong (with a comment saying why), then `completeKit` re-derives scales and
  themes.
- Fictional company: a `COMPANIES` entry (mark, colours, fonts, wordmark,
  shape, DE and EN claim).
- Set `updatedAt` (the kit's revision) to a new timestamp constant whenever
  colours, name, fonts or logos change: boot skips a stored snapshot of an
  older revision (`presets/revisions.ts`, `engine/boot.ts`).
- Register the id in `PRESET_GROUPS` (`presets/index.ts`) in gallery order.
- Run `bun apps/web/src/demo/studio/scripts/build-presets.ts` (plus the repo
  flags for official brands). It rewrites every preset JSON and
  `presets/revisions.ts`; never edit either by hand. Check `git diff` touches
  only the kits you meant to change.

## 4. Contrast and recognition rules

Every kit, in light and in dark mode:

- Body text 7:1 on background and surface; muted text, links and button labels
  4.5:1; primary, accent, focus and status colours 3:1 against the surfaces
  (`presets.test.ts` `PAIRS`, the studio's `CONTRAST_PAIRS` in
  `engine/matrix.ts`). `build-presets.ts` warns on failures; fix them.
- Let the engine derive themes (`completeKit`, `deriveThemeColors`), which
  shifts only lightness to reach the targets. Hand-set theme colours
  (`Design.themes`) only when the brand defines them, and check them.
- Recognisable at a glance: the logo shows top left in both modes (wordmark
  plus inverted file, or a text wordmark in the brand font); the brand colour
  leads (`shape.primaryButton: 'brand'`, or `'accent'` for a light accent with
  dark ink, as Kira's gold); headings and the wordmark use the brand font.
- Never "fix" Original Macro's colours (`engine/original.ts`).

## 5. Test

From `apps/web`, under the worktree's memory gate and heavy lock if the brief
names them:

- `bunx vitest run --project demo src/demo/studio/presets src/demo/studio/import src/demo/studio/fonts`
- An official brand gets its own test in `presets.test.ts` asserting its
  tokens, fonts, logo slots and that no other brand's colours leaked in.
- Open `?demo-tools#/branding-studio` and apply the kit: sidebar logo top left
  in light and dark, primary buttons, Contrast section without failures,
  Devices frames on desktop and phone. Then confirm the plain URL still shows
  Original Macro.

## 6. Document

- `apps/web/src/demo/README.md` "Branding Studio kits": where the kit comes
  from and anything derived.
- `docs/demo/README.md` "Demo-Welt" row when the kit brings a world pack.
- `docs/demo/STATUS.md`: a row for the new kit or changed studio behaviour.
- Commit the script, the JSON files, `revisions.ts`, `index.ts` and tests
  together, as one Conventional Commit (`feat(demo): add the <name> kit`).
