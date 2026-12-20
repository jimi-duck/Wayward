# Duel balance

Written by `npm run pilot:duel`: bots fight whole battles, three a side, every pairing of armies each way round,
24 seeds a way. First side to 20 points wins. Bots are not people: this finds an army or a ship that
wins everything and how long a battle runs, not how one feels.

**Wins by pairing**

| Pairing | Wins | Wins |
|---|---|---|
| Custody v The Gutter | Custody 38% | The Gutter 63% |
| Custody v The Office | Custody 46% | The Office 54% |
| The Gutter v The Office | The Gutter 46% | The Office 54% |

**Battles**: 144 finished, 0 not within 15 minutes. Mean length 189 s,
shortest 128 s, longest 292 s; mean margin 7.9 points;
19% of the points from the relay. At the end, ships flown by tier: 40% · 33% · 26%.

**Per ship**: kills and deaths per ten minutes flown, mean life.

| Ship | Army | Tier | Kills / 10 min | Deaths / 10 min | Mean life |
|---|---|---|---|---|---|
| Patrol fighter | Custody | 1 | 8.0 | 11.0 | 23 s |
| Enforcer | Custody | 2 | 27.1 | 26.9 | 24 s |
| Heavy cruiser | Custody | 3 | 42.1 | 17.0 | 32 s |
| Interceptor | The Gutter | 1 | 7.8 | 12.5 | 22 s |
| Strike fighter | The Gutter | 2 | 35.3 | 22.9 | 27 s |
| Hunter | The Gutter | 3 | 40.4 | 20.1 | 32 s |
| Ambush fighter | The Office | 1 | 7.7 | 10.2 | 24 s |
| Shade | The Office | 2 | 28.7 | 24.3 | 26 s |
| Plasma cruiser | The Office | 3 | 38.9 | 24.5 | 27 s |

Run took 61 s.
