// Monsoon Atlas hand-in program (Node 22, standard library only).
// Copies the static game/ folder and the screenshots/ folder beside this
// file into the output directory (MAKEFUN_OUTPUT_DIR, else /output), then
// writes dossier.json there with the vendored make.fun dossier builder.
// The game itself is plain HTML/CSS/JavaScript under game/: it opens from
// game/index.html in desktop Chrome, plays offline, and loads no network
// resource. Run locally with:  MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTreeIntoOutput(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ beside main.ts`);
  mkdirSync(join(outputDir, name), { recursive: true });
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTreeIntoOutput('game');
copyTreeIntoOutput('screenshots');

const dossierBytes = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
console.log(`Monsoon Atlas: game, screenshots and dossier.json (${dossierBytes.length} bytes) written to ${outputDir}`);
