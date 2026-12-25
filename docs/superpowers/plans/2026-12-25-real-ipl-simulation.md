# Real IPL Simulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Captaincy, batting position, chosen bowlers, death bowling and grounds decide matches, from real IPL records.

**Architecture:** A data script counts the records into `data/situations.json`. `lib/sim/situation.ts` turns them into multipliers
that the existing ball-by-ball engine applies. The team sheet reads the same file for display.

**Tech Stack:** TypeScript, Next.js 16, node:test through tsx, Cricsheet archive.

**Spec:** `docs/superpowers/specs/2026-12-25-real-ipl-simulation-design.md`

## Global Constraints
- IPL only, 2008 to 2026. Same seed, same season. New `Lineup` fields are optional. Blind auctions show no records.
- Do not touch `data/players.json` or the player photos: another branch is changing them.
- A season stays under 400 ms of processor time.

## Review Focus
- A line-up stored before this change (no `newBall`/`death`) still plays: Task 3.
- A named bowler is benched, or goes to the impact spot: he is replaced or kept on the field, never missing: Tasks 3 and 5.
- The same two men are named for both jobs: four overs each, legal: Task 3.
- A squad with five bowlers exactly: no illegal over: Task 3.
- A player with no record at a ground or a position: neutral or a mild fall-off, no NaN: Task 2.

### Task 1: Records
**Files:** Create `scripts/data/2-captains.mjs`, `scripts/data/4-build-situations.mjs`, `scripts/data/captains.json`, `data/situations.json`; modify `package.json`; test `tests/situations.test.ts`
**Produces:** `Situations = { captains: Record<id, CaptainRecord>, players: Record<id, SituationRecord> }` in `lib/types.ts`.
- [ ] Test: Rohit 5 titles, Dhoni 5; titles total 19; decided matches: total captain wins equal decided matches; Kohli's four position totals add to his career runs; Bumrah's death economy 8.19.
- [ ] Run, see it fail; write the scripts; run, see it pass; commit.

### Task 2: Multipliers
**Files:** Create `lib/sim/situation.ts`; modify `lib/sim/kit.ts`, `lib/sim/data.ts`; test `tests/sim-records.test.ts`
**Produces:** `batEdge(id, slot, venue, home): { runs, out }`, `bowlEdge(id, venue, home): { runs, wkt }`, `deathEdge(id): { wkt, spread }`, `captainRuns(id, playoff): number`, `suggestBowlers(...)`.
- [ ] Test: Kohli scores more and is out less as opener than at 4; no player gives NaN; captainRuns of Dhoni and Rohit in 4-6, a man who never captained 0, nobody below 0; play-off value is higher for a title winner.
- [ ] Fail, implement, pass, commit.

### Task 3: The match
**Files:** modify `lib/types.ts`, `lib/sim/{innings,captain,match,lineup,rules,season}.ts`, `lib/auction/{read,engine}.ts`; tests `tests/sim-records.test.ts`, `tests/sim-season.test.ts`
**Produces:** `Lineup.newBall?: [string, string]`, `Lineup.death?: [string, string]`.
- [ ] Test: named men bowl overs 1, 2 and 17-20 whenever an innings gets there; a side with a great captain wins more over many seeds; Kohli-type openers moved to 4 score fewer; old line-ups play; bad names are refused.
- [ ] Fail, implement, pass; compare league averages before and after; commit.

### Task 4: Play-offs
**Files:** modify `lib/sim/season.ts`, `lib/types.ts`, `components/season/{Bracket,facts}.ts(x)`, `docs/RULES.md`, how-to-play page; test `tests/sim-season.test.ts`
- [ ] Test: `n >= 4` gives qualifier1, eliminator, qualifier2, final with the right sides. Fail, implement, pass, commit.

### Task 5: Team sheet
**Files:** create `components/season/Records.tsx`; modify `LineupScreen.tsx`, `LineupRow.tsx`, `lineupEdit.ts`; test `tests/lineup-edit.test.ts`
- [ ] Test: swapping out a named bowler hands his job to a legal other man; `sameLineup` notices new names. Fail, implement, pass.
- [ ] Look at it at phone and desk width, normal and blind; commit.
