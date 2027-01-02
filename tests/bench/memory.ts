import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";
import type { CDPSession } from "@playwright/test";

type MemorySample = {
  during: string;
  totalMb: number;
  eachProcessMb: number[];
};
type BrowserProcess = { command: string; privateBytes: number };
type WindowsProcess = {
  ProcessId: number;
  CommandLine: string | null;
  PrivatePageCount: number;
};

export function recordExtensionMemory(devTools: CDPSession, firstPart: string) {
  const samples: MemorySample[] = [];
  let during = firstPart;
  let isRecording = true;
  const record = async () => {
    while (isRecording) {
      const startedDuring = during;
      const eachProcessMb = await extensionMemoryMb(devTools);
      const totalMb = eachProcessMb.reduce((sum, mb) => sum + mb, 0);
      samples.push({ during: startedDuring, totalMb, eachProcessMb });
      await setTimeout(100);
    }
  };
  const recording = record();
  return {
    startPart: (part: string) => {
      during = part;
    },
    stop: async () => {
      isRecording = false;
      await recording;
      return samples.toSorted((a, b) => b.totalMb - a.totalMb);
    },
  };
}

async function extensionMemoryMb(devTools: CDPSession): Promise<number[]> {
  const { processInfo } = await devTools.send("SystemInfo.getProcessInfo");
  const processIds = processInfo.map(({ id }) => id);
  const ofExtension = (
    process.platform === "win32"
      ? await readOnWindows(processIds)
      : processIds.map(readOnLinux)
  ).filter(({ command }) => command.includes("--extension-process"));
  if (ofExtension.length === 0) {
    throw new Error("The extension has no process to measure");
  }
  return ofExtension.map(({ privateBytes }) => Math.round(privateBytes / 1e6));
}

async function readOnWindows(
  processIds: readonly number[],
): Promise<BrowserProcess[]> {
  const { stdout } = await promisify(execFile)(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      "Get-CimInstance Win32_Process | Select-Object ProcessId, CommandLine, PrivatePageCount | ConvertTo-Json",
    ],
    { maxBuffer: 1e8 },
  );
  const processes = JSON.parse(stdout) as WindowsProcess[];
  return processes
    .filter(({ ProcessId }) => processIds.includes(ProcessId))
    .map(({ CommandLine, PrivatePageCount }) => ({
      command: CommandLine ?? "",
      privateBytes: PrivatePageCount,
    }));
}

function readOnLinux(processId: number): BrowserProcess {
  const folder = `/proc/${String(processId)}`;
  const hasEnded = { command: "", privateBytes: 0 };
  if (!existsSync(folder)) return hasEnded;
  const status = readFileSync(`${folder}/status`, "utf8");
  const kilobytes = /^RssAnon:\s+(\d+) kB$/m.exec(status)?.[1];
  if (kilobytes === undefined) return hasEnded;
  return {
    command: readFileSync(`${folder}/cmdline`, "utf8"),
    privateBytes: Number(kilobytes) * 1024,
  };
}
