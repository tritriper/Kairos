import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const NAME = 'sw.js';

/** Writes the worker beside the built page, with the list of files to keep and a version that changes with them. */
export async function buildWorker(dist: string): Promise<void> {
  const worker = await readFile(path.join(ROOT, 'page/offline/worker.js'));
  const hash = createHash('sha256').update(worker);
  const files: string[] = [];
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  const paths = entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));
  for (const file of paths.toSorted()) {
    const name = path.relative(dist, file).split(path.sep).join('/');
    if (name === NAME) continue;
    files.push(name === 'index.html' ? '/' : `/${name}`);
    hash.update(name).update(await readFile(file));
  }
  const version = hash.digest('hex').slice(0, 12);
  await writeFile(path.join(dist, NAME), `const VERSION = '${version}';\nconst FILES = ${JSON.stringify(files)};\n${worker}`);
}

if (import.meta.main) await buildWorker(path.join(ROOT, 'dist'));
