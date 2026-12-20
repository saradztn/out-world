import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OUR WORLD ❤️ — عالمنا الخاص",
  description: "عالم مشترك ينضم إليه المستخدمون بحساباتهم.",
  applicationName: "OUR WORLD",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#fbf5f2",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" data-theme="rose-dream" data-mode="light">
      <body>{children}</body>
    </html>
  );
}
