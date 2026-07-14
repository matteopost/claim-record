# DESIGN.md

## 0. Implementation note, read first

This system is implemented with Tailwind CSS. Tailwind utilities are the primary way components are built. The tokens in this file are the single source of truth, and they are wired into Tailwind through the config in section 18, so every utility class maps back to a token here. Raw CSS is used only for the glass and blur surfaces in section 5, which Tailwind cannot express cleanly, and for the small set of component classes shown here. Do not introduce colours, sizes, radii, or fonts outside these tokens. Do not use inline styles except where a value is genuinely dynamic, such as a computed position. Fonts must never use tracking or letter spacing, and leading must stay tight per section 3.

## 1. Design direction

The interface should feel minimal, quiet, precise, and lightweight. The visual system is based on soft surfaces, restrained contrast, compact typography, and functional hierarchy. It should avoid decorative complexity and rely on spacing, proportion, blur, and typographic scale to create structure.

The main reference direction is a mobile-first interface with a light glass effect, very soft blurred backgrounds, simple geometric components, and a neutral digital product atmosphere. The UI should follow Google-style product interface rules: clear, familiar, practical, and calm, with restrained controls and obvious hierarchy, but with a more editorial and refined visual language. The palette is mostly black and white, with colour used only for accents.

## 2. Core principles

### 2.1 Minimal structure

Use only the elements required for the task. Avoid excessive buttons, decorative components, unnecessary dividers, and crowded navigation. Each screen should have one clear primary action or focus.

### 2.2 Soft visual hierarchy

Hierarchy should come from type size, weight, spacing, opacity, and surface layering. Avoid heavy borders, strong shadows, saturated colors, and complex gradients.

### 2.3 Blurry glass atmosphere

Use translucent surfaces with strong blur and very subtle borders. The glass effect should be soft and atmospheric, not glossy or futuristic. It should feel like a quiet layer above a light background.

### 2.4 Compact typography

Typography uses Inter. Do not use letter spacing or tracking. Leading should be tight but still readable. The interface should feel dense, controlled, and editorial without becoming cramped.

### 2.5 Functional simplicity

Buttons and controls should be simple, direct, and familiar, following Google UI rules for restrained button language, without feeling generic. Components should be slightly rounded, never fully pill-shaped and never fully square.

## 3. Typography

### 3.1 Font family

Use Inter as the primary and only typeface.

```css
font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
```

### 3.2 Typographic rules

- Use no tracking or letter spacing anywhere.
- Use tight leading.
- Use weight changes carefully.
- Avoid decorative typography.
- Prefer sentence case.
- Avoid all caps except for very small metadata labels.
- Keep text blocks short and readable.

### 3.3 Type scale

```css
--font-xs: 11px;
--font-sm: 12px;
--font-md: 14px;
--font-base: 16px;
--font-lg: 20px;
--font-xl: 28px;
--font-2xl: 40px;
--font-display: 64px;
```

### 3.4 Line heights

```css
--leading-xs: 1.05;
--leading-sm: 1.1;
--leading-md: 1.15;
--leading-base: 1.2;
--leading-reading: 1.35;
```

### 3.5 Suggested text styles

```css
.text-display { font-size: var(--font-display); line-height: var(--leading-xs); font-weight: 600; letter-spacing: 0; }
.text-title   { font-size: var(--font-xl); line-height: var(--leading-sm); font-weight: 500; letter-spacing: 0; }
.text-heading { font-size: var(--font-lg); line-height: var(--leading-sm); font-weight: 500; letter-spacing: 0; }
.text-body    { font-size: var(--font-base); line-height: var(--leading-reading); font-weight: 400; letter-spacing: 0; }
.text-caption { font-size: var(--font-sm); line-height: var(--leading-base); font-weight: 400; letter-spacing: 0; }
.text-meta    { font-size: var(--font-xs); line-height: var(--leading-sm); font-weight: 500; letter-spacing: 0; }
```

## 4. Color system

### 4.1 Base palette

The system is mostly off-white, soft grey, warm grey, and black, with very controlled accent colors.

```css
--color-black: #111111;
--color-ink: #1C1C1C;
--color-ink-muted: #5F5F5F;
--color-ink-soft: #8A8A8A;

--color-white: #FFFFFF;
--color-off-white: #F7F7F4;
--color-surface: #F1F1ED;
--color-surface-muted: #E6E6E1;
--color-surface-glass: rgba(255, 255, 255, 0.48);
--color-surface-glass-strong: rgba(255, 255, 255, 0.64);

--color-border-soft: rgba(17, 17, 17, 0.08);
--color-border-medium: rgba(17, 17, 17, 0.14);

--color-accent: #F97316;
--color-accent-soft: #FFE2C6;
--color-success-soft: #DDF4B5;
--color-blue-soft: #DDEAF7;
```

