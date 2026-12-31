import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: { default: "Keyward — your passwords, end-to-end encrypted", template: "%s · Keyward" },
  description: "Keyward keeps your passwords, 2FA codes, cards and notes encrypted on your device. Share an item safely with an expiring link.",
  applicationName: "Keyward",
  icons: { icon: "/icon.svg" },
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#0c1222", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
