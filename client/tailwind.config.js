/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#FC8019',
          hover: '#E8700F',
          foreground: '#FFFFFF',
        },
        charcoal: '#1B1B1F',
        muted: {
          DEFAULT: '#FFF0E5',
          foreground: '#6B6B76',
        },
        background: 'var(--bg-background)',
        surface: 'var(--bg-surface)',
        border: 'var(--border-color)',
        success: '#1BA672',
        info: '#3B82F6',
        warning: '#F5A524',
        danger: '#E5484D',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px rgba(252, 128, 25, 0.08)',
        card: '0 4px 20px rgba(27, 27, 31, 0.05)',
      },
      borderRadius: {
        '2xl': '1rem',
        xl: '0.75rem',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
