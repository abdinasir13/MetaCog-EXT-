import { fromSaved, toSaved, type SavedTask } from "./domain/saved-tasks.ts";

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
