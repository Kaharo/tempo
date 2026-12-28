import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Agent prompts and YAML config are read at runtime; ship them with every server function.
  outputFileTracingIncludes: {
    "/**": ["./agents/**/*", "./config/**/*"],
    // Post-card renderer reads Onest (Latin + Cyrillic) at runtime; Satori needs .woff, not .woff2.
    "/api/aimos/image/[id]": ["./node_modules/@fontsource/onest/files/onest-{latin,cyrillic}-{400,700}-normal.woff", "./public/minders-mark.png", "./data/manual/posts/*.png"],
  },
  serverExternalPackages: ["postgres"],
};
export default nextConfig;
