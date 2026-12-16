/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Editorial theme: oxblood ground, cream poster type, one gold accent. The token names are kept from the
      // first theme so pages did not have to change: cyan = gold accent, violet = stone, coral = scarlet.
      colors: {
        ink: { 950: '#0d0303', 900: '#170607', 850: '#1f090b', 800: '#2a0d10', 700: '#3b1418', 600: '#562026', 500: '#7a343b' },
        fg: { DEFAULT: '#f5efd6', dim: '#cdbfa9', mute: '#a89585' },
        coral: { DEFAULT: '#ff4d3d', soft: '#ff8a7a', deep: '#b3201a' },
        cyan: { DEFAULT: '#ffcf3a', soft: '#ffe08a', deep: '#b8860b' },
        violet: { DEFAULT: '#c7b59b', soft: '#e9dec4', deep: '#7d6b54' },
        ok: '#8fd6a0', warn: '#ff9f43', bad: '#ff8f8f',
      },
      borderRadius: { DEFAULT: '2px', md: '2px', lg: '3px', xl: '3px', '2xl': '4px' },
      fontFamily: {
        display: ['"Bebas Neue"', 'Oswald', 'Impact', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 24px 60px -30px rgba(0,0,0,.9)',
        coral: '0 16px 40px -20px rgba(255,77,61,.6)',
      },
      keyframes: { shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } } },
      animation: { shimmer: 'shimmer 1.6s linear infinite' },
    },
  },
  plugins: [],
}
