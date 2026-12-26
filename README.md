# Paddle UP

**A live cricket auction game by Ebenezer S**

[Play solo](https://paddle-up.paddle-up.workers.dev/play) · [Host a private room](https://paddle-up.paddle-up.workers.dev/play?mode=room) · [Browse the players](https://paddle-up.paddle-up.workers.dev/players) · [Read the rules](docs/RULES.md)

![Paddle Up auction game](public/art/og.png)

Take a franchise from the auction table to the final. Bid against your friends or AI managers, build a squad within budget and pick a playing XI. A ball-by-ball simulation decides the champion.

## Play with friends

1. Open **Host a private room**, choose a format and enter your manager name.
2. Share the invite link or five-letter code. Each friend opens it in their own browser and takes a franchise. No account is required.
3. Start the auction. Watch the paddles, remaining purses and overseas slots. One button raises to the next price. If two of you press together, the first to arrive has it and the other is offered the next price.
4. Choose your batting order, keeper, captain, impact player and tactics. The game fills in missing lineups automatically.
5. Watch the league and playoffs unfold. Select **Final result** to jump to the champion, score, winning margin and awards. On a phone, select **Play-offs** first.

### Joining or leaving during an auction

- **Joining late?** Open the invite link, enter your name and select **Join the room**. Under **Take a team**, choose an available AI-managed franchise. You inherit its squad and remaining purse. If every team has a manager, you can still watch.
- **Stepping away?** Open **Auction menu → Leave auction**. Autopilot bids for your team and your seat stays reserved. To reclaim it, reopen the same room link in the same browser profile and select **Join the room**.
- **Removing a player as host?** In the lobby, find the player under **In the room**. During an auction, find them in the player list below the toolbar. Select **Kick Player** beside their name and confirm. Their team becomes available for another friend to claim.

Every manager in a room gets the same season result, even if they watch at different speeds. In solo play, use **Auction menu → Let the AI finish my auction** for a quick trip to the season.

| Format | Starting purse | Squad | Overseas limit | Right to match |
| --- | ---: | ---: | ---: | ---: |
| Express | ₹50 Cr | 12–14 | 5 | 0 |
| Classic | ₹90 Cr | 15–18 | 6 | 1 |
| Mega | ₹120 Cr | 18–25 | 8 | 2 |

Hosts can adjust these defaults and choose current form or all-time players.

## Run locally

Use Node.js 24 and npm. The repository includes the playable dataset and artwork.

~~~sh
npm ci
npm run dev
~~~

Open [localhost:3000](http://localhost:3000). For a production build, run `npm run build` followed by `npm start`. The build defaults to two prerender workers. Set `BUILD_WORKERS` to change this.

### Multiplayer and deployment

Every room needs one owner, so that paddles raised at the same moment are taken in order. Cloudflare's free plan gives each room its own [Durable Object](https://developers.cloudflare.com/durable-objects/), which is exactly that. No database needed:

~~~sh
npx wrangler login    # once, opens the browser
npm run deploy        # builds and prints https://paddle-up.<you>.workers.dev
~~~

`npm run preview` runs the same thing on your own machine. The free plan covers about 28 hours of open rooms and 100,000 requests a day; a ten-player evening uses a small part of that.

**Any single Node server** works too: `npm run build` and `npm start`. Rooms live in memory, so they end when it restarts.

**Vercel or several servers** need `DATABASE_URL`, a pooled PostgreSQL connection string. The app creates its `auction_rooms` table on first use. Bids stay correct there but are noticeably slower with many bidders. Inactive rooms expire after a day everywhere.

Set secrets in a local `.env.local` file or the hosting provider's environment settings. Keep them out of Git. Set `NEXT_PUBLIC_SITE_URL` to the public origin for link previews. On Vercel, use the Next.js preset and redeploy after changing environment variables.

## Checks

| Command | Coverage |
| --- | --- |
| `npm test` | Auction rules, AI, data integrity, simulation, room APIs and synchronization |
| `npm run typecheck` and `npm run lint` | TypeScript and ESLint |
| `npm run check:room -- 3000` | Two sessions joining and bidding on a running local server |
| `node scripts/check-solo.mjs 3000` | Chrome walkthrough at phone and laptop widths, from bidding to the final |

Set `ROOMS_URL` to a running test origin to include ten people pressing at the same moment and the four-player reconnect and shared-result test. The PostgreSQL integration tests need `DATABASE_URL` in the test process. Use a dedicated test database because the suite exercises expired-room cleanup.

## Inside the game

- [Auction engine](lib/auction) handles bid increments, budget reserves, accelerated lots and right-to-match decisions.
- [Rooms](lib/server) have one owner each, a server-owned clock and event streams. [On Cloudflare](cloudflare) the owner is a Durable Object.
- [Simulator](lib/sim) uses historical player profiles, venues and a shared seed for repeatable results.
- [Three.js scenes](components/three) render the auction hall, managers and trophy. Run `npm run art` to regenerate stills using Chrome.

See [architecture](docs/ARCHITECTURE.md) and [design notes](docs/DESIGN.md) for more detail.

## Data and credits

The 2008–2026 snapshot includes **1,243 match records**, **809 players**, **2,370 recorded fees** and **800 credited photographs**. The current pool covers 312 players from 2024–2026. The nine players without a photograph use an illustrated portrait. The game shows career records, never a rating: the numbers the AI managers and the simulator work from are its own calculations.

Of the photographs, 271 are freely licensed files from Wikimedia Commons. The other 529 are headshots and press pictures that belong to their publishers (mostly the IPL, the ICC and ESPNcricinfo), listed in [headshots.json](scripts/data/headshots.json). They are not licensed for reuse, so get permission or remove them before any commercial release.

Match data comes from [Cricsheet](https://cricsheet.org/) under [ODC-BY 1.0](https://opendatacommons.org/licenses/by/1-0/). Who captained each match comes from ESPNcricinfo. Player and transfer information draws on Wikidata and Wikipedia. See [credits](https://paddle-up.paddle-up.workers.dev/credits) and [photo metadata](data/credits.json) for authors, sources and image licences.

To refresh the dataset, review [the data scripts](scripts/data). `npm run data:captains` asks ESPNcricinfo who captained each match and `npm run data:situations` counts the records by batting place, phase, ground and captain; run both after every new season. The offline rebuild command `npm run data:build` needs the cached IPL archive, biographies and international appearances described in the build script. The raw caches are excluded from Git.

Paddle UP is an independent fan project. It has no affiliation with the BCCI, IPL or any franchise.
