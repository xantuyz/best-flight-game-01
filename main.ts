// Hand-in program: copies game/ and screenshots/ to the output directory
// and writes dossier.json with buildDossier from vendor/makefun-game.ts.
// Deterministic: sorted traversal, no timestamps, byte-identical reruns.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(out, { recursive: true });
// Clear stale contents but never remove the output directory itself.
for (const entry of readdirSync(out).sort()) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

function copyTreeSorted(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) copyTreeSorted(src, dst);
    else if (entry.isFile()) copyFileSync(src, dst);
  }
}

for (const part of ['game', 'screenshots']) {
  const src = join(root, part);
  if (!existsSync(src)) throw new Error('missing ' + part + '/ beside main.ts');
  copyTreeSorted(src, join(out, part));
}

const dossier = buildDossier(root, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('wrote game/, screenshots/ and dossier.json (' + dossier.length + ' bytes) to ' + out);
