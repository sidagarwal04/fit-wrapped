import { serveSync, syncBody, syncConfig } from "../../../lib/sync-service";

// Server-to-server bridge for the explicitly trusted development OAuth client.
// No browser cookies or CORS. Opening a session always requires a fresh Google JWT.
export async function POST(request: Request) {
  const config = syncConfig();
  const headers = { "Cache-Control": "private, no-store" };
  if (config?.mode !== "host" || !config.localClient || request.headers.has("origin")) {
    return new Response(null, { status: 404, headers });
  }
  try {
    const result = await serveSync(config.key, config.localClient, await syncBody(request));
    return Response.json(result, { headers });
  } catch {
    return new Response(null, { status: 403, headers });
  }
}