### 4.2 Color usage

Black and grey are the primary expressive range. There is one accent, orange, used only for selected states, active indicators, and important highlights, and it should stay rare. Soft green and soft blue are optional contextual surfaces for occasional cards or status only. They must appear rarely and must never be used as dominant or decorative backgrounds. The default impression of every screen should be black and white.

### 4.3 Backgrounds

Use light neutral backgrounds. Avoid pure white for full-screen backgrounds unless the layout needs strong clarity. Prefer slightly warm surfaces.

```css
body { background: var(--color-off-white); color: var(--color-ink); }
```

### 4.4 State colors for the map and tiles

The 3D map uses a small, fixed set of state colors, drawn only from the palette above, so the map stays inside the black and white with rare accent world.

```css
--tile-unclaimed: #E6E6E1;   /* surface-muted, neutral, available */
--tile-pending:   #1C1C1C;   /* ink, a claim is being judged */
--tile-recognised:#DDF4B5;   /* success-soft, recognised */
--tile-disputed:  #F97316;   /* accent orange, in conflict or disputed */
--tile-selected:  #F97316;   /* accent orange outline while composing a claim */
```

Rules. Unclaimed is the quiet default. Pending is dark and clearly active. Recognised is the only soft green in the product and is reserved for this. Disputed and selected use the single orange accent. Do not add further colours to the map.

## 5. Glass and blur system

### 5.1 Glass surface

```css
.glass {
  background: rgba(255, 255, 255, 0.46);
  backdrop-filter: blur(28px) saturate(120%);
  -webkit-backdrop-filter: blur(28px) saturate(120%);
  border: 1px solid rgba(255, 255, 255, 0.42);
  box-shadow: 0 16px 40px rgba(17, 17, 17, 0.06);
}
```

### 5.2 Strong glass surface

Use only for prominent cards, panels, floating navigation, or bottom bars.

```css
.glass-strong {
  background: rgba(255, 255, 255, 0.62);
  backdrop-filter: blur(40px) saturate(130%);
  -webkit-backdrop-filter: blur(40px) saturate(130%);
  border: 1px solid rgba(255, 255, 255, 0.5);
  box-shadow: 0 20px 60px rgba(17, 17, 17, 0.08);
}
```

### 5.3 Blur rules

- Use blur for surfaces, panels, and navigation containers.
- Do not use blur on text.
- Do not combine blur with heavy shadows.
- Keep borders subtle.
- Avoid glossy highlights.
- Avoid strong gradients unless extremely soft and atmospheric.

## 6. Spacing system

Compact scale based on 4px increments.

```css
--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 20px;
--space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px; --space-16: 64px;
```

Spacing should feel intentional and slightly compressed. Avoid large empty areas unless they support a clear focal point, such as a dashboard number, circular indicator, or hero title.

## 7. Radius system

Avoid both fully rounded and sharp square components. Corners should feel soft but controlled.

```css
--radius-xs: 6px; --radius-sm: 10px; --radius-md: 14px; --radius-lg: 18px; --radius-xl: 24px;
```

### Radius rules

- Buttons: 10px to 14px.
- Cards: 14px to 18px.
- Panels: 18px to 24px.
- Avoid pill buttons unless the component is a small filter chip.
- Avoid 0px radius except for lines, charts, and structural dividers.

## 8. Buttons

### 8.1 Button principles

Buttons should be simple, quiet, and familiar, following Google-like interaction logic: clear label, medium radius, subtle background, visible state changes, no ornament. Use few buttons per screen. Prefer one primary action, one secondary if necessary, and text links for lower-priority actions.

### 8.2 Primary button

```css
.button-primary {
  height: 44px; padding: 0 18px; border-radius: var(--radius-sm);
  border: 1px solid var(--color-black); background: var(--color-black);
  color: var(--color-white); font-size: var(--font-md); line-height: 1;
  font-weight: 500; letter-spacing: 0;
}
.button-primary:hover { background: #2A2A2A; border-color: #2A2A2A; }
.button-primary:active { transform: scale(0.98); }
```

### 8.3 Secondary button

