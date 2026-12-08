# Workouts: how the pieces connect

Logging, Pending Workouts, sync and History (spec #2), the Assessment (spec #29), and Planned Workouts (spec #77). Why
the phone holds only unfinished and Pending Workouts: `docs/adr/0001-history-lives-on-the-server.md`. Why the server
builds plans and the phone keeps a copy: `docs/adr/0003-the-server-builds-planned-workouts.md`.

## Flow

```text
screens (apps/mobile/src/features/workouts/views)
  └─ LogbookProvider (logbook-provider.tsx): one Logbook per app, its state, and finish → toast
       ├─ Logbook (packages/engines/src/logbook.ts): every rule with no UI; the main test seam
       │    ├─ DeviceStorage: device-storage.ts (phone, SQLite) / device-storage.web.ts (web, localStorage)
       │    ├─ WorkoutUploader: POST /workouts and PUT /check-ins/:date through useApi
       │    ├─ PreviousSetsSource: GET /workouts/previous-sets?slug= through useApi (4 s timeout)
       │    └─ PlannedWorkoutSource: POST /planned-workouts/current through useApi
       └─ useSyncTriggers: sync() on foreground and on reconnect (expo-network)
useReloadOnVisit (hooks/use-reload-on-visit.ts): a screen's server data (History, the Day, the Planned Workout…) reloads
  on each visit and each time the app comes back to the front while the screen is in front (NA1); the user reloads on
  coming back to the front if it didn't load (current-user-provider.tsx)
History (history-provider.tsx, hooks/use-history.ts): GET /workouts, held in memory only, paged back far enough to
  cover the 8 weeks of weekly Volume and the Weekly Streak's weeks (weeklyStreakSince); Pending Workouts merged in
Weekly Streak (packages/engines/src/weekly-streak.ts): weeklyStreak, in the user's timeZone; Today (beside its date, streakBadge) and the Week
  Summary both call it. partFirstWeek is the one rule for the part first week: skipped by the streak, pro-rated by the
  Week Summary, and none when the user onboarded on a Monday
Week Summary (apps/api/src/week-summaries.ts, routes/week-summaries.ts): GET /week-summaries/:monday (or latest, the
  week just ended: latestWeekSummaryMonday) worked out live; only "seen" is stored (weekSummariesSeen, unique on user
  and week), set by PUT /week-summaries/:monday/seen. The API file only loads the week; the rules are weekSummary in
  packages/engines/src/week-summary.ts, where a new part is worked out from WeekSummaryInput and added to WeekSummary
  (packages/shared/src/week-summaries.ts) as optional. The Coach's sentence: weekVerdict
  (packages/engines/src/week-verdict.ts), ordered templates, the first that matches wins. Working Level moves come from
  each level's last move (movedBy, change), as only that is stored: a level moved again later shows as it is now, and
  one moved in a later week drops out of the earlier week's moves. Today's card: useWeekSummaryCard and week-summary-card.tsx in features/today; the screen (/week-summary?monday=)
  is views/week-summary-view.tsx with its parts in week-summary-screen.ts, opened from the card and from "Last week"
  in This week (lastWeekLink)
  The Goal Check and the offer (spec #226, ADR 0011): weekSummary judges the week with goalCheckAsOf (goal-check.ts)
  and works out the week's offer or offTrackLine (adviceOf: an answered offer as it was, else the Goal Weight reached,
  else offTrackAdvice in off-track-advice.ts over the 3 weeks goalCheckWeeks names). The API loads the Weigh-ins, the
  food of the weeks before, Measured TDEE's starting kcal and the answered offers (apps/api/src/offers.ts, the offers
  collection, unique on user and week, holding only answered offers). POST /week-summaries/:monday/offer with
  { answer } (answerWeekOffer) answers it once: 404 with no offer, 409 when answered; accepting a calorie step sets
  the profile's kcalPercent from tomorrow, accepting switch_to_recomp changes the Goal. A week is judged against the
  Goal it had when due (weekGoal, from the user's goalChanges, which updateUser records), and makes no new offer once
  the Goal has changed since. The off-track advice reads each of its 3 weeks' verdict against that week's own Goal,
  and a change of Goal starts a new count as an answered offer does: no offer or line until 3 weeks due after it
  (weekSummary's adviceOf works out goalFrom for offTrackAdvice)
Training summaries (packages/engines/src/training-summaries.ts): Volume, Sets, weeks, weekly Volume and the Previous
  Sets selection, pure functions
API (apps/api/src/workouts.ts, routes/workouts.ts): idempotent POST, paged GET (before + beforeId), DELETE, and
  GET /workouts/previous-sets (newest Workout with the Exercise, then the shared selection; null when none)
Schemas shared by app and API: packages/shared/src/workouts.ts
Activities (#247, ADR 0012): Activity, ActivityUpload, ActivityChange, ActivitiesQuery in packages/shared/src/activities.ts;
  API apps/api/src/activities.ts (findActivitiesSince for a window, findAllActivities) and routes/activities.ts:
  idempotent POST (loggable days counted from loggedAt, so a Pending one uploads late), PUT, DELETE, paged GET by
  endedAt; POST and PUT refuse an endedAt that isn't on the Activity's date in the user's timezone; each rebuilds the
  Planned Workout (rebuildAfterUpload / rebuildAfterChange). Phone: the Logbook's Pending Activities (logActivity,
  pendingActivities, deletePendingActivity; key logbook:pending-activities) upload in sync() after Pending Workouts and
  make the plan copy stale; History loads GET /activities back as far as its Workouts and merges them with
  historyByWeek(workouts, activities) (entries); the sheet is features/activities/components/activity-modal.tsx over
  activity-form.ts, opened from Today's "Log activity" and an Activity row in History
Conditioning Minutes (#99): conditioningMinutes, weekConditioning and CONDITIONING_BUDGET (150) in
  packages/engines/src/weekly-budget.ts, by each Activity's local date; the Week Summary's optional conditioning part
  (weekSummary, loaded in apps/api/src/week-summaries.ts), and thisWeek(workouts, now, daysPerWeek, activities) for
  Today's week, which passes withPending(pendingActivities, activities); shown with conditioningBar
  (features/today/week-summary-card.ts) and the Week Summary's tile, both toned by conditioningTone
Tell the coach's Activities (#251): POST /tell-the-coach answers CoachProposals { foods, activities
  (ActivityProposal: minutes and Effort with `guessed`, an optional local endTime) } from one Gemini call
  (apps/api/src/food-sources/gemini.ts). The confirm sheet turns each into an ActivityDraft
  (tell-the-coach/activity-proposal.ts), checks it with activityAnswers and logs it with the Logbook's logActivity
Activity kcal (#250, ADR 0012): activityKcal and its Compendium MET table in packages/engines/src/activity-kcal.ts;
  activityKcalLine (activity-form.ts) shows it in History and the sheet from the profile's weight. The day's target adds
  kcalForActivities (half, to 10 kcal) at read time in apps/api/src/daily-targets.ts (dayTargetsOn, over
  findActivitiesOn) while the kept day says onActivityLevel; Day.kcalForActivities lets the Day Summary give tomorrow's
  target without today's Activities
Training Load (#252, ADR 0012, advice only): Workout.howHard (0–10, optional) from Finish's HowHardQuestion through
  the Logbook's finish({ …, howHard }); the rules in packages/engines/src/training-load.ts (workoutLoad: minutes start
  to end × howHard, 5 when absent, 2 for a Recovery Workout; activityLoad by Effort 3/5/7; dailyLoads by local date;
  trainingLoadDays, Fitness 42 and Recent Load 7 days, each day moving 1/N of the way; trainingLoad, waiting until 28
  days after the first load). GET /progress/training-load (apps/api/src/training-load.ts) works it out live from
  findWorkoutLoads and every Activity; Progress's TrainingLoadCard draws it as lineChart series
Training Load jump (#253): loadJump(dailyLoads, monday) in training-load.ts, a week over 130% of the average of the 4
  before (percent null when they had none), null until trainingLoadShowsFrom is on or before the week's Monday; the
  Week Summary's optional trainingLoadJump { percent, line } (loadJumpLine in week-verdict.ts), from every Activity
  and the Workouts since onboarding, shown as a "Training Load" section on the Week Summary screen only
```

## Gotchas

- **Storage goes through `deviceStorage`.** Metro picks `device-storage.web.ts` on web by file extension; `expo-sqlite`'s
  web build fails in Safari and with two tabs open. `pnpm --filter @fit/mobile test:web` checks this in WebKit and
  Chromium.
- **The Logbook serialises its calls** (`serially`) so quick taps can't overwrite each other; `sync()` uploads outside
  that queue so logging a Set never waits on the network.
- **Previous Sets are a snapshot saved on the In-progress Workout's Workout Exercise** when it's added (ADR 0002): the
  server's answer or a Pending Workout's, whichever Workout is newer. A failing source counts as no answer. The finished
  `WorkoutExercise` schema refuses `previousSets` (400), while still dropping other unknown fields.
- **The finished Workout's `id` is generated on the phone**, which is what makes a retried upload idempotent (201 then
  200).
