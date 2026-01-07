import type { Metadata } from "next";
import { Shippori_Mincho, Zen_Maru_Gothic } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const bodyFont = Zen_Maru_Gothic({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-body",
});

const headingFont = Shippori_Mincho({
  weight: ["400", "600", "700"],
  subsets: ["latin"],
  variable: "--font-heading",
});

export const metadata: Metadata = {
  title: "SakeScope Photo",
  description: "居酒屋メニューの日本酒を一瞬で一覧化",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="light" data-theme="light">
      <body className={`${bodyFont.variable} ${headingFont.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
