import { fromSaved, toSaved, type SavedTask } from "./domain/saved-tasks.ts";
import {
  fromSavedVectors,
  toSavedVectors,
  vectorKey,
} from "./saved-vectors.ts";

export async function loadTasks(): Promise<SavedTask[]> {
  const { tasks } = await chrome.storage.local.get("tasks");
  return fromSaved(tasks, await browserRunId());
}

export async function saveTasks(tasks: readonly SavedTask[]): Promise<void> {
  await chrome.storage.local.set({
    tasks: toSaved(tasks, await browserRunId()),
  });
}

export async function readCurrentTasks(): Promise<SavedTask[]> {
  const [{ tasks }, browserRunId] = await Promise.all([
    chrome.storage.local.get("tasks"),
    savedBrowserRunId(),
  ]);
  return browserRunId === undefined ? [] : fromSaved(tasks, browserRunId);
}

export function onTasksSaved(listener: () => void): void {
  chrome.storage.local.onChanged.addListener(listener);
}

async function savedBrowserRunId(): Promise<string | undefined> {
  const { browserRunId } = await chrome.storage.session.get("browserRunId");
  return typeof browserRunId === "string" ? browserRunId : undefined;
}

async function browserRunId(): Promise<string> {
  const savedId = await savedBrowserRunId();
  if (savedId !== undefined) return savedId;
  const newId = crypto.randomUUID();
  await chrome.storage.session.set({ browserRunId: newId });
  return newId;
}

export async function loadCanGroup(): Promise<boolean> {
  const { canGroup } = await chrome.storage.session.get("canGroup");
  return canGroup !== false;
}

export async function saveCanGroup(canGroup: boolean): Promise<void> {
  await chrome.storage.session.set({ canGroup });
}

export function onCanGroupChanged(listener: () => void): void {
  chrome.storage.session.onChanged.addListener((changes) => {
    if ("canGroup" in changes) listener();
  });
}

export async function loadVectors(): Promise<Map<string, Float32Array>> {
  return fromSavedVectors(await chrome.storage.session.get(null));
}

export async function addVectors(
  vectors: ReadonlyMap<string, Float32Array>,
): Promise<void> {
  await chrome.storage.session.set(toSavedVectors(vectors));
}

export async function removeVectors(texts: readonly string[]): Promise<void> {
  await chrome.storage.session.remove(texts.map(vectorKey));
}
