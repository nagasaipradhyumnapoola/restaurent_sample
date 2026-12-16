import type { Metadata, Viewport } from "next";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Classic Foods — Table Assiisst",
  description:
    "Table-side dining OS for Classic Foods, Dharga Road, Pallavaram, Chennai. Pure Vegetarian.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-dvh bg-[#09090B] text-[#FAFAFA] antialiased selection:bg-[#E5A93C]/25 selection:text-[#FAFAFA]">
        {children}
      </body>
    </html>
  );
}
