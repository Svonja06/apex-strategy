import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        carbon: {
          950: '#06080b',
          900: '#0a0d12',
          850: '#0e1218',
          800: '#131820',
          750: '#181e28',
          700: '#1f2632',
          600: '#2a3341',
          500: '#3a4557',
          400: '#5b6678',
          300: '#8792a5',
          200: '#b5bfcf',
          100: '#dfe5ee',
        },
        tyre: {
          soft: '#ef3b3b',
          medium: '#f6c915',
          hard: '#f1f3f5',
          inter: '#2fbf5b',
          wet: '#2f7fe6',
        },
        stratA: '#22d3ee',
        stratB: '#f472b6',
        apex: '#e10600',
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'Liberation Mono', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.6)',
      },
    },
  },
  plugins: [],
} satisfies Config;
