/**
 * Batch 3 step 5 — Russian typed answers store the same language-neutral values as English.
 * Unknown text asks a short clarify question in the selected language.
 */
import assert from 'assert';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};

const { setLang } = await import('../mobile-app/js/i18n/index.js');
const { parseProfileAnswer, classifyProfileReply } = await import(
  '../mobile-app/js/features/talk/profile-answer-parser.js'
);

const PAIRS = [
  [{ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'sedentary', 'малоподвижно'],
  [{ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'light', 'лёгкая'],
  [{ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'moderate', 'умеренно'],
  [{ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'very-active', 'очень активно'],
  [{ sectionKey: 'mind', fieldKey: 'stressLevel' }, '3', 'стресс 3'],
  [{ sectionKey: 'lifestyle', fieldKey: 'sleepDuration' }, '6 hours', 'сон 6 часов'],
  [{ sectionKey: 'lifestyle', fieldKey: 'sleepDuration' }, 'prefer not to say', 'не хочу говорить'],
  [{ sectionKey: 'lifestyle', fieldKey: 'dietType' }, 'balanced', 'сбалансированное'],
];

setLang('en');
const english = PAIRS.map(([q, en]) => parseProfileAnswer(q, en));

setLang('ru');
for (let i = 0; i < PAIRS.length; i += 1) {
  const [q, enText, ruText] = PAIRS[i];
  const ru = parseProfileAnswer(q, ruText);
  assert.equal(english[i].ok, true, `EN parse failed for ${enText}: ${JSON.stringify(english[i])}`);
  assert.equal(ru.ok, true, `RU parse failed for ${ruText}: ${JSON.stringify(ru)}`);
  assert.deepEqual(ru.value, english[i].value, `${ruText} stored ${JSON.stringify(ru.value)} vs EN ${JSON.stringify(english[i].value)}`);
}

const ruUnknown = classifyProfileReply({ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'xyzzy');
assert.equal(ruUnknown.kind, 'clarify');
assert.match(ruUnknown.clarify, /[А-Яа-яЁё]/, `RU clarify should be Russian: ${ruUnknown.clarify}`);
assert.doesNotMatch(ruUnknown.clarify, /Sedentary|Light|Moderate|Very active/, `RU clarify leaked English labels: ${ruUnknown.clarify}`);

setLang('en');
const enUnknown = classifyProfileReply({ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'xyzzy');
assert.equal(enUnknown.kind, 'clarify');
assert.match(enUnknown.clarify, /Could you pick one of: Sedentary, Light, Moderate, Very active/);
assert.equal(parseProfileAnswer({ sectionKey: 'mind', fieldKey: 'stressLevel' }, '3').value, 3);
assert.equal(parseProfileAnswer({ sectionKey: 'lifestyle', fieldKey: 'sleepDuration' }, '7 or 8').value, '7-8h');
assert.equal(parseProfileAnswer({ sectionKey: 'body', fieldKey: 'physicalActivity' }, 'sedentary').value, 'sedentary');

console.log('OK verify-i18n-ru-parser', { pairs: PAIRS.length });