- **Exercises come from the library built into the app** (`EXERCISES` in `@fit/engines`), not `/exercises`, so the picker
  works offline; an unknown slug is shown as-is (`exerciseName`).
- **Loads are stored in kg and shown in the user's unit** (#126). `User.unit` is lb or kg, lb when never chosen
  (`useWeightUnit`, picked on Profile). Every label in `format.ts` takes the unit and names a load with `loadInUnit`
  (`packages/shared/src/units.ts`): one sized in the unit as it is, one sized in the other to the nearest 0.5. A load typed in pounds is stored as its exact kg (`toKg`), never
  rounded, so 25 lb always shows back as 25 lb; `Set.kg` has no step rule. Equipment Profile weights are entered in
  the unit too (`loads.ts`, its own lb and kg size lists).
- **The load stepper steps through real loads** (#58): `createLoadSteps` in `set-entry.ts` steps the primary Equipment
  Profile's loads for the Exercise (`exerciseLoadsByEquipmentKg`, one list per kind of equipment, staying on the kind
  the load is on: see below) by their exact kg, which the draft keeps and logs until the load is typed over, staying put past
  the lightest or heaviest, and by 5 lb or 2 kg when the loads aren't known. `set-entry.ts` also parses the typed text,
  steps reps (1) and seconds (5, at every length, #177), and names the load step for screen readers (`loadStepLabel`: "Next heavier weight", or
  "Plus 5 lb" when the loads aren't known). Timed Sets read and step in seconds; only the one-Set walk (`takesOneSet`)
  uses minutes, through `SetReading.inMinutes`, so pass `setReading(slug)` wherever its Sets or target are shown.
- **One Load Step is the next load the profile has** (#127). `availableLoadsKg` (`packages/engines/src/equipment.ts`)
  lists them: dumbbells, kettlebells, the bar plus plate pairs (summed in the unit the plates are sized in, so pound
  plates make exact pound loads) and a cable stack from `loads.cable_machine.stepKg`; `loadsByEquipmentKg` gives the
  same loads one list per kind of equipment (`LoadsByEquipment`). Every Load Step goes through `stepThroughLoads`, which
  stays on one kind (#149): the Exercise's first kind that has the load, or its first kind when none does, so a lb
  gym's 25 lb dumbbells step to 30 lb, never to a 12 kg (26.5 lb) kettlebell, and a kg gym's 20 kg Kettlebell swing
  steps to 24 kg, not a 22.5 kg dumbbell. The stepper and the Logbook use `stepperLoad` on top of it; progression
  steps with `nextLoadKg(exercise, profile, kg, direction)`, undefined past the heaviest or lightest; `roundToLoadKg`
  and `loadAtOrBelowKg` round to them. The API reads every profile through `withDefaultLoads` (`equipmentProfilesOf`,
  `apps/api/src/users.ts`): a cable machine with no step steps 10 lb or 5 kg by the user's unit, and a profile with all
  of Full gym's equipment and no free weights listed (the onboarding gym) has Full gym's loads. Full gym's loads follow the unit (`builtInEquipment(choice, unit)`), so the unit is part of
  `planInputsKey`. The onboarding gym is asked only for its cable step (`loadTagsAsked`).
- **Bar-and-plates dumbbells** (#181). `dumbbellBuilds` (`packages/engines/src/dumbbells.ts`) gives every load one
  dumbbell makes and its build; `dumbbellBuild` in `equipment.ts` gives the build of one load. `dumbbellEnds` (`@fit/shared`) bounds the work: the profile's schema refuses plates with
  too many end weights to try, and the form says why. A library Exercise's
  `dumbbells` says it takes one or two (the integrity test requires it): two use half of each plate count, and
  `ownedOptions` drops the dumbbell way of doing it when there's one bar, so availability needs a profile's loads as well
  as its tags. The stored collection needs `seed:exercises` for the Exercise library screen to follow it.
  Logging shows how to build the load in the stepper under it (#182, `dumbbell-build.ts`): a load the dumbbells make,
  stepped to or typed exactly, on the kind of equipment the stepper steps it on.
- **A past Workout starts up to 7 days before its last Set** (#129). `WorkoutUpload` (`@fit/shared`) is the rule, and
  both POST /workouts (400) and the Logbook's finish use it, so a Pending Workout always uploads. It counts back from
  the Sets, not the clock, so an upload that comes days late isn't refused; `Workout` itself doesn't have the rule, so
  History never fails on an older one. A Manual Workout logged afterwards ("Log a past workout" on Today,
  `pastWorkoutDays`) keeps `pastStart` on the In-progress Workout, while `startedAt` stays when logging began, so the
  clock and the forgotten check follow the logging. `finishTimes` gives Finish its first times: `pastStart` and an
  hour later, with Edit times open. Its Sets are logged now, so Fatigue counts a Set from its `loggedAt` but never
  after its Workout's `endedAt` (`creditingSets`); the Week Ledger already goes by `startedAt`.
- **A Workout lasts at most 6 hours** (#152). `WorkoutUpload` holds this rule too, next to the 7 days, so POST
  /workouts answers 400 and Edit times shows the error under End; as with the 7 days, `Workout` doesn't have it.
- **The rest timer lives in memory on the LogbookProvider** (#95), not in the Logbook or storage: it belongs to the
  Workout, so it follows the user between Exercises and to Today, and a force-quit loses it. Only Log set starts or
  restarts it; Finish, Discard and sign-out end it. Its length and countdown are pure (`rest-timer.ts` in
  `@fit/engines`): on Auto `max(45, secondsPerSet − 30)`, else the choice, to a fixed end time, so backgrounding doesn't
  skew it. −15 s and +15 s move that end (`adjustRest`), for the current rest only; −15 s with less than that left ends
  it. The provider also keeps the screen on (`expo-keep-awake`) while a Workout is in progress.
- **A rest fills the screen** (#179): `RestScreen`, a React Native modal over the logging screen. The provider's rest
  holds `expanded` and `afterId`, the Workout Exercise whose Set it follows. Logging a Set that starts a rest expands it;
  minimised, it's the `RestTimer` bar over Finish, and a tap on its countdown expands it again. `upNext`
  (`@fit/engines`) is the Set coming next, and `LastSetRpe` rates the logged Set on either screen. The provider looks at
  the rest every 100 ms (`restStep`), as a timeout stops while the phone sleeps: it beeps and vibrates as the countdown
  turns to 3, 2, 1 and 0 (no flash since #213), and a rest that ended in the background
  closes quietly. The web build beeps with an oscillator (`rest-sound.web.ts`, unlocked by the Log set tap); the phone
  apps play the same two tones from `assets/sounds` with expo-audio (`rest-sound.ts`, #242), mixed with other apps'
  music and muted by the silent switch, leaving the vibration. The Sound switch is kept in device storage
  (`stored-rest-sound.ts`).
- **The hold timer** (#196): `hold-timer.ts` (`@fit/engines`) works out a hold's phase, seconds and due cues from its
  description (`Hold`: lead-in, sides, target, and whether it ends on Stop or at the target), its `HoldRun` (start and
  pauses) and now, and counts no ticks. The guided flow (#195) builds on the same module. `strengthHold` gives a Workout
  Exercise's hold (a carry's too, #236), or null for one that isn't timed or is a Recovery Exercise, the walk included; an Assessment's has no
  target and is one hold per test. A one-sided Exercise's hold has 2 sides (#237, replacing spec #195 story 10's one
  hold), as its Set covers both: `stoppedHold` says what Stop does, Next side on side 1, which becomes a hold of its own
  (`firstSideSeconds`) with a new lead-in, counting down from side 1's seconds and on up until Stop, which fills in the
  lower of the two. Running, it's `hold` on the LogbookProvider, in memory beside the rest, which starting it clears. The provider
  looks at it every 100 ms and beeps, vibrates and flashes at the bottom and top of the range (once for one number),
  with the rest's sound and switch, and flashes (`RestFlash`, none with reduced motion); a cue long past on return from the background isn't given.
  `HoldScreen` is a modal like the rest screen and shares its `BigClock` and `SoundSwitch`. The last Stop leaves whole seconds in
  `heldSeconds`, which that Exercise's new Set's stepper takes until the Set is logged; Cancel leaves them as they were.
- **The guided flow** (#200): `guided-flow.ts` (`@fit/engines`) says whether a Workout is guided (every Exercise a Recovery
  Exercise, some planned holds), where it is from the logged Sets and this run's `GuidedCourse` (`guidedPlace`), and what happens
  between looks (`guidedStep`). `guide` on the LogbookProvider, in memory like the hold, logs each hold's Set through the
  Logbook as its last side ends, with no RPE, then starts the next with a 10 s change. Going to the background pauses it,
  as does a gap of over 2 s between looks, for a phone that froze without saying. Logging the walk or starting a Mobility
  Workout starts it; "Start holds" / "Continue holds" on the logging screen does otherwise. A Set that can't be stored
  pauses it with Try again. `GuidedScreen` is the modal; after the last hold it offers Back and Finish, and Finish or
  Finish early leads to Finish, which shows Holds (`holdsDone`, each hold once) in place of Volume and Sets. No Recovery
  Exercise starts a rest (`restAfterSet`). The provider's rules are engine functions: where it starts (`guidedStart`),
  reopens (`reopenedCourse`), whether Back or Skip may move (`canMoveGuide`) and where a logged hold leads
  (`afterHoldLogged`).
  Back (#201, `backHold`) goes to the hold before; completing it replaces its Set (`editSet`), or logs it if it was
  skipped, then returns to the first hold left. Leave timer keeps the skips in memory, so Continue holds keeps its
  place. `stored-guide.ts` holds the Workout whose flow is open, and on load it reopens paused, its skips lost, unless
  the Workout is forgotten. A Recovery Exercise the flow doesn't run, as in a Manual Workout, has Start timer
  (`holdAlone`): the same screen for its next Set only, at the planned or library seconds, then back to logging.
- **Next exercise, Log extra set and Finish workout** (#180): `nextStep` (`@fit/engines`) says what moves on from an
  Exercise and whether it's the main button. `nextPlannedExercise` finds the next one, in order after the current and
  wrapping round, with a superset as one step; the rest screen's "Next" goes by it too. `WorkoutView` gives the same
  action to the Exercise's box and the rest screen, and holds which Exercise Log extra set opened. A Workout's last
  planned Set has no rest (`restAfterSet`), nor does the Set that finishes an Assessment's last test; a Set past the plan rests as usual.
- **The Workout screen is a card per Exercise** (#239): `workoutPages` (`@fit/engines`, `workout-cards.ts`) gives the
  cards in the Workout's order, the warm-up's first while it's offered, a superset pair on one, an added Exercise
  after the last, each with its screen-reader label; `pageShown` finds the card to show from the current Workout
  Exercise, so whatever chooses one (Next exercise, Next test, the rest screen's Next, adding) slides the pager there,
  and `chosenOn` is the Exercise a swipe or a dot makes current (a pair's whose turn it is). The screen only renders. `CardPager` (`components/card-pager.tsx`) swipes with a PanResponder that takes a sideways drag
  starting more than `CARD_EDGE` from either screen edge (`card-swipe.ts`; on the web `x0` is 0 until a responder has
  the gesture, so it starts from `moveX − dx`, and `userSelect: none` stops a mouse drag's text selection ending it),
  renders only the cards beside the one shown, and gives screen readers one page-dot element ("Exercise 2 of 6") with
  Previous and Next. The header is the fixed top bar: the time (or a past Workout's day) over `setsDoneOfPlanned`
  ("Sets 7 of 18"), a minimised rest under it, and a ⋯ with Add exercise and Discard workout. End workout is in the
  footer, enabled only on the last card (`canEndWorkout`). A guided Recovery Workout (`isGuidedWorkout`) keeps the
  list, as its flow runs over it (#200).
- **The warm-up** (#240): `warmUpMoves` (`@fit/engines`, `warm-up.ts`) picks about 5 minutes of moves for the
  Workout's Exercises' Patterns: a full-body move first, then hips and ankles for squat and hinge and shoulders and
  upper back for push and pull, shared out by how many of each, from its own table of the dynamic Recovery Exercises
  and the Warm-up Exercises (`data/warm-up.ts`, `Exercise.warmUp`), within the Equipment and injuries. `warmUpHold`
  times a move with `guidedStep` like the guided flow, with 5 s between. `WarmUpProvider` (`warm-up-provider.tsx`,
  inside the LogbookProvider) runs it in memory and logs nothing; `offersWarmUp` (`@fit/engines`, `warm-up-offer.ts`) puts its card
  first in the pager for a planned, Manual or Assessment Workout started since the app opened, until it's done,
  skipped or ended, so a Workout reopened after a cold start opens on its first Exercise card. `WarmUpScreen` is the
  modal. A Warm-up Exercise, like a Recovery Exercise, fails `isTrainingExercise` (`@fit/shared`), the one check
  for it: never planned (`plan-workout.ts`), credits nothing (`creditsPerSet`, `fatigue.ts`), has no PR, and isn't in the Add exercise picker (`pickerRows`); the library lists it under "Warm-up", which needs
  `seed:exercises` re-run for the stored collection.
- **The rest choice is a phone-only preference** (#178): Auto or 30 s to 3 min in 15 s steps, picked in the Next Workout sheet (`rest-choice-row.tsx`: Auto and a slider, under the Workout Length; #206 moved it
  there from Today), stored in device storage (`stored-rest-choice.ts`) and held as `restChoice` on the LogbookProvider. Never on the server, in the
  Logbook or on the Planned Workout (ADR 0003), which is still built at Long on Auto. `restAfterSet`, `pairRestPlan`
  and `daysWorkout` (`DayChoices.rest`) take it as an input: a Set is timed as its `secondsPerSet` less its Auto rest
  plus the choice (`secondsWithRest`, `rest-choice.ts`), so a shorter rest fits more of the plan's Sets in the Length.
  An Assessment always rests as on Auto, whatever the choice (`restAfterSet` ignores it), and the walk keeps its time and has no rest. A Manual Workout (no Assessment and
  no Workout Exercise with `planned`) never rests (#206): `restAfterSet` gives null, so there's no rest screen or bar.
- **Times follow the phone's 12- or 24-hour setting, not its locale** (#69): `timeLabel` and Android's time dialog both
  read `uses24HourClock` (`format.ts`, from `expo-localization`), and the dialog is 24-hour whatever the phone says
  without it. The iOS pickers follow the setting by themselves. Hermes alone goes by the language: en-GB with a Canadian
  region is 24-hour there and 12-hour in the pickers.
- **On iOS a presented screen needs a `SafeAreaProvider` inside it** (#68). A `SafeAreaView` looks for its provider up
  its superviews, and iOS hosts a presented modal outside the root provider's views. With none found, the view falls
  back on its own insets and gets no change notifications, so it can keep a zero bottom inset. `workout/_layout.tsx` has
  the provider, on iOS only; web's static build keeps Expo Router's non-measuring provider. The Add exercise sheet is
  presented on top, outside it, and has no inset, which its list doesn't need to clear the home indicator.
- **New native modules need a new development build** (`expo-sqlite`, `expo-network`, `expo-localization`, `expo-keep-awake`, `expo-camera` so far). Add dependencies with
  `npx expo install` and check the SDK 58 docs first (`apps/mobile/AGENTS.md`).

## Assessment (spec #29)

One Assessment Workout (squat, push, hinge, pull, core; `assessment: "single"`) gives the Assessment and the first
Working Levels. Before #186 there were two, A (squat, hinge, core) and B (push, pull): stored, pending and in-progress
ones still parse, sync and pair, but none is started any more.

```text
Today offer (packages/engines/src/assessment-offer.ts assessmentOffer, rendered by
  apps/mobile/src/features/today/components/assessment-section.tsx): start, naming the untested
  Patterns / unavailable (canAssess: no Pattern has a test) / "Results once synced" (pendingAssessment) / Results link
  while no other Workout was logged (latest Set's loggedAt) after the Assessment's lastStartedAt (#218), each
  dismissable (hooks/use-dismissed-offer.ts, keyed by offerKey). Tests from hooks/use-chosen-tests.ts
Retake: Profile (features/user/views/profile-view.tsx) starts it, unless canAssess is false
Starting (features/assessment/hooks/use-start-assessment.ts → Logbook.startAssessment in packages/engines/src/logbook.ts)
  └─ chooseTests (packages/engines/src/assessment-tests.ts): ranked list per Pattern, first available and safe;
     assessmentTests (the tests in order, and the untested Patterns), canAssess, ASSESSMENT_PATTERNS, testedPatternOf,
     referencePatternOf (carry follows hinge)
Logging (features/workouts/components/current-exercise-box.tsx renders Logbook.protocolState as a banner, worded by
  protocol-note.ts, and Logbook.nextSetDraft)
  └─ protocolState (packages/engines/src/assessment-protocol.ts): first load, next load, at-heaviest, one-set, done,
     load-limited; isRatedTest says which test Sets take an RPE (weighted only); testProgress (the next test, all done)
     for views/workout-view.tsx
Server (apps/api/src/assessments.ts assessIfComplete, called by POST /workouts in routes/workouts.ts)
  ├─ workoutsToAssess (packages/engines/src/assessment-pairing.ts): the single Workout, or which A and B, make the
  │  Assessment; Today's offer shares its latestAssessmentWorkout
  └─ assess (packages/engines/src/assess.ts): top Sets, maximums, Reference Strengths, estimates
       ├─ ratio table: packages/engines/src/strength-ratios.ts (one entry per library Exercise)
       ├─ Working Levels: packages/engines/src/working-levels.ts seedWorkingLevels; the shape is WorkingLevel in
       │  packages/shared/src/assessments.ts, the rep ranges repRange beside the seeding
       └─ Epley both ways: packages/engines/src/e1rm.ts
GET /assessments/latest, /assessments/:id, /assessments/by-workout/:workoutId (routes/assessments.ts; an older
  Assessment's workingLevels are [], a newer one replaced them) → features/assessment/hooks/use-assessment-results.ts
Results: features/assessment/views/assessment-results-view.tsx (route assessment-results; `?id=` an Assessment's id or
  `?workoutId=` one of its Workouts, the newest without; a Workout's detail in History links with workoutId), grouped by
  packages/engines/src/working-level-sections.ts
Schemas: packages/shared/src/assessments.ts; Set.rpe and Workout.assessment in workouts.ts
```

### Gotchas

- **The In-progress Workout keeps the `bodyProfile` (weight, gender) it started with**, and `protocolState`'s first
  load reads it from there, not from the current profile.
- **`profile.weightKg` is the latest Weigh-in's** (#161, `apps/api/src/weigh-ins.ts`): `PUT /weigh-ins/:date` keeps it
  in step, so `BodyProfile` readers (the Assessment, the Daily Targets) never read Weigh-ins themselves. PATCH /user
  takes a weight only before onboarding, where it becomes the first Weigh-in; after that a different weight is a 400
  (the stored one, as a retried onboarding save sends, is taken). A Weigh-in never touches Working Levels. The date
  window (today and the 6 days before, in the user's timezone) is `loggableDates` / `isLoggableDate` in `@fit/engines`,
  for Food Entries and water too; routes check it with `requireLoggableDate` (`apps/api/src/loggable-date.ts`).
- **A Weigh-in's Waist and Body Fat are optional and replaced with it** (#227): `PUT /weigh-ins/:date` takes `waist` in
  the unit that goes with `unit` (in with lb, cm with kg; `waistCmOf` / `waistInUnit` in `@fit/shared`), stored as
  `waistCm`, and `bodyFatPercent`. A second Weigh-in that day without one `$unset`s it. `findWeighIns` and
  `GET /progress/weight`'s `weighIns` carry both where entered; the user's `latestWeighIn` doesn't.
- **The Daily Targets' kcal start from Measured TDEE once it's in use** (#217, ADR 0010, `apps/api/src/measured-tdee.ts`):
  `PUT /weigh-ins/:date` runs `recalculateMeasuredTdee` for the latest Weigh-in's week before `keepTodaysTargets`, which
  passes the latest week's `startingKcal` to `dailyTargets` (none while `onEstimate`). Food logging never recalculates
  it. `GET /user`'s `targetsStart` says where they start from. Route tests walk a fake clock a day at a time
  (`routes/measured-tdee.test.ts` `live`), since Weigh-ins and food are only loggable for 7 days.
- **Only weighted tests are rated.** A bodyweight or timed test is one unrated Set to the most reps or seconds the user
  can do, and that Set is its maximum; the Logbook refuses an unrated weighted test Set.
- **A done test takes no more Sets** (#52): the Logbook refuses one once `hasTestResult` (a bodyweight or timed test's
  one Set, or a top Set); load-limited needs the loads, so only the screen enforces it (`takesNoMoreSets`). Correcting
  or deleting the Set reopens the test. `Logbook.testProgress` gives the next test (the first that still takes Sets)
  and whether all are done. The Workout opens on the next test (#49), but never moves by itself: a test that becomes
  done stays open with its Done banner and "Next test" in place of Log set (#52, #53). Finish turns primary once every
  test is done.
- **Load-limited means different things in the two places.** The Logbook ends a test only when a Set past 12 reps
  short of RPE 9 was at the heaviest load the Equipment Profile has (or the loads aren't known); `assess` has no loads,
  so any last Set past 12 reps without a top Set is load-limited.
- **Finishing early** (#187): `hasAssessmentResult` and `unmeasuredTests` (`assess.ts`) say what counts as measured, by
  `assess`'s own top Set rule, for everyone: the server makes no Assessment when nothing was, Today offers it again
  (`assessmentOffer`, `pendingAssessment`), the toast says only "Workout saved", and Finish warns
  (`features/workouts/unfinished-tests.ts`). An old A or B finishes with no warning.
- **A pull-up test with no Set** can be swapped for the inverted row (`testSwap`, `Logbook.swapTest`), keeping its place
  and id. Any test with no Set can be skipped (`Logbook.skipTest`): `skipped` on the In-progress Workout Exercise, which
  `testProgress` passes over and logging a Set takes off.
- **An old A with no B** stays in History and counts for nothing: Today offers the single Assessment to a user without
  an Assessment, whatever As they have.
- **Pairing** (old A and B only): a B pairs with the latest A that started before it, unless that A is already in an
  Assessment; an A that arrives late pairs with the first B it's the latest A for. A pair is assessed once, so a retried
  upload recomputes nothing. A single one is assessed by itself, once.
- **Working out an Assessment runs in one transaction** (so MongoDB must be a replica set, as Atlas is and `dev:local`
  makes it): the Assessment and its Working Levels are stored together or not at all. A unique index on `workoutIds`,
  with an entry for each Workout, makes an upload racing another retry the transaction and find its Workouts taken.
- **POST /workouts assesses on the 200 retry too, and a failure there fails the upload (500)** though the Workout is
  stored: the phone keeps it Pending, and the retry works the Assessment out.
- **POST /workouts is refused (403) before onboarding**, so `assess` always has the weight and gender it needs.
  The app never offers logging before then: `(app)/_layout.tsx` sends a user who isn't onboarded to onboarding.
- **"Newest" is by the last Workout's `startedAt` (`Assessment.lastStartedAt`), not server time.** Every Assessment is stored, but
  only the newest sets the Working Levels (a retake keeps the last Block's progress, #137); `GET /assessments/latest`
  and Today's retake check use the same order.
- **The Assessment is a snapshot**: deleting its Workouts from History leaves it and the Results link.
- **Bodyweight maximums use Epley uncapped** (`epley`), because the Working Level inverts it (`epleyReps`) and the
  round trip must give the tested Exercise back its reps; `e1rm` refuses more than 12 reps.
- **Results round a Working Level to what the user can lift** (`roundToLoadKg`): the nearest load the profile offers,
  or the nearest 0.5 kg when the loads aren't known. An Exercise that needs a barbell is left out when its Working Level
  is under the empty bar, the profile's own or an assumed 20 kg (#70). The stored Working Level isn't changed.
- **A weighted Working Level is a load and a target reps** (#131), seeded at the heaviest load the user's Equipment
  Profiles have at or below what Epley gives for the bottom of the range with 2 in reserve, or left unrounded when none
  is that light, so a barbell lift under the bar stays out (#70). Each level also has `movedBy` (the Assessment's last
  Workout, or null when the planner works one out), `misses`, and `outgrown`: a bodyweight seed above 15 reps is stored at 15 and
  outgrown, as is a timed seed above 60 seconds at 60 (`TIMED_TOP_SECONDS`), and the planner gives an outgrown Exercise's place to its `progression` when it can (`withoutOutgrown`).
- **Levels stored before #131 are converted at startup** (`migrateWorkingLevels` in `apps/api/src/assessments.ts`,
  rule in `migrateWorkingLevel`): any level without `misses`. It's idempotent, and makes the user's current plan due.
- **Assessments stored before #185** (`aWorkoutId`, `bWorkoutId`, `bStartedAt`) are converted at startup too
  (`migrateAssessments`), which drops their old indexes and so runs before `ensureAssessmentIndexes`.
- **Stored Assessments without a field the schema later required** (`referenceStrength`, `maximum`, `lastStartedAt`)
  fail to parse in `findLatestAssessment`: dev data only, so drop the collection.

## Planned Workouts (spec #77)

The Coach's next Workout on Today, built by the server from the Weekly Budget, and kept on the phone so it works with no
signal. Simulation of the real planner: `docs/research/planner-simulation.md` (`pnpm --filter @fit/engines simulate`).

```text
planWorkout (packages/engines/src/plan-workout.ts): pure, only the server calls it. Gives weekStart, plannedExercises
  in priority order, and cue
  ├─ possibleExercises: primary Equipment Profile, injuries, a target it can be prescribed at. Then pickableExercises:
  │  the rep cap and variety cap guards. Their order settles a tie: last week's first, then longest Sets, then slug
  ├─ Week Ledger (week-ledger.ts): weekLedger, recalculated from logged Sets; mondayOf is the server's week
  ├─ Weekly Budget (weekly-budget.ts): DOSES, DAYS_SCALE and the limits, weeklyBudget, fillOrder
  ├─ Recovery filter: muscleFatigue (fatigue.ts) from each logged Set's loggedAt and each Activity's endedAt (#248:
  │  PER_HALF_HOUR, the ADR 0012 table as tuned by the behaviour targets in routes/activities.test.ts; never pin
  │  its values). FATIGUE_HOURS and FATIGUE_LIMIT sit with the budget's tables. A tired primary Muscle leaves its
  │  Exercises out until nothing else helps the budget, and planWorkout returns the Muscles it held back (heldBack,
  │  not stored). Activities never reach weekLedger. The Mobility Workout reads the same muscleFatigue
  ├─ scoreExercise (plan-score.ts): every tilt, in one place
  └─ withAlternatives (alternative-exercises.ts): each Exercise's options for Full gym and Bodyweight only, saved in
     the plan. What's possible stays; only what's pickable stands in. Both built-ins are builtInEquipment in
     equipment.ts
API (apps/api/src/planned-workouts.ts, routes/planned-workouts.ts): the current plan, built if planIsDue
  (plan-rebuild.ts), and rebuilt after every upload (routes/workouts.ts) and Profile change (routes/users.ts)
Phone
  ├─ Logbook: plannedWorkout, refreshPlannedWorkout, startPlannedWorkout; key logbook:planned-workout
  ├─ usePlannedWorkout (features/today/hooks): the copy, asking the server on every Today visit
  ├─ useDaysWorkout: the user's choices over daysWorkout (days-workout.ts), held in memory until Start
  ├─ useCheckIn: today's check-in (stored-check-in.ts, key today.checkIn, by local date), passed to daysWorkout with
  │  the usual choices. Each check-in is also queued on the Logbook (queueCheckIn, key logbook:pending-check-ins, one
  │  per date) and uploaded by sync() after the Pending Workouts, retried the same way, to PUT /check-ins/:date
  │  (apps/api/src/check-ins.ts, routes/check-ins.ts; GET /check-ins/:date reads one back). Readiness never waits on it. readinessShare (check-in.ts) trims the lowest-priority Sets after the Length cut, unless the
  │  user picks Full workout. Card: check-in-card.tsx, shown by showsCheckIn (today-status.ts)
  ├─ Today (features/today/views/today-view.tsx): one card for the day (`todayCard` in today-status.ts, drawn by today-card.tsx), and planned-workout-sheet.tsx with the Exercises, targets, Length and equipment
  │  (rest-day.ts). todayPlan (today-status.ts) gates both: a plan, stale or not, and no In-progress Workout
  ├─ CurrentUserProvider: starts from stored-user.ts, so Goal and usual Length survive a cold start offline
  └─ useSendTimeZone: keeps User.timeZone in step, for the server's weeks
Schemas: packages/shared/src/planned-workouts.ts
```

### Gotchas

- **The stored plan is always the Long version.** `daysWorkout` applies equipment first, so the cut times what's really
  done, then cuts, then orders. The cut follows the order the planner added Sets: a 4th Set carries `fourthSetAfter`,
  its place among the picks, and goes last on a plan stored without it. A lone Set can remain.
- **The phone asks, the server decides.** POST `/planned-workouts/current` runs on every Today visit and after every
  sync. It's idempotent, as `planIsDue` compares `builtFrom` (`planInputsKey`) and `weekStart`, so a failed rebuild is
  just still due and logs rather than fails the request. A new plan input goes in `PlanInputs`.
- **A plan is also due on a new day in the user's timezone** (#93), so fatigue is judged when the user looks, not at
  the upload. `builtAt` is when it was last built: a rebuild that gives the same plan (`isSamePlan`) keeps it and its
  id, and only moves `builtAt` on. A plan stored without `builtAt` is due once.
- **A stale plan is never shown** (`PlannedWorkoutCopy.stale`). It goes stale while a Pending Workout exists and from an
  upload until the next answer (`awaitingNextPlan`). Today then says "Connect to plan your next Workout", but only once nothing is on its way (`syncing` on the Logbook provider), so an online finish never shows it. An answer that an upload overtakes is asked for again, not kept.
- **Starting takes a snapshot.** Exercises are copied in with `planned: {sets, target}`, dropped at Finish, so a rebuild
  can't touch a Workout under way. Discarding it shows the copy again. No Sets are logged at Start. `nextSetDraft` goes
  test load, then last Set, then target.
- **Targets read as a range and an aim** (#183): `setTargetLabel` with `targetReading(slug, deloadWeek)`, whose range is
  `targetRange` (target-range.ts), worked out on the phone and not stored. `deloadWeek` is on the Planned Workout, set
  by the server, and copied to the In-progress Workout at Start; with it, targets are one number.
- **A Workout started from a plan opens on its first Exercise short of its target** (`nextPlannedExercise`), not the
  last one as a Manual Workout does.
- **`plannedWorkoutId` survives any edit**, and a finished Workout marks its plan finished only if it's still current.
  A plan replaced meanwhile stays replaced, and the link still points at a kept plan.
- **A stored Working Level wins unless it's for a way of doing the Exercise this profile doesn't have.** Otherwise the
  planner seeds one from the Assessment's Reference Strengths, which covers Full gym, Bodyweight only and profiles added
  since. A target is rounded to the profile's loads, and an Exercise under the empty bar isn't prescribed.
- **`target.kg` is a profile load, kept as it is** in the draft; the phone shows it in the user's unit.
- **A Full gym choice changes little for most users.** An Exercise still possible stays, so a user with no equipment
  gets the same bodyweight Workout, and a Full home gym only sees loads rounded to the built-in table.
- **`ballistic` needs `pnpm --filter @fit/api seed:exercises`** on the real database (needs `.env`, so it's a human
  step). `findExercises` parses stored docs, so an older collection reads as not Ballistic rather than failing.
- **Supersets are the phone's, and only to fit the Length** (#96, `supersets.ts`). `daysWorkout` pairs only when the
  Length would cut a Set: one pair at a time in priority order (`canPair`: main Pattern, never one-sided or
  Ballistic) until the Workout fits, then cuts what still doesn't. A pair is timed by `pairSeconds`, Sets ×
  (the longer `secondsPerSet` + 30) for the rounds they share, at the rest choice (#178). "No supersets" (`DayChoices.noSupersets`) goes back to
  cutting. At Start the partner's slug becomes `planned.supersetWith`, the partner's Workout Exercise id both ways,
  dropped at Finish with `planned`, so sync and History are unchanged. Removing one of the pair unpairs the other.
  `restAfterSet` (`rest-timer.ts`) gives no rest while the other is behind, and `pairRestSeconds` after the round.
  Once the one with fewer Sets is done and its last round is over, the other rests its own time (#111), and the box's
  note (`supersetNote`, `format.ts`) says so. The logging screen draws a pair with `SupersetBox` (layout A, Stacked),
  from `supersetGroups` and `supersetTurn`. Partner names are the library's as they are, never lower-cased.
  An Assessment or Recovery Workout never goes through `daysWorkout`, so is never paired.
- **A Recovery Workout isn't training** (#97, `recovery-workout.ts`). It's known by its Exercises: every one with Sets
  is a Recovery Exercise (`Exercise.recovery`), so a Workout needs no flag and sync and History are unchanged.
  `trainingWorkouts` leaves it out of This Week, the Rest Day, `finishedToday` and `planWorkout`; `creditsPerSet` gives
  a Recovery Exercise nothing, and the planner never picks one. It links to no plan, POST /workouts doesn't rebuild
  after one, and on the phone it neither makes the plan stale nor sets `awaitingNextPlan`, so the same plan stays on
  offer. The walk is one Set (#109, `takesOneSet`): `restAfterSet` gives no rest after it, and the logging screen
  offers "Next exercise" rather than a Set 2 (`takesAnotherSet`). Recovery Exercises have no Pattern and no strength ratio, so no Working Level. Every one
  but the walk has an `area` and `holdSeconds` (per side, #197). `recoveryWorkoutFor` replaces a hold ruled out by
  injuries or equipment, keeping its 2 × 45 s, for the phone's start and the planner's fallback alike. A Mobility Workout (#198) has no walk:
  `mobilityWorkout` (`mobility-workout.ts`) picks its holds (Full body covers every area first; a focus goes most tired
  first; only 30 minutes repeats a hold, once the rest run out), `alternativeHolds`, `swapHold` and
  `removeHold` change them before it starts (#199), `startMobilityWorkout` starts them with targets, and
  `recoveryWorkoutKind` tells it from Walk and mobility by every Exercise in it, a skipped walk too, for History. Its length, focus and last
  Exercises are on the phone only (`stored-mobility.ts`). `recovery`, `area` and the rest need
  `seed:exercises` re-run, as `ballistic` did.
- **Jumps come only from the jump rule** (#105, `jumps.ts`): athletic, `UserProfile.includeJumps` on, the squat tested
  rather than estimated, and no knee or ankle injury (`avoidWith`). `possibleExercises` leaves them out, so the score
  never picks one; `jumpsForWorkout` puts 2 of them, 3 Sets each, first in the first 2 Workouts of the week, one that
  goes up and one forward or sideways, as far as the 130% cap allows. A jump has no Working Level: its target is `{ unit: "reps" }` holding its
  contacts (`STRENGTH_RATIOS` kind `contacts`), halved when `PlanWorkoutInput.deloadWeek`, which the API sets from
  `weekOfBlock`. It's logged as a bodyweight Set whose reps are contacts, which the phone labels so (`setReading`). On a
  built-in choice a jump only stands in for a jump (`alternativeOptions`). The six jumps also need `seed:exercises`.
- **A Check-in is stored once per user per local date** (#125), the phone's date, sent in the URL. The server keeps the
  one with the latest `checkedInAt`, so a retry or a late upload of an earlier one changes nothing, and the PUT answers
  with the Check-in the date now has. The phone's queue keeps only the newest per date, and one replaced mid-upload
  still goes up next. Sign-out clears the queue; a failed Check-in never holds up a Pending Workout.
- **The 130% cap never gives way** (#128, `WEEKLY_CAP` in `weekly-budget.ts`). A pick, jumps and the required picks
  included, is left out when a primary Muscle with a budget would go over 1.3 × its budget, counting the Week Ledger
  (secondary credit included) and the Sets already planned. So the plan can end well short of Long, and the Day's
  Workout's `estimatedSeconds` is the honest time. When the cap leaves nothing at all, the plan is the Recovery Workout
  (`recoveryWorkoutFor`), which credits nothing and always has its walk. A stored plan needs an Exercise. `pnpm --filter @fit/engines simulate` prints each Muscle's share of its
  budget from primary credit and in total; `plan-outcomes.test.ts` pins the primary side.
- **A heavy two-legged squat once a week for athletic and build_muscle** (`requiredSquat`, #100 and spec #119's
  review): back squat, else goblet squat, first in the Workout until the week has had 3 Sets of it, as both Goals score
  one-sided leg work above it (athletic's own one-sided pick, `requiredPick`, comes first).
- **Build and tune with the simulation.** Scores tie often, as many Exercises share budgeted credits. The planner is
  deterministic, so ties fall to last week's Exercises, then the longest Sets, then the slug, never library order.
  `plan-outcomes.test.ts` pins what a user should see, with the library in either order: run it after any tuning.

## Progression (#132, ADR 0007)

```text
progressWorkingLevel (packages/engines/src/progression.ts): pure. ProgressionInput (the Working Level, the Workout,
  its Workout Exercise, the library Exercise, the primary Equipment Profile, deloadWeek, plannedSets) → Progression
  ({ level, change }) or null when it doesn't move the level. judge() picks the Sets (the lowest load used), then RULES
  run in order and the first to decide wins: return a Progression, UNMOVED, or undefined to pass on
API: progressWorkingLevels (apps/api/src/progression.ts), called by POST /workouts after assessIfComplete and before
  the rebuild, on retries too. Writes each moved level to workingLevels, guarded on the movedBy it read
Planner: the level's change goes on its Planned Exercise (withChanges in plan-workout.ts), an outgrown one worded as
  harder-variant (on the variant given instead) or held-at-top; daysWorkout keeps it only on the Exercise itself
Phone: progressionChangeLine (features/today/plan-reasons.ts) under each Exercise in planned-workout-sheet.tsx
Schema: ProgressionChange (packages/shared/src/progression.ts), on WorkingLevel.change and PlannedExercise.change
```

- **Adding a rule** (#133–#137): write a `ProgressionRule` and put it in its place in `RULES`; the comment above
  `RULES` says where each ticket's goes. `moved()` records the Workout and the reason, and drops an earlier reason.
- **Only a later Workout moves a level**: `laterWorkoutsOnly` compares `startedAt` with `movedBy`, so a retry, a late
  Pending Workout or a past Workout never moves it twice or backwards. A judged Workout records itself even when
  nothing changed; an unjudged one (UNMOVED) records nothing.
- **Ballistic Exercises and carries** (#136: `jumpsNeverMove`, `ballisticByLoad`, `carriesMoveByLoad`, after
  `missesBringItDown`, before `rpeTenHolds`): a jump never moves. A weighted Ballistic Exercise stays at 8 reps and
  takes a Load Step (`load-up`) when every Set reaches 8 and the last Set's RPE is 7 or lower, or with no RPE on the
  3rd Workout since its load last went up. That count is `workoutsSinceLoadUp` on the kg Working Level (optional,
  absent = 0; every judged Workout adds 1, a step up or new base resets it); it handles RPE 10 itself so the Workout
  still counts. It still Misses. A carry (kg level with no `repRange`) moves only to a different logged load
  (`new-base`, reps kept), whatever the RPE, and never Misses.
- **Carries are timed** (#236): Load Type `carried`, whose Sets are `{ kind: "carried", kg, seconds }`. The Working
  Level stays kg with `CARRY_REPS` (stored levels keep their shape, and those reps mean nothing); the planner
  prescribes it as `{ unit: "carry", kg, seconds: CARRY_SECONDS }` (40 s, no range), the deload week lightens only the
  load, and the Working Level log keeps it in level terms (`asLevelTarget`). Workouts logged before keep their `external`
  snapshot and kg × reps Sets, which still load, sync and move the level by load, and so does a Workout in progress at
  the update (reps, no timer). A phone's plan from before starts its carry at the load for 40 s (`timedCarryTarget`).
  An older app can't read a `carried` Set or a `carry` target, so the API and the app ship together. Progression reads a load from either kind of Set. `strengthHold` times a carry; `setReading`'s
  `eachHand` labels the load of a carry with two weights "each hand". The library change needs `seed:exercises` re-run
  for the stored collection.
- **Beating the target** (#184, ADR 0007): a target inside the range is an aim, so when every judged Set reaches it the
  next is the lowest judged Set + 1 rep (+ 5 seconds), capped at the top of the range or ladder. A weighted or band
  target already at the top or past it is capped at 20 instead (`beatenTarget`).
- **Ladders** (#135: `bodyweightLadder`, `timedLadder`, `bandLadder`, last in `RULES`): the lowest Set + 1 rep to 15,
  or plus 5 seconds to 60, then `outgrown` (the planner gives the `progression` variant, whose level is seeded like any
  other). A band level climbs 10–15 reps, then steps to the next band the primary profile lists (`ownedBandLevels`) at
  10, and at the heaviest climbs to 20 then is outgrown. A band Set's logged kg is ignored: the level's band is assumed.
- **Misses** (#134, `missesBringItDown`, before the #136 rules): judged Sets averaging more than 2 reps (10
  seconds) short of target, and under the bottom of the range for a weighted or band level, add to the level's
  `misses` and hold it; the second in a row drops a weighted level one
  Load Step to the bottom of the range (`load-down`), or the target 2 reps when that step is over 12% lighter or there
  isn't one (`target-down`), and a bodyweight or band target 2 reps or a timed one 10 seconds, never to an easier
  variant. `moved()` sets `misses` to 0 unless the rule passes it, so any other move ends the run; UNMOVED keeps it
  (one Set, an Assessment, and the deload week). A new base at another load is never a Miss. Jumps and carries have none.
- **RPE 10** (#133, `rpeTenHolds`, after `missesBringItDown` and before `newBase`): `rpe` on the Exercise's last
  Set logged (`workoutExercise.sets.at(-1)`, not the judged Sets) at 10 holds the load and target (`rpe-10`), ending a
  run of Misses; a Miss at RPE 10 is still a Miss. The phone offers it in `ExerciseLogging`
  (`features/workouts/last-set-rpe.ts`: once a planned Exercise has its Sets, after every Set without a plan; never in
  an Assessment or on a Recovery Exercise), rating the logged Set in place through `editSet`, so skipping costs no tap.
- **A load other than the prescribed one** (the level rounded to the primary profile's loads) becomes the new base at
  the fewest reps lifted there.

## The deload week and the retest (#137, ADR 0007)

- **Which week**: `weekOfBlock` (packages/engines/src/block.ts), from the latest Assessment, in the user's timezone.
  The API passes `deloadWeek` to `planWorkout` (planned-workouts.ts) and to progression (progression.ts, by the
  Workout's `startedAt`).
- **The plan** (`deloaded` in plan-workout.ts): the same Sets; weighted targets 10% lighter, rounded down to a load
  the profile has (its lightest when none is that light, 0.5 kg when its loads aren't known); reps and band targets
  at 70%, rounded down, at least 5; timed at 70%, rounded down to 5 seconds, at least 15; never above the usual
  target. Alternative Exercises too. Jumps halve their contacts instead (jumps.ts).
- **Progression**: `notInTheDeloadWeek` returns UNMOVED, so nothing moves and the run of Misses stays.
- **Today**: `assessmentOffer` gives `{ kind: "retake", deloadWeek }` in the deload week (keyed by the week's Monday, so
  a dismissal lasts the week); `AssessmentSection` shows "Retake the Assessment" with Start assessment.
- **The retake** (`assessIfComplete`): when the user had an Assessment before, `keptByRetake` (block.ts) names the
  Exercises it didn't test that have Sets logged in non-Assessment Workouts in the `BLOCK_WEEKS` weeks up to its first Workout.
  Their stored levels stay; every other level is replaced by the new Assessment's, or goes.

## The Working Level log (#215, spec #214)

- **What**: collection `workingLevelLog` (apps/api/src/working-level-log.ts), append-only, one document per move
  `{ clerkUserId, slug, date, from, to, cause }` (`WorkingLevelLogEntry` in packages/shared/src/working-level-log.ts),
  beside `workingLevels`, which it never changes. `from`/`to` are `levelTarget(level)` (working-levels.ts): the level
  as stored, without its progress, so a load can be unrounded. No back-fill: it starts when M12 ships.
- **Read**: `findWorkingLevelMoves(clerkUserId, slug)`, oldest first, for `GET /progress/strength/:slug` (#219).
- **Progression** (progression.ts): the level's `replaceOne` and the log's insert are one transaction, logged only
  when the replace matched or upserted and the target changed (a Miss records its Workout but isn't a move). So a
  retry, a late Pending Workout or a racing upload logs nothing. Cause `{ kind: "workout", workoutId }`, date the
  Workout's `startedAt`.
- **Assessment** (`assessIfComplete`, same transaction): each level it sets (on a retake, the replaced ones only), from
  the stored level it replaces or null. Cause `{ kind: "assessment", assessmentId, retest }`, date `lastStartedAt`.
  A level a retake deletes (its Exercise left out) isn't logged.
- **Deload week** (`rebuildPlannedWorkout` in planned-workouts.ts): progression never writes in the deload week, so the
  lighter targets are logged when a plan is built in it: `deloadTargets` (plan-workout.ts) for every level the planner
  could prescribe, whether or not the plan picks it, skipping ones the deload leaves as they are. Cause
  `{ kind: "deload", weekStart }` (the Monday), date that Monday's midnight in the user's timezone (`startOfLocalDate`);
  the dip lasts the week, with no move logged back. `logDeloadWeek` writes only slugs not yet logged for that week.
  A deload week with no plan built (the app never opened, nothing uploaded) logs nothing.
- **Once per cause**: a unique partial index per kind, on the user, the slug and `cause.workoutId`,
  `cause.assessmentId` or `cause.weekStart`.

## PRs (#130)

```text
findPrs (packages/engines/src/prs.ts): pure. A Workout's PRs, one per Exercise, against the user's earlier Workouts;
  prMeasure says what an Exercise's PR measures (e1rm, load for 8 reps, reps, seconds) or null (carry, Recovery,
  unknown slug)
API: recordPrs (apps/api/src/workouts.ts), called by POST /workouts after assessIfComplete. Stored on the workout doc as
  `prs`, returned on Workout.prs by POST and GET /workouts (routes/prs.test.ts)
Phone
  ├─ Logbook.sync keeps an upload's PRs under logbook:unseen-prs; unseenPrs / markPrsSeen
  ├─ Finish: FinishOutcome.prs, celebrated by toastWhenUploaded (upload-toast.ts) and marked seen
  ├─ Today: usePrNote + pr-note.tsx, a late upload's PRs, marked seen as soon as shown
  └─ History: the row's "New PR" and the detail's "New PR · …" per Exercise (prLabel, prsHeadline in format.ts)
```

- **Found once.** `recordPrs` stores `prs` on the first upload (`[]` when none) and a retry returns what's stored, so
  a PR is never found twice. Any `prs` a phone sends are dropped.
- **Measured against Workouts that started before it**, so a past or late Workout counts from its own day. A later
  Workout's stored PRs aren't revisited when an earlier one arrives late.
- **e1RM uses the reps logged**, not reps + (10 − RPE), so an Assessment's RPE-rated Sets count as lifted.
- **The Finish flow owns its Workout's PRs**: the provider keeps them out of `unseenPrs` while that upload is under
  way (`celebrating`), so Today's note never shows what the toast is about to.
- **Only while the user can be looking** (#142): Finish's claim ends after `FINISH_WINDOW_MS` or as soon as the app
  leaves the foreground (`finishCelebration`, finish-celebration.ts). With no signal the upload can hang on Clerk's
  token rather than fail, then get through once airplane mode is off; without the window its PRs went to a toast nobody
  saw and never reached Today. An upload after the window is a late upload: the toast says it's on the phone, and Today
  shows the PRs.

## Route tests (#123)

`pnpm --filter @fit/api test` runs the API's route tests (`apps/api/src/routes/*.test.ts`, Vitest). Each test file
starts the whole API (`buildApp` in `apps/api/src/app.ts`, which `server.ts` listens on) against its own database,
with Clerk switched off as in `dev:local`, and sends requests with Fastify's `inject`, so nothing listens on a port and
nothing reaches Clerk. The databases share one in-memory MongoDB replica set, started once in Vitest's `globalSetup`
(`apps/api/src/test/mongodb.ts`) and handed to the files with `inject("mongoUri")`; one replica set per file, all
starting together, made startup slow and flaky. The harness builds the app with `failOnSetupError`, so a failed index
or migration fails the file instead of being logged. The first run downloads the MongoDB binary, as `dev:local` does.
To try a first run, point `HOME` and `MONGOMS_DOWNLOAD_DIR` at empty directories (the binary is found in
`~/.cache/mongodb-binaries` too).

To write one:

```ts
import { useRouteTestApi } from "../test/route-test-api";
import { lifted, workout } from "../test/workouts";

const api = useRouteTestApi(); // once per file, at the top: starts the API before its tests, stops it after

it("stores an upload once however often it's retried", async () => {
  const user = await api.signIn(); // a new account, onboarded with dumbbells at home
  const finished = workout(2, [{ slug: "goblet-squat", sets: [lifted(14, 10), lifted(14, 9)] }]);
  expect((await user.post("/workouts", finished)).statusCode).toBe(201);
});
```

- **Every `signIn()` is a new account**, so tests in a file share the database but never each other's data. Pass
  `profile`, `equipmentProfile` or `onboarded: false` for another user. `user.get/post/patch/put/delete` return
  `{ statusCode, body }`, the body parsed.
- **Read results through routes, never the database.** What the Coach prescribes is `POST /planned-workouts/current`,
  Working Levels are `GET /assessments/latest`, History is `GET /workouts`. A result no route shows isn't something a
  route test can pin; say so in the test rather than reading the collection.
- **Fixtures** are in `apps/api/src/test/workouts.ts`: `workout(startedHoursAgo, exercises, extra)`, where `extra` can
  set `assessment` or `plannedWorkoutId`; Sets (`lifted`, `repsDone`, `held`); and `assessmentPair()`, a dumbbell
  user's old A and B (`assessmentWorkout(startedHoursAgo)` is the same tests in a single one). Times count back from
  now, so a Workout lands in the plan's current week; `assessmentPair` starts 50 and 26 hours ago.
- **Uploading and reading back what an upload did** is in `apps/api/src/test/uploads.ts`, for progression's route
  tests: `assessedUser(api)` (assessed two weeks ago, so later Workouts can sit in an earlier week and be rested),
  `at(startedHoursAgo, exercises, extra)`, `upload`, `workingLevels`, `currentPlan` and `plannedExercise`. Use these
  rather than copying them into a test file.
- **The server reads the clock**, and plans are due on a new day in the user's timezone (UTC for test users), so build
  times from now rather than fixed dates. `localDate(timeZone, daysBefore)` in `apps/api/src/test/dates.ts` gives a
  day's date there.
- **Name tests in GLOSSARY.md terms and say which user story or issue they pin**, as `routes/workouts.test.ts` does.
- **Never import `db.ts` or a module that does at the top of a test file.** The database client reads `MONGODB_URI` when
  it loads, so the harness sets it before importing the app. Reach the server only through `api.signIn()`.

## Error reporting (#122)

Errors on the web app and the API go to Sentry, tagged with the deploy's environment. Without a DSN nothing is
reported, so local runs, tests and CI need nothing set.

- **API:** `src/error-reporting.ts`. `server.ts` starts Sentry; `buildApp` adds the user hook and the test route. Sentry's Fastify integration reports errors
  thrown in a route (5xx only) and uncaught exceptions. A `preHandler` hook adds the Clerk user id on the request's own
  scope.
- **Web app:** `src/features/error-reporting/error-reporting.web.ts` reports uncaught errors and unhandled rejections.
  The root layout sets the Clerk user id. The native build gets the no-op `error-reporting.ts`.
- **Personal data:** nothing but the Clerk user id. `@fit/shared`'s `MINIMAL_DATA_COLLECTION` turns off user info,
  cookies, headers, bodies, query strings and local variables, and `withoutPersonalData` strips the same again in
  `beforeSend`. The web app also drops console and tap breadcrumbs.
- **Test errors:** `/debug-error` on the web app throws one, and calls the API's `GET /debug/error` (signed in only),
  which throws another, so one page checks both sides of a deploy. Checks E1–E3 in `docs/manual-checks.md`.

### Setting it up (a human, once)

1. In Sentry (free tier), create a project for the API (platform Node.js) and one for the web app (React). Each
   project's DSN is under **Project settings → Client Keys**. A DSN is not a secret, but it stays out of the repo.
2. Set these on each deploy. The environment is `production` or `staging`; unset, events say `development`.

   | Where                             | Variable                         | Value                 |
   | --------------------------------- | -------------------------------- | --------------------- |
   | Render, production API service    | `SENTRY_DSN`                     | the API project's DSN |
   | Render, production API service    | `SENTRY_ENVIRONMENT`             | `production`          |
   | Render, staging API service       | `SENTRY_DSN`                     | the API project's DSN |
   | Render, staging API service       | `SENTRY_ENVIRONMENT`             | `staging`             |
   | Cloudflare Pages, Production      | `EXPO_PUBLIC_SENTRY_DSN`         | the web project's DSN |
   | Cloudflare Pages, Production      | `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | `production`          |
   | Cloudflare Pages, Preview (`dev`) | `EXPO_PUBLIC_SENTRY_DSN`         | the web project's DSN |
   | Cloudflare Pages, Preview (`dev`) | `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | `staging`             |

   The web app's are read at build time, so redeploy after setting them. Render's `RENDER_GIT_COMMIT` becomes the
   API's release.

3. Run E1–E3 in `docs/manual-checks.md`.

Web stack traces point into the minified bundle: they show the file and line, but not the source. Uploading source
maps would fix that and isn't set up.

## Running things

- API without the real database or Clerk: `pnpm --filter @fit/api dev:local` (in-memory MongoDB replica set; `X-Dev-User` header
  picks the user). `apps/api/.env` points at the real database.
- Web storage in real browsers: `pnpm --filter @fit/mobile test:web`.
- The signed-in app, with no Clerk account or `.env`: `pnpm --filter @fit/mobile web:signed-in`, then
  `http://localhost:8187`. It starts the in-memory API on 3187 and swaps `@clerk/expo` for a signed-in stub in Metro, so
  every run is a new account, already onboarded (80 kg, build_muscle, 3 days, dumbbells at home); add `-- --fresh` to
  start at onboarding instead. Metro watches files, so edits show without a restart, and its output goes to
  `.expo/dev-signed-in.log`. Use it for any ticket that changes a signed-in screen.
  - To be several users from Playwright, add `x-dev-user` in `context.route` rather than from the page, since CORS
    refuses that header. A new `x-dev-user` is a new account.
  - For a fixed clock, such as the Day Summary's 6 to 10 pm (#208), use Playwright's clock before the page loads:
    `page.clock.install({ time })` then `page.clock.setFixedTime(new Date("2026-11-26T19:00:00-05:00"))`, with
    `timezoneId` on the context, which the phone sends as the user's timezone. Only the phone's clock moves: the API
    keeps the real one, so pick a time on today's real date, and upload Workouts with real past times.
  - Its ports are fixed (8187, 3187). When another checkout already has them, run its two commands by hand on other
    ports, with `CORS_ORIGINS` and `EXPO_PUBLIC_API_URL` to match, and onboard with the same three requests.
  - For offline, abort the API in the same route and override `navigator.onLine`. Don't use `context.setOffline`: in
    dev, routes load from Metro on demand, so it fails with a red "Failed to fetch" that a phone never shows.
  - `DEV_NOW=<ISO time>` starts the API's clock there (it runs on from it; `dev:local` too), for what depends on the
    day or hour, such as the Week Summary from 6 pm on Sunday. Match the browser with Playwright's `page.clock.install`
    and `timezoneId`. The onboarded account is onboarded at that time.
  - It can't show a real sign-in, Clerk with no signal, or native storage. Those stay in `docs/manual-checks.md`.
  - Food search finds nothing without `USDA_API_KEY`. USDA's public `DEMO_KEY` gives a few real searches an hour:
    `USDA_API_KEY=DEMO_KEY pnpm --filter @fit/mobile web:signed-in`. Never commit a real key.
  - Barcodes (#164): `GET /foods/barcode/:code` looks in the user's Saved Foods, then Open Food Facts (no key, so it
    works in `dev:local`), then USDA's branded foods when there's a key. Scan is native only (`scan-button.web.tsx`
    renders nothing), so on the web build reach Create food from "Create food from its label" under a search, or
    try a lookup with curl against the API (`/foods/barcode/0068100084245`, Kraft peanut butter).
  - Tell the coach (#168) is hidden without `GEMINI_API_KEY`; there's no demo key. With one exported in the shell,
    `GEMINI_API_KEY=… pnpm --filter @fit/mobile web:signed-in` shows the box on Today. Route tests pass a fake `parse`.
