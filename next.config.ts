import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Dev only: let a phone on the same WiFi load the dev server through the laptop's IP
  // (http://192.168.x.x:3000). Next.js blocks other hostnames than localhost by default.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*'],
  // Landing page photos come from Unsplash's CDN (free Unsplash License); next/image resizes them
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
