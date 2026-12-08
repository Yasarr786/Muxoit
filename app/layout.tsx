import type { Metadata } from "next";
import "./globals.css";
import Shell from "@/components/Shell";

export const metadata: Metadata = { title: "muxoit — video & audio tools", description: "Local video and audio tools powered by FFmpeg." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased"><Shell>{children}</Shell></body>
    </html>
  );
}
