import { mkdirSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { ImageInfo } from './images.ts';

export const MAX_DEBUG_SCANS = 200;

/** Keeps the newest camera photos plus their metadata, to debug scanning with real drawings. */
export class DebugScans {
  private readonly dir: string;

  constructor(dataDir: string) {
    this.dir = join(dataDir, 'debug-scans');
    mkdirSync(this.dir, { recursive: true });
  }

  async save(kind: ImageInfo['kind'], photo: Uint8Array, meta: unknown): Promise<void> {
    // The timestamp comes first, so that names sort by age.
    const name = `${new Date().toISOString().replace(/[:.]/g, '-')}_${crypto.randomUUID()}`;
    await Bun.write(join(this.dir, `${name}.${kind === 'png' ? 'png' : 'jpg'}`), photo);
    await Bun.write(join(this.dir, `${name}.json`), JSON.stringify(meta, null, 2));
    await this.prune();
  }

  private async prune(): Promise<void> {
    const files = await readdir(this.dir);
    const names = [...new Set(files.map((file) => file.replace(/\.\w+$/, '')))].sort();
    const old = new Set(names.slice(0, -MAX_DEBUG_SCANS));
    for (const file of files) {
      if (old.has(file.replace(/\.\w+$/, ''))) await rm(join(this.dir, file), { force: true });
    }
  }
}
