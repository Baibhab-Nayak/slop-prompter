import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'Fira Code',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
      colors: {
        canvas: '#0A0B0E',
        surface: {
          DEFAULT: '#111318',
          elevated: '#171A21',
          subtle: '#0E1014',
        },
        border: {
          DEFAULT: '#232732',
          strong: '#343A4A',
        },
        ink: {
          DEFAULT: '#F2F4F8',
          muted: '#9CA3B2',
          dim: '#6B7280',
        },
        signal: {
          DEFAULT: '#E5FF44',
          hover: '#D6F52E',
          muted: 'rgba(229, 255, 68, 0.12)',
        },
        amber: {
          slop: '#F59E0B',
        },
        danger: {
          DEFAULT: '#F43F5E',
        },
        ok: {
          DEFAULT: '#10B981',
        },
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
