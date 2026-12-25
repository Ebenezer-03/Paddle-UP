# Paddle UP

**A live cricket auction game by Ebenezer S**

[Play solo](https://cricket-auction-game-three.vercel.app/play) · [Host a private room](https://cricket-auction-game-three.vercel.app/play?mode=room) · [Browse the players](https://cricket-auction-game-three.vercel.app/players) · [Read the rules](docs/RULES.md)

![Paddle Up auction game](public/art/og.png)

Take a franchise from the auction table to the final. Bid against your friends or AI managers, build a squad within budget and pick a playing XI. A ball-by-ball simulation decides the champion.

## Play with friends

1. Open **Host a private room**, choose a format and enter your manager name.
2. Share the invite link or five-letter code. Each friend opens it in their own browser and takes a franchise. No account is required.
3. Start the auction. Watch the paddles, remaining purses and overseas slots. Raise, pass, jump the price or leave a maximum bid with the auctioneer.
4. Choose your batting order, keeper, captain, impact player and tactics. The game fills in missing lineups automatically.
5. Watch the league and playoffs unfold. Select **Final result** to jump to the champion, score, winning margin and awards. On a phone, select **Play-offs** first.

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

For a single local server, rooms can live in memory. For Vercel or multiple servers, set `DATABASE_URL` to a pooled PostgreSQL connection string. The app creates its `auction_rooms` table and expiry index on first use. Inactive rooms expire after a day.

Set secrets in a local `.env.local` file or the hosting provider's environment settings. Keep them out of Git. Set `NEXT_PUBLIC_SITE_URL` to the public origin for link previews. On Vercel, use the Next.js preset and redeploy after changing environment variables.

## Checks

| Command | Coverage |
| --- | --- |
| `npm test` | Auction rules, AI, data integrity, simulation, room APIs and synchronization |
| `npm run typecheck` and `npm run lint` | TypeScript and ESLint |
| `npm run check:room -- 3000` | Two sessions joining and bidding on a running local server |
| `node scripts/check-solo.mjs 3000` | Chrome walkthrough at phone and laptop widths, from bidding to the final |

Set `ROOMS_URL` to a running test origin to include the four-player reconnect and shared-result test. The PostgreSQL integration tests need `DATABASE_URL` in the test process. Use a dedicated test database because the suite exercises expired-room cleanup.

## Inside the game

- [Auction engine](lib/auction) handles bid increments, budget reserves, accelerated lots and right-to-match decisions.
- [Rooms](lib/server) use a server-owned clock, event streams and revision checks to settle simultaneous bids.
- [Simulator](lib/sim) uses historical player profiles, venues and a shared seed for repeatable results.
- [Three.js scenes](components/three) render the auction hall, managers and trophy. Run `npm run art` to regenerate stills using Chrome.

See [architecture](docs/ARCHITECTURE.md) and [design notes](docs/DESIGN.md) for more detail.

## Data and credits

The 2008–2026 snapshot includes **1,243 match records**, **809 players**, **2,370 recorded fees** and **271 credited photographs**. The current pool covers 312 players from 2024–2026. Missing photographs use illustrated portraits. Ratings, projected values and simulated scores are game calculations.

Match data comes from [Cricsheet](https://cricsheet.org/) under [ODC-BY 1.0](https://opendatacommons.org/licenses/by/1-0/). Player and transfer information draws on Wikidata and Wikipedia. See [credits](https://cricket-auction-game-three.vercel.app/credits) and [photo metadata](data/credits.json) for authors, sources and image licences.

To refresh the dataset, review [the data scripts](scripts/data). The offline rebuild command `npm run data:build` needs the cached IPL archive, biographies and international appearances described in the build script. The raw caches are excluded from Git.

Paddle UP is an independent fan project. It has no affiliation with the BCCI, IPL or any franchise.
