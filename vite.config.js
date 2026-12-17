export default {
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/call": { target: "ws://127.0.0.1:3000", ws: true },
    },
    fs: {
      deny: [
        "**/.accord/**",
        "**/.venv/**",
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
      ],
    },
  },
};
