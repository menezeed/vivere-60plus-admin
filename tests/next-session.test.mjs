// node --test tests/   (no dependencies: the rules are read from index.html itself)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const start = html.indexOf('const UNCONFIRMABLE = ');
const end = html.indexOf('\n}\n', html.indexOf('function nextSessionRules(')) + 3;
assert.ok(start > 0 && end > start, 'nextSessionRules not found in index.html');
const { nextSessionRules } = new Function(`${html.slice(start, end)}; return { nextSessionRules };`)();

const bingo = { recurrence_type: 'biweekly', recurrence_days: [5], recurrence_time: '13:00', start_date: null };

test('without Engine 0037 nothing changes and the column is never sent', () => {
  assert.deepEqual(nextSessionRules({ ...bingo, next_session_confirmed: false }, false), { values: {} });
  assert.deepEqual(nextSessionRules(bingo, false), { values: {} });
});

test('a fortnightly activity needs a confirmed date or the explicit "next session to be confirmed"', () => {
  assert.match(nextSessionRules(bingo, true).error, /Data Início/);
  assert.deepEqual(nextSessionRules({ ...bingo, next_session_confirmed: false }, true), { values: { next_session_confirmed: false } });
  // Entering the date of a confirmed session confirms it.
  assert.deepEqual(nextSessionRules({ ...bingo, next_session_confirmed: false, start_date: '2027-01-08' }, true), { values: { next_session_confirmed: true } });
});

test('unconfirmed needs a pattern: weekdays and a time; a one-off or daily activity is never unconfirmed', () => {
  assert.match(nextSessionRules({ ...bingo, recurrence_time: '', next_session_confirmed: false }, true).error, /dias e a hora/);
  assert.match(nextSessionRules({ ...bingo, recurrence_days: [], next_session_confirmed: false }, true).error, /dias e a hora/);
  assert.deepEqual(nextSessionRules({ recurrence_type: 'none', start_date: '2027-01-08', next_session_confirmed: false }, true), { values: { next_session_confirmed: true } });
  assert.deepEqual(nextSessionRules({ recurrence_type: 'daily', next_session_confirmed: false }, true), { values: { next_session_confirmed: true } });
  for (const type of ['weekly', 'monthly', 'monthly_nth']) {
    assert.deepEqual(nextSessionRules({ recurrence_type: type, recurrence_days: [15], recurrence_time: '10:00', next_session_confirmed: false }, true),
      { values: { next_session_confirmed: false } }, type);
  }
});

test('existing confirmed activities keep their flag', () => {
  assert.deepEqual(nextSessionRules({ recurrence_type: 'weekly', recurrence_days: [2], recurrence_time: '10:00', next_session_confirmed: true }, true), { values: { next_session_confirmed: true } });
  assert.deepEqual(nextSessionRules({ ...bingo, start_date: '2027-01-08', next_session_confirmed: true }, true), { values: { next_session_confirmed: true } });
});

test('the page uses the rules on save, keeps unconfirmed rows without an invented start date, and shows the badge', () => {
  assert.match(html, /const nextSession = nextSessionRules\(form, unconfirmedSupported\);/);
  assert.match(html, /Object\.assign\(cleanForm, nextSession\.values\);\n\s+if \(!unconfirmedSupported\) delete cleanForm\.next_session_confirmed;/);
  assert.match(html, /cleanForm\.next_session_confirmed === false \? cleanForm : \{ \.\.\.cleanForm, start_date: cleanForm\.start_date \|\| today \}/);
  assert.match(html, /title="Próxima sessão por confirmar"> por confirmar<\/span>/);
});
