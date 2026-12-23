// Closed wellness content library. Facts ship unreviewed until the founder flips flags.
// @owner: feed
// @role: content

import library from './content-library.json' with { type: 'json' };
import { getLang } from '../../i18n/index.js';
import {
  isFallbackAdviceEntry,
  isStarterColdStart,
  logAdviceShown,
  matchStarterTrigger,
  starterBecauseText,
} from './starter-advice.js';

/**
 * Display text for a library entry. Stage 1 entries use `{ en, ru }`;
 * empty `ru` falls back to English. Hidden-area entries may still be a string.
 * Source names stay on sourceLabel and are not translated here.
 */
export function libraryEntryText(entry, lang) {
  const raw = entry && entry.text;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const en = String(raw.en || '').trim();
    const ru = String(raw.ru || '').trim();
    const use = lang || (typeof window !== 'undefined' ? getLang() : 'en');
    if (use === 'ru' && ru) return ru;
    return en;
  }
  return String(raw || '').trim();
}

function libraryTextForLint(entry) {
  return libraryEntryText(entry, 'en');
}

const AREAS = ['sleep', 'move', 'nutrition', 'labs', 'stress', 'longevity', 'skin', 'cardio', 'mental'];
const EVIDENCE = new Set(['consensus', 'guideline', 'observational', 'emerging']);
/** Optional planned grade. Independent of evidenceLevel (consensus/guideline/…). */
export const EVIDENCE_TIERS = new Set(['A', 'B', 'C']);
export const WORDING_TYPES = new Set(['direct', 'associated', 'test']);
const SOURCE_DATE_RE = /^\d{4}(-\d{2})?$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Rotation cursor for reviewed facts. Cleared by Delete all local data. */
export const LIBRARY_SHOWN_KEY = 'tendai_library_shown_v1';

/**
 * Entry ids allowed to contain plain numbers in text (hours, minutes, guideline counts).
 * Do not add dosing / medication amounts here. Task 15a-1.
 */
export const NUMBER_TEXT_ALLOWLIST = new Set([
  'sleep-duration-7h',
  'sleep-screens-evening',
  'move-weekly-aerobic',
  'move-strength-2days',
  'act-sleep-screens',
]);

/** @returns {object[]} */
export function getLibraryEntries() {
  return Array.isArray(library.entries) ? library.entries : [];
}

/**
 * Preview of unreviewed entries is only possible on loopback with ?contentPreview=1.
 * @param {{ hostname?: string, search?: string }} [env]
 */
export function isContentPreviewEnabled(env = {}) {
  const hostname =
    env.hostname != null
      ? String(env.hostname)
      : typeof location !== 'undefined'
        ? location.hostname
        : '';
  const search =
    env.search != null ? String(env.search) : typeof location !== 'undefined' ? location.search : '';
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') return false;
  try {
    return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('contentPreview') === '1';
  } catch (_) {
    return false;
  }
}

function profileIdentity(profile) {
  const body = profile && typeof profile.body === 'object' ? profile.body : {};
  const bits = [body.name, body.birthYear, body.age].filter((v) => v != null && String(v).trim() !== '');
  return bits.length ? bits.map(String).join('|') : 'local';
}

