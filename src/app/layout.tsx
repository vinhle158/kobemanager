import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KOBE MANAGER — Quản trị Phòng Net",
  description: "Hệ thống quản trị vận hành phòng net nội bộ tinh gọn",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "KOBE MANAGER",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#F5F5F7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={inter.variable}>
      <body className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#007AFF]/15 selection:text-[#007AFF]">
        {children}
      </body>
    </html>
  );
}
