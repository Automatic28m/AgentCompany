import type { Metadata } from "next";
import { Inter, Noto_Sans_Thai } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const latin = Inter({ subsets: ["latin"], variable: "--font-latin" });
const thai = Noto_Sans_Thai({ subsets: ["thai"], variable: "--font-thai" });
export const metadata: Metadata = { title: "Headquarters", description: "The CEO's software company", icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect width='16' height='16' rx='4' fill='%236e3b25'/><path d='M4 12V6l4-3 4 3v6z' fill='%23fff1d6'/></svg>" } };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en" className={`${latin.variable} ${thai.variable}`}><body>{children}</body></html>; }
