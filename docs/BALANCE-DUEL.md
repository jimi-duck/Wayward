# Duel balance

Written by `npm run pilot:duel`: bots fight whole battles, three a side, every pairing of armies each way round,
12 seeds a way. 25 lives a side; a kill takes one, a run through the gate 5. Bots are not people: this finds an army or a ship that
wins everything and how long a battle runs, not how one feels.

**Wins by pairing**

| Pairing | Wins | Wins |
|---|---|---|
| Custody v The Gutter | Custody 42% | The Gutter 58% |
| Custody v The Office | Custody 67% | The Office 33% |
| Custody v The Thren | Custody 54% | The Thren 46% |
| The Gutter v The Office | The Gutter 58% | The Office 42% |
| The Gutter v The Thren | The Gutter 58% | The Thren 42% |
| The Office v The Thren | The Office 67% | The Thren 33% |

**Battles**: 144 finished, 0 not within 15 minutes. Mean length 197 s,
shortest 117 s, longest 276 s. 24% of the lives lost to runs, the rest to kills;
the winner ends with 22% of its lives on average; 2.1 runs, 7.1 pylons and 0.8 turrets shot out a battle.
At the end, ships flown by tier: 13% · 73% · 14%.

**Per ship**: kills and deaths per ten minutes flown, mean life.

| Ship | Army | Tier | Kills / 10 min | Deaths / 10 min | Mean life |
|---|---|---|---|---|---|
| Patrol fighter | Custody | 1 | 11.9 | 18.7 | 25 s |
| Enforcer | Custody | 2 | 19.1 | 18.4 | 31 s |
| Heavy cruiser | Custody | 3 | 21.4 | 19.0 | 38 s |
| Interceptor | The Gutter | 1 | 10.5 | 20.3 | 25 s |
| Strike fighter | The Gutter | 2 | 25.7 | 21.0 | 27 s |
| Hunter | The Gutter | 3 | 24.6 | 20.6 | 32 s |
| Ambush fighter | The Office | 1 | 12.8 | 18.8 | 25 s |
| Shade | The Office | 2 | 19.4 | 20.5 | 29 s |
| Plasma cruiser | The Office | 3 | 22.3 | 17.1 | 32 s |
| Mote | The Thren | 1 | 12.6 | 18.9 | 25 s |
| Web layer | The Thren | 2 | 19.0 | 22.1 | 28 s |
| Spine lancer | The Thren | 3 | 37.7 | 13.5 | 26 s |

Run took 142 s.
