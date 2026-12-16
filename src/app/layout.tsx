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
    "Digital dining and table assistance for Classic Foods, Dharga Road, Pallavaram, Chennai.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F4EAD5",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="heritage-canvas min-h-dvh text-[#211613] antialiased selection:bg-[#C2872B]/25 selection:text-[#211613]">
        {children}
      </body>
    </html>
  );
}
