# Task 1 — Read-only audit (obrium-shell-v11e-24)

Audit date: 2026-12-09. Build confirmed in `mobile-app/js/build-id.js` (`BUILD_ID`) and `mobile-app/service-worker.js` (`CACHE_NAME`). No source files were modified for this audit; this document is the only created file.

---

## A — Fact storage

### A1. Where facts live (and what “source” means)

There is **no module named “State Graph”** in this codebase. Closest equivalents:

| Store | Key / location | Shape (actual) | Role |
| --- | --- | --- | --- |
| Profile facts (Talk / Feed / modals) | `localStorage` `tendai-profile-state` via `profileState` in `mobile-app/js/state.js` (`profileState.save` / `update`) | Nested object: `body`, `health`, `mind`, `lifestyle`, `goals`, plus `location`, `protocols`, etc. Schema defaults in `getProfileSchema()` (`mobile-app/js/features/profile/profile-schema.js`) | **Primary write target** for answers |
| Master Record | `localStorage` `TendAI_MasterRecord` via `StorageManager` (`mobile-app/js/core/storage.js`) | Folders: `System`, `Registry`, `Clinical`, `Lifestyle`, `Vitals`, `Mind`, `Sleep`, `Goals`, `Signals.eventLog` | Synced from profile on save (`syncFromProfile`); used to build LLM `userProfile` / context |
| Common ledger (Feed cards) | `localStorage` `common_ledger` (`getCommonLedger` / `writeAgentInsight` in `mobile-app/js/features/human-os/common-ledger.js`) | `{ last_update, agent_insights: [{ agent, status, priority, done, updatedAt, source? }] }` | One insight row per focus-area agent → Feed cards |
| Chat history | `localStorage` `tendai_chat_history` (`TalkComponent` save/load in `mobile-app/components/talk.js`) | Array of message objects | UI history only |
| Follow-ups | `tendai_followups_v1`, `tendai_followup_muted_areas_v1`, `tendai_followup_declined_fields_v1` (`follow-ups.js`) | `{ answers, seen, deferrals }` etc. | Revisit scheduling |
| User memory (inferred notes) | `tendai_user_memory_v1` (`user-memory.js`) | `{ updatedAt, insights: string[] }` | Heuristic preferences; sent in Talk `system_state` |
| Data-sent transparency log | `tendai_data_sent_log_v1` (`data-sent-log.js`) | Entries with `requestType`, `dataCategoriesIncluded`, `sentOffDevice`, `outcome` | Foundation for a “My Data” screen |
| Day / check-in | `tendai-day-state`, `tendai_checkin_history_v1`, `tendai_today_steps_v1` | Day snapshot + history + Today steps | Daily logging, not profile catalog |
| Biometrics | IndexedDB `tendai_local_db` / store `biometrics` (`biometrics-db.js`) | `{ date, metrics: { steps, sleep } }` | Today biometrics for Talk context |
| Signal journal | `tendai-signal-journal` (`signal-journal.js`) | `{ date, type, source, payload, created_at }` | **Dead code path**: `addSignal` is never called from app JS (grep shows definition only) |
| Focus selection | `tendai_focus_areas_v1` (`focus-areas.js`) | `string[]` of area ids | Which areas are active |
| User agents | `tendai_user_agents` (`user-agents.js`) | Agent records with `trackingLifeAreaId`, `maturity_stage`, … | Links ledger names ↔ focus areas |
| In-memory UI state | `app-state.js` | Session UI | Not durable facts |

**`source` values in use (ledger / journal only — profile facts have no `source` field):**

- Ledger: `ultimate-agent-creator` (`LEDGER_SOURCE_ULTIMATE_CREATOR` in `common-ledger.js`; written by `deployOnboardingFocusAreas` in `system-onboarding.js`); `modular-blueprint` (`SOURCE` in `modular-agents-runtime.js`). Rows may omit `source`.
- Signal journal API accepts arbitrary `entry.source`, but nothing writes entries today.
- Unrelated event `detail.source` strings exist (`'talk'`, `'agent-card'`) for DOM events — not fact provenance.

Profile answers themselves are **not tagged with a source** when saved via `applyProfileTalkAnswer`.

### A2. Path: Talk answer / Feed tap → storage → later use

**Feed chip tap**

