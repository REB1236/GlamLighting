import { z } from "zod";

/**
 * A text search parameter. The router reads "?q=94497" as the number 94497,
 * so numbers are accepted and turned back into text (a plain z.string() would drop them).
 */
export const searchText = (max = 80) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v))
    .pipe(z.string().max(max));
