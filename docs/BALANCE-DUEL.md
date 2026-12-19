# Duel balance

Written by `npm run pilot:duel`: two bots fly every pairing of the roster, 6 seeds each way round,
5 minutes a match. Bots are not people; this finds ships that win everything, not how a duel feels.

**Kill share**: the row ship's share of the kills against the column ship. 50% is even.

| | Wayward | Interceptor | Strike fighter | Heavy cruiser | Plasma cruiser | Hunter | Mean |
|---|---|---|---|---|---|---|---|
| Wayward | – | 59% | 52% | 47% | 53% | 63% | 55% |
| Interceptor | 41% | – | 51% | 39% | 50% | 43% | 45% |
| Strike fighter | 48% | 49% | – | 52% | 55% | 59% | 53% |
| Heavy cruiser | 53% | 61% | 48% | – | 64% | 58% | 57% |
| Plasma cruiser | 47% | 50% | 45% | 36% | – | 52% | 46% |
| Hunter | 37% | 57% | 41% | 42% | 48% | – | 45% |

**Per ship** (against the rest of the roster): kills and deaths per match, mean life, laser hit rate, what its kills were made with.

| Ship | Kills / match | Deaths / match | Mean life | Laser hits | Kills by |
|---|---|---|---|---|---|
| Wayward | 11.6 | 9.7 | 26 s | 54% | laser 514, torpedo 180, rock 4 |
| Interceptor | 8.9 | 11.1 | 22 s | 55% | laser 460, torpedo 76, rock 1 |
| Strike fighter | 11.6 | 10.4 | 24 s | 49% | torpedo 382, laser 311, rock 2 |
| Heavy cruiser | 11.6 | 8.9 | 28 s | 37% | laser 648, torpedo 45, rock 3 |
| Plasma cruiser | 9.3 | 10.9 | 23 s | 69% | laser 502, torpedo 54, rock 2 |
| Hunter | 9.3 | 11.4 | 21 s | 58% | laser 446, mine 108, rock 2 |

Run took 56 s.
