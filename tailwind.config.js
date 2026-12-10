/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#17221f',
        muted: '#78817c',
        canvas: '#f6f7f5',
        line: '#e8ebe7',
        forest: '#1e7657',
      },
      boxShadow: {
        soft: '0 12px 36px rgba(27, 44, 36, 0.045)',
      },
    },
  },
  plugins: [],
}
