/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#070a12', 900: '#0b1020', 850: '#0f1628', 800: '#141d33', 700: '#1c2742', 600: '#2a3858', 500: '#3b4b72' },
        fg: { DEFAULT: '#e6ebf7', dim: '#a3aecb', mute: '#6f7b9b' },
        coral: { DEFAULT: '#ff6b4a', soft: '#ff8f76', deep: '#e0482a' },
        cyan: { DEFAULT: '#22d3ee', soft: '#67e8f9', deep: '#0891b2' },
        violet: { DEFAULT: '#8b5cf6', soft: '#a78bfa', deep: '#6d28d9' },
        ok: '#34d399', warn: '#fbbf24', bad: '#f87171',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(34,211,238,.25), 0 8px 40px -8px rgba(34,211,238,.25)',
        coral: '0 0 0 1px rgba(255,107,74,.3), 0 8px 40px -8px rgba(255,107,74,.35)',
      },
      keyframes: { shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } } },
      animation: { shimmer: 'shimmer 1.6s linear infinite' },
    },
  },
  plugins: [],
}
