import type { Metadata } from "next";
import "./globals.css";
import { NavShell } from "@/components/NavShell";

export const metadata: Metadata = {
  title: "ITC-Lock — Pre-Payment GST Retention & GSTR-2B/IMS Engine",
  description:
    "Stop Input Tax Credit (ITC) cash leakage before money leaves the buyer's bank account. Built with Gemini 3.5 Flash & deterministic SQLite reconciliation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <NavShell>{children}</NavShell>
      </body>
    </html>
  );
}
