/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { 900: '#061a33', 800: '#0b2545', 700: '#13315c', 600: '#1b4965' },
        teal: { 500: '#14b8a6', 600: '#0d9488', 400: '#2dd4bf' },
      },
      boxShadow: { card: '0 1px 3px rgba(11,37,69,.06), 0 8px 24px rgba(11,37,69,.04)' },
    },
  },
  plugins: [],
};