```css
.button-secondary {
  height: 44px; padding: 0 18px; border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-medium); background: rgba(255, 255, 255, 0.48);
  color: var(--color-ink); font-size: var(--font-md); line-height: 1; font-weight: 500;
  letter-spacing: 0; backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
}
.button-secondary:hover { background: rgba(255, 255, 255, 0.72); }
.button-secondary:active { transform: scale(0.98); }
```

### 8.4 Text button

```css
.button-text { border: 0; background: transparent; color: var(--color-ink);
  font-size: var(--font-md); font-weight: 500; letter-spacing: 0; padding: 0; }
.button-text:hover { color: var(--color-ink-muted); }
```

### 8.5 Disabled state

```css
.button:disabled { opacity: 0.38; pointer-events: none; }
```

## 9. Cards and panels

### 9.1 Basic card

```css
.card { border-radius: var(--radius-md); background: rgba(255, 255, 255, 0.56);
  border: 1px solid var(--color-border-soft); padding: var(--space-5); }
```

### 9.2 Glass card

```css
.card-glass {
  border-radius: var(--radius-lg); padding: var(--space-5);
  background: rgba(255, 255, 255, 0.52);
  backdrop-filter: blur(32px) saturate(120%); -webkit-backdrop-filter: blur(32px) saturate(120%);
  border: 1px solid rgba(255, 255, 255, 0.46); box-shadow: 0 12px 36px rgba(17, 17, 17, 0.06);
}
```

### 9.3 Card hierarchy

Use size, spacing, and content density rather than strong color differences. Primary cards can use larger typography and more space. Secondary cards should be compact. Metadata cards should use small text, muted color, and minimal height. Do not create a screen made only of many competing cards.

## 10. Navigation

### 10.1 Bottom navigation

Light, blurred, visually secondary. Active state clear but not loud.

```css
.bottom-nav {
  position: fixed; left: 16px; right: 16px; bottom: 16px; height: 64px;
  border-radius: var(--radius-xl); background: rgba(255, 255, 255, 0.58);
  backdrop-filter: blur(36px) saturate(120%); -webkit-backdrop-filter: blur(36px) saturate(120%);
  border: 1px solid rgba(255, 255, 255, 0.48);
  display: grid; grid-template-columns: repeat(4, 1fr); align-items: center;
}
.nav-item { font-size: var(--font-xs); line-height: 1; color: var(--color-ink-soft); text-align: center; }
.nav-item[data-active='true'] { color: var(--color-black); font-weight: 600; }
```

### 10.2 Top navigation

Quiet tabs or chips. Avoid heavy navigation bars.

```css
.top-nav {
  display: flex; gap: var(--space-2); padding: var(--space-2); border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.42); backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
}
.top-nav-item { height: 28px; padding: 0 12px; border-radius: var(--radius-sm);
  display: inline-flex; align-items: center; font-size: var(--font-sm); color: var(--color-ink); }
```

## 11. Layout system

### 11.1 Mobile-first layout

```css
.screen { min-height: 100dvh; padding: 24px 20px 96px; }
```

### 11.2 Content width

On larger screens keep content narrow and controlled. The 3D map may use full width, but participant controls stay in a narrow column.

```css
.container { width: 100%; max-width: 480px; margin: 0 auto; }
```

### 11.3 Grid

```css
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); }
.stack { display: flex; flex-direction: column; gap: var(--space-4); }
```

## 12. Visual motifs

### 12.1 Dots and circular systems

Dot-based visualizations for progress, status, or abstract diagrams. Circles as data or state markers, not decoration. Precise spacing. Black, grey, and one accent only.

### 12.2 Lines and bars

Thin 1px lines for structure. Thicker bars only for active states or progress. Few dividers. Soft line color unless active.

### 12.3 Large numbers

Large numbers as focal elements for counters and statistics. Use sparingly, aligned to the grid, tight leading, medium or semibold weight, no decorative treatment.

## 13. Forms and inputs

### 13.1 Input fields

Soft surfaces, not boxed form elements.

```css
.input {
  height: 44px; width: 100%; border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-soft); background: rgba(255, 255, 255, 0.5);
  padding: 0 14px; font-size: var(--font-md); color: var(--color-ink); letter-spacing: 0;
  backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
}
.input:focus { outline: 2px solid rgba(17, 17, 17, 0.18); outline-offset: 2px; }
```

### 13.2 Labels

```css
.label { font-size: var(--font-sm); line-height: var(--leading-base);
  color: var(--color-ink-muted); margin-bottom: var(--space-2); }
```

