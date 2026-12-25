# Paddle Up — design direction

Visual references

- "Venator": the **daylight** world.
  White page, hero scene inset in a frame with a notched lip at top centre (the logo sits in it) and chamfered bottom
  corners. Low-poly 3D world, teal sky, warm sand. Huge stencil wordmark. A giant headline whose words go from ghost
  grey to ink. Cards where a 3D figure breaks out of the top and the title sits on a white notch cut into the picture.
- "Verko": the **hall** world.
  Near-black indigo with film grain and a faint wire network. One big panel with a violet edge light. Portrait left on a
  flat colour field, facts right: name, price pair, action button, tabs, a table of bids. Countdown in boxes. A 3D
  character standing in front of the frame, overlapping its corner.

Daylight: landing, archive, help. Hall: set-up (`/play`), lobby, auction, lineups, season. Walking from one into the other is the
story: you leave the ground and enter the auction hall.

## Type

- `font-stencil` Saira Stencil One — the wordmark, SOLD, set names, champion. Never below 28px, never for sentences.
- `font-display` Chakra Petch 600/700 — headings, names, buttons, prices.
- `font-sans` Saira — body. `font-narrow` Saira Semi Condensed — tables, scorecards, dense labels; `tabular-nums`.
- Headlines sit tight (line-height 0.95-1.05). Body 15-17px. Nothing below 12px.

## Shape

Chamfers, not radii. `.cut-*` utilities clip corners at 45°; `.edge` draws a hairline that follows the cut.
Big frames 24-32px chamfer, cards 16-20, buttons 10-12, chips 6. A round shape means a person (avatar) or a ball.

## Colour

Daylight: `paper #ffffff`, `mist #f1f2f4`, `ink #12161d`, `slate #5b6472`, `ghost #dfe2e7`, sky `#54bcd6`, sand `#d9a56b`,
signal orange `#ff6a13` (small doses).
Hall: `hall #0c0a1d`, `panel #15122c`, `raised #1e1a3d`, `line #302a5c`, `chalk #f4f2ff`, `haze #a49fc9`,
violet `#5b35e8` (the action colour), `lilac #9d86ff` (links, tabs, focus), `gold #ffc247` (money and the hammer only),
`go #3ddc97`, `stop #ff5c6c`.
Team colours belong to teams: crests, paddles, light on a desk, a leading bid. Never as decoration elsewhere.
All text ≥ 4.5:1.

## Motion

One big moment per beat: the paddle going up, the hammer falling, the trophy lifting. Everything else is quick (120-220ms)
or still. `prefers-reduced-motion` turns off camera drift, confetti, scroll reveals and count-ups.

## Avoid

Glass blur cards, gradient text, emoji as icons, pill buttons, identical icon-title-text card grids, "01 / 02 / 03"
markers, tiny all-caps labels above every heading, drop shadows doing the job of layout.

