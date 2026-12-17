// Server-only access to the platform services (Vercel version).
// Database: Turso / libSQL (SQLite). Files: Vercel Blob, or a local folder when no Blob store is set.
import { type DbLike, getDb } from "./platform/db.server";
import { type StorageLike, getStorage } from "./platform/storage.server";

type AppEnv = {
  DB?: DbLike;
  STORAGE?: StorageLike;
  HF_ENV?: string;
  APP_SLUG?: string;
};

export function bindings(): AppEnv {
  return {
    APP_SLUG: "glam-lighting",
    DB: getDb() ?? undefined,
    HF_ENV: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    STORAGE: getStorage(),
  };
}
