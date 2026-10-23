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
        anordesk: {
          bg:      '#0a0a0a',
          surface: '#111111',
          border:  'rgba(255,255,255,0.06)',
        },
      },
      animation: {
        'in': 'fadeIn 160ms ease-out',
        'page-enter': 'fadeIn 160ms ease-out',
        breathe: 'breathe 10s ease-in-out infinite',
        'waiting-dot': 'waitingDot 1.4s ease-in-out infinite',
      },
      keyframes: {
        waitingDot: { '0%, 80%, 100%': { opacity: '0.25' }, '40%': { opacity: '1' } },
        breathe: { '0%, 100%': { opacity: '0.4' }, '50%': { opacity: '1' } },
        fadeIn: {
          '0%':   { opacity: '0.72' },
          '100%': { opacity: '1' },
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

