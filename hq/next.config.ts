import type { NextConfig } from "next";
// HQ_DIST ใช้สร้างหน้าเว็บฉบับทดลองแยกจากฉบับที่บริษัทเปิดใช้อยู่
const config: NextConfig = { output: "export", images: { unoptimized: true }, reactStrictMode: true, devIndicators: false, ...(process.env.HQ_DIST ? { distDir: process.env.HQ_DIST } : {}) };
export default config;
