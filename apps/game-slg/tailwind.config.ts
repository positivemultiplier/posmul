import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/presentation/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // AAA 삼국지 전술 SLG 스틸 슬레이트 · 샴페인 골드 팔레트
        ink: {
          950: "#141A22",
          900: "#1C242E",
          800: "#26313E",
          700: "#334152",
          600: "#47576B",
        },
        bronze: {
          500: "#9B7E52",
          400: "#BDA06E",
          300: "#D5BC90",
        },
        imperial: {
          gold: "#DFC186",
          jade: "#2E8B75",
          crimson: "#B8473E",
          parchment: "#EFE7D6",
        },
      },
    },
  },
  plugins: [],
};

export default config;
