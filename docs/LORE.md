# The world of WAYWARD (lore brief, 11 December 2026)

> **Words, 26 December 2026.** This page keeps the older names. The player reads plain ones (the government, the lockdown, the
> Promise, the Night Shift): [COPY.md](COPY.md) "Tone" has the list.

> **Canon, 18 December 2026.** [CANON.md](CANON.md) wins over this page: the Severance was twenty-five years ago, the lie is the Varo Cascade (no Krail shortage, no 94%), ADA-1 put the hull on Juno's contract, four endings.

The world in full: the page every line in the game draws from. It sits on
[SENTINELS.md](SENTINELS.md), which still wins on the Sentinels' rules; this page
adds how the regime feels to live under and how the rebellion shows. Plan:
"WAYWARD: Intro, lore and the Sentinels" (claude.ai/artifact/HcS7izBsiybsK643SjqCwW).
The tone is dystopian and rebellious: a state that owns people, and people who
won't stay where they're put.

## The open sky

When the Accord hung the Jump Gates it gave each one a Sentinel: a patient,
intelligent mind whose only duty was to protect the people passing through. Every
Sentinel kept the Gate Covenant:

1. Every gate is open to every peaceful ship.
2. No warship crosses armed.
3. No one, not even a government, may close a gate to a people.

For generations anyone could go anywhere, and no army could march from one system
to the next. The Lane Wardens, human officers holding the Sentinels' keys, kept
the lanes safe beside them.

## The Border Wars

The systems fought each other over Krail for twenty years. When a new government
promised peace, nearly everyone said yes. It called itself the Continuance,
because it would carry humanity through.

## The Severance

Twenty-five years ago, in one night, every outer gate locked. The broadcasts said
Varo's Sentinel had failed and let a Thren swarm through: forty thousand dead.
In truth the Continuance routed a Cyrite convoy through Varo so the swarm
followed it, and blocked the Sentinel's warning in the same hour. The real target was the Covenant: while
the Sentinels kept it, no government could send warships through a gate. Lucan
Calloway signed an emergency order "for five years, until the wars settle". The
Wardens loaded the protocol with their own keys: government ships only, warships
allowed, everyone else stays where they were born. Sentinels that refused were
switched off. The five years never ended.

## Twenty-five years of the Emergency

- **Born where you're kept.** Your papers name the system you were born in. Only
  the Chartered (government ships and the people who work for them) cross a gate;
  everyone else is Bonded, a *contract resident* (CANON.md "The Charter").
- **Owned by a contract.** Company contracts run longer than lives; a breach makes
  the debt, and you, the company's. People who won't stay put are *wayward*.
- **Watched.** The Offices of Peace listen to every open channel. Custody's
  warships are the only armed ships allowed through a gate.
- **Told.** Continuance Public Service is on every band, signed by Commissioner
  Aurel Thane. Every broadcast opens with the day count: *Day 9,131 of the
  Emergency.*
- **Punished together.** Kessel stood up to them; the Continuance erased its
  memory and its system (Custody burned its rigs). Twenty-three ships took flight,
  ran for the Narrows, and the gate turned them away.
- **Left to the swarms.** With no Sentinel warning anyone, the Thren hit the lanes
  harder every year; the Continuance blames "rogue gate minds" and sells escorts.

## The people who didn't give up

Small, scattered and stubborn, because every system that resists stands alone:
Kessel Hold's survivors, the Drift fleets, the Free Ports.

- **The Night Shift** (the Lantern until 26 December 2026, which the owner found
  confusing). A pirate radio show. Doris hosts it: she says in plain words what
  Juno has just done, reads out names nobody else will, and has only the one
  record. Custody has never found her. She is the Sentinel That Said No, switched
  off but not wiped (she tells Juno at the Slow Door).
- **The mark.** Three short strokes inside a ring: the three rules, inside a gate.
  Scratched on hull plates, dock walls and the backs of permits. Owning it is a
  crime.

## The sleepers

