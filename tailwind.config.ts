import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg0: "#0B0716",
        bg1: "#120A24",
        bg2: "#1E1338",
        surface: "rgba(255,255,255,0.03)",
        surfaceHi: "rgba(255,255,255,0.06)",
        borderCol: "rgba(167,139,250,0.14)",
        borderHi: "rgba(167,139,250,0.32)",
        violet: "#8B5CF6",
        indigo: "#6366F1",
        cyanGlow: "#22D3EE",
        magentaGlow: "#E879F9",
        textHi: "#F3EFFF",
        textMid: "#B8AEDB",
        textLow: "#7C7299",
        amberGlow: "#F5B759",
        greenGlow: "#4ADE80",
        redGlow: "#FB7185",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
      },
      borderRadius: {
        xl2: "18px",
      },
      keyframes: {
        spin7: { to: { transform: "rotate(360deg)" } },
        breathe: {
          "0%,100%": { transform: "scale(1)" },
          "50%": { transform: "scale(0.93)" },
        },
        ring: {
          "0%": { transform: "scale(1)", opacity: "0.6" },
          "100%": { transform: "scale(1.55)", opacity: "0" },
        },
        pulseDot: {
          "0%,100%": { opacity: "1" },
          "50%": { opacity: "0.3" },
        },
      },
      animation: {
        spin7: "spin7 7s linear infinite",
        breathe: "breathe 2.8s ease-in-out infinite",
        ring: "ring 3.4s ease-out infinite",
        pulseDot: "pulseDot 1.6s infinite",
      },
    },
  },
  plugins: [],
};
export default config;
