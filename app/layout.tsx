import type { Metadata, Viewport } from "next";
import { Manrope, Oswald } from "next/font/google";
import "./globals.css";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { CartProvider } from "@/components/CartContext";

const palmyraSans = Manrope({
  variable: "--font-palmyra-sans",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const palmyraDisplay = Oswald({
  variable: "--font-palmyra-display",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Palmyra | Culture. Sport. Identity.",
    template: "%s | Palmyra",
  },
  description:
    "Discover Palmyra — original videos, football culture, sportswear and accessories.",
  metadataBase: new URL("https://palmyras.vercel.app"),
  applicationName: "Palmyra",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080808",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${palmyraSans.variable} ${palmyraDisplay.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#080808] font-sans text-white">
        <CartProvider>
          <Navbar />
          {children}
          <Footer />
        </CartProvider>
      </body>
    </html>
  );
}