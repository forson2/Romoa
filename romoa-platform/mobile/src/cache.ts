// Keeps small JSON files on the phone so tools work without internet (local tips, exchange rates, saved phrases).
import { File, Paths } from 'expo-file-system';

const fileFor = (name: string) => new File(Paths.document, `romoa-${name.replace(/[^a-z0-9-]/gi, '_')}.json`);

export async function readCache<T>(name: string): Promise<{ at: number; data: T } | null> {
  try {
    const f = fileFor(name);
    if (!f.exists) return null;
    return JSON.parse(await f.text()) as { at: number; data: T };
  } catch {
    return null;
  }
}

export function writeCache<T>(name: string, data: T): void {
  try {
    const f = fileFor(name);
    if (!f.exists) f.create();
    f.write(JSON.stringify({ at: Date.now(), data }));
  } catch {
    // Not being able to save for offline is not worth bothering anyone about.
  }
}

/** Fresh from the internet when possible, otherwise the last saved copy. */
export async function fetchOrCached<T>(name: string, load: () => Promise<T>): Promise<{ data: T; at: number; offline: boolean }> {
  try {
    const data = await load();
    writeCache(name, data);
    return { data, at: Date.now(), offline: false };
  } catch (e) {
    const saved = await readCache<T>(name);
    if (saved) return { data: saved.data, at: saved.at, offline: true };
    throw e;
  }
}
