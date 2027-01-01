import { readdirSync, readFileSync } from "node:fs";
import { parseSession, type SessionPage } from "../../src/domain/session.ts";

export function sessionsIn(folder: URL): SessionPage[][] {
  return readdirSync(folder)
    .toSorted()
    .map((file) => parseSession(readFileSync(new URL(file, folder), "utf8")));
}
