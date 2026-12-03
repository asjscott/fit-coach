---
status: accepted
---

# Daily Targets start from Measured TDEE once the data is good enough

Changes M7's rule for the Daily Targets (spec #158), which started the kcal from Mifflin-St Jeor × the Activity Level for everyone, always. From M12 (spec #214), once the user has enough Weigh-ins and food logged, the kcal start from **Measured TDEE** instead: the kcal a day they really burn, worked out from their own data. The Goal's −20% / +10% still applies on top, and protein, fat, carbs, fibre and water follow the same rules as before; carbs and the default fibre still follow the kcal, so they move with it.

> **Amended by spec #226 (the Goal Check):** a Weigh-in can be logged on any day, at most one a day, so Measured TDEE works on **weekly averages**: each Monday-to-Sunday week with a Weigh-in is one weight, the mean of its Weigh-ins (`weeklyAverages` in `@fit/engines`). Where this record says "Weigh-ins" for the window and its guards, read "weeks with a Weigh-in": up to the last 8 of them, needing 4, spanning at least 21 days from the first week's Monday to the last's, and the weight change is from the first week's average to the last's. The window's days run from the first week's Monday up to, not including, the last week's Monday. Intake, the 80% rule, the guard, the 150 kcal step and when it's worked out are as below. Several Weigh-ins in a week give the same result as their average alone, so Measured TDEE isn't thrown by which day the user weighed in. Since 4 different weeks are always at least 21 days apart, the 3-week guard can no longer fail on its own; it stays as the rule.

- **Method:** energy balance over the window from the oldest to the newest of up to the user's last 8 Weigh-ins: the average kcal logged a day, plus (first kg − last kg) × 7,700 kcal/kg ÷ the window's days, to the kcal.
- **The window's days** are the days from the first Weigh-in's date up to, not including, the last's: as many days as lie between the two dates (2 to 23 November is 21 days). The last Weigh-in's day is left out because its weight was taken before that day's food could show in it.
- **Intake** counts only days in the window with a Food Entry. A day with nothing logged isn't read as eating nothing, and water alone isn't a Food Entry, as in Nutrition History.
- **Qualifying:** at least 4 Weigh-ins (so many so far otherwise), spanning at least 21 days, and a Food Entry on at least 80% of the window's days (16.8 of 21 rounds to needing 17; 20 of 25 is enough).
- **Guard:** a value more than 25% away from the Activity Level's estimate (Mifflin-St Jeor × the Activity Level, to the kcal, at the latest weight) is ignored, and the user is told the value it gave.
- **150 kcal a week:** the kcal starting point moves from last week's at most 150 kcal towards Measured TDEE, landing on it once within 150.
- **Fallback:** when the data stops qualifying, or is ignored by the guard, the starting point steps back towards the estimate the same way, 150 kcal a week. Once there, the targets follow the estimate again as they did before, so a change of Activity Level or weight shows straight away.
- **When:** worked out and saved for the week (its Monday) of the user's latest Weigh-in whenever a Weigh-in is logged or replaced. A Weigh-in logged late for the week before recalculates the latest week, not its own; earlier weeks are never rewritten. Food logged between Weigh-ins changes nothing until the next one, so the targets move at most once a week.

## Why

- **The Activity Level is a guess** the user picks from four words; their weight and food over weeks say what they really burn. Energy balance is simple enough to check by hand, which a smoothed or fitted model isn't.
- **7,700 kcal per kg** is the usual figure for body-weight change, mostly fat. It's wrong for water and glycogen swings, which is why the window is 3 weeks or more and up to 8 Weigh-ins: a heavy salty weekend washes out.
- **Unlogged days aren't zero.** Counting them would make Measured TDEE too low and cut the targets for not logging. The 80% rule stops a few logged days from standing for a month.
- **The guard catches what the other rules can't:** a scale in different units, a week of meals logged as snacks only. 25% is wide enough for a real difference from the estimate and narrow enough to catch those.
- **150 kcal a week** keeps a change small enough not to be felt from one week to the next, and a lapse in logging doesn't snap the targets back either.
- **Saved per week, at the Weigh-in,** so the targets don't drift while the user logs food during the day, and a Week Summary can say what changed that week.

## Consequences

- A new collection `measuredTdee`, one document per user and week: `{ clerkUserId, monday, measuredTdee, estimateKcal, previousStartingKcal, startingKcal, onEstimate }`, unique on user and week. `measuredTdee` is the engine's result (a value, or why there's none).
- `dailyTargets` takes an optional starting kcal; `keepTodaysTargets` passes the latest week's unless it's back on the estimate. Days already kept stand, so Nutrition History and old Day Summaries don't change.
- `GET /user` carries `targetsStart`: the latest week's Measured TDEE result, the estimate now and the starting kcal in use. Before any Weigh-in since M12, the result is as the data says now and the targets stay on the estimate until the next Weigh-in.
- Activities still don't count (M10). If they ever do, they add to intake's other side and this method needs revisiting.
