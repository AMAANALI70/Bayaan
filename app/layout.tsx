import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Anek_Devanagari, Anek_Kannada, DM_Mono, Instrument_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";

const isans = Instrument_Sans({ variable: "--font-isans", subsets: ["latin"] });
const iserif = Instrument_Serif({ variable: "--font-iserif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const dmmono = DM_Mono({ variable: "--font-dmmono", subsets: ["latin"], weight: ["400", "500"] });
const anekDeva = Anek_Devanagari({ variable: "--font-anek-deva", subsets: ["devanagari"], preload: false });
const anekKn = Anek_Kannada({ variable: "--font-anek-kn", subsets: ["kannada"], preload: false });

export const metadata: Metadata = {
  title: "Bayaan · Speak it. Bayaan writes the FIR.",
  description:
    "Tell what happened in Hindi, Kannada or English. Bayaan turns it into a police complaint the station must accept, gives you the words to say at the counter, files it and tracks it.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050d0a",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // font variables live on <html>: the theme's font stacks are resolved at :root
    <html lang="en" className={`${isans.variable} ${iserif.variable} ${dmmono.variable} ${anekDeva.variable} ${anekKn.variable}`}>
      <body className="min-h-dvh">
        {children}
        {/* Sakuga VFX core (MIT, finktheartist/sakuga-vfx): springs + impact effects on one canvas */}
        <Script src="/vendor/sakuga-core.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
