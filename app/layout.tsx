import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { RegisterServiceWorker } from "./_components/register-service-worker";
import { PageLoadingScreen } from "./_components/page-loading-screen";
import { ToastProvider } from "./_components/toast";
import { tw } from "@/lib/tw";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "VECTOR · Radar Hama Tanaman",
  description: "Pantau dan laporkan kondisi tanaman padi di Karawang, termasuk saat koneksi terbatas.",
  appleWebApp: { title: "VECTOR", statusBarStyle: "default", capable: true },
  icons: {
    icon: [
      { url: "/favicon.ico?v=tunas-4", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
      { url: "/favicon-vector.png?v=tunas-4", type: "image/png", sizes: "48x48" },
    ],
    shortcut: "/favicon.ico?v=tunas-4",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = { themeColor: "#143b2c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={tw(geist.variable)}>
      <body>
        <PageLoadingScreen />
        <ToastProvider>{children}</ToastProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
