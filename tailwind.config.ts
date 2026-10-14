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
        'in': 'fadeIn 0.38s cubic-bezier(0.22,1,0.36,1)',
        'page-enter': 'pageEnter 0.6s cubic-bezier(0.22,1,0.36,1)',
        'page-forward': 'pageForward 0.56s cubic-bezier(0.22,1,0.36,1)',
        'page-back': 'pageBack 0.56s cubic-bezier(0.22,1,0.36,1)',
        'nav-select': 'navSelect 0.45s cubic-bezier(0.22,1,0.36,1)',
        digit: 'digitIn 0.35s cubic-bezier(0.2,0.8,0.2,1)',
        breathe: 'breathe 10s ease-in-out infinite',
        'waiting-dot': 'waitingDot 1.4s ease-in-out infinite',
      },
      keyframes: {
        pageEnter: {
          '0%': { opacity: '0', transform: 'translateY(24px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pageForward: {
          '0%': { opacity: '0', transform: 'translateX(32px) scale(0.99)' },
          '100%': { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        pageBack: {
          '0%': { opacity: '0', transform: 'translateX(-32px) scale(0.99)' },
          '100%': { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        navSelect: {
          '0%': { transform: 'translateY(0) scale(0.9)' },
          '45%': { transform: 'translateY(-3px) scale(1.06)' },
          '100%': { transform: 'translateY(0) scale(1)' },
        },
        waitingDot: { '0%, 80%, 100%': { opacity: '0.25' }, '40%': { opacity: '1' } },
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

