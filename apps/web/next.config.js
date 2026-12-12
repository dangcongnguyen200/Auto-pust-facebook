/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      // Phục vụ file media từ local storage qua API server.
      // PHẢI đặt TRƯỚC quy tắc catch-all '/api/:path*', nếu không request
      // /api/static/... sẽ bị rewrite thành /api/static/... ở backend → 404.
      {
        source: '/api/static/:path*',
        destination: 'http://localhost:3001/static/:path*',
      },
      {
        source: '/api/:path*',
        destination: 'http://localhost:3001/:path*',
      },
    ];
  },
};

module.exports = nextConfig;