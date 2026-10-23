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
        zinc: {
          50: 'rgb(var(--neutral-50, 237 240 243) / <alpha-value>)',
          100: 'rgb(var(--neutral-100, 226 231 237) / <alpha-value>)',
          200: 'rgb(var(--neutral-200, 213 220 228) / <alpha-value>)',
          300: 'rgb(var(--neutral-300, 199 207 217) / <alpha-value>)',
          400: 'rgb(var(--neutral-400, 169 178 191) / <alpha-value>)',
          500: 'rgb(var(--neutral-500, 144 154 168) / <alpha-value>)',
          600: 'rgb(var(--neutral-600, 119 131 147) / <alpha-value>)',
          700: 'rgb(var(--neutral-700, 67 76 88) / <alpha-value>)',
          800: 'rgb(var(--neutral-800, 48 55 65) / <alpha-value>)',
          900: 'rgb(var(--neutral-900, 28 32 37) / <alpha-value>)',
          950: 'rgb(var(--neutral-950, 21 24 28) / <alpha-value>)',
        },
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
        xl:  'var(--radius-xl, 0.5rem)',
        '2xl': 'var(--radius-2xl, 0.75rem)',
        '3xl': 'var(--radius-3xl, 1rem)',
      },
    },
  },
  plugins: [],
};

export default config;

