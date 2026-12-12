/** @type {import('next').NextConfig} */
const path = require("path");

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      // Phục vụ file media từ local storage qua API server.
      // PHẢI đặt TRƯỚC quy tắc catch-all '/api/:path*', nếu không request
      // /api/static/... sẽ bị rewrite thành /api/static/... ở backend → 404.
      {
        source: '/api/static/:path*',
        destination: 'http://127.0.0.1:3001/static/:path*',
      },
      {
        source: '/api/:path*',
        destination: 'http://127.0.0.1:3001/:path*',
      },
    ];
  },
  webpack: (config) => {
    config.resolve.alias['@ama/shared'] = path.resolve(__dirname, '../packages/shared/dist');
    config.resolve.alias['@ama/validators'] = path.resolve(__dirname, '../packages/validators/dist');
    return config;
  },
};

module.exports = nextConfig;