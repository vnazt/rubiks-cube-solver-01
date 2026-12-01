# Rubik's Cube Solver

[![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![Node](https://img.shields.io/badge/node-%3E%3D22-green)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A Rubik's Cube solver for the [make.fun bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129) — "Build the best Rubik's Cube solver, 29 November 2026".

## What it is

A two-phase solver (Herbert Kociemba's algorithm), written from scratch in this
session — no cube library, no copied solver code. `main.ts` (Node 22, stdlib
only, no network, no clock) reads `/input/i001..i010/cube.txt` (54-letter
facelet strings) and writes `/output/<id>/solution.txt` for each.

- **Cubie model + Kociemba coordinates** — twist (base 3), flip (base 2),
  slice (FR/BR edges), corner permutation, edge-permutation halves, merged
  into URtoDF at the phase-1 leaf, plus corner parity. Face turns are fixed
  data, derived from 3D geometry and verified against the spec.
- **Pruning tables built at runtime** — (flip, slice), (twist, slice),
  (corner perm, slice, parity), (edge perm, slice, parity), all by queue BFS.
- **Adaptive multi-orientation search (v2)** — Phase A probes all 24
  whole-cube rotations with a short continued search (750k nodes each) and
  ranks them by best length, then fewest nodes; Phase B spends 5M nodes on
  each of the top 2 rotations. Solutions are mapped back to the original
  frame and the shortest is kept. If every probe fails, a first-solution
  fallback (50M nodes) answers the cube.
- **Deterministic** — the only stopping condition is a node budget, never the
  wall clock, so two runs on the same input are byte-identical. 60 s limit
  for the whole set; this solver runs it in ~18 s.

## Results (kit scorer, local)

| set | score |
| --- | --- |
| practice | 684,838 |
| fresh set A | 751,827 |
| fresh set B | 692,909 |

v1 (single orientation, 28M nodes/cube) scored 662,198 / 717,770 / 664,400 on
the same sets. v2 wins on all three at the same total node budget (28M/cube).
