# Duel balance

Written by `npm run pilot:duel`: bots fight whole battles, three a side, every pairing of armies each way round,
24 seeds a way. First side to 20 points wins. Bots are not people: this finds an army or a ship that
wins everything and how long a battle runs, not how one feels.

**Wins by pairing**

| Pairing | Wins | Wins |
|---|---|---|
| Custody v The Gutter | Custody 33% | The Gutter 67% |
| Custody v The Office | Custody 56% | The Office 44% |
| Custody v The Thren | Custody 63% | The Thren 38% |
| The Gutter v The Office | The Gutter 48% | The Office 52% |
| The Gutter v The Thren | The Gutter 48% | The Thren 52% |
| The Office v The Thren | The Office 35% | The Thren 65% |

**Battles**: 288 finished, 0 not within 15 minutes. Mean length 185 s,
shortest 125 s, longest 284 s; mean margin 8.3 points;
19% of the points from the relay. At the end, ships flown by tier: 41% · 33% · 26%.

**Per ship**: kills and deaths per ten minutes flown, mean life.

| Ship | Army | Tier | Kills / 10 min | Deaths / 10 min | Mean life |
|---|---|---|---|---|---|
| Patrol fighter | Custody | 1 | 8.0 | 10.6 | 22 s |
| Enforcer | Custody | 2 | 28.2 | 25.2 | 25 s |
| Heavy cruiser | Custody | 3 | 40.2 | 15.9 | 36 s |
| Interceptor | The Gutter | 1 | 7.8 | 13.3 | 21 s |
| Strike fighter | The Gutter | 2 | 35.0 | 21.8 | 27 s |
| Hunter | The Gutter | 3 | 42.0 | 17.5 | 33 s |
| Ambush fighter | The Office | 1 | 8.0 | 11.4 | 22 s |
| Shade | The Office | 2 | 28.8 | 23.9 | 27 s |
| Plasma cruiser | The Office | 3 | 39.1 | 24.8 | 27 s |
| Mote | The Thren | 1 | 8.0 | 10.1 | 22 s |
| Web layer | The Thren | 2 | 28.1 | 26.3 | 25 s |
| Spine lancer | The Thren | 3 | 34.6 | 23.0 | 28 s |

Run took 72 s.
