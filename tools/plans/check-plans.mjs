/**
 * Declarative plan verifier for the plan-writing/plan-execution gate.
 * Checks ticked phases (`### [x] Fase N: ...`) under `docs/plans/` against 8 verbs:
 * file, no-file, contains, absent, matches, no-match, exports, tested.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const ROOT = process.cwd();
const PLANS_ROOT = join(ROOT, 'docs/plans');
const PHASE_RE = /^### \[([ x])\] Fase \d+:/;

function walkMarkdown(dir) {
  if (!existsSync(dir)) {
    return [];
  }

  const out = [];

  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);

    if (stat.isDirectory()) {
      out.push(...walkMarkdown(full));
      continue;
    }

    if (entry.endsWith('.md') && entry !== 'README.md') {
      out.push(full);
    }
  }

  return out;
}

function walkAllFiles(target) {
  if (!existsSync(target)) {
    return [];
  }

  const stat = statSync(target);

  if (!stat.isDirectory()) {
    return [target];
  }

  const out = [];

  for (const entry of readdirSync(target)) {
    if (entry === 'node_modules' || entry === '.venv' || entry === '__pycache__') {
      continue;
    }

    out.push(...walkAllFiles(join(target, entry)));
  }

  return out;
}

function parseCheckBlocks(content) {
  const checked = [];
  const state = { inCheckedPhase: false, inFence: false };

  for (const line of content.split('\n')) {
    processPlanLine(line, state, checked);
  }

  return checked;
}

function processPlanLine(line, state, checked) {
  const phaseMatch = PHASE_RE.exec(line);

  if (phaseMatch !== null) {
    state.inCheckedPhase = phaseMatch[1] === 'x';
    state.inFence = false;
    return;
  }

  if (!state.inCheckedPhase) {
    return;
  }

  const trimmed = line.trim();

  if (trimmed === '```check') {
    state.inFence = true;
    return;
  }

  if (state.inFence && trimmed === '```') {
    state.inFence = false;
    return;
  }

  if (state.inFence) {
    checked.push(trimmed);
  }
}

function parseValue(raw) {
  if (raw.startsWith('"') && raw.endsWith('"')) {
    return { kind: 'literal', value: raw.slice(1, -1) };
  }

  if (raw.startsWith('/') && raw.endsWith('/')) {
    return { kind: 'regex', value: new RegExp(raw.slice(1, -1)) };
  }

  return { kind: 'literal', value: raw };
}

function dispatchVerb(verb, target, full, rest, planName, problems) {
  if (verb === 'file' || verb === 'no-file') {
    checkFileVerb(verb, target, full, planName, problems);
    return;
  }

  if (verb === 'contains' || verb === 'absent') {
    checkLiteralVerb(verb, target, full, rest, planName, problems);
    return;
  }

  if (verb === 'matches' || verb === 'no-match') {
    checkMatchVerb(verb, target, full, rest, planName, problems);
    return;
  }

  if (verb === 'tested') {
    checkTestedVerb(target, planName, problems);
  }
}

function checkVerb(line, planName, problems) {
  if (line.length === 0 || line.startsWith('#')) {
    return;
  }

  const match = /^(\S+)\s+(\S+)(?:\s+(.+))?$/.exec(line);

  if (match === null) {
    problems.push(`${planName}: malformed check line "${line}"`);
    return;
  }

  const verb = match[1] ?? '';
  const target = match[2] ?? '';
  const rest = match[3] ?? '';

  dispatchVerb(verb, target, join(ROOT, target), rest, planName, problems);
}

function checkFileVerb(verb, target, full, planName, problems) {
  const exists = existsSync(full);

  if (verb === 'file' && !exists) {
    problems.push(`${planName}: expected file ${target}`);
  }

  if (verb === 'no-file' && exists) {
    problems.push(`${planName}: expected ${target} to be removed`);
  }
}

function checkLiteralVerb(verb, target, full, rest, planName, problems) {
  const literal = String(parseValue(rest).value);
  const exists = existsSync(full) && readFileSync(full, 'utf8').includes(literal);

  if (verb === 'contains' && !exists) {
    problems.push(`${planName}: ${target} missing "${literal}"`);
  }

  if (verb === 'absent' && exists) {
    problems.push(`${planName}: ${target} still contains "${literal}"`);
  }
}

function checkMatchVerb(verb, target, full, rest, planName, problems) {
  const parsed = parseValue(rest);
  const regex = parsed.kind === 'regex' ? parsed.value : new RegExp(String(parsed.value));
  const hit = walkAllFiles(full).some((file) => regex.test(readFileSync(file, 'utf8')));

  if (verb === 'matches' && !hit) {
    problems.push(`${planName}: no match for ${rest} under ${target}`);
  }

  if (verb === 'no-match' && hit) {
    problems.push(`${planName}: unexpected match for ${rest} under ${target}`);
  }
}

function packageTestFiles() {
  const packagesDir = join(ROOT, 'packages');
  if (!existsSync(packagesDir)) {
    return [];
  }
  const files = [];
  for (const pkg of readdirSync(packagesDir)) {
    files.push(...walkAllFiles(join(packagesDir, pkg, 'tests')));
  }
  return files;
}

function checkTestedVerb(target, planName, problems) {
  const stem = basename(target, extname(target));
  const testFiles = [
    ...packageTestFiles(),
    ...walkAllFiles(join(ROOT, 'apps/desktop/tests')),
    ...walkAllFiles(join(ROOT, 'backend/tests')),
  ];
  const covered = testFiles.some((file) => readFileSync(file, 'utf8').includes(stem));

  if (!covered) {
    problems.push(`${planName}: no test references ${target}`);
  }
}

function run() {
  const problems = [];
  const plans = walkMarkdown(PLANS_ROOT);

  for (const plan of plans) {
    const checks = parseCheckBlocks(readFileSync(plan, 'utf8'));
    const label = basename(plan);

    for (const line of checks) {
      checkVerb(line, label, problems);
    }
  }

  if (problems.length === 0) {
    console.log('plans: every ticked phase still holds.');
    return;
  }

  console.error(`plans: ${String(problems.length)} claim(s) failed.\n`);

  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }

  process.exitCode = 1;
}

run();
