// Crea los enlaces .claude/skills y .agents/skills hacia la fuente única
// skills/. Junctions en Windows, symlinks en el resto; idempotente.
import { existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'skills');
const targets = [join(root, '.claude', 'skills'), join(root, '.agents', 'skills')];

for (const target of targets) {
  if (existsSync(target)) {
    rmSync(target, { recursive: true });
  }
  mkdirSync(join(target, '..'), { recursive: true });
  symlinkSync(source, target, 'junction');
  console.log(`linked ${target.replace(root, '')} -> skills/`);
}
