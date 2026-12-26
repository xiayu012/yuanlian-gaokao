/** @type {import('next').NextConfig} */
export default {
  basePath: '/gaokao',
  reactStrictMode: true,
  serverExternalPackages: ['@vowpalwabbit/vowpalwabbit'],
  outputFileTracingIncludes: {
    '/api/rank': ['./node_modules/@vowpalwabbit/vowpalwabbit/**/*'],
    '/api/train': ['./node_modules/@vowpalwabbit/vowpalwabbit/**/*'],
    '/api/collect': ['./public/content/graph.json', './public/content/videos.json', './public/content/ph/graph.json', './public/content/ph/videos.json'],
  },
  poweredByHeader: false,
};
