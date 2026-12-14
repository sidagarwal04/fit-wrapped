import Home from "./Home";
import { headers } from "next/headers";
import { connection } from "next/server";
import { syncConfig } from "../lib/sync-service";
import { returnConfig } from "../lib/return-session";

export default async function Page() {
  await connection();
  const configured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const automatic = !!returnConfig() && (await headers()).get("host") === "fit-wrapped.netlify.app";
  return <Home configured={configured} syncEnabled={!!syncConfig()} automatic={automatic} />;
}
