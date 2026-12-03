/**
 * Mechanical code-style and test-hygiene guards for both TypeScript and Python.
 * Covers rules outside Biome and Ruff: file length ceilings, vague names,
 * pending-work comments, React composition boundaries, and test discipline.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

const ROOT = process.cwd();
const TS_SOURCE_ROOTS = ['packages/contracts/src', 'apps/desktop/src'];
const PY_SOURCE_ROOTS = ['backend/src'];
const TEST_ROOTS = ['packages/contracts/tests', 'apps/desktop/tests', 'backend/tests'];

const MAX_SRC_LINES = 200;
const MAX_TEST_LINES = 250;

const VAGUE_STEMS = new Set([
  'utils',
  'util',
  'helpers',
  'helper',
  'common',
  'shared',
  'misc',
  'stuff',
  'types',
  'constants',
]);

const BANNED_ROLE_DIRS = new Set([
  'utils',
  'util',
  'helpers',
  'helper',
  'common',
  'shared',
  'misc',
  'stuff',
  'types',
  'constants',
  'enums',
  'factories',
  'interfaces',
  'schemas',
]);

const PENDING_COMMENT = /(?:\/\/|#)\s*(?:TODO|FIXME|XXX|HACK)\b/;
const LINE_EXEMPT =
  /(?:^|\/)(?:index\.ts|__init__\.py|messages\.ts)$|\/messages\/|\/lang\/|\.d\.ts$/;

function walkFiles(dir, extensions) {
  const results = [];

  if (!existsDir(dir)) {
    return results;
  }

  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);

    if (stat.isDirectory()) {
      if (entry === 'node_modules' || entry === '__pycache__' || entry === '.venv') {
        continue;
      }

      results.push(...walkFiles(full, extensions));
      continue;
    }

    if (extensions.has(extname(entry))) {
      results.push(full);
    }
  }

  return results;
}

function existsDir(dir) {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function toPosix(filePath) {
  return relative(ROOT, filePath).replaceAll('\\', '/');
}

function countCodeLines(content, isPython) {
  let count = 0;
  let inBlock = false;

  for (const raw of content.split('\n')) {
    const line = raw.trim();

    if (line.length === 0) {
      continue;
    }

    if (isPython) {
      if (!line.startsWith('#')) {
        count += 1;
      }

      continue;
    }

    const next = updateJsBlockState(line, inBlock);
    inBlock = next.inBlock;

    if (next.isCode) {
      count += 1;
    }
  }

  return count;
}

function updateJsBlockState(line, inBlock) {
  if (inBlock) {
    return { inBlock: !line.includes('*/'), isCode: false };
  }

  if (line.startsWith('//')) {
    return { inBlock: false, isCode: false };
  }

  if (line.startsWith('/*')) {
    return { inBlock: !line.includes('*/'), isCode: false };
  }

  return { inBlock: false, isCode: true };
}

function checkFileLength(rel, content, isTest, problems) {
  if (!isTest && LINE_EXEMPT.test(rel)) {
    return;
  }

  const ceiling = isTest ? MAX_TEST_LINES : MAX_SRC_LINES;
  const codeLines = countCodeLines(content, rel.endsWith('.py'));

  if (codeLines > ceiling) {
    problems.push(`${rel}: ${String(codeLines)} code lines (max ${String(ceiling)})`);
  }
}

function checkFileName(rel, problems) {
  const stem = basename(rel, extname(rel));

  if (VAGUE_STEMS.has(stem)) {
    problems.push(`${rel}: vague filename "${stem}" is banned (name by purpose)`);
  }

  const segments = rel.split('/').slice(0, -1);

  for (const segment of segments) {
    if (BANNED_ROLE_DIRS.has(segment)) {
      problems.push(`${rel}: role directory "${segment}/" is banned (organize by domain/entity)`);
    }
  }
}

function checkPendingComments(rel, lines, problems) {
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';

    if (PENDING_COMMENT.test(line)) {
      problems.push(`${rel}:${String(i + 1)}: pending-work comment (TODO/FIXME/XXX/HACK) banned`);
    }
  }
}

function checkReactRules(rel, lines, problems) {
  if (!rel.endsWith('.tsx')) {
    return;
  }

  const inUiPrimitives = rel.includes('/components/ui/');

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const prev = lines[i - 1] ?? '';

    if (
      !inUiPrimitives &&
      /<(?:button|input|select|textarea)\b/.test(line) &&
      !prev.includes('native-control-policy:')
    ) {
      problems.push(`${rel}:${String(i + 1)}: native form control outside components/ui/`);
    }

    if (
      /^\s*(?:readonly\s+)?(?!children\b)\w+\??\s*:\s*[^;]*\b(?:ReactNode|ReactElement|JSX\.Element|ComponentType|ElementType|FC)\b/.test(
        line,
      )
    ) {
      problems.push(
        `${rel}:${String(i + 1)}: JSX/component prop other than children breaks tree composition`,
      );
    }
  }
}

function checkTestLine(rel, line, prev, lineNumber, problems) {
  if (/\b(?:describe|it|test)\.only\s*\(/.test(line)) {
    problems.push(`${rel}:${String(lineNumber)}: focused .only test is banned`);
  }

  const isSkip =
    /\b(?:describe|it|test)\.skip\s*\(/.test(line) || /@pytest\.mark\.skip\b/.test(line);

  if (isSkip && !prev.includes('skip-policy:') && !line.includes('skip-policy:')) {
    problems.push(`${rel}:${String(lineNumber)}: skipped test requires skip-policy comment`);
  }

  const isSleep = /\bwaitForTimeout\s*\(/.test(line) || /\btime\.sleep\s*\(/.test(line);

  if (isSleep && !prev.includes('timing-policy:') && !line.includes('timing-policy:')) {
    problems.push(
      `${rel}:${String(lineNumber)}: clock sleep in test requires timing-policy comment`,
    );
  }
}

function checkTestRules(rel, lines, problems) {
  for (let i = 0; i < lines.length; i += 1) {
    checkTestLine(rel, lines[i] ?? '', lines[i - 1] ?? '', i + 1, problems);
  }
}

function run() {
  const problems = [];
  const tsExt = new Set(['.ts', '.tsx']);
  const pyExt = new Set(['.py']);

  const srcFiles = [
    ...TS_SOURCE_ROOTS.flatMap((dir) => walkFiles(join(ROOT, dir), tsExt)),
    ...PY_SOURCE_ROOTS.flatMap((dir) => walkFiles(join(ROOT, dir), pyExt)),
  ];

  for (const file of srcFiles) {
    const rel = toPosix(file);
    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');

    checkFileLength(rel, content, false, problems);
    checkFileName(rel, problems);
    checkPendingComments(rel, lines, problems);
    checkReactRules(rel, lines, problems);
  }

  const testFiles = TEST_ROOTS.flatMap((dir) =>
    walkFiles(join(ROOT, dir), new Set(['.ts', '.tsx', '.py'])),
  );

  for (const file of testFiles) {
    const rel = toPosix(file);
    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');

    checkFileLength(rel, content, true, problems);
    checkPendingComments(rel, lines, problems);
    checkTestRules(rel, lines, problems);
  }

  if (problems.length === 0) {
    console.log('guards: all TS and Python style/hygiene rules pass.');
    return;
  }

  console.error(`guards: ${String(problems.length)} violation(s) found.\n`);

  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }

  process.exitCode = 1;
}

run();
