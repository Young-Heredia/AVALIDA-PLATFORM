/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        canvas: "#f8fafc",
        line: "#e2e8f0",
        primary: "#2563eb",
        "primary-dark": "#1e3a8a",
        accent: "#7c3aed",
      },
      fontFamily: {
        sans: ["Outfit", "Segoe UI", "sans-serif"],
        serif: ["Fraunces", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 20px 50px -24px rgba(15, 23, 42, 0.35)",
      },
    },
  },
  plugins: [],
};
