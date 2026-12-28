/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: '#F6F3EE',
        ink: { DEFAULT: '#0B1B3A', soft: '#33415F', muted: '#6B7690' },
        line: '#E3DED5',
        mint: { DEFAULT: '#1F8F63', soft: '#E4F4EC' },
        coral: { DEFAULT: '#C2412D', soft: '#FBEAE6' },
        amber: { DEFAULT: '#A8690B', soft: '#FBF0DC' },
        steel: { DEFAULT: '#3B5B8C', soft: '#E8EEF7' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(11,27,58,0.04), 0 12px 32px -12px rgba(11,27,58,0.10)',
      },
    },
  },
  plugins: [],
}