1. Click delegated in `installCardChipDelegation` → `handleCardTapAnswer` (`agent-reports-feed.js`).
2. `saveCardTapAnswer` (`card-tap-answer.js`) → `applyProfileTalkAnswer(section, field, value)` (`profile-answer-parser.js`) writes `profile[section][field]` and `profileState.save`.
3. `noteSignalSaved(section, field)` (`focus-area-signals.js`) updates in-memory `lastTouched` for card echo.
4. `assembleTalkPayoff` builds “Saved: …” line; `showCardPayoffInline` + `syncFocusCardsFromProfile` refresh card UI.
5. `profileState.save` triggers `obrium:profile-saved` and `storageManager.syncFromProfile` (`state.js` / `storage.js`) → Master Record.
6. Later: Feed headlines via `compactAreaValueHeadline`; Talk next question via `getNextProfileQuestion` / `nextUnansweredSignalForArea`; LLM via Master Record in `getUserProfile` / `getSystemContextDetails`.

**Talk proactive answer (chips or parsed text)**

1. `onTalkOpened` / `askNextProfileQuestion` posts question (`talk.js`).
2. Chip → `commitProactiveProfileAnswer`; typed → `tryHandleProactiveTalkReply` → `classifyProfileReply` → same commit.
3. Same `applyProfileTalkAnswer` + `noteSignalSaved` + `recordDataSent` (`PROFILE_ANSWER_LOCAL`, on-device) + payoff bubble.
4. Free-form chat (not a pending profile question) goes to `sendMessageToLLM`; optional keyword updates via `parseAndUpdateState` (`messageParser.js`) — separate from catalog writes.

### A3. Relay / LLM payload (real fields)

`sendMessageToLLM` (`llm.js`) POSTs JSON to `{backend}/api/talk` with body:

| Field | Contents |
| --- | --- |
| `message` | User text |
| `userProfile` | From `getUserProfile()` (Master Record): optional `name`, `age`, `location`, `goals`, `wantFromObrium`, `motivationLevel`, `diet`, `habits` — **only provided keys** |
| `profileContext` | String from `getSystemContextSnapshot().contextInstruction` plus optional caller `systemContext` from `getSystemContextDetails()` (body/health/mind/sleep/today snippets, etc.) |
| `system_state` | Object: `dataCollectionMode`, `user_memory`, either `common_ledger_recent` (≤5 slim rows) or `simplified_context: true`, optional `discuss_context`, optional caller extras (`context_id`) |

Relay (`tendai-backend/routes/talk.js` `extractUserData` / `extractSystemState` / `handleChatRequest`) forwards `message`, filtered `userProfile`, `profileContext` as `additionalContext`, and raw `system_state` into the system prompt. Response: `{ reply }`.

**“My Data” honesty:** `tendai_data_sent_log_v1` (`recordDataSent` / `describeTalkPayload`) records **categories** (e.g. “profile: name, age”, “ledger: N items”), not the full payload dump. That is enough to say *what kinds* of data left the device, but not to replay exact field values. Feed chip saves deliberately do **not** append to this log (`handleCardTapAnswer` asserts log length unchanged). Background biometric checks send only the analysis prompt (no profile/ledger).

### A4. Nine Focus Areas; Feed activity; Stage-1 limit

All **9** still defined in `STARTER_FOCUS_AREAS` (`focus-areas.js`): sleep, move, nutrition, labs, stress, longevity, skin, cardio, mental. Same nine in `FOCUS_AREA_SIGNALS` and content-library `AREAS`.

**Active in Feed:** cards come from `common_ledger.agent_insights` after onboarding `deployOnboardingFocusAreas` writes one insight per selected id (`system-onboarding.js`). Order follows `getSelectedFocusAreaIds()` (`sortFeedRows` in `agent-reports-feed.js`). User may pick 1–3 at onboarding (`FOCUS_AREAS_MIN`/`MAX`). Reviewed library facts currently concentrate on sleep/move/stress (strict `getEntries` filters `reviewed === true`); other areas still get cards but often empty/learning science slots.

**Limit Stage 1 to sleep / stress / move:**

- **Mostly config:** trim `STARTER_FOCUS_AREAS` (or filter the onboarding chip list in `system-onboarding.js`) and optionally `FOCUS_AREA_SIGNALS` / library `AREAS`.
- **Also code:** Add Focus / deploy modals, track aliases (`FOCUS_AREA_TRACK_IDS`), grounded-science banks, and tests that assume all nine. Not a single flag today — small catalog change + onboarding filter is the minimum; full purge needs multi-file edits.

---

## B — Answer logic

### B1. How Talk chooses the next question / reply

On Talk open (`onTalkOpened` in `talk.js`):

1. If auto profile questions disabled → stop.
2. `computeDueFollowUp` → `noteProfileFactsSeen` + `selectDueFollowUp` (`follow-ups.js`): **action** follow-ups (Today steps done/skipped, day offset 1–7) beat **profile** revisits.
3. Else `getNextUnsnoozedProfileQuestion` → `getNextProfileQuestion` (`profile-schema.js`):
   - Prefer `nextFocusAreaSignal` (first selected area still at 0 known signals, least-sensitive field).
   - Else walk full catalog Body→Health→Mind→Lifestyle→Goals for first unanswered field.
