/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9eaff',
          200: '#bcd9ff',
          300: '#8fbeff',
          400: '#5a99ff',
          500: '#2f74ff',
          600: '#1a55ec',
          700: '#1542c1',
          800: '#173a99',
          900: '#193678',
        },
      },
    },
  },
  plugins: [],
};
