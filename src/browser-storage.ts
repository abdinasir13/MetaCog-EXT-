import { fromSaved, toSaved, type SavedTask } from "./domain/saved-tasks.ts";
import { fromSavedVectors, toSavedVectors } from "./saved-vectors.ts";

export async function loadVectors(): Promise<Map<string, Float32Array>> {
  const { vectors } = await chrome.storage.session.get("vectors");
  return fromSavedVectors(vectors);
}

export async function saveVectors(
  vectors: ReadonlyMap<string, Float32Array>,
): Promise<void> {
  await chrome.storage.session.set({ vectors: toSavedVectors(vectors) });
}

export async function loadTasks(): Promise<SavedTask[]> {
  const { tasks } = await chrome.storage.local.get("tasks");
  return fromSaved(tasks, await browserRunId());
}

export async function saveTasks(tasks: readonly SavedTask[]): Promise<void> {
  await chrome.storage.local.set({
    tasks: toSaved(tasks, await browserRunId()),
  });
}

async function browserRunId(): Promise<string> {
  const { browserRunId } = await chrome.storage.session.get("browserRunId");
  if (typeof browserRunId === "string") return browserRunId;
  const newId = crypto.randomUUID();
  await chrome.storage.session.set({ browserRunId: newId });
  return newId;
}
