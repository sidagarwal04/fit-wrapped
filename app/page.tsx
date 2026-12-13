import Home from "./Home";
import { connection } from "next/server";
import { syncConfig } from "../lib/sync-service";

export default async function Page() {
  await connection();
  const configured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return <Home configured={configured} syncEnabled={!!syncConfig()} />;
}
