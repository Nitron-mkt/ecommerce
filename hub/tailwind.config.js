/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          900: '#0a0e1a',
          850: '#0e1322',
          800: '#121829',
          700: '#1a2236',
          600: '#273048',
          500: '#3a4663',
        },
        brand: {
          400: '#8b9dff',
          500: '#6474ff',
          600: '#4f5fe0',
        },
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,.03) inset, 0 8px 30px -12px rgba(0,0,0,.6)',
      },
    },
  },
  plugins: [],
}
