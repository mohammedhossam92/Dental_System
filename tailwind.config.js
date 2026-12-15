/** @type {import('tailwindcss').Config} */

// The clinic brand: a calm clinical blue. Every accent family that used to compete
// for attention (indigo, blue, purple, teal…) resolves to this one scale, so colour
// is only used to mean something: green = done, amber = waiting, rose = problem.
const brand = {
  50: '#eff8fb',
  100: '#d8edf5',
  200: '#b3dceb',
  300: '#7fc3dc',
  400: '#43a2c5',
  500: '#2486ab',
  600: '#1a6d8f',
  700: '#1a5974',
  800: '#1c4b60',
  900: '#1b3f51',
  950: '#0e2836',
};

const ink = {
  50: '#f5f7f9',
  100: '#ebeff2',
  200: '#dbe2e7',
  300: '#bfcad2',
  400: '#8d9ca8',
  500: '#64747f',
  600: '#4c5b66',
  700: '#3a4751',
  800: '#1f2a33',
  900: '#141d24',
  950: '#0c1318',
};

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand,
        gray: ink,
        slate: ink,
        indigo: brand,
        blue: brand,
        purple: brand,
        violet: brand,
        fuchsia: brand,
        teal: brand,
        cyan: brand,
        sky: brand,
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(14 40 54 / 0.05)',
        pop: '0 12px 32px -8px rgb(14 40 54 / 0.22), 0 2px 6px rgb(14 40 54 / 0.08)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 140ms ease-out',
        'rise-in': 'rise-in 180ms ease-out',
      },
    },
  },
  plugins: [],
};
