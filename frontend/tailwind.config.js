/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        perwer: {
          yellow: '#E5CF00',
          green: '#5E7C0A',
          dark: '#111111',
        },
      },
      fontFamily: {
        heading: ['"Plus Jakarta Sans"', '"Inter"', 'sans-serif'],
        body: ['"Public Sans"', '"DM Sans"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}