/**
 * Mechanical UI design-system gate: enforces token discipline, no inline styles,
 * no raw hex or primitive tokens in components, and keyboard-accessible controls.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const ROOT = process.cwd();
const UI_ROOTS = [
  join(ROOT, 'apps/desktop/src/renderer'),
  join(ROOT, 'packages/ui/src'),
  join(ROOT, 'packages/prefs/src'),
];

const INLINE_STYLE = /\bstyle=\{\{/;
const RAW_HEX = /['"`][^'"`]*#[0-9a-fA-F]{3,8}\b/;
const PRIMITIVE_VAR = /var\(--primitive-/;
const ARBITRARY_TW = /\b(?:bg|text|border|ring)-\[(?:#|rgb|oklch|hsl)/;
const CLICKABLE_NON_CONTROL = /<(?:div|span)\b[^>]*\bonClick=/;

function walkTsx(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  const results = [];

  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);

    if (stat.isDirectory()) {
      results.push(...walkTsx(full));
      continue;
    }

    if (extname(entry) === '.tsx') {
      results.push(full);
    }
  }

  return results;
}

function checkLine(rel, line, prev, lineNumber, problems) {
  if (INLINE_STYLE.test(line) && !prev.includes('style-policy:')) {
    problems.push(`${rel}:${String(lineNumber)}: inline style prop banned (use CSS tokens/data-*)`);
  }

  if (RAW_HEX.test(line) && !prev.includes('design-policy:')) {
    problems.push(`${rel}:${String(lineNumber)}: raw hex color in component (use semantic token)`);
  }

  if (PRIMITIVE_VAR.test(line)) {
    problems.push(`${rel}:${String(lineNumber)}: primitive CSS var in component (use semantic)`);
  }

  if (ARBITRARY_TW.test(line) && !prev.includes('design-policy:')) {
    problems.push(`${rel}:${String(lineNumber)}: arbitrary Tailwind color banned (use semantic)`);
  }

  if (CLICKABLE_NON_CONTROL.test(line) && !prev.includes('markup-policy:')) {
    problems.push(`${rel}:${String(lineNumber)}: clickable div/span lacks keyboard contract`);
  }
}

function run() {
  const problems = [];

  for (const root of UI_ROOTS) {
    for (const file of walkTsx(root)) {
      const rel = relative(ROOT, file).replaceAll('\\', '/');
      const lines = readFileSync(file, 'utf8').split('\n');

      for (let i = 0; i < lines.length; i += 1) {
        checkLine(rel, lines[i] ?? '', lines[i - 1] ?? '', i + 1, problems);
      }
    }
  }

  if (problems.length === 0) {
    console.log('design: all UI token and markup rules pass.');
    return;
  }

  console.error(`design: ${String(problems.length)} violation(s) found.\n`);

  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }

  process.exitCode = 1;
}

run();
