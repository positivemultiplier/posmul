import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PosMul 삼국지 천하결전 | game.posmul.com",
  description: "기부물품이 걸린 성채를 점령·수성하고 예측으로 이어지는 사각 다이아몬드 타일 삼국지 SLG",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
  },
};

export default function RootLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-ink-950 text-imperial-parchment antialiased selection:bg-imperial-gold/30 selection:text-imperial-gold overflow-hidden">
        {children}
      </body>
    </html>
  );
}
