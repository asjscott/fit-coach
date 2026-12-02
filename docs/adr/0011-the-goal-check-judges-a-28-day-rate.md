---
status: accepted
---

# The Goal Check judges a 28-day weight rate against each Goal's Target Rate

Spec #226 gives every Goal a **Target Rate** and the Coach a **Goal Check**: whether the user's weight is moving the way their Goal needs, said plainly at the top of Progress (and, later in the spec, in the Week Summary). Until now the Goal set the calories (−20%, +10% or maintenance) and nothing ever asked whether it was working. This records how the rate is measured and judged. The spec's later parts (waist, body fat and strength for recomp and athletic, the advice after 3 weeks off track, Goal Weight) build on it and add to this record as they land.

- **Target Rates,** as % of body weight a week, both ends included: lose_fat −0.5 to −1.0%, build_muscle +0.1 to +0.5%, recomp and athletic within ±0.25%. They sit beside `GOAL_PERCENT` as `TARGET_RATES` in `packages/engines/src/daily-targets.ts`. No setting changes them.
- **The rate** is the least-squares slope of kg against days through every Weigh-in in the 28 days up to and including the latest, × 7, as % of those Weigh-ins' mean kg, to a hundredth (`goalRate` in `@fit/engines`). Every Weigh-in counts, so a week with several weighs more than a week with one.
- **One a week:** a verdict only when each of the last 3 Monday-to-Sunday weeks, ending with the latest Weigh-in's week, has a Weigh-in. Otherwise the Goal Check names the earliest that has none ("none in the week of 16 Nov").
- **The verdict:** On track within the Target Rate. Lose_fat and build_muscle are Faster than planned past its far end, Going the wrong way when moving the other way beyond the steady band (±0.25%), and Slower than planned between, which includes holding steady. Recomp and athletic aim to hold steady, so out of the band either way is Going the wrong way, with the direction ("gaining 0.4% a week").
- **Live:** worked out whenever it's asked for (`GET /progress/goal-check`), like the Week Summary, so a Weigh-in logged late or replaced counts at once. Nothing is stored.
- **Waist and Body Fat changes** are the same fit through their readings in the 28 days up to the latest Weigh-in, as the line's change over the 28 days (`measureChange`). They need 2 readings at least 14 days apart; under 0.5 cm of Waist, or 1 point of Body Fat, over the 28 days is steady. The phone's Waist and Body Fat charts headline the same change, so chart and verdict agree.
- **The strength signal** (`strengthSignal`) compares each Exercise's best Set by the PR rule (the strength graph's points) in the 28 days up to the latest Weigh-in with the 28 before, for Exercises logged in both, in the user's timezone: "7 of 9 Exercises up, 1 down". Workouts in a deload week are left out, as are carries, Recovery Exercises and Jumps.
- **Recomp and athletic with weight in the band** are judged on the Waist and Body Fat: Going the wrong way when either goes up and the other isn't going down ("weight steady, but waist up 1 cm"); otherwise On track, naming what improved (Waist or Body Fat down, strength with more Exercises up than down), both measures when they disagree, or what isn't moving yet ("waist and strength not moving yet"). Athletic's wording leads with strength. Weight out of the band is the wrong way whatever they do.
- **Lose_fat and build_muscle are judged on weight alone.** Body Fat is charted for them, not judged; build_muscle's wording carries the strength signal ("On track: +0.3% a week, 7 of 9 Exercises up").
- **The band on the weight chart** starts at the first Weigh-in of the 28 days up to the latest, at the value the same fitted line has that day, and widens at the Target Rate's two ends in kg a week of that weight (`targetBand`). It's drawn whether or not a week was missed, and needs Weigh-ins on 2 days of the 28.

## Why

- **A rate, not a change in kg,** because the same 0.5 kg a week is a hard cut at 60 kg and a gentle one at 110 kg. Percentages of body weight are how the bands are usually given, and with today's `GOAL_PERCENT` the plans land inside them: a 20% cut on 2,700 kcal is about −0.6% a week at 80 kg, a 10% surplus about +0.3%.
- **A fitted line over 28 days,** because one Weigh-in a week is noisy: water and glycogen move a morning's weight by more than a week's real change. A first-to-last change is decided by its two ends; a line through every Weigh-in is moved less by one light or heavy morning. 28 days is long enough for that and short enough that a change of plan shows within a month.
- **At least one a week,** because a line through a gap of two weeks can still be fitted but says little about the weeks it skips. Naming the week tells the user what to do, rather than a verdict they shouldn't trust.
- **±0.25% is steady,** for recomp and athletic's band and for what counts as "the wrong way" on a cut or a bulk. Below that, a month's change is within the scale's day-to-day noise.
- **The band from the fitted line,** not from a single Weigh-in, so the shading and the verdict are about the same line: the user sees whether their dots have stayed inside it.
- **The same 28-day fit for Waist and Body Fat,** because a tape and a smart scale are noisier than a scale's weight. 0.5 cm is about what a careful re-measure differs by; a point of Body Fat is about a day's hydration swing on a bioimpedance scale. 14 days apart, so two readings a day apart can't make a trend.
- **A Waist and Body Fat that disagree aren't the wrong way,** so one noisy measure can't decide alone; the wording names both, so the user sees it.
- **Strength by each Exercise's best Set in two 28-day windows,** not a single PR, so a bad day doesn't count against it; deload weeks are lighter by design, so they'd read as getting weaker.
- **From the first Weigh-in of the 28 days,** not the 28 days' first day as the spec's story 11 put it. With a Weigh-in a week the two are within days of each other; with only a few days of Weigh-ins, a line stretched back over weeks without one put the band kilos away from the dots (seen on the web build with 4 Weigh-ins in a week).

## Consequences

- `GET /progress/goal-check` answers `GoalCheck` (`packages/shared/src/progress.ts`): `{ state: "verdict", verdict, wording, percentPerWeek, targetRate, waist?, bodyFat?, strength? }`, the signals only those that apply to the Goal (none for lose_fat, strength for build_muscle, all three for recomp and athletic) and that have enough data or `{ state: "missing_week", week, wording, targetRate }`, 403 before onboarding. The phone caches it with the rest of Progress.
- `GET /progress/weight` gains `targetBand: { from, kg, kgPerWeek: { min, max } } | null`.
- `goalCheck` takes an input object (`{ goal, rate, waist, bodyFat, strength, unit }`) that Goal Weight joins later, and returns the verdict's wording, so the phone only lays it out. `weightVerdict` gives the weight rate's verdict alone: for recomp and athletic, a Goal Check that's Going the wrong way with `percentPerWeek` inside the Target Rate is the Waist or Body Fat.
- The rate is judged as of the latest Weigh-in, not today: a user who stops weighing in keeps their last verdict until the next one.
