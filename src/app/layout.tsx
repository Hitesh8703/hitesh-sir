import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, JetBrains_Mono, Oxanium } from "next/font/google";
import "./globals.css";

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
    default: "Hitesh Sir — Academic Portal",
    template: "%s · Hitesh Sir",
  },
  description:
    "The private academic portal for Hitesh Sir's students: subjects, papers and progress in one place.",
};

export const viewport: Viewport = {
  themeColor: "#0b1320",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} ${cardDisplay.variable} ${cardMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
