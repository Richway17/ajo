/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingIncludes: { "/**/*": ["./assets/fonts/**"] },
  async headers() {
    return [{
      source: "/tusdc.:ext(png|json)",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Cache-Control", value: "public, max-age=3600" },
      ],
    }];
  },
};
