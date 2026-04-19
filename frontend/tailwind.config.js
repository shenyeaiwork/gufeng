/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        up: '#f5455c',
        down: '#0aae4a',
        primary: '#3b82f6',
      }
    },
  },
  plugins: [],
}
