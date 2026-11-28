import type { Config } from 'tailwindcss'

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#e6f4f1',
          subtle: '#ebf7f5',
          deep: '#d5eee8',
        },
        fund: {
          dark: '#0c110f',
          surface: '#111715',
          mint: '#eaf7f3',
          yellow: '#fcfde5',
          emerald: '#10b981',
          lime: '#d4f867',
          neon: '#00e396',
        }
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 8px 30px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 12px 36px rgba(0, 0, 0, 0.08)',
        'pill': '0 2px 8px rgba(0, 0, 0, 0.04)',
        'dark-glow': '0 10px 40px -10px rgba(16, 185, 129, 0.2)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.5s infinite',
        'slide-down': 'slideDown 0.25s ease-out forwards',
      }
    },
  },
  plugins: [],
} satisfies Config
