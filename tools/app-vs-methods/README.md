# The app against mihrab-methods

Every authority the app computes on the phone, every place
[mihrab-methods](https://github.com/MihrabHQ/mihrab-methods) lists, every day
of its certified span: the app's own answer set beside the library's.

## Why this is enough

mihrab-methods is checked against each authority's own published tables every
day, minute for minute. So if the app gives mihrab-methods' minute for every
place and day, it gives the tables' minute too. This check needs nothing
private: the library and the app are both public.

It goes through the app's real path — `fetchPrayerTimesUnified` with the source
and the Asr a reader would choose — so it catches what an arithmetic check
cannot: a source that hands the wrong place, clock or school to the method.

## How it runs

```sh
tools/app-vs-methods/run.sh            # all; METHODS_DIR=../mihrab-methods OUT=/tmp/avm
tools/app-vs-methods/run.sh uae mjc    # some
```

1. `live-lists.js` — which authorities can be held to the tree today. A phone
   takes a renewed correction list live, for the revision it computes; a new
   method revision or a changed list of places waits for Methods sync and a
   release, so those authorities are set aside (⏸) and named, not failed. With
   `AVM_LIVE=1` (the workflow) it also brings the live lists in, as a phone would.
2. `expected.ts` (tsx) — mihrab-methods' `timesFor` for every place and day,
   with each Asr the app offers, one file per authority.
3. `app.check.ts` (jest, because the app's code needs its transform) — the app's
   answers, run once per time zone with `TZ` set to it, as a phone in that place
   would be. Network sources are stubbed to fail at once: a place the app's own
   source declines shows as **not covered**.
4. `report.ts` — `summary.md`; exits 1 if any time differs, any authority was
   not checked, or a place is not covered without a reason in `authorities.ts`.

## What it holds the app to

- **Two Asrs** where the app offers both: Shafi'i with school 0, Hanafi with
  school 1.
- **One Asr** where the app serves the source's printed Asr whatever the school
  (`providerHidesHanafiAsr`): the printed one, asked with both schools. The
  list in `authorities.ts` must agree with the app's or the check stops.
- **The phone's zone**: each zone is run with `TZ` set to it; Morocco on
  `Africa/Casablanca`, where mihrab-methods pins `Etc/GMT`.
- **Where a reader stands**: the place's own point, except the Emirates, whose
  zones the app finds through the Authority's named areas — there the reader
  stands in one of the zone's own areas; and Albania and Bulgaria, whose places
  in mihrab-methods are reference points on Tirana's or Sofia's latitude — there
  the reader stands in the town itself (the app's own town lists); and
  Indonesia, whose places are the Ministry's computation points — there the
  reader stands at the regency (`kemenagPlaces.json`); and Sweden, where a
  table can be computed away from its town (Ystad's, 43 km west) — there the
  reader stands in the town (`islamiskaForbundetCoords.json`).

## Set aside, with reasons (`authorities.ts`)

- Jordan 33, Jerusalem — printed by the Ministry, not served by the app
  (`LEFT_OUT` in `scripts/sync-methods.js`).
- Albania 12–22 — the Community's columns for towns abroad (Kosovo, North
  Macedonia, Montenegro, Preševo); the app carries Albania's own eleven towns.
- Indonesia 32 and 40 — **open**: in the regency list North Labuhanbatu and
  North Padang Lawas have the coordinates of Labuhanbatu (30) and Padang Lawas
  (39), so their readers are given the neighbour's times.
- Morocco 303, Tahla — listed twice; city 94 stands at the same point, so a
  reader there is always given 94.
- Morocco, 17–19 September 2026 — the Ministry printed GMT three days before the
  clocks moved; the app wrote those days on the phone's clock, still GMT+1.
- UAE 85 and 86, the Tunbs and Abu Musa — outside the outline the app draws.

Not here: Diyanet worldwide (its Swedish places are in the private repository's
table-level check) and Türkiye Takvimi, which the app does not compute.

## The workflow

`.github/workflows/app-vs-methods.yml`: daily after Methods sync, and on pushes
that touch the providers. A failure opens (or comments on) one issue, closed by
the next pass.
