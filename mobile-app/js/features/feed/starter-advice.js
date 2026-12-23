// Starter advice chosen from the user's own data. Thresholds live here only.
// @owner: feed
// @role: logic

import { t, tp } from '../../i18n/index.js';
import { factsFromProfile } from '../facts/facts-read.js';
import { isProfileFieldExplicit } from '../profile/profile-schema.js';

/** One place for every starter-advice threshold and target id. */
export const STARTER_ADVICE_CONFIG = Object.freeze({
  // Cold start: user's own profile facts, not library pool size.
  minFactsForTrigger: 3,
  sleepQuality: {
    field: 'lifestyle.sleepQuality',
    scaleMin: 1,
    scaleMax: 5,
    lowMax: 2,
    lateEatMax: 3,
  },
  lateEating: {
    field: 'lifestyle.lateEating',
    often: 'often',
  },
  activity: {
    field: 'body.physicalActivity',
    low: Object.freeze(['sedentary', 'light']),
    high: Object.freeze(['moderate', 'very-active']),
  },
  stress: {
    usualField: 'mind.stressLevel',
    dailyField: 'day.stressLevel',
    scaleMin: 1,
    scaleMax: 5,
    highMin: 4,
  },
  water: {
    field: 'day.water.current',
    scaleMin: 0,
    scaleMax: 20,
    // Check-in glasses are 0–20. Low = at or below this count.
    lowMaxGlasses: 4,
  },
  triggers: Object.freeze([
    Object.freeze({
      id: 'sleep-quality-low',
      area: 'sleep',
      surface: 'today',
      entryId: 'act-sleep-same-wake',
    }),
    Object.freeze({
      id: 'sleep-late-eat',
      area: 'sleep',
      surface: 'feed',
      entryId: 'starter-nutrition-timing',
    }),
    Object.freeze({
      id: 'move-low',
      area: 'move',
      surface: 'feed',
      entryId: 'starter-move-gradual',
    }),
    Object.freeze({
      id: 'move-high',
      area: 'move',
      surface: 'feed',
      entryId: 'starter-move-strength',
    }),
    Object.freeze({
      id: 'stress-high',
      area: 'stress',
      surface: 'today',
      entryId: 'act-stress-breathe',
    }),
    Object.freeze({
      id: 'nutrition-water-low',
      area: 'nutrition',
      surface: 'feed',
      entryId: 'starter-nutrition-water',
    }),
  ]),
});

export const ADVICE_SHOWN_KEY = 'tendai_advice_shown_v1';
const ADVICE_SHOWN_MAX = 50;

function finiteNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function profileValue(profile, path) {
  if (!path || !profile) return undefined;
  const parts = String(path).split('.');
  let cur = profile;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function dayWaterGlasses(day) {
  if (!day || typeof day !== 'object') return null;
  if (day.water && typeof day.water === 'object') return finiteNumber(day.water.current);
  return finiteNumber(day.water);
}

function dailyStress(day) {
  return finiteNumber(day?.stressLevel);
}

function usualStress(profile) {
  if (!isProfileFieldExplicit(profile, 'mind', 'stressLevel')) return null;
  return finiteNumber(profileValue(profile, STARTER_ADVICE_CONFIG.stress.usualField));
}

function chipLabel(value) {
  const key = `chip.${value}`;
  const label = t(key);
  return label && label !== key ? label : String(value || '');
}

/** Known profile facts the user has given. Declined and default sentinels do not count. */
export function countUserAdviceFacts(profile) {
  return factsFromProfile(profile && typeof profile === 'object' ? profile : {}).length;
}

/** True until the user has at least minFactsForTrigger of their own facts. */
export function isStarterColdStart(profile) {
  return countUserAdviceFacts(profile) < STARTER_ADVICE_CONFIG.minFactsForTrigger;
}

/**
 * Match the first starter trigger for an area, using only the user's stored values.
 * @param {string} area
 * @param {{ profile?: object, day?: object, surface?: 'feed'|'today' }} [ctx]
 */
export function matchStarterTrigger(area, ctx = {}) {
  const wanted = String(area || '');
  const profile = ctx.profile && typeof ctx.profile === 'object' ? ctx.profile : {};
  const day = ctx.day && typeof ctx.day === 'object' ? ctx.day : {};
  const surface = ctx.surface || null;
  const cfg = STARTER_ADVICE_CONFIG;

  for (const trigger of cfg.triggers) {
    if (trigger.area !== wanted) continue;
    if (surface && trigger.surface !== surface) continue;

    if (trigger.id === 'sleep-quality-low') {
      const n = finiteNumber(profileValue(profile, cfg.sleepQuality.field));
      if (n != null && n <= cfg.sleepQuality.lowMax) {
        return {
          ...trigger,
          becauseKey: 'feed.advice.because.sleepQuality',
          becauseVars: { n },
        };
      }
    }

    if (trigger.id === 'sleep-late-eat') {
      const n = finiteNumber(profileValue(profile, cfg.sleepQuality.field));
      const late = String(profileValue(profile, cfg.lateEating.field) || '');
      if (late === cfg.lateEating.often && n != null && n <= cfg.sleepQuality.lateEatMax) {
        return {
          ...trigger,
          becauseKey: 'feed.advice.because.lateEat',
          becauseVars: { n },
        };
      }
    }

    if (trigger.id === 'move-low' || trigger.id === 'move-high') {
      const activity = String(profileValue(profile, cfg.activity.field) || '');
      const allowed = trigger.id === 'move-low' ? cfg.activity.low : cfg.activity.high;
      if (allowed.includes(activity)) {
        return {
          ...trigger,
          becauseKey: 'feed.advice.because.activity',
          becauseVars: { value: chipLabel(activity) },
        };
      }
    }

    if (trigger.id === 'stress-high') {
      const daily = dailyStress(day);
      const usual = usualStress(profile);
      const n = daily != null && daily >= cfg.stress.highMin ? daily : usual;
      if (n != null && n >= cfg.stress.highMin) {
        return {
          ...trigger,
          becauseKey: 'feed.advice.because.stress',
          becauseVars: { n },
        };
      }
    }

    if (trigger.id === 'nutrition-water-low') {
      const glasses = dayWaterGlasses(day);
      if (glasses != null && glasses >= cfg.water.scaleMin && glasses <= cfg.water.lowMaxGlasses) {
        return {
          ...trigger,
          becauseKey: 'feed.advice.because.water',
          becauseVars: { n: glasses },
        };
      }
    }
  }
  return null;
}

/** Fallback facts: no personal framing. Tier A or no tier. */
export function isFallbackAdviceEntry(entry) {
  if (!entry) return false;
  const tier = entry.evidenceTier == null ? '' : String(entry.evidenceTier).trim();
  return tier === '' || tier === 'A';
}

/** Because copy uses only the user's own stored values. Thresholds stay in config. */
export function starterBecauseText(match) {
  if (!match || !match.becauseKey) return '';
  const vars = match.becauseVars || {};
  // Water is the only because-line with a countable noun. Sleep/stress use n/5.
  if (match.becauseKey === 'feed.advice.because.water' && vars.n != null) {
    return tp(match.becauseKey, vars.n, vars);
  }
  return t(match.becauseKey, vars);
}

function readShownLog() {
  try {
    const raw = JSON.parse(localStorage.getItem(ADVICE_SHOWN_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

/** Record which advice was shown and which trigger chose it. Local only. */
export function logAdviceShown(row) {
  if (typeof localStorage === 'undefined' || !row || !row.entryId) return;
  const next = {
    at: row.at || new Date().toISOString(),
    date: String(row.date || ''),
    surface: String(row.surface || ''),
    area: String(row.area || ''),
    entryId: String(row.entryId),
    triggerId: row.triggerId ? String(row.triggerId) : '',
  };
  const prev = readShownLog();
  const last = prev[prev.length - 1];
  if (
    last &&
    last.date === next.date &&
    last.surface === next.surface &&
    last.area === next.area &&
    last.entryId === next.entryId &&
    last.triggerId === next.triggerId
  ) {
    return;
  }
  prev.push(next);
  const trimmed = prev.length > ADVICE_SHOWN_MAX ? prev.slice(prev.length - ADVICE_SHOWN_MAX) : prev;
  try {
    localStorage.setItem(ADVICE_SHOWN_KEY, JSON.stringify(trimmed));
  } catch (_) {
    /* ignore quota */
  }
}