## 14. Interaction states

### 14.1 Hover

Subtle. Small opacity changes or slight background shifts.

### 14.2 Active

```css
.interactive:active { transform: scale(0.98); }
```

### 14.3 Focus

```css
:focus-visible { outline: 2px solid rgba(17, 17, 17, 0.32); outline-offset: 3px; }
```

### 14.4 Motion

Minimal, fast, smooth.

```css
--ease-standard: cubic-bezier(0.2, 0, 0, 1);
--duration-fast: 120ms; --duration-base: 180ms; --duration-slow: 260ms;
```

```css
.transition-base {
  transition:
    background-color var(--duration-base) var(--ease-standard),
    border-color var(--duration-base) var(--ease-standard),
    color var(--duration-base) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard),
    opacity var(--duration-base) var(--ease-standard);
}
```

## 15. Accessibility

### 15.1 Contrast

Blurred glass reduces contrast. Verify text stays readable on all backgrounds. Avoid grey text on translucent grey surfaces where contrast becomes too weak.

### 15.2 Type size

No body text below 14px. Metadata may use 11px or 12px only when not essential for task completion.

### 15.3 Touch targets

Interactive elements at least 44px high on mobile.

### 15.4 Blur fallback

Always provide a solid background fallback where backdrop-filter is unavailable.

```css
@supports not ((backdrop-filter: blur(20px)) or (-webkit-backdrop-filter: blur(20px))) {
  .glass, .glass-strong, .card-glass, .bottom-nav { background: rgba(255, 255, 255, 0.92); }
}
```

## 16. Do and do not

### Do
- Use Inter with no tracking.
- Use tight, controlled leading.
- Use soft blur and translucent surfaces.
- Use subtle borders.
- Use restrained, Google-style buttons.
- Use black, grey, off-white, and one rare orange accent.
- Use large numbers and simple diagrams when they clarify information.
- Build components with Tailwind utilities mapped to these tokens.
- Keep layouts quiet and precise.

### Do not
- Do not use fully rounded pill buttons as the default.
- Do not use square, harsh components.
- Do not use many buttons on one screen.
- Do not use heavy shadows.
- Do not use decorative gradients.
- Do not add tracking or letter spacing.
- Do not use multiple typefaces.
- Do not overload the interface with cards.
- Do not make the glass effect glossy or neon.
- Do not introduce colours outside the palette, and keep green and blue rare.

## 17. CSS token starter

```css
:root {
  --font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;

  --font-xs: 11px; --font-sm: 12px; --font-md: 14px; --font-base: 16px;
  --font-lg: 20px; --font-xl: 28px; --font-2xl: 40px; --font-display: 64px;

  --leading-xs: 1.05; --leading-sm: 1.1; --leading-md: 1.15; --leading-base: 1.2; --leading-reading: 1.35;

  --color-black: #111111; --color-ink: #1C1C1C; --color-ink-muted: #5F5F5F; --color-ink-soft: #8A8A8A;
  --color-white: #FFFFFF; --color-off-white: #F7F7F4; --color-surface: #F1F1ED; --color-surface-muted: #E6E6E1;
  --color-border-soft: rgba(17, 17, 17, 0.08); --color-border-medium: rgba(17, 17, 17, 0.14);
  --color-accent: #F97316; --color-accent-soft: #FFE2C6; --color-success-soft: #DDF4B5; --color-blue-soft: #DDEAF7;

  --tile-unclaimed: #E6E6E1; --tile-pending: #1C1C1C; --tile-recognised: #DDF4B5;
  --tile-disputed: #F97316; --tile-selected: #F97316;

  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 20px;
  --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px; --space-16: 64px;

  --radius-xs: 6px; --radius-sm: 10px; --radius-md: 14px; --radius-lg: 18px; --radius-xl: 24px;

  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --duration-fast: 120ms; --duration-base: 180ms; --duration-slow: 260ms;
}
```

## 18. Tailwind integration

Tailwind is the implementation layer. Map the tokens above into the Tailwind theme so utilities carry the same values. When the CDN build is used, pass this through tailwind.config. When a compiled build is used, put it in tailwind.config.js. Components are then built with utilities, for example a primary button is a black background, white text, height 44px, rounded per radius-sm utility. Reserve the raw classes in this file only for glass, blur, and the map state colors.

