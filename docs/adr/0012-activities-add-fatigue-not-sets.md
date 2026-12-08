---
status: accepted
---

# Activities add Fatigue and Conditioning Minutes, not Sets, and calories only until Measured TDEE

> **Amended by #248 (Activities add Fatigue):** the Fatigue table below is where tuning started. It was tuned against the behaviour targets listed with it, which stay fixed, and two numbers moved: run quads 2 → 3 and swim lats 1.5 → 2. The table in `@fit/engines` (`PER_HALF_HOUR` in `fatigue.ts`) is current, not this record.
>
> **Amended after the 7 Dec manual checks:** Fitness and Recent Load are each divided by the weight their days have so far, so both start at the first day's load rather than from zero. From zero, Fitness took months to catch up and a steady user's Form sat well below zero (TL4). Once there's a long history the two are as before. And an Activity from an earlier day adds the Fatigue it had at 8 am, all day, so what it holds back doesn't lapse mid-afternoon while Today says to rest (FA3).

M10 lets training done outside the app count. A run isn't leg volume in the Weekly Budget's sense, and Measured TDEE ([ADR 0010](0010-daily-targets-start-from-measured-tdee.md)) already includes the user's usual Activities, because it's worked out from intake and weight change.

- **No Ledger Sets.** An Activity credits nothing to the Week Ledger. It adds Fatigue to the Muscles its type works, in Set-equivalents by type × Effort per 30 minutes, capped per Activity and fading over the same 48 hours as Sets from when it ended, so a long hard run holds back the next day's leg Exercises. It also adds Conditioning Minutes, counted beside the Ledger, which answers #99's question of where conditioning lives.
- **Calories only before Measured TDEE.** While the Daily Targets start from the Activity Level, which never includes Activities, half an Activity's estimated kcal is added to its day's target. Once they start from Measured TDEE, nothing is added, as that would count the Activity twice; the kcal is still shown. This amends ADR 0010's "the same every day".
- **Not a Workout.** An Activity shows in History and the Day Summary but doesn't count toward days per week, the Weekly Streak or the Rest Day rule's "trained". A hard Activity has its own clause in the Rest Day rule.
- **On the server, like History** ([ADR 0001](0001-history-lives-on-the-server.md)): logged offline as Pending, editable and deletable, each change rebuilding the Planned Workout ([ADR 0003](0003-the-server-builds-planned-workouts.md)).
- **Tell the coach** parses food and Activities from one text in one call, onto one confirm screen; a duration or Effort the user didn't say is guessed and shown for editing.
- **Kcal** are net METs from the 2024 Adult Compendium of Physical Activities, by type × Effort: (MET − 1) × the latest Weigh-in's kg × hours, so the resting kcal the Daily Targets already hold aren't counted again.
- **A hard Activity** for the Rest Day rule is Hard Effort for 30 minutes or more, or any Effort for 90 minutes or more.
- **The conditioning budget (#99)** is 150 moderate-equivalent Conditioning Minutes a week for every Goal, after WHO 2020 (Hard minutes count 2, Easy ½). No research sets one by Goal. It's shown, never planned.
- **Training load, advice only.** Every Workout and Activity gets a session-RPE load (minutes × how hard, 0–10; Foster), charted on Progress as long- and short-term averages, with a Week Summary line when a week is over about 130% of the 4 weeks before. It never changes the plan: the acute:chronic ratio's claim to predict injury is disputed (Impellizzeri et al., 2020), and per-Muscle Fatigue, the calendar deload and the Check-in already steer the plan.
- **Its names** are Training Load, Fitness (42 days), Recent Load (7 days) and Form (Fitness − Recent Load). TrainingPeaks' "Fatigue" is avoided, as Fatigue is already a Muscle's. How hard a Workout was is asked, optionally, at Finish on a 0–10 scale (5 if skipped; a Recovery Workout is 2, unasked); an Activity's Effort maps to 3, 5 and 7; Workouts from before it are counted at 5, so Fitness starts from the real history.
- **The Fatigue table is judgement,** as no study converts endurance work to Set-equivalents. It leans on running interfering more with strength than cycling (Wilson et al., 2012) and descents loading the quads. What's fixed is its behaviour, tested on the morning after a 6 pm Activity: legs held back after a Hard run of 45 minutes, a Moderate run of 90 or a Hard ride of 75; not after a Moderate 45-minute run or an Easy hour's ride. Per 30 minutes at Moderate, × ½ Easy and × 1½ Hard, capped at 8 a Muscle, it starts as: run quads 2, hamstrings 1.5, glutes 1, calves 2; ride quads 2, hamstrings 0.5, glutes 1, calves 0.5; hike quads 1.5, hamstrings 0.5, glutes 1.5, calves 1; swim lats 1.5, upper back 1, front delts 1, triceps 0.5; sport quads 1.5, hamstrings 1.5, glutes 1, calves 1.5. "Other" adds none.
- **An Activity has an end time,** as Fatigue fades from it: now for today and 6 pm for an earlier day by default; Tell the coach reads "this morning" as 8 am and "after work" as 6 pm.
- **Strava is a later spec.** The first covers Activities logged by hand and told to the Coach.

## Considered Options

- **Credit Activities as Sets** (a run as so many leg Sets): lets the planner cut leg volume through the budget, but mixes endurance work into a hypertrophy count. Fatigue already holds the legs back for the days that matter.
- **Always add half the kcal:** simpler and steady, but counts Activities twice once Measured TDEE is in use.
- **Never change the targets:** the cleanest, but a sedentary Activity Level then never pays for the user's runs.
- **RPE 1–10 for an Activity:** finer, but hard to judge after the fact and clashes with a Set's RPE; the talk test's three levels are easy to answer and to parse from text.
