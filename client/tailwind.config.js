/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        emergency: '#D32F2F',
        driverBlue: '#1565C0',
        hospitalTeal: '#00897B',
        adminIndigo: '#3949AB',
      },
    },
  },
  plugins: [],
};
