import type { Metadata } from "next";
import ConnectionBanner from "./ConnectionBanner";
import KeepAwake from "./KeepAwake";
import { LOOK } from "@/lib/look";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    template: '%s | 교회 키오스크',
    default: '교회 키오스크',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" data-look={LOOK} className="h-full">
      <body className="min-h-full"><ConnectionBanner /><KeepAwake />{children}</body>
    </html>
  );
}
