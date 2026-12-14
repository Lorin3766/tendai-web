/**
 * One read point for known user facts (profile + Feed ledger).
 * Read-only: does not move, delete, or migrate stored data.
 * @owner: profile
 * @role: read
 */

import { profileState } from '../../state.js';
import { getCommonLedger } from '../human-os/common-ledger.js';
import {
  getProfileQuestionCatalog,
  isDeclinedProfileValue,
  isSectionFieldAnswered,
} from '../profile/profile-schema.js';

/**
 * @typedef {{ key: string, value: *, source: 'profile' | 'ledger', answeredAt: string | null }} KnownFact
 */

function readProfile() {
  try {
    return typeof profileState?.get === 'function' ? profileState.get() || {} : {};
  } catch (_) {
    return {};
  }
}

/**
 * Catalog facts from tendai-profile-state (declined excluded).
 * @param {object} [profile]
 * @returns {KnownFact[]}
 */
export function factsFromProfile(profile) {
  const data = profile && typeof profile === 'object' ? profile : {};
  /** @type {KnownFact[]} */
  const out = [];
  for (const section of getProfileQuestionCatalog()) {
    const sectionData =
      data[section.key] && typeof data[section.key] === 'object' ? data[section.key] : {};
    for (const field of section.fields) {
      if (!isSectionFieldAnswered(data, section.key, field.key)) continue;
      const value = sectionData[field.key];
      if (isDeclinedProfileValue(value)) continue;
      out.push({
        key: `${section.key}.${field.key}`,
        value,
        source: 'profile',
        answeredAt: null,
      });
    }
  }
  return out;
}

/**
 * Structured facts on ledger rows (optional / forward-compatible).
 * Today's ledger only stores agent status prose — no field keys — so this is usually empty.
 * Recognizes `row.facts: [{key,value}]` or `row.path` + `row.value`.
 * @param {object} [ledger]
 * @returns {KnownFact[]}
 */
export function factsFromLedger(ledger) {
  const rows = Array.isArray(ledger?.agent_insights) ? ledger.agent_insights : [];
  /** @type {KnownFact[]} */
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const answeredAt = row.updatedAt || row.updated_at || null;
    const bag = Array.isArray(row.facts) ? row.facts : [];
    for (const f of bag) {
      const key = f && f.key != null ? String(f.key).trim() : '';
      if (!key) continue;
      if (isDeclinedProfileValue(f.value)) continue;
      out.push({ key, value: f.value, source: 'ledger', answeredAt: answeredAt ? String(answeredAt) : null });
    }
    const path = row.path != null ? String(row.path).trim() : '';
    if (path && row.value !== undefined && !isDeclinedProfileValue(row.value)) {
      out.push({
        key: path,
        value: row.value,
        source: 'ledger',
        answeredAt: answeredAt ? String(answeredAt) : null,
      });
    }
  }
  return out;
}

function parseTime(iso) {
  if (!iso) return 0;
  const t = Date.parse(String(iso));
  return Number.isFinite(t) ? t : 0;
}

/**
 * One de-duplicated list. Same key → latest answeredAt wins; ties keep profile.
 * @returns {KnownFact[]}
 */
export function getKnownFacts() {
  const profileFacts = factsFromProfile(readProfile());
  let ledgerFacts = [];
  try {
    ledgerFacts = factsFromLedger(getCommonLedger());
  } catch (_) {
    ledgerFacts = [];
  }

  /** @type {Map<string, KnownFact>} */
  const merged = new Map();
  for (const fact of profileFacts) merged.set(fact.key, fact);
  for (const fact of ledgerFacts) {
    const prev = merged.get(fact.key);
    if (!prev) {
      merged.set(fact.key, fact);
      continue;
    }
    const nextT = parseTime(fact.answeredAt);
    const prevT = parseTime(prev.answeredAt);
    if (nextT > prevT) merged.set(fact.key, fact);
    // equal / both missing → keep profile (already in map)
  }
  return [...merged.values()];
}

/** @param {string} key */
export function isKnownFact(key) {
  const want = String(key || '').trim();
  if (!want) return false;
  return getKnownFacts().some((f) => f.key === want);
}

/** @param {string} key */
export function getKnownFactValue(key) {
  const want = String(key || '').trim();
  if (!want) return undefined;
  const hit = getKnownFacts().find((f) => f.key === want);
  return hit ? hit.value : undefined;
}

export function countKnownFacts() {
  return getKnownFacts().length;
}

/**
 * Overlay known facts onto a profile object for ask / signal helpers.
 * Does not write storage.
 * @param {object} [profileData]
 * @returns {object}
 */
export function applyKnownFactsToProfile(profileData) {
  const base = profileData && typeof profileData === 'object' ? profileData : {};
  let profile;
  try {
    profile = JSON.parse(JSON.stringify(base));
  } catch (_) {
    profile = { ...base };
  }
  for (const fact of getKnownFacts()) {
    const [section, field] = String(fact.key).split('.');
    if (!section || !field) continue;
    if (!profile[section] || typeof profile[section] !== 'object') profile[section] = {};
    profile[section][field] = fact.value;
    if (!profile.explicit || typeof profile.explicit !== 'object') profile.explicit = {};
    profile.explicit[fact.key] = true;
  }
  return profile;
}

/**
 * Keys present in both profile and structured ledger with unequal values.
 * @returns {Array<{ key: string, profileValue: *, ledgerValue: * }>}
 */
export function findConflictingFacts() {
  const profile = readProfile();
  const byProfile = new Map(factsFromProfile(profile).map((f) => [f.key, f.value]));
  let ledgerFacts = [];
  try {
    ledgerFacts = factsFromLedger(getCommonLedger());
  } catch (_) {
    ledgerFacts = [];
  }
  /** @type {Array<{ key: string, profileValue: *, ledgerValue: * }>} */
  const conflicts = [];
  for (const fact of ledgerFacts) {
    if (!byProfile.has(fact.key)) continue;
    const pv = byProfile.get(fact.key);
    try {
      if (JSON.stringify(pv) !== JSON.stringify(fact.value)) {
        conflicts.push({ key: fact.key, profileValue: pv, ledgerValue: fact.value });
      }
    } catch (_) {
      if (pv !== fact.value) {
        conflicts.push({ key: fact.key, profileValue: pv, ledgerValue: fact.value });
      }
    }
  }
  return conflicts;
}
