import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EDSIS",
  description: "Edukasi Digital, Sistem Informasi, dan Solusi Pembelajaran"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
