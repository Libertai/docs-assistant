/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@libertai/docs-assistant-core",
    "@libertai/docs-assistant-react",
    "@libertai/docs-assistant-fumadocs",
  ],
};

export default nextConfig;
