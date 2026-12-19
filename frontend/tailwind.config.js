import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#252B36',
        navy: '#252B36',
        blue: { 50: '#DBEAFE', 100: '#DBEAFE', 200: '#DBEAFE', 300: '#2563EB', DEFAULT: '#174EA6', 700: '#123B80', 900: '#174EA6' },
        sky: '#DBEAFE',
        canvas: '#F3F6FA',
        muted: '#747B85',
        line: '#E2E8F0',
        success: '#168A52',
        danger: '#DC2626',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 4px 16px rgba(37, 43, 54, .06)',
        pop: '0 10px 28px rgba(37, 43, 54, .10)',
      },
    },
  },
  plugins: [forms],
};