4. Opening copy once (`composeProfileOpeningPrompt` / fallback); later asks are question-only.

Free-form send (`sendMessage`): `tryHandleProactiveTalkReply` first; else LLM with profile + context.

### B2. When it repeats / leftover questions (e.g. supplements)

Causes present in code:

1. **Dual surfaces:** same catalog field can appear as Feed chip (`nextCardQuestion` / area signals) and Talk (`getNextProfileQuestion`) until answered — e.g. longevity maps `health.supplements` in `FOCUS_AREA_SIGNALS`; Talk also asks `health.supplements` in the health catalog walk. Selecting longevity + incomplete earlier health fields makes supplements show in both.
2. **Talk catalog ≠ focus signals:** Talk still walks the **full** profile catalog after focus priorities are filled, so questions for non-selected areas keep appearing (supplements, blood type, etc.).
3. **History restore:** pending path/follow-up ref re-attaches controls (`restorePendingControls`); old “Saved:” bubbles can leave confusing leftovers if migration misses a case (`history-migrate.js`).
4. **Follow-up vs next unanswered:** after “Something changed”, the field remains answered, so `getPendingProfileQuestion` may not treat the re-ask as pending (see C3).

### B3. Does Talk use stored facts when answering?

**Yes, for LLM turns:**

- Structured profile: `getUserProfile` / `getSystemContextDetails` from Master Record + day state (`talk-context.js`).
- `system_state.user_memory` and `common_ledger_recent` (`llm.js`).
- Biometrics from IndexedDB in context snapshot.
- Discuss-card context from `window.__obriumDiscussContext`.

**Proactive profile Q&A** uses stored facts to pick the next unanswered field and to build follow-up copy (`statedValueEcho` / `displayFollowUpValue`), but does not call the LLM for those turns.

### B4. Personal Insight: stub or real?

**Stub / placeholder.** `detectPersonalInsight` in `feed-content-slot.js` is explicitly marked `STUB` / `PLACEHOLDER RULES`: stage ≥ 1 + numeric sensor_data heuristics (sleep hours, steps, HR/HRV) or long ledger status pass-through. Comment: replace with real detection engine. `resolveFeedContentSlot` falls back to grounded science when null.

---

## C — Known bugs (cause only)

### C1. Digit “3” on the stress card

**Render path:** `compactAreaValueHeadline` (`focus-area-signals.js`) → `uac-compact__value` (`universal-agent-card.js` / `syncFocusCardsFromProfile`). For `mind.stressLevel`, a finite number becomes `String(value)` with **no label** (unlike sleep duration → `sleepDurationDisplay`).

**Why “3” specifically is awkward:** `isProfileFieldAnswered` treats numeric `stressLevel === 3` as unanswered (`profile-schema.js`); Talk scale chips **skip** forbidden `3` (`scaleField(..., [3], ...)` + `getClarifyTapOptions`). So a bare **numeric** 3 should not headline via the normal chip path. A visible “3” therefore implies either (a) any other answered scale value shown as a bare digit (1/2/4/5) being described as “the digit”, or (b) a non-chip writer storing a string `"3"` (string `"3"` is *not* excluded by the numeric default check) — **unknown which writer** if observed as exactly 3. Labeled echo exists only in `formatValueEcho` / hidden `[data-uac-payoff]`.

### C2. Digit on the sleep card

Same headline helper. Sleep signals: `sleepDuration` (phrased) then `sleepQuality` (1–5). After quality is known, headline prefers `lastTouched` or the **last** known signal → bare quality number. After reload, `lastTouched` is empty (in-memory only), so quality digit tends to stick even if duration was the last intentional save.

### C3. “Something changed” — expected vs actual

**Expected (in code comments / copy only; no product doc):** chip on Talk follow-up “Last time you said … Anything changed?” (`PROFILE_ANSWERED_CHIPS` / `buildProfileFollowUp` in `follow-ups.js`). Click → ack “Okay — here is that question again.” → `askNextProfileQuestion` for the same path (`resolveFollowUp` in `talk.js`).

**Actual gaps:**

- Chip taps on the re-ask still save via `commitProactiveProfileAnswer` (works).
- Typed answers often **do not** save: `getPendingProfileQuestion` requires `data-profile-prompt-path === getNextProfileQuestion().path`, but the field is still answered, so next path differs → reply goes to LLM.
- If the field is session-snoozed, `askNextProfileQuestion` no-ops after the ack.
- Does not open Feed; marks follow-up answered so that revisit won’t return.

