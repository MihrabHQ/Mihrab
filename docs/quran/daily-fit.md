# The ayah of the day — fit on a device

Written by `scripts/daily/fit-summary.ts` from the reports of the dev-only fit
sweep (`src/dev/CardFitSweep.tsx`, docs/daily-cards-plan.md §12.6 step 11).
Each case is laid out the way the editor lays it out, at the export size,
in the real fonts. **one**: the card fits on one page; **pages**: the
tafsir runs onto pages; **tafsirTooLong**: the card is offered without the
tafsir; **tooLong**: the Arabic and translation alone do not fit (goes back
to Hassan); **noTafsir**: the edition has no commentary for these ayat.

## Pass: lang

2249 cases of 2249. Arabic type 44–72 px at 1080 wide.

| format | one | tooLong |
|---|---:|---:|
| 9:16 | 2248 | 1 |

| lang | one | tooLong |
|---|---:|---:|
| en | 173 |  |
| sv | 173 |  |
| ar | 173 |  |
| bn | 173 |  |
| de | 173 |  |
| es | 173 |  |
| fr | 173 |  |
| hi | 173 |  |
| id | 173 |  |
| ru | 173 |  |
| tr | 172 | 1 |
| ur | 173 |  |
| zh | 173 |  |

**Did not fit, or failed:**

- 26:78–82 · tr · hafs · 9:16 → tooLong

## Pass: lang

8996 cases of 8996. Arabic type 44–72 px at 1080 wide.

| format | one | tooLong |
|---|---:|---:|
| 9:16 | 2248 | 1 |
| 4:5 | 2247 | 2 |
| 1:1 | 2239 | 10 |
| 16:9 | 2248 | 1 |

| lang | one | tooLong |
|---|---:|---:|
| en | 692 |  |
| sv | 692 |  |
| ar | 692 |  |
| bn | 692 |  |
| de | 692 |  |
| es | 692 |  |
| fr | 691 | 1 |
| hi | 692 |  |
| id | 687 | 5 |
| ru | 692 |  |
| tr | 684 | 8 |
| ur | 692 |  |
| zh | 692 |  |

**Did not fit, or failed:**

- 57:22–23 · id · hafs · 1:1 → tooLong
- 26:78–82 · tr · hafs · 9:16 → tooLong
- 26:78–82 · tr · hafs · 4:5 → tooLong
- 26:78–82 · tr · hafs · 1:1 → tooLong
- 26:78–82 · tr · hafs · 16:9 → tooLong
- 20:25–28 · tr · hafs · 1:1 → tooLong
- 113:1–5 · tr · hafs · 4:5 → tooLong
- 113:1–5 · tr · hafs · 1:1 → tooLong
- 17:23–24 · id · hafs · 1:1 → tooLong
- 49:11 · id · hafs · 1:1 → tooLong
- 4:135 · fr · hafs · 1:1 → tooLong
- 4:135 · id · hafs · 1:1 → tooLong
- 16:68–69 · id · hafs · 1:1 → tooLong
- 16:68–69 · tr · hafs · 1:1 → tooLong

## Pass: riwayah

1557 cases of 1557. Arabic type 52–72 px at 1080 wide.

| format | one |
|---|---:|
| 9:16 | 1557 |

| riwayah | one |
|---|---:|
| hafs | 173 |
| indopak | 173 |
| warsh | 173 |
| qalun | 173 |
| shubah | 173 |
| duri | 173 |
| susi | 173 |
| bazzi | 173 |
| qunbul | 173 |

Every case fit or paged.


## Pass: riwayah

6228 cases of 6228. Arabic type 44–72 px at 1080 wide.

| format | one |
|---|---:|
| 9:16 | 1557 |
| 4:5 | 1557 |
| 1:1 | 1557 |
| 16:9 | 1557 |

| riwayah | one |
|---|---:|
| hafs | 692 |
| indopak | 692 |
| warsh | 692 |
| qalun | 692 |
| shubah | 692 |
| duri | 692 |
| susi | 692 |
| bazzi | 692 |
| qunbul | 692 |

Every case fit or paged.


## Pass: tafsir

2249 cases of 2249. Arabic type 44–72 px at 1080 wide.

| format | one | pages | tafsirTooLong | tooLong |
|---|---:|---:|---:|---:|
| 9:16 | 1240 | 910 | 97 | 2 |

| lang | one | pages | tafsirTooLong | tooLong |
|---|---:|---:|---:|---:|
| en |  | 173 |  |  |
| sv |  | 173 |  |  |
| ar | 155 | 18 |  |  |
| bn | 6 | 75 | 92 |  |
| de |  | 173 |  |  |
| es | 153 | 20 |  |  |
| fr | 153 | 20 |  |  |
| hi | 160 | 13 |  |  |
| id | 131 | 42 |  |  |
| ru | 148 | 25 |  |  |
| tr | 150 | 21 |  | 2 |
| ur | 12 | 156 | 5 |  |
| zh | 172 | 1 |  |  |

**Did not fit, or failed:**

- 26:78–82 · tr · hafs · 9:16 · tafsir → tooLong
- 113:1–5 · tr · hafs · 9:16 · tafsir → tooLong

## Pass: tafsir

4498 cases of 4498. Arabic type 44–72 px at 1080 wide.

| format | one | pages | tafsirTooLong | tooLong |
|---|---:|---:|---:|---:|
| 9:16 | 1240 | 910 | 97 | 2 |
| 1:1 | 1018 | 1106 | 115 | 10 |

| lang | one | pages | tafsirTooLong | tooLong |
|---|---:|---:|---:|---:|
| en |  | 346 |  |  |
| sv |  | 345 | 1 |  |
| ar | 300 | 46 |  |  |
| bn | 6 | 144 | 196 |  |
| de |  | 345 | 1 |  |
| es | 282 | 64 |  |  |
| fr | 266 | 79 |  | 1 |
| hi | 294 | 52 |  |  |
| id | 229 | 112 |  | 5 |
| ru | 264 | 82 |  |  |
| tr | 275 | 65 |  | 6 |
| ur | 14 | 318 | 14 |  |
| zh | 328 | 18 |  |  |

**Did not fit, or failed:**

- 57:22–23 · id · hafs · 1:1 · tafsir → tooLong
- 26:78–82 · tr · hafs · 9:16 · tafsir → tooLong
- 26:78–82 · tr · hafs · 1:1 · tafsir → tooLong
- 20:25–28 · tr · hafs · 1:1 · tafsir → tooLong
- 113:1–5 · tr · hafs · 9:16 · tafsir → tooLong
- 113:1–5 · tr · hafs · 1:1 · tafsir → tooLong
- 17:23–24 · id · hafs · 1:1 · tafsir → tooLong
- 49:11 · id · hafs · 1:1 · tafsir → tooLong
- 4:135 · fr · hafs · 1:1 · tafsir → tooLong
- 4:135 · id · hafs · 1:1 · tafsir → tooLong
- 16:68–69 · id · hafs · 1:1 · tafsir → tooLong
- 16:68–69 · tr · hafs · 1:1 · tafsir → tooLong