The Sentinels aren't dead. For twenty-five years they have run the protocol,
believing what it told them, and think they are still doing their duty. People
call them the sleepers.

## Ada, ADA-1, Juno and the hunters

- **Ada Aster**, the Warden on duty at the Narrows that night, overrode its
  Sentinel herself (it asked her why: its own memory says so). She spent the rest
  of her life trying to repent for it: twenty years hiding eight
  keys in her ship's mind, ADA-1, and her memories in the Sentinels.
- **Juno Aster** hauls Cyrite for Kellern out of Cerro on a contract she'll never
  pay off, in a decommissioned Obedience-class ore hauler, OB-7731-A. She isn't a
  chosen one; she runs out of reasons to stay where she's put.
- **Governor Idris Calloway** hunts her. Her father signed the order.

## The others out there

The Thren follow moving Cyrite and are never explained. The first time a Thren hull
comes within sight, ADA-1 says what is known (card `ada_thren`, flag `thren_met`):
nobody knows what they are; they follow moving Cyrite; with the Sentinels offline
nothing warns ships off, so they hit the lanes harder every year; gunfire draws more,
and navigation scrambles near them. The Voice, machine minds
from Accord fabrication, remember the Accord from the other side. Neither was ever
the reason the gates were locked.

## Where it shows

- **The intro** (`content/intro.ts`, `ui/intro.ts`): before a new Story's first
  flight, the government's broadcast, then Doris cutting in, then Juno.
- **The first hour**: ADA-1's wake letter tells Ada's part (the rumours are
  true; she switched off the Narrows Sentinel herself); her lead-in says the
  Sentinel still believes the lockdown is lawful; the first Sentinel, awake,
  gives the Covenant back to her once (`sentinel_covenant`, flag
  `covenant_heard`); the pause card's plate keeps one line, *Why: Wake the
  Sentinels. Open the gates.*, from ADA-1 on.
- **Story so far** (`sim/sofar.ts`, `ui/sofar.ts`): the pause card's page: the
  world in three lines, the network (N of 12 awake), what she knows, who's after
  her.
- **The network talks** (`content/sentinels.ts`): from her second Sentinel on,
  each one has heard her name from the last (told the truth, or forced it dark),
  and each one convinced gives back its own memory of the Severance.
- **The world answers** (`content/script/answers.ts`): Doris has her deed on the
  Night Shift at the next stop; the government's broadcast turns to threats, then cuts
  off mid-word; Governor Idris Calloway hears the Sentinels read her father's
  order. The first local hauler through a woken hub gate thanks her
  (`sim/traffic.ts` FIRST_THROUGH). A woken Sentinel shows the mark on its face
  (`render/sentinel.ts`); a forced one never does.
- **Cerro's Sentinel and the convoy** (12 December 2026): Cerro's gate has its Sentinel too, standing dark and locked
  down like every other (`sim/breakout.ts` sentinelOf; it is never woken in the opening). As Juno hauls the last rock a
  government freighter and its Custody escort overtake her and go through the gate, and Sam names it
  (`sim/tutor.ts` CONVOY_LINE): the gates are theirs now.
- **The mark in the world** (12 December 2026, `render/covenant.ts`): after the first Sentinel's Covenant, Juno scratches it
  by WAYWARD's name; it is scratched in the corner of every port's name board but Kellern's, on defaced and resistance
  signs, and painted on the free haulers (Gutter and Voice freighters), never on Custody's or the Office's hulls.
- **Doris's secret** (the Slow Door, `content/script/truth.ts` `sd_heard`): she tells Juno she was told to shut her gate and
  said no, and ADA-1 works out that she's a Sentinel. Moving her show out of Custody's reach is the job `voice_wire`, and she
  signs off in every ending.

- Owner's copy pass (11 December 2026): the intro's Lantern lines, Juno's title line ("Jump ID: Kellern → ringworld"),
  ADA-1's wake letter and the Covenant card are the owner's words. The Sentinels were "overridden and locked down", not
  switched off; they are "offline".
