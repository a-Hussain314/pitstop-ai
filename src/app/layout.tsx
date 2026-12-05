import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TRPCReactProvider } from "@/trpc/client";
import { Toaster } from "sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pitstop AI",
  description: "AI booking assistant for a car workshop",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Gives every page access to TanStack Query + tRPC */}
        <TRPCReactProvider>{children}</TRPCReactProvider>
        {/* One place for all toasts: toast.success(...) / toast.error(...) from anywhere */}
        <Toaster position="top-center" richColors closeButton expand />
      </body>
    </html>
  );
}
