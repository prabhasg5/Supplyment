/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['react-globe.gl', 'three'],
  webpack: (config) => {
    // Handle Three.js and Globe.gl properly
    config.externals = [...(config.externals || [])];
    return config;
  },
};

module.exports = nextConfig;
