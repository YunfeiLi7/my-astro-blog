/** @type {import('tailwindcss').Config} */
import { addDynamicIconSelectors } from "@iconify/tailwind";
import typography from "@tailwindcss/typography";
import daisyUI from "daisyui";
import { SITE_THEME } from "./src/config";

// Keep the stored theme IDs so returning readers retain their day/night choice.
const paper = {
  "--rounded-box": "0.45rem",
  "--rounded-btn": "0.3rem",
  "--rounded-badge": "0.2rem",
  "--btn-text-case": "none",
  "--animation-btn": "0s",
  "--btn-focus-scale": "1",
};

export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      borderRadius: { xl: "0.45rem", "2xl": "0.55rem" },
      boxShadow: {
        sm: "0 1px 2px rgb(30 40 33 / 0.04)",
        md: "0 2px 8px rgb(30 40 33 / 0.05)",
        lg: "0 4px 16px rgb(30 40 33 / 0.06)",
        xl: "0 6px 24px rgb(30 40 33 / 0.08)",
      },
      fontFamily: {
        sans: [
          "'LXGW WenKai'",
          '"PingFang SC"',
          '"Microsoft YaHei"',
          "system-ui",
          "sans-serif",
        ],
        serif: [
          "'LXGW WenKai'",
          '"Noto Serif SC"',
          '"Songti SC"',
          "serif",
        ],
        mono: [
          "'JetBrains Mono'",
          "'LXGW WenKai'",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  safelist: [
    "alert",
    "alert-info",
    "alert-success",
    "alert-warning",
    "alert-error",
  ],
  plugins: [daisyUI, typography, addDynamicIconSelectors()],
  daisyui: {
    themes: [{
      [SITE_THEME.light]: {
        ...paper,
        "color-scheme": "light",
        "base-100": "#faf7ee", "base-200": "#f2eee2", "base-300": "#dcd7c8",
        "base-content": "#283a33",
        primary: "#385f50", "primary-content": "#fffdf4",
        secondary: "#994432", "secondary-content": "#fffaf2",
        accent: "#80612d", "accent-content": "#fffaf2",
        neutral: "#303d36", "neutral-content": "#faf7ee",
        info: "#38657a", success: "#39694b", warning: "#976113", error: "#a3402e",
      },
      [SITE_THEME.dark]: {
        ...paper,
        "color-scheme": "dark",
        "base-100": "#182522", "base-200": "#21332f", "base-300": "#3c5048",
        "base-content": "#efe9d8",
        primary: "#a8c8b3", "primary-content": "#132a21",
        secondary: "#edaa91", "secondary-content": "#311e19",
        accent: "#dcbc84", "accent-content": "#302416",
        neutral: "#0f1b19", "neutral-content": "#efe9d8",
        info: "#a2c7d8", success: "#a1c99d", warning: "#e8bd78", error: "#f59880",
      },
    }],
    darkTheme: SITE_THEME.dark,
    logs: false, // Shows info about daisyUI version and used config in the console when building your CSS
  },
};
