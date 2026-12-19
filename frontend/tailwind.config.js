import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#292329',
        navy: { DEFAULT: '#291323', 700: '#3B1C32', 900: '#291323' },
        'slate-blue': '#3B1C32',
        'dark-navy': '#291323',
        plum: { DEFAULT: '#3B1C32', 900: '#291323' },
        terracotta: { DEFAULT: '#D66A4A', 700: '#A94F60' },
        peach: '#F19A7D',
        champagne: '#E8D4C2',
        cream: '#FFF5EB',
        white: '#FFFFFF',
        blue: { 50: '#FFF5EB', 100: '#E8D4C2', 200: '#FFF5EB', 300: '#F19A7D', DEFAULT: '#D66A4A', 700: '#A94F60', 900: '#291323' },
        sky: '#E8D4C2',
        canvas: '#FFF5EB',
        muted: '#777C80',
        line: '#E8D4C2',
        success: '#3B1C32',
        danger: '#DC2626',
        slate: { 100: '#FFF5EB', 200: '#E8D4C2', 300: '#D7C8BE', 400: '#A1A5A7', 500: '#777C80', 600: '#5C555C', 700: '#292329', 800: '#3B1C32' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 5px 20px rgba(41, 19, 35, .07)',
        pop: '0 14px 36px rgba(41, 19, 35, .13)',
      },
    },
  },
  plugins: [forms],
};
