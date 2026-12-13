import { maxFileBytes } from "../../../lib/goals";
import { syncGoals, SyncError } from "../../../lib/goals-sync";

export const runtime = "nodejs";

const reply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

async function body(request: Request) {
  if (Number(request.headers.get("content-length")) > maxFileBytes) throw new SyncError(413);
  const reader = request.body?.getReader();
  if (!reader) throw new SyncError(400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxFileBytes) {
      await reader.cancel();
      throw new SyncError(413);
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new SyncError(400);
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host") ||
      new URL(request.url).search || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return reply({}, 403);
  }
  try {
    return reply(syncGoals(await body(request)));
  } catch (error) {
    if (error instanceof SyncError) return reply(error.current ?? {}, error.status);
    return reply({}, 503);
  }
}