function hashString(input) {
  let h = 2166136261;
  const s = String(input);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function localDateKey(now) {
  if (typeof now === 'string' && DAY_RE.test(now)) return now;
  const d = now instanceof Date ? now : now != null && now !== '' ? new Date(now) : new Date();
  const use = Number.isNaN(d.getTime()) ? new Date() : d;
  return `${use.getFullYear()}-${String(use.getMonth() + 1).padStart(2, '0')}-${String(use.getDate()).padStart(2, '0')}`;
}

/** Local YYYY-MM-DD used by the recheckBy gate. */
export function libraryTodayKey(now) {
  return localDateKey(now);
}

function optionalFieldPresent(value) {
  return value != null && String(value).trim() !== '';
}

/** Missing recheckBy stays current. Malformed recheckBy is treated as expired. */
export function isLibraryRecheckCurrent(entry, today) {
  if (!entry || !optionalFieldPresent(entry.recheckBy)) return true;
  const raw = String(entry.recheckBy).trim();
  if (!DAY_RE.test(raw)) return false;
  return raw >= libraryTodayKey(today);
}

/**
 * When evidenceTier is set: C requires wording "test"; B requires "associated" or "test".
 * Missing tier does not hide the entry. Invalid tier or wording hides it.
 */
export function isLibraryTierWordingOk(entry) {
  if (!entry) return false;
  if (optionalFieldPresent(entry.wording) && !WORDING_TYPES.has(String(entry.wording).trim())) {
    return false;
  }
  if (!optionalFieldPresent(entry.evidenceTier)) return true;
  const tier = String(entry.evidenceTier).trim();
  if (!EVIDENCE_TIERS.has(tier)) return false;
  const wording = optionalFieldPresent(entry.wording) ? String(entry.wording).trim() : '';
  if (tier === 'C') return wording === 'test';
  if (tier === 'B') return wording === 'associated' || wording === 'test';
  return true;
}

/**
 * Production Feed/Today gate. Preview may include unreviewed rows, still not expired
 * or tier/wording mismatches. Entries without the new fields match the old gate.
 * @param {object} entry
 * @param {{ preview?: boolean, today?: Date|string }} [opts]
 */
export function isLibraryEntryEligible(entry, opts = {}) {
  if (!entry) return false;
  const preview = !!opts.preview;
  if (!preview && !(entry.reviewed === true && entry.sourceVerified === true)) return false;
  if (!isLibraryRecheckCurrent(entry, opts.today)) return false;
  if (!isLibraryTierWordingOk(entry)) return false;
  return true;
}

/**
 * Dev listing flags. Does not hide by itself except via isLibraryEntryEligible.
 * @param {object} entry
 * @param {Date|string} [today]
 */
export function libraryEntryGateFlags(entry, today) {
  return {
    expired: !isLibraryRecheckCurrent(entry, today),
    unreviewed: !(entry && entry.reviewed === true),
    unverified: !(entry && entry.sourceVerified === true),
    missingTier: !(entry && optionalFieldPresent(entry.evidenceTier)),
    tierWordingBlocked: !isLibraryTierWordingOk(entry),
  };
}

function ageOf(profile) {
  const body = profile?.body || {};
  if (body.age != null && Number.isFinite(Number(body.age))) return Number(body.age);
  if (body.birthYear != null && Number.isFinite(Number(body.birthYear))) {
    return new Date().getFullYear() - Number(body.birthYear);
  }
  return null;
}

function fieldValue(profile, path) {
  if (!path || !profile) return undefined;
  const parts = String(path).split('.');
  let cur = profile;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function applies(entry, profile) {
  const when = entry.appliesWhen && typeof entry.appliesWhen === 'object' ? entry.appliesWhen : {};
  const age = ageOf(profile);
  if (when.ageMin != null && (age == null || age < when.ageMin)) return false;
  if (when.ageMax != null && (age == null || age > when.ageMax)) return false;
  const required = Array.isArray(when.requiredFields) ? when.requiredFields : [];
  for (const path of required) {
    const v = fieldValue(profile, path);
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return false;
  }
  const goals = Array.isArray(when.goals) ? when.goals : [];
  if (goals.length) {
    const have = Array.isArray(profile?.goals?.primaryGoals) ? profile.goals.primaryGoals.map(String) : [];
    if (!goals.some((g) => have.includes(String(g)))) return false;
  }
  return true;
}

/**
 * Short on-screen source: organization + year only. Empty if none can be derived.
 * @param {string} sourceLabel
 */
export function shortSourceLabel(sourceLabel) {
  const raw = String(sourceLabel || '').trim();
  if (!raw) return '';
  const yearMatch = raw.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? yearMatch[0] : '';

  let org = '';
  if (/AASM and Sleep Research Society/i.test(raw)) org = 'AASM and Sleep Research Society';
  else if (/AASM Sleep Education/i.test(raw) || /\bAASM\b/.test(raw)) org = 'AASM Sleep Education';
  else if (/\bNIGMS\b/i.test(raw)) org = 'NIGMS';
  else if (/\bNCCIH\b/i.test(raw)) org = 'NCCIH';
  else if (/\bCDC\b/.test(raw)) org = 'CDC';
  else if (/\bWHO\b/.test(raw)) org = 'WHO';
  else if (/Watson et al/i.test(raw)) org = 'AASM and Sleep Research Society';
  else {
    const beforeComma = raw.split(',')[0].trim();
    org = beforeComma.replace(/\s+\d{4}.*$/, '').trim() || beforeComma;
  }
  if (!org) return '';
  return year ? `${org}, ${year}` : org;
}

function readShownState() {
  try {
    const raw = JSON.parse(localStorage.getItem(LIBRARY_SHOWN_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (_) {
    return {};
  }
}

function writeShownState(state) {
  try {
    localStorage.setItem(LIBRARY_SHOWN_KEY, JSON.stringify(state || {}));
  } catch (_) {
    /* ignore quota */
  }
}

/**
 * Pick the next reviewed fact for an area: first not-yet-shown (id order), then rotate.
 * Stable for the same local date. No randomness.
 * @param {object[]} ordered
 * @param {string} focusArea
 * @param {Date|undefined} now
 */
function pickRotating(ordered, focusArea, now) {
  const dateKey = localDateKey(now);
  const state = readShownState();
  const row = state[focusArea] && typeof state[focusArea] === 'object' ? state[focusArea] : {};
  const seen = Array.isArray(row.seen) ? row.seen.map(String) : [];
  if (row.date === dateKey && row.id) {
    const sticky = ordered.find((e) => e.id === row.id);
    if (sticky) return sticky;
  }
  let pool = ordered.filter((e) => !seen.includes(String(e.id)));
  if (!pool.length) {
    pool = ordered;
    seen.length = 0;
  }
  const picked = pool[0];
  state[focusArea] = {
    date: dateKey,
    id: picked.id,
    seen: [...seen, picked.id],
  };
  writeShownState(state);
  return picked;
}

/**
 * One library fact for a Focus Area, or null.
 * Strict mode (default) never returns unreviewed entries.
 * @param {{ focusArea?: string, field?: string|null, profile?: object, day?: object, now?: Date, shownIds?: string[] }} query
 * @param {{ hostname?: string, search?: string }} [env]
 * @returns {object|null}
 */
export function getEntries(query = {}, env = {}) {
  const preview = isContentPreviewEnabled(env);
  const focusArea = String(query.focusArea || '').trim();
  if (!AREAS.includes(focusArea)) return null;
  const today = libraryTodayKey(query.now || env.now);
  let pool = getLibraryEntries().filter((e) => e && e.focusArea === focusArea && e.kind !== 'action');
  // Production: reviewed + verified + current recheckBy + valid tier/wording. Never invent source labels.
  pool = pool.filter((e) => isLibraryEntryEligible(e, { preview, today }));
  pool = pool.filter((e) => String(e.sourceLabel || '').trim() !== '');
  if (query.field) {
    const field = String(query.field);
    const specific = pool.filter((e) => e.field === field);
    pool = specific.length ? specific : pool.filter((e) => e.field == null);
  }
  pool = pool.filter((e) => applies(e, query.profile));

  // Feed TIP (no field query): a matching verified trigger shows even if the
  // library pool is small. Cold start (fewer than 3 user facts) stays on fallback.
  if (!query.field) {
    const match = matchStarterTrigger(focusArea, {
      profile: query.profile,
      day: query.day,
      surface: 'feed',
    });
    if (match && !isStarterColdStart(query.profile)) {
      const candidate = getLibraryEntries().find((e) => e && e.id === match.entryId);
      if (
        candidate &&
        candidate.kind !== 'action' &&
        isLibraryEntryEligible(candidate, { preview, today }) &&
        String(candidate.sourceLabel || '').trim() !== '' &&
        applies(candidate, query.profile)
      ) {
        return candidate;
      }
    }
    pool = pool.filter((e) => isFallbackAdviceEntry(e));
  }

  if (!pool.length) return null;

  const ordered = [...pool].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (Array.isArray(query.shownIds)) {
    const shown = query.shownIds.map(String);
    const unseen = ordered.filter((e) => !shown.includes(String(e.id)));
    return (unseen.length ? unseen : ordered)[0];
  }
  if (typeof localStorage !== 'undefined') {
    return pickRotating(ordered, focusArea, query.now);
  }
  const key = `${profileIdentity(query.profile)}|${localDateKey(query.now)}|${focusArea}`;
  return ordered[hashString(key) % ordered.length];
}

/** Because-line for a Feed fact when a starter trigger chose it. Empty on fallback. */
export function feedAdviceBecause(focusArea, entry, ctx = {}) {
  if (!entry) return '';
  if (isStarterColdStart(ctx.profile)) return '';
  const match = matchStarterTrigger(focusArea, {
    profile: ctx.profile,
    day: ctx.day,
    surface: 'feed',
  });
  if (!match || match.entryId !== entry.id) return '';
  return starterBecauseText(match);
}

export function logFeedAdviceShown(focusArea, entry, ctx = {}) {
  if (!entry) return;
  const match = isStarterColdStart(ctx.profile)
    ? null
    : matchStarterTrigger(focusArea, {
        profile: ctx.profile,
        day: ctx.day,
        surface: 'feed',
      });
  logAdviceShown({
    date: libraryTodayKey(ctx.now),
    surface: 'feed',
    area: focusArea,
    entryId: entry.id,
    triggerId: match && match.entryId === entry.id ? match.id : '',
  });
}

/** Resolve basedOn fact for an action entry (for Today source line). */
export function factForAction(action, entries = getLibraryEntries()) {
  if (!action || action.kind !== 'action' || !action.basedOn) return null;
  return entries.find((e) => e && e.id === action.basedOn) || null;
}

const ACTION_SLOTS = new Set(['morning', 'evening', 'any']);
const ACTION_EFFORT = new Set(['low', 'medium']);
const ACTION_FORBIDDEN = [
  /diagnos/i,
  /\bcure\b/i,
  /\btreat/i,
  /prevent\w*\s+disease/i,
  /\bdose\b/i,
  /\bdosage\b/i,
  /\bmedication\b/i,
  /repeat the test/i,
  /\bfast/i,
  /intense/i,
  /supplement/i,
  /this will/i,
];

/**
 * Today / Talk action pool. Production: reviewed + sourceVerified + current recheckBy
 * + valid tier/wording. Preview (?contentPreview=1 on loopback) may include unverified actions.
 * @param {object[]} [entries]
 * @param {{ hostname?: string, search?: string, now?: Date|string }} [env]
 */
export function actionEntries(entries = getLibraryEntries(), env = {}) {
  const preview = isContentPreviewEnabled(env);
  const today = libraryTodayKey(env.now);
  return entries.filter((e) => {
    if (!e || e.kind !== 'action') return false;
    return isLibraryEntryEligible(e, { preview, today });
  });
}

export function validateLibrary(entries = getLibraryEntries()) {
  const errors = [];
  const ids = new Set();
  const factsByArea = {};
  const actionsByArea = {};
  for (const area of AREAS) {
    factsByArea[area] = 0;
    actionsByArea[area] = 0;
  }
  for (const e of entries) {
    const kind = e.kind === 'action' ? 'action' : 'fact';
    for (const key of ['id', 'focusArea', 'text', 'sourceLabel', 'sourceVerified', 'evidenceLevel', 'reviewed']) {
      if (e[key] == null || e[key] === '') errors.push(`${e.id || '?'} missing ${key}`);
    }
    if (e.text && typeof e.text === 'object') {
      if (!String(e.text.en || '').trim()) errors.push(`${e.id || '?'} missing text.en`);
    } else if (!libraryTextForLint(e)) {
      errors.push(`${e.id || '?'} missing text`);
    }
    if (kind === 'fact' && !('field' in e)) errors.push(`${e.id} missing field`);
    if (ids.has(e.id)) errors.push(`duplicate id ${e.id}`);
    ids.add(e.id);
    if (!AREAS.includes(e.focusArea)) errors.push(`${e.id} bad focusArea`);
    else if (kind === 'action') actionsByArea[e.focusArea] += 1;
    else factsByArea[e.focusArea] += 1;
    const limit = kind === 'action' ? 140 : 220;
    if (libraryTextForLint(e).length > limit) errors.push(`${e.id} text over ${limit}`);
    if (!EVIDENCE.has(e.evidenceLevel)) errors.push(`${e.id} bad evidenceLevel`);
    if (typeof e.reviewed !== 'boolean') errors.push(`${e.id} reviewed not boolean`);
    if (typeof e.sourceVerified !== 'boolean') errors.push(`${e.id} sourceVerified not boolean`);
    if (optionalFieldPresent(e.evidenceTier) && !EVIDENCE_TIERS.has(String(e.evidenceTier).trim())) {
      errors.push(`${e.id} bad evidenceTier`);
    }
    if (optionalFieldPresent(e.wording) && !WORDING_TYPES.has(String(e.wording).trim())) {
      errors.push(`${e.id} bad wording`);
    }
    if (optionalFieldPresent(e.sourceDate) && !SOURCE_DATE_RE.test(String(e.sourceDate).trim())) {
      errors.push(`${e.id} bad sourceDate`);
    }
    if (optionalFieldPresent(e.reviewedOn) && !DAY_RE.test(String(e.reviewedOn).trim())) {
      errors.push(`${e.id} bad reviewedOn`);
    }
    if (optionalFieldPresent(e.recheckBy) && !DAY_RE.test(String(e.recheckBy).trim())) {
      errors.push(`${e.id} bad recheckBy`);
    }

    // Digits in text: forbid on actions unless allowlisted (15a-1). Facts with
    // guideline numbers are allowlisted when they appear in NUMBER_TEXT_ALLOWLIST;
    // non-allowlisted facts are not digit-checked (legacy pack).
    if (kind === 'action' && /\d/.test(libraryTextForLint(e)) && !NUMBER_TEXT_ALLOWLIST.has(e.id)) {
      errors.push(`${e.id} action text has a number`);
    }

    if (e.reviewed === true) {
      if (e.sourceVerified !== true) errors.push(`${e.id} reviewed requires sourceVerified`);
      if (!String(e.sourceUrl || '').trim()) errors.push(`${e.id} reviewed requires sourceUrl`);
      if (!String(e.sourceQuote || '').trim()) errors.push(`${e.id} reviewed requires sourceQuote`);
    }

    if (kind === 'action') {
      if (!ACTION_SLOTS.has(e.slot)) errors.push(`${e.id} bad slot`);
      if (!ACTION_EFFORT.has(e.effort)) errors.push(`${e.id} bad effort`);
      for (const re of ACTION_FORBIDDEN) {
        if (re.test(libraryTextForLint(e))) errors.push(`${e.id} action forbidden ${re}`);
      }
    }
  }
  for (const e of entries) {
    if (e && e.kind === 'action' && e.basedOn != null && e.basedOn !== '' && !ids.has(e.basedOn)) {
      errors.push(`${e.id} basedOn missing ${e.basedOn}`);
    }
  }
  // 15a adds a verified pack on top of the original 3–5 / 2–3 caps; keep minima only.
  for (const area of AREAS) {
    if (factsByArea[area] < 3) errors.push(`${area} has ${factsByArea[area]} facts`);
    if (actionsByArea[area] < 2) errors.push(`${area} has ${actionsByArea[area]} actions`);
  }
  return errors;
}
