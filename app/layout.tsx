import type { Metadata, Viewport } from "next";
import "@fontsource-variable/outfit/index.css";
import "./style.css";
import { site } from "./site";

const title = `${site.name} — Your year in motion`;
const images = [{
  url: "/fit-wrapped.png?v=2",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Fit Wrapped — Your year in motion. A runner on a blue, mint and gold track beside a “Get started” button.",
}];

export const viewport: Viewport = { themeColor: site.themeColor };

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  applicationName: site.name,
  title,
  description: site.description,
  alternates: { canonical: site.url },
  robots: { index: true, follow: true, "max-image-preview": "large" },
  openGraph: {
    type: "website",
    url: site.url,
    siteName: site.name,
    title,
    description: site.description,
    images,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description: site.description,
    images,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
