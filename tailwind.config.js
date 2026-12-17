/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          dark: 'rgb(var(--color-bg-dark) / <alpha-value>)',
          light: 'rgb(var(--color-bg-light) / <alpha-value>)',
        },
        card: {
          dark: 'rgb(var(--color-card-dark) / <alpha-value>)',
          light: 'rgb(var(--color-card-light) / <alpha-value>)',
        },
        fill: {
          dark: 'rgb(var(--color-fill-dark) / <alpha-value>)',
          light: 'rgb(var(--color-fill-light) / <alpha-value>)',
        },
        line: {
          dark: 'rgb(var(--color-line-dark) / <alpha-value>)',
          light: 'rgb(var(--color-line-light) / <alpha-value>)',
        },
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        'accent-fg': 'rgb(var(--color-accent-fg) / <alpha-value>)',
        success: 'rgb(var(--color-success) / <alpha-value>)',
      },
    },
  },
  plugins: [],
};
