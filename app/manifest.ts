import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fit Wrapped",
    short_name: "Fit Wrapped",
    description: "Activity stories, achievements and workout history.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1967e8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
    shortcuts: [
      { name: "My Fit Wrapped", url: "/?view=overview" },
      { name: "Workouts", url: "/?view=workouts" },
    ],
  };
}
