// Tailwind theme, wired exactly to the tokens in docs/DESIGN.md section 18.
// These tokens are the single source of truth for every colour, size,
// radius, and font in the interface. Do not add values outside them.

export default {
  content: ['./src/**/*.{html,js,svelte}'],

  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif']
      },

      colors: {
        black: '#111111',
        ink: '#1C1C1C',
        'ink-muted': '#5F5F5F',
        'ink-soft': '#8A8A8A',
        white: '#FFFFFF',
        'off-white': '#F7F7F4',
        surface: '#F1F1ED',
        'surface-muted': '#E6E6E1',
        'border-soft': 'rgba(17, 17, 17, 0.08)',
        'border-medium': 'rgba(17, 17, 17, 0.14)',
        accent: '#F97316',
        'accent-soft': '#FFE2C6',
        'success-soft': '#DDF4B5',
        'blue-soft': '#DDEAF7',
        'tile-unclaimed': '#E6E6E1',
        'tile-pending': '#1C1C1C',
        'tile-recognised': '#DDF4B5',
        'tile-disputed': '#F97316'
      },

      borderRadius: {
        xs: '0px',
        sm: '0px',
        md: '0px',
        lg: '0px',
        xl: '0px'
      },

      fontSize: {
        xs: '11px',
        sm: '12px',
        md: '14px',
        base: '16px',
        lg: '20px',
        xl: '28px',
        '2xl': '40px',
        display: '64px'
      },

      letterSpacing: {
        normal: '0'
      },

      transitionTimingFunction: {
        standard: 'cubic-bezier(0.2, 0, 0, 1)'
      }
    }
  }
};
