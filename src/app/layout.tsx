import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, JetBrains_Mono, Oxanium } from "next/font/google";
import "./globals.css";
import { themeBoot } from "@/lib/theme";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

// Student identity cards: display labels and engraved micro-type.
const cardDisplay = Oxanium({ variable: "--font-card-display", subsets: ["latin"], weight: ["400", "600", "700", "800"], preload: false });
const cardMono = JetBrains_Mono({ variable: "--font-card-mono", subsets: ["latin"], weight: ["400", "600"], preload: false });

export const metadata: Metadata = {
  title: {
    default: "Hitesh's Portal",
    template: "%s · Hitesh's Portal",
  },
  description:
    "Hitesh's Portal: subjects, papers and progress in one private place.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${fraunces.variable} ${cardDisplay.variable} ${cardMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
