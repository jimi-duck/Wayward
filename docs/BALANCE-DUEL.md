# Duel balance

Written by `npm run pilot:duel`: bots fight whole battles, three a side, every pairing of armies each way round,
12 seeds a way. 25 lives a side; a kill takes one, a run through the gate 5. Bots are not people: this finds an army or a ship that
wins everything and how long a battle runs, not how one feels.

**Wins by pairing**

| Pairing | Wins | Wins |
|---|---|---|
| Custody v The Gutter | Custody 33% | The Gutter 67% |
| Custody v The Office | Custody 50% | The Office 50% |
| Custody v The Thren | Custody 58% | The Thren 42% |
| The Gutter v The Office | The Gutter 63% | The Office 38% |
| The Gutter v The Thren | The Gutter 58% | The Thren 42% |
| The Office v The Thren | The Office 46% | The Thren 54% |

**Battles**: 144 finished, 0 not within 15 minutes. Mean length 152 s,
shortest 74 s, longest 218 s. 50% of the lives lost to runs, the rest to kills;
the winner ends with 25% of its lives on average; 4.5 runs, 6.3 pylons and 1.2 turrets shot out a battle.
At the end, ships flown by tier: 15% · 68% · 17%.

**Per ship**: kills and deaths per ten minutes flown, mean life.

| Ship | Army | Tier | Kills / 10 min | Deaths / 10 min | Mean life |
|---|---|---|---|---|---|
| Patrol fighter | Custody | 1 | 11.3 | 15.5 | 25 s |
| Enforcer | Custody | 2 | 18.7 | 16.9 | 28 s |
| Heavy cruiser | Custody | 3 | 21.2 | 10.2 | 43 s |
| Interceptor | The Gutter | 1 | 10.7 | 17.0 | 26 s |
| Strike fighter | The Gutter | 2 | 23.7 | 15.9 | 27 s |
| Hunter | The Gutter | 3 | 31.5 | 16.5 | 30 s |
| Ambush fighter | The Office | 1 | 11.9 | 14.9 | 26 s |
| Shade | The Office | 2 | 19.0 | 17.2 | 29 s |
| Plasma cruiser | The Office | 3 | 30.2 | 12.1 | 21 s |
| Mote | The Thren | 1 | 12.6 | 15.7 | 25 s |
| Web layer | The Thren | 2 | 17.7 | 18.6 | 28 s |
| Spine lancer | The Thren | 3 | 23.1 | 12.1 | 36 s |

Run took 84 s.
