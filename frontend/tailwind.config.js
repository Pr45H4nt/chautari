/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // The board itself: a dark wall a notice board hangs on. Near-black,
        // very slightly green, so warm paper and amber read as lit objects.
        board: {
          950: '#0b0e0b', // overlay scrim, ink on amber surfaces
          900: '#0f1210', // page
          850: '#131714', // panel (chat drawer), ink on amber
          800: '#171b17', // card
          750: '#1b201c', // card, raised or hovered
          700: '#232821', // divider inside a card
          600: '#272d26', // border
          500: '#3d4a3c', // border, stronger
          hairline: '#1c211b',
        },
        // Amber — a notice, printed and posted. The whole app hangs off it.
        amber: {
          DEFAULT: '#e8a53f',
          light: '#f4c775', // hover
          deep: '#57431a', // the edge left on a notice you've cleared
          dim: '#6b5c33', // poll rule in the drawer
          mine: '#3a2c10', // your own chat bubble
          soft: '#c9b06a', // poll eyebrow
        },
        // Paper — a slip somebody pinned up. The only light surfaces here.
        paper: {
          DEFAULT: '#f0ece0',
          teacher: '#e8dfc6', // a teacher's reply, on headed paper
          rule: '#b98a2a', // the rule down the side of that reply
          edge: '#d8d2c2', // avatar wells and dividers drawn on paper
          ink: '#1a1f18',
          body: '#2b3128',
          quiet: '#5a6154',
          faint: '#6a7163',
          ghost: '#8a8f82', // a reply that was torn off
        },
        chalk: {
          DEFAULT: '#ece8db', // body text
          bright: '#f4e9cf', // display headings
          muted: '#c8c5b6', // secondary text
          dim: '#a5ac9b',
          quiet: '#8b9285', // metadata
          faint: '#5e6659', // placeholders, timestamps
          ghost: '#4d554a', // the dashed-outline hints
        },
        moss: '#8fae8f', // people waiting at the edge of a board
      },
      fontFamily: {
        // Instrument Serif for anything that behaves like print — a notice
        // headline, a board name. Instrument Sans for everything else. The
        // Devanagari cut is listed as a fallback so चौतारी resolves per glyph.
        serif: ["'Instrument Serif'", "'Noto Serif Devanagari'", 'Georgia', 'serif'],
        sans: ["'Instrument Sans'", "'Noto Sans Devanagari'", 'system-ui', 'sans-serif'],
        deva: ["'Noto Sans Devanagari'", 'sans-serif'],
      },
      letterSpacing: {
        eyebrow: '.2em',
        tag: '.16em',
      },
      boxShadow: {
        // A slip pinned to a board sits off the wall.
        slip: '0 8px 22px rgba(0,0,0,.35)',
        'slip-notice': '0 8px 22px rgba(0,0,0,.4)',
        sheet: '0 18px 50px rgba(0,0,0,.5)',
        drawer: '-30px 0 60px rgba(0,0,0,.5)',
      },
      rotate: {
        // The pinned-up angles. Small enough to read as hand-placed rather
        // than broken; each slip picks one from the set so a column never
        // looks like a stack of identical rectangles.
        'slip-1': '-0.7deg',
        'slip-2': '0.5deg',
        'slip-3': '-0.4deg',
        'slip-4': '0.6deg',
      },
    },
  },
  plugins: [],
};
