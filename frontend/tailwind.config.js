import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#202724',
        navy: '#082F2F',
        teal: { DEFAULT: '#082F2F', 700: '#0F4A4A' },
        terracotta: { DEFAULT: '#C66A4A', 700: '#A64F36' },
        cream: '#FFF9F0',
        white: '#FFF9F0',
        blue: { 50: '#F8E8E0', 100: '#F4DED2', 200: '#EBC3B1', 300: '#D88B70', DEFAULT: '#C66A4A', 700: '#A64F36', 900: '#082F2F' },
        sky: '#F1E4D4',
        canvas: '#F6EDE0',
        muted: '#7A817D',
        line: '#E5D7C5',
        success: '#168A52',
        danger: '#DC2626',
        slate: { 400: '#92958E', 500: '#7A817D', 600: '#5E6963', 700: '#39443F', 800: '#28332E' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 5px 20px rgba(8, 47, 47, .07)',
        pop: '0 14px 36px rgba(8, 47, 47, .13)',
      },
    },
  },
  plugins: [forms],
};
