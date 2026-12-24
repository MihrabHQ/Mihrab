#!/usr/bin/env node
/**
 * The tests a time zone can change the answer of, one path to a line.
 *
 * CI's machines are on UTC, which never moves its clocks, so a date counted
 * in multiples of 24 hours looks right there and is a day off where the app
 * is used (three khatmah dates were: __tests__/khatmahClockChange.test.ts).
 * These run again in Europe/Stockholm on every push; the whole suite runs
 * there every night (nightly.yml), which finds one this list leaves out.
 *
 * A test is on it when it names a date itself, or imports the code that
 * works in days and hours.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const NAMES_A_DATE = /\bDate\b|useFakeTimers|setSystemTime|T\d\d:\d\d/;
const WORKS_IN_DAYS =
  /['"][./]*\/src\/(prayer|hijri|providers|notifications|widget|liveActivity|daily|fasting|journal|ramadan|seasonal|excused)\/|zoneClock|[kK]hatmah|[cC]ivilDay|[iI]slamicDay/;

function dateTests() {
  const found = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'fixtures') walk(p);
      } else if (/\.test\.tsx?$/.test(e.name)) {
        const text = fs.readFileSync(p, 'utf8');
        if (NAMES_A_DATE.test(text) || WORKS_IN_DAYS.test(text)) found.push(path.relative(root, p));
      }
    }
  })(path.join(root, '__tests__'));
  return found.sort();
}

module.exports = { dateTests };
if (require.main === module) console.log(dateTests().join('\n'));
