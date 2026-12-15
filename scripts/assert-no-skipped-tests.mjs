#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Fail CI if any Vitest JSON report contains skipped, pending, todo, or failed tests
 * (ensuring privileged Compute tests are never treated as passing when skipped).
 */
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: assert-no-skipped-tests.mjs <vitest-json-report> [...]');
  process.exit(2);
}

let total = 0;
let passed = 0;
let failed = 0;
let skipped = 0;

for (const file of files) {
  const report = JSON.parse(readFileSync(file, 'utf8'));
  const t = Number(report.numTotalTests ?? 0);
  const p = Number(report.numPassedTests ?? 0);
  const f = Number(report.numFailedTests ?? 0);
  const s = Number(report.numPendingTests ?? 0) + Number(report.numTodoTests ?? 0);
  total += t;
  passed += p;
  failed += f;
  skipped += s;
  if (s > 0 || f > 0 || t === 0) {
    console.error(`[FAIL] ${file}: total=${t}, passed=${p}, failed=${f}, skipped=${s}`);
    for (const suite of report.testResults ?? []) {
      for (const a of suite.assertionResults ?? []) {
        if (a.status === 'pending' || a.status === 'skipped' || a.status === 'todo' || a.status === 'failed') {
          console.error(`  - ${a.status.toUpperCase()}: ${suite.name} :: ${a.fullName}`);
        }
      }
    }
  } else {
    console.log(`[PASS] ${file}: total=${t}, passed=${p}, failed=0, skipped=0`);
  }
}

if (total === 0 || failed > 0 || skipped > 0) {
  console.error(`Privileged test gate FAILED: total=${total}, passed=${passed}, failed=${failed}, skipped=${skipped}`);
  process.exit(1);
}
console.log(`Privileged test gate VERIFIED: ${passed}/${total} tests executed with 0 skips and 0 failures.`);
