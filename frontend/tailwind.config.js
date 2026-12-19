import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#241820',
        navy: { DEFAULT: '#321326', 700: '#421A32', 900: '#24101C' },
        'slate-blue': '#421A32',
        'dark-navy': '#24101C',
        plum: { DEFAULT: '#421A32', 900: '#321326' },
        terracotta: { DEFAULT: '#D96F4D', 700: '#B85A3D' },
        peach: '#F39A7C',
        champagne: '#E8D3BD',
        cream: '#FFF5EA',
        white: '#FFFFFF',
        blue: { 50: '#FFF5EA', 100: '#E8D3BD', 200: '#F6DFD4', 300: '#F39A7C', DEFAULT: '#D96F4D', 700: '#B85A3D', 900: '#321326' },
        sky: '#E8D3BD',
        canvas: '#FFF5EA',
        muted: '#82777A',
        line: '#E8D3BD',
        success: '#745044',
        danger: '#DC2626',
        slate: { 100: '#FFF5EA', 200: '#E8D3BD', 300: '#D8C9BE', 400: '#A79BA0', 500: '#82777A', 600: '#665961', 700: '#241820', 800: '#421A32' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 26px rgba(50, 19, 38, .07)',
        pop: '0 18px 42px rgba(50, 19, 38, .14)',
      },
    },
  },
  plugins: [forms],
};
