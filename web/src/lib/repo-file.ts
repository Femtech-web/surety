import { readFile } from "node:fs/promises";
import path from "node:path";

/** A file from the repository, read at build time, so documentation shows exactly what is tested and committed. */
export async function repoFile(relative: string): Promise<string> {
  return readFile(path.join(process.cwd(), "..", relative), "utf8");
}
