import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fit Wrapped",
    short_name: "Fit Wrapped",
    description: "Activity stories, goals, workouts and private challenges.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1967e8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
    shortcuts: [
      { name: "My matchups", url: "/?view=matchups" },
      { name: "Monthly goals", url: "/?view=goals" },
      { name: "Steps & activity", url: "/?view=overview" },
      { name: "Workout history", url: "/?view=workouts" },
    ],
  };
}
