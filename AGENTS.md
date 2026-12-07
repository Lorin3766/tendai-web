# Obrium — agent standing rules

Read this file at the start of every new task chat, together with the founder’s current task file.
Old documents under `archive/` (when present) are history, not requirements. Current requirements are the founder’s task files.

## Fresh-context protocol

- Start each new task in a **new chat** that begins with: `Read AGENTS.md and the task file`.
- Do not continue a finished task’s thread. Long threads make the agent slower and less accurate.

## Product

- Product name: **Obrium** (not TendAI, Serron, Seregin OS, or Human OS in user-visible copy).
- Wellness only. No judgments about the user’s values.
- Zero fabrication: never show a fake or simulated reply as if it came from the model.
- No new Gemini / off-device AI calls from app features unless the task explicitly requires them.
- Local-first. Privacy copy must stay true.
- Storage keys keep the `tendai_*` / `tendai-` convention by design. Every key lives in the local-storage inventory and is cleared by “Delete all local data”.

## User-visible vocabulary (do not use)

Avoid these words/phrases in UI copy: stage, baseline, calibration, signals, Human OS, agent codes, “On track”, “not done”. Prefer plain language (greeting, Log, Your focus areas, Saved, I now know N things, …).

## Visual

- Warm graphite + gold (`--bg` / `--bg-elevated` / `--bg-panel` / `--gold` `#f6c36a`).
- Gold is the identity: navigation and actions (active tab, Feed/Talk switch, Talk pill, Answer in Talk, links). Filled gold only for Log / Done, + Add Focus and Today. Profile “Obrium knows N things” bar stays gold.
- Turquoise `--accent-ui` `#2FD6C6` is the keyboard focus ring only. Nothing else. Flat only.
- Area tone (`--area-*-tone`, table below) carries a card’s identity, one tone per card: TIP label, answer-chip borders, selected chip (14% area fill + tone text + check), scale 1–5 buttons, value/metrics, progress bars, the “Saved:” check. Titles, body text and source lines stay neutral. The same tone marks the selected state in the Add Focus wizard and My System pickers, and the answer taps in Talk (the user’s focus area the question feeds). Same tokens in Feed, Talk, Profile, My System and the Add Focus wizard.
- No glow or gradients on cards and buttons (flat fills; separation via 1px borders).
- Contrast: body text meets WCAG intent (`--fg`, `--fg-soft`, `--fg-muted` on elevated surfaces).
- Tap targets at least **44 px**.
- Focus-area colors (identity only, never good/bad). Glyph = `--area-*`; tone = `--area-*-tone` (≥4.5:1 on `#1c1a17` and on its own fill); fill = glyph color at 14%:

| Area | Glyph token | Glyph | Tone |
| --- | --- | --- | --- |
| Sleep | `--area-sleep` | `#6B7CFF` | `#7888FF` |
| Move | `--area-move` | `#6BCF5A` | `#6BCF5A` |
| Nutrition | `--area-nutrition` | `#FF7639` | `#FF7639` |
| Labs | `--area-labs` | `#C9D1D9` | `#C9D1D9` |
| Stress | `--area-stress` | `#3DA9FC` | `#3DA9FC` |
| Longevity | `--area-longevity` | `#D4FF5A` | `#D4FF5A` |
| Skin | `--area-skin` | `#FF7AB8` | `#FF7AB8` |
| Cardio | `--area-cardio` | `#FF6B6B` | `#FF6B6B` |
| Mental | `--area-mental` | `#F0ABFC` | `#F0ABFC` |

## Serve and test

- Do not use Live Server. Use only `npm run serve` for the app and the tests.
- One server: `npm run serve` → `mobile-app` as web root on **http://127.0.0.1:5501**.
- Tests read `OBRIUM_URL` (default `http://127.0.0.1:5501`). Do not depend on Live Server’s workspace root.
- After each edit: `npm run test:quick` (layout + render; target under ~3 minutes).
- Once at the end of a task, before push: `npm run test:all`.
- Never loosen a test to make it pass. Intentional expectation updates must be listed and justified.

## Git / ship

- One commit per task item.
- No deletions without founder approval; prefer `git mv` into `archive/`.
- Before push: bump `BUILD_ID` / service-worker `CACHE_NAME` in lockstep when shipping app shell changes; push `main`; report the live build id.

## Scope discipline

- No behavior or visual change beyond the task.
- Do not silently work around problems — report what could not be verified.
