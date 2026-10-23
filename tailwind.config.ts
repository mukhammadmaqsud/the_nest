import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Onest', 'system-ui', 'sans-serif'],
      },
      colors: {
        zinc: { 50:'#edf0f3', 100:'#e2e7ed', 200:'#d5dce4', 300:'#c7cfd9', 400:'#a9b2bf', 500:'#909aa8', 600:'#778393', 700:'#434c58', 800:'#303741', 900:'#1c2025', 950:'#15181c' },
        accent: {
          DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)',
          foreground: 'var(--accent-foreground)',
          soft: 'var(--accent-text)',
          muted: 'var(--accent-muted)',
        },
        // Static fallback tokens — runtime accent is handled via CSS variables
        anordesk: {
          bg:      '#15181c',
          surface: '#1c2025',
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
        xl:  '0.5rem',
        '2xl': '0.75rem',
        '3xl': '1rem',
      },
    },
  },
  plugins: [],
};

export default config;

