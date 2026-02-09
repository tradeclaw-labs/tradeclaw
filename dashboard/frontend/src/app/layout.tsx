import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TradeClaw Dashboard",
  description: "AI-Driven Automated Trading on Solana & Ethereum",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-dark-950 text-white antialiased">
        {children}
      </body>
    </html>
  );
}
