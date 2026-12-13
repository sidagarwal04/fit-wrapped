import type { Metadata } from "next";
import "@fontsource-variable/outfit/index.css";
import "./style.css";

export const metadata: Metadata = {
  title: "Fit Wrapped 2026 — Your year in motion",
  description: "Explore workouts by day and activity, discover achievements, create stories and challenge friends with Google Health, Google Fit or Apple Health data.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
