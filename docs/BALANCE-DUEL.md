# Duel balance

Written by `npm run pilot:duel`: two bots fly every pairing of the roster, 6 seeds each way round,
5 minutes a match. Bots are not people; this finds ships that win everything, not how a duel feels.

**Kill share**: the row ship's share of the kills against the column ship. 50% is even.

| | Wayward | Interceptor | Strike fighter | Heavy cruiser | Plasma cruiser | Hunter | Mean |
|---|---|---|---|---|---|---|---|
| Wayward | – | 60% | 55% | 46% | 52% | 63% | 55% |
| Interceptor | 40% | – | 51% | 38% | 51% | 44% | 45% |
| Strike fighter | 45% | 49% | – | 52% | 52% | 59% | 51% |
| Heavy cruiser | 54% | 62% | 48% | – | 64% | 58% | 57% |
| Plasma cruiser | 48% | 49% | 48% | 36% | – | 53% | 47% |
| Hunter | 37% | 56% | 41% | 42% | 47% | – | 45% |

**Per ship** (against the rest of the roster): kills and deaths per match, mean life, laser hit rate, what its kills were made with.

| Ship | Kills / match | Deaths / match | Mean life | Laser hits | Kills by |
|---|---|---|---|---|---|
| Wayward | 11.9 | 9.7 | 26 s | 54% | laser 536, torpedo 175, rock 1 |
| Interceptor | 8.9 | 11.0 | 22 s | 55% | laser 456, torpedo 76 |
| Strike fighter | 11.3 | 10.7 | 23 s | 48% | torpedo 351, laser 324, rock 1 |
| Heavy cruiser | 11.7 | 8.8 | 28 s | 37% | laser 651, torpedo 47, rock 4 |
| Plasma cruiser | 9.7 | 10.9 | 22 s | 71% | laser 522, torpedo 50, rock 8 |
| Hunter | 9.4 | 11.7 | 21 s | 58% | laser 441, mine 123, rock 1 |

Run took 51 s.
