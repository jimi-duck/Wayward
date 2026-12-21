# Duel balance

Written by `npm run pilot:duel`: bots fight whole battles, three a side, every pairing of armies each way round,
12 seeds a way. Gates of 600 hull; a gate worn down or breached 3 times loses. Bots are not people: this finds an army or a ship that
wins everything and how long a battle runs, not how one feels.

**Wins by pairing**

| Pairing | Wins | Wins |
|---|---|---|
| Custody v The Gutter | Custody 29% | The Gutter 71% |
| Custody v The Office | Custody 54% | The Office 46% |
| Custody v The Thren | Custody 71% | The Thren 29% |
| The Gutter v The Office | The Gutter 50% | The Office 50% |
| The Gutter v The Thren | The Gutter 67% | The Thren 33% |
| The Office v The Thren | The Office 46% | The Thren 54% |

**Battles**: 144 finished, 0 not within 15 minutes. Mean length 192 s,
shortest 57 s, longest 590 s. 8% won by wearing the gate down, the rest by breaches;
the winner's gate ends at 64% on average; 4.4 breaches and 7.2 turrets shot out a battle.
At the end, ships flown by tier: 9% · 44% · 48%.

**Per ship**: kills and deaths per ten minutes flown, mean life.

| Ship | Army | Tier | Kills / 10 min | Deaths / 10 min | Mean life |
|---|---|---|---|---|---|
| Patrol fighter | Custody | 1 | 21.8 | 28.4 | 17 s |
| Enforcer | Custody | 2 | 29.5 | 29.5 | 18 s |
| Heavy cruiser | Custody | 3 | 36.8 | 20.0 | 25 s |
| Interceptor | The Gutter | 1 | 19.3 | 27.1 | 18 s |
| Strike fighter | The Gutter | 2 | 37.8 | 26.4 | 19 s |
| Hunter | The Gutter | 3 | 34.8 | 25.2 | 22 s |
| Ambush fighter | The Office | 1 | 23.3 | 25.6 | 17 s |
| Shade | The Office | 2 | 28.5 | 29.7 | 19 s |
| Plasma cruiser | The Office | 3 | 29.1 | 25.8 | 21 s |
| Mote | The Thren | 1 | 24.0 | 30.5 | 15 s |
| Web layer | The Thren | 2 | 26.4 | 33.2 | 17 s |
| Spine lancer | The Thren | 3 | 29.6 | 27.3 | 20 s |

Run took 90 s.
