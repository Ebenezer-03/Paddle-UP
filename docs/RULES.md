# Auction rules

Modelled on the real IPL auction. The engine enforces every rule; the UI explains the one that is stopping you.

## Formats

| | Express | Classic | Mega |
|---|---|---|---|
| Purse | ₹50 Cr | ₹90 Cr | ₹120 Cr |
| Squad | 12-14 | 15-18 | 18-25 |
| Overseas limit | 5 | 6 | 8 |
| Right-to-match cards | 0 | 1 | 2 |
| Hammer | 8 s | 10 s | 10 s |

Hosts can change any of these: purse 30-200 Cr in steps of 5, squad 12-25 (max ≥ min), overseas 4-8, RTM 0-3,
hammer 5-20 s, 2-10 tables, AI on/off and its level, player pool (current form / all-time), blind ratings.

## The lots

- Pool size ≈ tables × max squad × 1.25, best players first but always enough of every role and of Indian players
  (at least 62%) to fill every squad legally.
- Order: Marquee 1, Marquee 2 (the 8-16 biggest names), then for capped players batters, all-rounders, wicketkeepers,
  fast bowlers, spinners; then the same five for uncapped players; then the next round of each. Sets hold up to 8
  (Express: 6). Order inside a set is random.
- After the last set, an accelerated round brings back the best unsold names while any table still has room for them.
- Tables still below the minimum squad are then allotted the best remaining players that fix what they lack
  (keeper, bowling, legal overseas count) at ₹30 L each.

## Bidding

- First paddle takes the base price. After that the price climbs the ladder: ₹5 L steps up to ₹1 Cr, ₹10 L up to
  ₹2 Cr, ₹20 L up to ₹3 Cr, ₹25 L beyond.
- One button, one step: a person can only call the next price. AI tables may skip a step or two when no person is left in the bidding.
- Paddles for the same price are taken in the order they reach the server. The first one has it; the others are told who was first and spend nothing.
- Nobody can bid against themselves.
- Every bid resets the hammer. The call goes "once" with 40% of the hammer left and "twice" with 20% left.
- Putting the paddle down is not final: a table can come back in until the hammer falls.
- When every other table is out, the call speeds up instead of running the full clock.
- "Done buying" drops a table out of every following lot until it says otherwise.

## What a table can afford

- Purse: `bid ≤ purse − ₹30 L × (players still needed to reach the minimum after this one)`.
- Squad: never more than the maximum. Overseas: never more than the limit.

## Right to match

When the hammer falls for a player whose last franchise is in the room, is not the buyer, holds a card, and could legally
sign him at that price:

1. The old franchise has 10 s to use a card.
2. If it does, the buyer has 10 s to name one final, higher price on the ladder (or stand pat).
3. If the price went up, the old franchise has 10 s to match it or let him go. If the buyer stood pat it signs him at the
   hammer price. The card is spent only when the player is signed with it.

## After the auction

- Every manager names an XI in batting order, a captain, a keeper and an impact player, plus a batting and bowling plan.
  At most four overseas players in the XI; if the XI already has four, the impact player must be Indian. At least one
  keeper and five bowling options across the twelve.
- Ten franchises play the IPL league format: 70 matches, two virtual groups of five, 14 games each. Other sizes play a
  double round robin (three or fewer sides play each other four times).
- Two points a win, ties go to a Super Over, table split by net run rate.
- Play-offs: with five or more sides Qualifier 1, Eliminator, Qualifier 2, Final. With four sides, semi-finals (1v4, 2v3)
  and final. With three or fewer, the top two meet in the final.
