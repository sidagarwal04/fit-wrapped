import { appleReader } from "./apple";
import { mergeFitDays } from "./fit-recovery";
import type { Day } from "./recap";
import { csvLimit, readTakeout, takeoutArchive } from "./takeout";

// Slice reads keep both the input and each inflate operation bounded and yield
// to the browser between chunks, even for multi-gigabyte Apple Health exports.
async function stream(file: File, size: number, push: (chunk: Uint8Array, final: boolean) => void | boolean) {
  for (let offset = 0; offset < file.size; offset += size) {
    const bytes = new Uint8Array(await file.slice(offset, offset + size).arrayBuffer());
    if (push(bytes, offset + size >= file.size)) break;
  }
}

// Recovery is Fit-only: don't parse an unrelated Apple export or replace the
// dashboard. Closing the guide stops further reads, even on a large archive.
export async function readFitZip(file: File, signal: AbortSignal) {
  if (!/\.zip$/i.test(file.name)) throw new Error("Expected a Google Fit ZIP.");
  const fit = takeoutArchive();
  await stream(file, 32 * 1024, (chunk, final) => {
    signal.throwIfAborted();
    fit.archive.push(chunk, final);
  });
  signal.throwIfAborted();
  return fit.finish();
}

export async function recoverFitZip(existing: Day[], file: File, signal: AbortSignal, today?: string) {
  return mergeFitDays(existing, await readFitZip(file, signal), today);
}

export async function readImport(file: File): Promise<{ days: Day[]; source: "Takeout" | "Apple Health" }> {
  if (/\.csv$/i.test(file.name)) {
    if (file.size > csvLimit) throw new Error("Choose the daily Google Fit summary CSV (up to 8 MB).");
    return { source: "Takeout", days: readTakeout(new Uint8Array(await file.arrayBuffer()), false) };
  }
  if (/\.xml$/i.test(file.name)) {
    const apple = appleReader();
    await stream(file, 512 * 1024, apple.push);
    return { source: "Apple Health", days: apple.finish() };
  }
  if (!/\.zip$/i.test(file.name)) throw new Error("Choose a Google Fit CSV, Apple Health XML, or ZIP export.");
  let apple: ReturnType<typeof appleReader> | undefined;
  let complete = false;
  const fit = takeoutArchive(entry => {
    if (apple || !/(^|\/)export\.xml$/i.test(entry.name)) return;
    const reader = appleReader();
    apple = reader;
    entry.ondata = (error, data, final) => {
      if (error) throw error;
      reader.push(data, final);
      complete = final;
    };
    entry.start();
  });
  await stream(file, 32 * 1024, (chunk, final) => {
    fit.archive.push(chunk, final);
    return complete; // Skip the often very large export_cda.xml and route files.
  });
  if (apple) return { source: "Apple Health", days: apple.finish() };
  return { source: "Takeout", days: fit.finish() };
}
