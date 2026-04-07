import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Allow requests to backend API from browser during development
  async rewrites() {
    return [];
  },
};

export default nextConfig;
