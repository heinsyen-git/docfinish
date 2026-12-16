/** @type {import('tailwindcss').Config} */
import defaultTheme from 'tailwindcss/defaultTheme';

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Font yang lebih nyaman dibaca, disimpan di dalam aplikasi (tidak memuat dari internet)
      fontFamily: { sans: ['"Plus Jakarta Sans Variable"', ...defaultTheme.fontFamily.sans] },
    },
  },
  plugins: [],
};
