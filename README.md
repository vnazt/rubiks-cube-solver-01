# Rubik's Cube Solver

[![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![Node](https://img.shields.io/badge/node-%3E%3D22-green)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A Rubik's Cube solver built for the [make.fun bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129) — **"Build the best Rubik's Cube solver, 29 November 2026"**.

## What it is

A two-phase solver (Herbert Kociemba's algorithm), written from scratch in this
session — no cube library, no copied solver code. The whole pipeline is derived
in `main.ts`:

1. **3D facelet geometry** — every facelet gets a 3D position and an outward
   normal; a face turn is a −90° rotation about the face's outward normal,
   applied to the layer of facelets on that face's plane. The cubie model
   (corner/edge permutation + orientation) is read off the resulting facelets.
2. **Kociemba coordinates** — twist (base 3), flip (base 2), slice (FR/BR
   edges), corner permutation, edge-permutation halves (URtoUL, UBtoDF), merged
   into the subgroup URtoDF at the phase-1 leaf, plus corner parity.
3. **Pruning tables built at runtime** — (flip, slice), (twist, slice),
   (corner perm, slice, parity), (edge perm, slice, parity), all by queue BFS.
   Nothing is shipped; the repo stays far under the 1 MiB limit.
4. **Two-phase search** — phase 1 enumerates subgroup states by increasing
   depth; phase 2 completes each one with the shortest completion inside the
   moves left. The best solution found is kept until a **deterministic node
   budget** is spent. The budget — never the wall clock — is the only stopping
   condition, so two runs on the same input are byte-identical.

## Measured results (practice set, 10 cubes, par 14–16)

| | |
|---|---|
| Practice score | **662,198** (10/10 solved) |
| Solution lengths | 16, 20, 20, 21, 19, 20, 20, 19, 20, 20 |
| Wall time, whole set | ~17.6 s locally (limit 60 s) |
| Fresh random set (10 new scrambles) | 620,863 — 10/10 solved |

For comparison: the house baseline (two-phase 1.0.0, first solution ≤ 22 moves)
scores 564,967 on the same practice set, and the largest cluster of ordinary
two-phase entries on the live leaderboard sits at 662,198. This solver matches
that cluster while staying fully deterministic and well inside the time limit.

## What did NOT work (measured, not guessed)

- **24 whole-cube orientations**: best-of-24 at 1M nodes/orientation scored
  661,659 — no gain over a single orientation at the same total budget. The
  orientation spread is only ~1–2 moves and the search order dominates.
- **Unified IDA\* over total length**: proving a 15-move total for one cube
  burns 20M nodes in ~1.2 s without exhausting — too expensive at this scale.
- **A combined (flip, twist) pruning table**: its distance is not consistently
  larger than the current heuristic (measured gain −2…+1 per cube), so the
  4.5M-entry table is not worth its build time.
- **Reordering phase-1 moves** (progress moves first): 662,198 — identical.

The remaining gap to the near-optimal clusters (~830+) would need a
near-optimal solver (pattern databases / optimal IDA\*), which is a different
project; this entry is the strongest two-phase solver the budget allows.

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `/input/i001..i010/cube.txt` (54-letter facelet strings, Kociemba order
U,R,F,D,L,B) and writes `/output/<id>/solution.txt` (space-separated moves,
≤ 1024 B). `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the paths.
Node ≥ 22 (erasable TypeScript, stdlib only), no network, no installs.

## Determinism

Two runs on the same input produce byte-identical `solution.txt` files
(verified by sha256). The search never reads the wall clock, randomness, or
any file outside `/bot`, `/input`, `/output`, `/tmp`.
