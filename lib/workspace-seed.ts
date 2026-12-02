import { ensureLocalJsonObject } from "@/lib/local-json-store";
import { initializeLocalDatabase } from "@/lib/local-database";

export async function ensureWorkspaceSeed() {
  await initializeLocalDatabase();
  await ensureLocalJsonObject("settings.json", { version: 1, settings: {}, secrets: {} });
}
