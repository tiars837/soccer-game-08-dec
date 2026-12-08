// Ember Kickoff — entrypoint: hands the game in to make.fun.
// Copies game/ and screenshots/ from this repository into the output
// directory, then writes dossier.json with buildDossier from the kit's
// vendored library. Node 22 standard library only, no network, and
// deterministic: two runs over the same repository write the same bytes.
//
// The output directory is provided by MAKEFUN_OUTPUT_DIR (the grader
// mounts it as /output). Only the directory's contents are cleared,
// never the directory itself, because the grader holds it open.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function clearContents(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(name: string): void {
  const source = join(repoRoot, name);
  const target = join(outputDir, name);
  if (!existsSync(source)) {
    throw new Error(`missing ${name}/ in repository at ${source}`);
  }
  cpSync(source, target, { recursive: true });
}

clearContents(outputDir);
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
