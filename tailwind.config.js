/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Tajawal', 'Readex Pro', 'system-ui', 'sans-serif'],
        display: ['Cairo', 'Readex Pro', 'Tajawal', 'system-ui', 'sans-serif'],
      },
      colors: {
        academy: {
          bg: '#F8FAFC',
          surface: '#FFFFFF',
          primary: '#2563EB',
          gold: '#F59E0B',
          success: '#10B981',
          error: '#EF4444',
          darkBg: '#0F172A',
          darkSurface: '#1E293B',
        },
        school: {
          cream: '#F8FAFC',
          gold: '#F59E0B',
          teal: '#0F766E',
          sky: '#2563EB',
          coral: '#EA580C',
          berry: '#7C3AED',
          mint: '#10B981',
        },
      },
      boxShadow: {
        glossy: '0 8px 24px -4px rgba(15, 23, 42, 0.25), inset 0 2px 2px rgba(255, 255, 255, 0.6)',
        card: '0 10px 28px -8px rgba(15, 23, 42, 0.14)',
        glowGold: '0 0 28px rgba(251, 191, 36, 0.85), 0 0 12px rgba(245, 158, 11, 0.9)',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px) scale(1)' },
          '50%': { transform: 'translateY(-7px) scale(1.015)' },
        },
        pulseGlow: {
          '0%, 100%': { transform: 'scale(1)', boxShadow: '0 0 14px rgba(251, 191, 36, 0.7)' },
          '50%': { transform: 'scale(1.06)', boxShadow: '0 0 30px rgba(251, 191, 36, 1)' },
        },
        softShake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-6px)' },
          '40%': { transform: 'translateX(6px)' },
          '60%': { transform: 'translateX(-4px)' },
          '80%': { transform: 'translateX(4px)' },
        },
        confettiFall: {
          '0%': { transform: 'translateY(-20px) rotate(0deg)', opacity: '1' },
          '100%': { transform: 'translateY(340px) rotate(540deg)', opacity: '0' },
        },
      },
      animation: {
        'float-slow': 'floatSlow 3.6s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'soft-shake': 'softShake 0.45s ease-in-out',
        'confetti-fall': 'confettiFall 2.4s ease-out forwards',
      },
    },
  },
  plugins: [],
};
