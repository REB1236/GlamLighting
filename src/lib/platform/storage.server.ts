// File storage with the small R2-style API the site uses: put / get / delete.
// On Vercel: Vercel Blob (BLOB_READ_WRITE_TOKEN). Elsewhere: a local folder (.data/files).
import { del, head, put } from "@vercel/blob";

export interface StoredObject {
  body: ReadableStream;
  size: number;
  httpMetadata?: { contentType?: string };
}

export interface StorageLike {
  put(key: string, data: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }): Promise<void>;
  get(key: string, opts?: unknown): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  /** Direct public address of a stored file, when the storage serves files itself (Vercel Blob). */
  publicUrl?(key: string): Promise<string | null>;
}

const token = () => process.env.BLOB_READ_WRITE_TOKEN;

const blobStorage: StorageLike = {
  async delete(key) {
    try {
      const h = await head(key, { token: token() });
      await del(h.url, { token: token() });
    } catch {
      /* already gone */
    }
  },
  async get(key) {
    try {
      const h = await head(key, { token: token() });
      const r = await fetch(h.url);
      if (!r.ok || !r.body) return null;
      return { body: r.body, httpMetadata: { contentType: h.contentType }, size: h.size };
    } catch {
      return null;
    }
  },
  async publicUrl(key) {
    try {
      return (await head(key, { token: token() })).url;
    } catch {
      return null;
    }
  },
  async put(key, data, opts) {
    await put(key, Buffer.from(data), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: opts?.httpMetadata?.contentType,
      token: token(),
    });
  },
};

async function fs() {
  const [{ promises }, path] = await Promise.all([import("node:fs"), import("node:path")]);
  return { path, promises };
}
const ROOT = ".data/files";
const localStorage: StorageLike = {
  async delete(key) {
    const { path, promises } = await fs();
    await promises.rm(path.join(ROOT, key), { force: true });
    await promises.rm(`${path.join(ROOT, key)}.type`, { force: true });
  },
  async get(key) {
    const { path, promises } = await fs();
    try {
      const file = path.join(ROOT, key);
      const buf = await promises.readFile(file);
      const type = await promises.readFile(`${file}.type`, "utf8").catch(() => undefined);
      return { body: new Blob([buf]).stream(), httpMetadata: { contentType: type }, size: buf.byteLength };
    } catch {
      return null;
    }
  },
  async put(key, data, opts) {
    const { path, promises } = await fs();
    const file = path.join(ROOT, key);
    await promises.mkdir(path.dirname(file), { recursive: true });
    await promises.writeFile(file, Buffer.from(data));
    if (opts?.httpMetadata?.contentType) await promises.writeFile(`${file}.type`, opts.httpMetadata.contentType);
  },
};

export function getStorage(): StorageLike | undefined {
  if (token()) return blobStorage;
  if (process.env.VERCEL) return undefined;
  return localStorage;
}
