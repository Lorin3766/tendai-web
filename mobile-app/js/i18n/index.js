/**
 * Obrium i18n — getLang / setLang, t(key, vars), tp(key, n).
 * Persist in tendai_settings.language. Default English.
 * Stored profile / facts values stay language-neutral.
 */

import { EN } from './en.js';
import { RU } from './ru.js';

export const SETTINGS_KEY = 'tendai_settings';
export const SUPPORTED_LANGS = Object.freeze(['en', 'ru']);

const LANG_EVENT = 'obrium:lang-changed';

export function normalizeLang(value) {
  const v = String(value || '')
    .trim()
    .toLowerCase();
  return v === 'ru' ? 'ru' : 'en';
}

function readSettingsObject() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeSettingsObject(next) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (_) {
    /* quota / private mode */
  }
}

/**
 * Active UI language. Stored uk/es and any other invalid value display as English.
 * This read path does not rewrite tendai_settings.
 */
export function getLang() {
  return normalizeLang(readSettingsObject().language);
}

/**
 * Persist language and apply <html lang> immediately. Merges into existing settings.
 * Does not touch profile, facts, focus areas, or chat history.
 * @param {string} next
 * @returns {'en'|'ru'}
 */
export function setLang(next) {
  const lang = normalizeLang(next);
  const settings = readSettingsObject();
  settings.language = lang;
  writeSettingsObject(settings);
  applyDocumentLang(lang);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: { lang } }));
  }
  return lang;
}

export function applyDocumentLang(lang = getLang()) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('lang', normalizeLang(lang));
}

function lookup(table, key) {
  if (!table || typeof table !== 'object') return '';
  if (Object.prototype.hasOwnProperty.call(table, key)) {
    const v = table[key];
    return v == null ? '' : String(v);
  }
  return '';
}

function interpolate(text, vars) {
  if (!vars || typeof vars !== 'object') return text;
  return String(text).replace(/\{(\w+)\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`,
  );
}

/**
 * Translate a key. Russian empty / missing values fall back to English.
 * @param {string} key
 * @param {Record<string, unknown>} [vars]
 */
export function t(key, vars) {
  const k = String(key || '');
  const lang = getLang();
  let text = '';
  if (lang === 'ru') text = lookup(RU, k);
  if (!text) text = lookup(EN, k);
  if (!text) text = k;
  return interpolate(text, vars);
}

/** Like t(), but keep `fallback` when the key is missing. */
export function tOr(key, fallback, vars) {
  const k = String(key || '');
  const translated = t(k, vars);
  if (!k || translated === k) return interpolate(String(fallback ?? ''), vars);
  return translated;
}

function englishPluralForm(n) {
  return Math.abs(Number(n)) === 1 ? 'one' : 'other';
}

/** Russian: 1, 21, 31… one; 2–4, 22–24… few; else many. 11–14 always many. */
export function russianPluralForm(n) {
  const abs = Math.abs(Math.trunc(Number(n) || 0));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

/**
 * Plural helper. Looks up `${key}.${form}` then `${key}`.
 * English: one / other. Russian: one / few / many, falling back to English other/one.
 * @param {string} key
 * @param {number} n
 * @param {Record<string, unknown>} [vars]
 */
export function tp(key, n, vars) {
  const count = Number(n);
  const lang = getLang();
  const form = lang === 'ru' ? russianPluralForm(count) : englishPluralForm(count);
  const merged = { n: Number.isFinite(count) ? count : 0, ...(vars || {}) };
  const candidates =
    lang === 'ru'
      ? [`${key}.${form}`, `${key}.other`, `${key}.one`, key]
      : [`${key}.${form}`, `${key}.other`, `${key}.one`, key];
  for (const candidate of candidates) {
    const ru = lang === 'ru' ? lookup(RU, candidate) : '';
    if (ru) return interpolate(ru, merged);
    const en = lookup(EN, candidate);
    if (en) return interpolate(en, merged);
  }
  return interpolate(String(key), merged);
}

/** Fill nodes marked with data-i18n / data-i18n-* from the active dictionary. */
export function applyDomI18n(root = typeof document !== 'undefined' ? document : null) {
  applyDocumentLang();
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  const attrs = [
    ['data-i18n-aria', 'aria-label'],
    ['data-i18n-placeholder', 'placeholder'],
    ['data-i18n-title', 'title'],
  ];
  for (const [dataAttr, attr] of attrs) {
    root.querySelectorAll(`[${dataAttr}]`).forEach((el) => {
      el.setAttribute(attr, t(el.getAttribute(dataAttr)));
    });
  }
}

function refreshLocalizedUi() {
  applyDomI18n();
  if (typeof window === 'undefined') return;
  try {
    window.renderAgentReportsSection?.();
    window.renderTodayBlock?.();
    window.updateProfileCompletenessDisplay?.();
    window.updateProfileUI?.();
  } catch (_) {}
}

/** Apply saved language to <html lang> on boot. */
export function initI18n() {
  applyDocumentLang(getLang());
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => applyDomI18n(), { once: true });
    } else {
      applyDomI18n();
    }
  }
  if (typeof window !== 'undefined') {
    window.__obriumI18n = { getLang, setLang, t, tOr, tp, initI18n, applyDomI18n };
    window.addEventListener(LANG_EVENT, () => refreshLocalizedUi());
  }
}

export { LANG_EVENT };
