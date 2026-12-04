import type { Config } from 'tailwindcss';

export default <Partial<Config>>{
  darkMode: 'class',
  content: [
    './app/**/*.{vue,js,ts}',
    './components/**/*.{vue,js,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--c-primary) / <alpha-value>)',
          on: 'rgb(var(--c-on-primary) / <alpha-value>)',
          container: 'rgb(var(--c-primary-container) / <alpha-value>)',
          'on-container': 'rgb(var(--c-on-primary-container) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--c-secondary) / <alpha-value>)',
          container: 'rgb(var(--c-secondary-container) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--c-surface) / <alpha-value>)',
          lowest: 'rgb(var(--c-surface-lowest) / <alpha-value>)',
          low: 'rgb(var(--c-surface-low) / <alpha-value>)',
          container: 'rgb(var(--c-surface-container) / <alpha-value>)',
          high: 'rgb(var(--c-surface-high) / <alpha-value>)',
        },
        'on-surface': {
          DEFAULT: 'rgb(var(--c-on-surface) / <alpha-value>)',
          variant: 'rgb(var(--c-on-surface-variant) / <alpha-value>)',
        },
        outline: {
          DEFAULT: 'rgb(var(--c-outline) / <alpha-value>)',
          variant: 'rgb(var(--c-outline-variant) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--c-success) / <alpha-value>)',
          on: 'rgb(var(--c-on-success) / <alpha-value>)',
          container: 'rgb(var(--c-success-container) / <alpha-value>)',
          'on-container': 'rgb(var(--c-on-success-container) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--c-warning) / <alpha-value>)',
          on: 'rgb(var(--c-on-warning) / <alpha-value>)',
          container: 'rgb(var(--c-warning-container) / <alpha-value>)',
          'on-container': 'rgb(var(--c-on-warning-container) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--c-error) / <alpha-value>)',
          on: 'rgb(var(--c-on-error) / <alpha-value>)',
          container: 'rgb(var(--c-error-container) / <alpha-value>)',
          'on-container': 'rgb(var(--c-on-error-container) / <alpha-value>)',
        },
        info: {
          DEFAULT: 'rgb(var(--c-info) / <alpha-value>)',
          container: 'rgb(var(--c-info-container) / <alpha-value>)',
          'on-container': 'rgb(var(--c-on-info-container) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['"Wix Madefor Display"', 'sans-serif'],
        sans: ['"Instrument Sans"', 'sans-serif'],
        mono: ['"Red Hat Mono"', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '8px',
        md: '12px',
        lg: '16px',
      },
    },
  },
};
