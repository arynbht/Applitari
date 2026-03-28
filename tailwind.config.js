/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0D1117",
        surface: "#13181F",
        surfaceHigh: "#1C2330",
        border: "#21262D",
        electricBlue: "#6366F1",  // Sensi indigo — more trustworthy than raw cyan-blue
        sensiBlue: "#6366F1",
        sensiGreen: "#10B981",
        sensiAmber: "#F59E0B",
        sensiRed: "#EF4444",
        textMuted: "#8B949E",
        textSubtle: "#6E7681",
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(99, 102, 241, 0.3), 0 0 20px rgba(99, 102, 241, 0.08)',
        card: '0 1px 3px rgba(0,0,0,0.4), 0 4px 16px rgba(0,0,0,0.3)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      },
      animation: {
        'fade-in': 'fade-in 0.8s ease-out forwards',
      }
    },
  },
  plugins: [],
}
