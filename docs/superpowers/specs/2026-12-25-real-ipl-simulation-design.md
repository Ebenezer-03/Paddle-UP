# A season that rewards knowing the IPL

Approved in conversation on 2026-12-25.

**Why.** Naming a side should make every manager think hard. Who captains, who bats where, who bowls the death and
who knows the ground must all matter, and must all come from real IPL records.

## What managers get
- **Captain.** Scored on win rate, play-offs reached and titles, counting only matches he captained. The best is worth
  about five runs a match, a little more in play-offs. A first-time captain adds nothing; nobody costs runs.
- **Batting position.** Each player's own record as opener (1-2), at 3, at 4-5 and as finisher (6 and below) bends his
  scoring and his wicket. Kohli at 4 plays like Kohli at 4.
- **Bowlers.** The manager names two new-ball bowlers (overs 1 and 2) and two death bowlers (17/19 and 18/20). The game
  fills the rest. A poor choice costs runs. An old or missing choice is filled in from the records.
- **Death overs (16-20).** Economy, wickets and consistency are judged apart from the rest of a man's bowling.
- **Grounds.** Each player's record at that ground, how often he has played there, and a small home edge.
- **Play-offs.** Four or more sides: Qualifier 1 (1 v 2), Eliminator (3 v 4), Qualifier 2 (loser of Q1 v winner of the
  Eliminator), Final. Three or fewer: a final. There are no semi-finals.
- **Team sheet.** These records sit beside each player. Blind auctions keep them hidden.

## Constraints
- IPL only, 2008 to the 2026 final. No internationals. Every figure is counted from the ball-by-ball archive; captains come
  match by match from ESPNcricinfo's feed, and for the 273 matches it refused from neighbouring matches, reconciled with the
  published wins and losses of all 75 captains.
- Small samples are pulled hard towards the player's own usual level.
- Ball by ball, with luck in every ball. The same seed still gives the same season, so a room sees one result.
- Works for line-ups already stored in rooms (the new fields are optional).

## Approaches
1. **Manager names bowlers, engine uses the records (chosen).** A decision to match the batting order.
2. Engine alone picks bowlers. Simpler, but nothing to think about.
3. A points score per side with a dice roll. Rejected: that is the "average points" game this replaces.

## Not doing
Changing auction prices, AI bidding or the squad ratings. Deploying.

## Measured in the archive, used as the size of each effect
- Usual openers batting at 4-5 score 0.905 of their own rate; at 6 and below 0.835. Middle-order men opening are out 1.40 times as often.
- Home sides won 52.3% since 2016; their batters score 1.0025 of expected and are out 0.986 as often, visitors 0.996 and 1.010.
- A batter's first match at a ground: 0.978 of his rate, out 1.049 times as often. Eight or more: 1.014 and 0.956. Half is applied,
  since men who last twenty matches at a ground are partly there because they were already good.
- A death over costs 9.8 on average with a spread of 5.2; 18% of them cost 15 or more.
