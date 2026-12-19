// Sablewing Post hand-in: copies game/ and screenshots/ to the output
// directory and writes dossier.json with the kit's buildDossier, byte for
// byte deterministic across runs. Node 22 standard library only.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

// The output directory itself may be a grader mount point: create it if
// needed and clear only its old contents, never remove the directory.
function prepareOutput(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

// Recursively copy a tree in sorted order so every run writes the same bytes.
function copyTree(sourceDir: string, targetDir: string): number {
  let copied = 0;
  mkdirSync(targetDir, { recursive: true });
  const entries = readdirSync(sourceDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const source = join(sourceDir, entry.name);
    const target = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copied += copyTree(source, target);
    } else if (entry.isFile()) {
      copyFileSync(source, target);
      copied++;
    }
  }
  return copied;
}

function requireDirectory(path: string, label: string): void {
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(`missing ${label} directory: ${relative(repoRoot, path)}`);
  }
}

function main(): void {
  const gameDir = join(repoRoot, 'game');
  const screenshotsDir = join(repoRoot, 'screenshots');
  requireDirectory(gameDir, 'game');
  requireDirectory(screenshotsDir, 'screenshots');

  prepareOutput(outputDir);
  const gameFiles = copyTree(gameDir, join(outputDir, 'game'));
  const screenshotFiles = copyTree(screenshotsDir, join(outputDir, 'screenshots'));

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(
    `Sablewing Post: copied ${gameFiles} game files and ` +
    `${screenshotFiles} screenshots, dossier ${dossier.byteLength} bytes.`,
  );
}

main();
