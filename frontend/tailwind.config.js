import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#252A2D',
        navy: { DEFAULT: '#14283D', 700: '#203B52', 900: '#0D1D2D' },
        'slate-blue': '#203B52',
        'dark-navy': '#0D1D2D',
        terracotta: { DEFAULT: '#C66A4A', 700: '#AD563B' },
        cream: '#FFF9F0',
        white: '#FFFFFF',
        blue: { 50: '#F6EDE0', 100: '#FFF9F0', 200: '#FFF9F0', 300: '#C66A4A', DEFAULT: '#C66A4A', 700: '#AD563B', 900: '#14283D' },
        sky: '#F1E4D4',
        canvas: '#F6EDE0',
        muted: '#777C80',
        line: '#E5D7C5',
        success: '#203B52',
        danger: '#DC2626',
        slate: { 200: '#E5D7C5', 300: '#D6D0C8', 400: '#A1A5A7', 500: '#777C80', 600: '#5C6469', 700: '#252A2D', 800: '#203B52' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 5px 20px rgba(20, 40, 61, .07)',
        pop: '0 14px 36px rgba(20, 40, 61, .13)',
      },
    },
  },
  plugins: [forms],
};