```js
tailwind.config = {
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'] },
      colors: {
        black: '#111111', ink: '#1C1C1C', 'ink-muted': '#5F5F5F', 'ink-soft': '#8A8A8A',
        white: '#FFFFFF', 'off-white': '#F7F7F4', surface: '#F1F1ED', 'surface-muted': '#E6E6E1',
        accent: '#F97316', 'accent-soft': '#FFE2C6', 'success-soft': '#DDF4B5', 'blue-soft': '#DDEAF7',
        'tile-unclaimed': '#E6E6E1', 'tile-pending': '#1C1C1C', 'tile-recognised': '#DDF4B5', 'tile-disputed': '#F97316',
      },
      borderRadius: { xs: '6px', sm: '10px', md: '14px', lg: '18px', xl: '24px' },
      fontSize: {
        xs: '11px', sm: '12px', md: '14px', base: '16px', lg: '20px', xl: '28px', '2xl': '40px', display: '64px',
      },
      letterSpacing: { normal: '0' },
      transitionTimingFunction: { standard: 'cubic-bezier(0.2, 0, 0, 1)' },
    },
  },
};
```

Global rules to enforce in the base layer: set Inter as the body font, set letter-spacing to 0 everywhere, and set default leading tight per the scale in section 3. Never override these with tracking utilities.

## 19. Observer dashboard, laptop view

The observer dashboard is the facilitator's laptop or desktop view. It is the one place in the system that is information dense rather than single task, because its purpose is live monitoring of everything at once. It keeps the same visual language, Inter with no tracking, tight leading, soft glass surfaces, black and white with the single orange accent, and the same map state colours, but it relaxes the mobile rule of one action per screen, since it is a monitoring surface, not a task surface.

Layout. Use the full width of a desktop screen with a calm multi column layout. A common arrangement is the 3D favela on one side showing every claim and its live state, and on the other side a stack of live panels: the list of connected participants, the running ledger of events, the record table of all claims with their strength and scrutiny, and live vote tallies as they arrive. Keep the panels as quiet glass cards, not loud dashboards.

Rules. The observer view is read only for the record. Its only controls are reset the session and export the session data. It never sets up or stages a situation. It never shows how an individual voted, only tallies and outcomes. Keep density legible, generous spacing between panels, small metadata type for labels, larger type only for the few numbers that matter, such as counts and outcomes. Do not turn it into a colourful analytics dashboard. It should read as a quiet control room in the same black and white language as the rest of the system.

## 20. Participant identity colours, observer map only

The observer needs to see, at a glance, who claimed what during a live meeting. To make that legible, each person who joins is assigned one colour from a small palette, in join order, and the observer 3D map colours each tile by the person who holds it. This is a deliberate, controlled exception to the mostly black and white rule of section 4, and it is confined to one surface.

Scope and discipline.

- The palette is used ONLY on the observer map and its legend and record table swatches. The participant phones and the institution view keep the section 4.4 state colours, so a voter still reads a tile by its state, orange meaning disputed.
- Contested tiles are never given a person's colour. On the observer map a disputed tile stays the section 4.4 dispute orange, so conflict still reads as conflict.
- The colours are muted on purpose, so the observer map stays calm rather than becoming a loud analytics dashboard. None of them is the dispute orange.

The palette, assigned in join order and repeating if more than eight people join:

The palette walks once around the colour wheel, so even a large group (up to fourteen people) gets clearly distinct hues. The base colours are pastel and quiet at rest; a tile becomes more saturated when it is selected or highlighted, and the dispute orange stays the most saturated colour on the map.

```css
--participant-1:  #E6A5A0; /* soft red */
--participant-2:  #E8B999; /* soft orange */
--participant-3:  #E7CE9A; /* soft amber */
--participant-4:  #DFE0A0; /* soft yellow-green */
--participant-5:  #B9D89C; /* soft lime */
--participant-6:  #99D0A6; /* soft green */
--participant-7:  #98D4C0; /* soft mint */
--participant-8:  #99CDD6; /* soft cyan */
--participant-9:  #A2BEE2; /* soft blue */
--participant-10: #A6ABDE; /* soft indigo */
--participant-11: #BCA9E0; /* soft violet */
--participant-12: #D3A9DF; /* soft purple */
--participant-13: #E3A6CE; /* soft magenta */
--participant-14: #E5A7B4; /* soft rose */
--participant-15: #C9BEA0; /* soft sand */
--participant-16: #AEC5C0; /* soft slate */
```

The source of truth for these values in code is `src/lib/colors.js`, and the assignment travels to every surface through the session snapshot, so all views agree on who is which colour.
