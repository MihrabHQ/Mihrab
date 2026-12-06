# Hifz revision — progress

One entry per task of `docs/hifz-revision-plan.md`. The table is
`HIFZ_SIM_PRINT=1 npx jest --testPathPattern=hifzSim`.

## R0 — the simulator, and where things stood (2026-12-06)

`tools/hifz-sim/sim.ts`, run by `__tests__/hifzSim.test.ts`. Baseline, on
the page scale with the fewest-pages placement:

| Reader | Pages | Portions | Crumbs | Longest wait | Mean day | Max day | Contiguity | Max rows | Backlog | Bytes |
|---|---|---|---|---|---|---|---|---|---|---|
| Beginner | 3.29 | 10 | 0 | 30 | 0.14 | 0.9 | 0.34 | 2 | 0 | 7055 |
| Juz' Amma | 23 | 52 | 14 | 32 | 0.86 | 1.94 | 0.16 | 5 | 0 | 33575 |
| Learner | 63 | 103 | 22 | 32 | 2.39 | 3.96 | 0.24 | 8 | 0 | 67234 |
| Half hafiz | 292.64 | 298 | 1 | 34 | 10.09 | 10.83 | 0.2 | 12 | 28 | 180463 |
| Full hafiz | 604 | 668 | 31 | 35 | 20.4 | 20.99 | 0.13 | 26 | 55 | 399898 |
| Full, weekly | 604 | 668 | 31 | 31 | 20.36 | 20.95 | 0.01 | 27 | 525 | 195584 |
| Returner | 102.5 | 150 | 26 | 61 | 3.87 | 6 | 0.17 | 13 | 0 | 91526 |
| Irregular | 43 | 80 | 20 | 34 | 2.81 | 3.99 | 0.37 | 8 | 0 | 51489 |
| Scattered | 17.45 | 21 | 1 | 33 | 0.66 | 1.92 | 0.05 | 3 | 0 | 13809 |

What it says: the pages asked for on a day almost never sit together
(contiguity 1–37%), a full ḥāfiẓ is given 26 separate rows, there are
crumbs everywhere, and the blob is 400 KB at 604 pages.
