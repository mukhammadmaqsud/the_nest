import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        accent: {
          DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)',
          foreground: 'var(--accent-foreground)',
          soft: 'var(--accent-text)',
          muted: 'var(--accent-muted)',
        },
        // Static fallback tokens — runtime accent is handled via CSS variables
        nest: {
          bg:      '#0a0a0a',
          surface: '#111111',
          border:  'rgba(255,255,255,0.06)',
        },
      },
      animation: {
        'in': 'fadeIn 0.4s ease-out',
        digit: 'digitIn 0.35s cubic-bezier(0.2,0.8,0.2,1)',
        breathe: 'breathe 10s ease-in-out infinite',
      },
      keyframes: {
        digitIn: { '0%': { opacity: '0', transform: 'translateY(25%)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        breathe: { '0%, 100%': { opacity: '0.4' }, '50%': { opacity: '1' } },
        fadeIn: {
          '0%':   { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      borderRadius: {
        xl:  '0.75rem',
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};

export default config;