### C4. Cut-off “Saved:” check mark

Payoff text from `assembleTalkPayoff` (“Saved: …”). Check is CSS `::before` on `.uac-compact__payoff-inline` with `left: -14px` (`components.css`). Compact card inner padding is `6px 10px`, and `.agent-report-card--panel` / `.heart-agent-module` use `overflow: hidden`. The check hangs into the gutter past the 10px padding → **clipped ~4px**.

---

## D — Test readiness

### D1. Are entry / mark / answer / action logged?

| Event (product sense) | Logged? | Where |
| --- | --- | --- |
| **entry** (app open) | Partial | `persistAppOpen` → `tendai_local_metrics_v1` day flag `opened` (`local-metrics.js`; called from `bootstrap.js`). Talk open increments `talkSessions` via `persistTalkSession` (`talk.js` `onTalkOpened`). No per-tab view history; no user id. |
| **mark** (Log/Done on Today / steps) | Partial | Today steps status in `tendai_today_steps_v1`; `persistCompletedStep` sets day `completed` boolean only (not which step). Card chip answers are profile writes, not a mark log. |
| **answer** (Talk / Feed chips) | Partial | Profile field overwrite (latest value only). Talk: `recordDataSent` for proactive answers + relay sends. Feed chips: **no** data-sent entry. Chat text in `tendai_chat_history`. Follow-up answers in `tendai_followups_v1`. No unified answer event stream with timestamps per field. |
| **action** (suggested step) | Partial | Step status in today-steps store; follow-up may ask “How did it go?” later. No dedicated action-event log with outcome/time. |

Also: `js/core/logger.js` / `dispatch.js` → **console only** (DEV history capped in memory). `Signals.eventLog` exists but is barely used (optional Talk “Save this” signal button); `addSignal` journal unused. **No analytics SDK, no participant/device id, nothing uploaded for study analytics.**

### D2. Missing for a 14-day per-user test

1. Stable **participant / install id** and consent to store it.
2. Append-only **event log** with `userId`, `ts`, `type` ∈ {entry, mark, answer, action}, `payload` (area, field, value hash or value, surface: feed|talk|today).
3. Log **Feed chip answers** the same way as Talk (today they skip data-sent).
4. Log **which** Today step was completed (today only a day-level `completed` flag).
5. **Export / sync** path off-device (or researcher pull); today everything is device-local and wiped by “Delete all local data”.
6. Retention policy covering ≥14 days with time-of-day (many stores are date-only booleans).
7. Optional: session/tab view timeline (not persisted today).

---

## Risks to the plan

1. **Talk still walks the full profile catalog** after focus priorities — Stage-1 “one sphere” users get out-of-scope questions (supplements, labs-adjacent, etc.), breaking the learned→value loop narrative.
2. **Personal Insight is a stub** — “noticed a reason / checked” cannot be honest product copy until a real detector exists; cards fall through to generic science.
3. **No per-user event telemetry** — a 14-day test cannot measure entry/mark/answer/action funnels without new instrumentation and an identity model.
4. **Stress default / forbidden-3 vs bare-digit headlines** — scale UX and “answered” semantics conflict; users see unlabeled digits; mid-scale stress is specially excluded.
5. **“Something changed” typed path broken** relative to chip path — follow-up loop does not reliably rewrite facts from free text.
6. **Dual stores (profile + Master Record + ledger)** without answer `source` provenance — “My Data” cannot yet show a single honest fact timeline.
7. **Saved-check clip + leftover dual Feed/Talk prompts** — polish bugs that look like product unreliability in early tests.

---

## Suggested order of fixes

1. Gate Talk `getNextProfileQuestion` (and Feed asks) to **selected Stage-1 areas** (sleep / stress / move + optional nutrition), not the full catalog.
2. Instrument **append-only local events** (entry/mark/answer/action) with participant id + export for the 14-day test.
3. Fix **“Something changed”** pending-question matching so typed re-answers save (clear or shadow the old value; don’t require `getNextProfileQuestion` equality).
4. Replace bare scale headlines with labeled compact copy (reuse `formatValueEcho` / sleep-style phrasing); resolve **stressLevel === 3** default vs real answer.
5. Fix **Saved ✓** clip (padding vs `left: -14px` / overflow).
6. Stop dual leftovers: when Feed saves a signal, clear matching Talk pending prompt (or shared “pending field” store).
7. Replace `detectPersonalInsight` stub with a minimal real rule on stored sleep/stress/move facts before claiming personal insight in UI.
