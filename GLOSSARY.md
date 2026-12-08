# Fit Coach

A training app for its author and a few invited people. You tell the Coach what you did and ate, and it coaches you through strength workouts with the equipment you actually have, around everything else you do.

## Language

### Training

**Load Type**:
How an Exercise is measured: by external weight, by bodyweight, by time held, or, for a carry, by a weight carried for a time.
_Avoid_: Exercise type, measure

**Exercise**:
A movement in the library, such as a goblet squat, with how it is loaded, the muscles it works and its easier and harder variants.
_Avoid_: Movement, lift

**Recovery Exercise**:
A walk or a mobility hold, made for the Recovery Workout. Each hold has an area (hips and legs, back and spine, or chest and shoulders) and a hold time, per side; the walk has neither. It has no Pattern, credits no Muscle, and the Coach never plans one into a training Workout.
_Avoid_: Stretch, mobility exercise, cooldown

**Warm-up Exercise**:
A moving warm-up move, such as leg swings or arm circles, made for the warm-up at the start of a Workout. Like a Recovery Exercise it has no Pattern, credits no Muscle and the Coach never plans one; nor is it ever logged. The warm-up is about 5 minutes of them and of the dynamic Recovery Exercises, matched to the Workout's Patterns, done hands-free with 5 seconds between moves, and optional. The library labels them "Warm-up".
_Avoid_: Mobility drill, activation exercise

**Pattern**:
The kind of movement an Exercise trains: squat, hinge, push, pull, carry or core.
_Avoid_: Movement pattern, category

**Ballistic Exercise**:
An Exercise where the load or the body is accelerated through the end of the movement, such as a swing or a jump.
_Avoid_: Explosive exercise, power exercise

**Jump**:
A bodyweight Ballistic Exercise, for the athletic Goal only and behind its Include jumps switch. Its dose is **contacts**, the landings in a Set: a fixed number set by its place on the jump ladder, halved in the deload week. It has no Working Level and doesn't progress by itself, and a Set credits 0.5 to quads and glutes only.
_Avoid_: Plyo, plyometric (for the Exercise); reps (for its contacts)

**Superset**:
Two Exercises of a Workout done in turn, a Set of one then a Set of the other with no rest between, and a rest only after the pair. The phone pairs them only when a Workout wouldn't otherwise fit its Length, by each one's main Pattern: push with pull, squat with core, hinge with push. Each Set is still logged under its own Exercise.
_Avoid_: Circuit, paired set

**Workout**:
One occasion when the user trained, from start to finish, made up of the exercises they did in the order they did them.
_Avoid_: Session, training session

**Workout Exercise**:
One library Exercise as done within a particular Workout, holding the Sets the user did of it.
_Avoid_: Logged exercise, exercise entry

**Set**:
One continuous effort of a Workout Exercise: kg and reps for a weighted Exercise, reps for a bodyweight one (contacts for a Jump), seconds for a timed one, or kg and seconds for a carry, optionally with its RPE. For a one-sided Exercise the values are per side, and for a carry with a weight in each hand the kg is each hand's. Carries logged before they were timed keep their kg and reps.
_Avoid_: Round, attempt

**RPE**:
How hard a Set felt, from 6 to 10, where 10 means no more reps were possible and 9 means one more was.
_Avoid_: Effort (that's an Activity's), difficulty, intensity

**Volume**:
The total weight moved: kg × reps summed over weighted Sets, doubled for a one-sided Exercise. Bodyweight, timed and carry Sets add nothing to it.
_Avoid_: Tonnage, load, work

**Previous Sets**:
The Sets the user did of the same Exercise in their most recent finished Workout that included it, Pending Workouts included, shown as a reference while logging. A variant counts as a different Exercise; if the Exercise appeared twice in that Workout, the later one counts.
_Avoid_: Last time, previous performance, history (for this)

**History**:
The user's finished Workouts, newest first.
_Avoid_: Log, journal, activity

**Progress**:
The tab where the user looks back, and its first view: the Goal Check, their weight trend (a dot for each Weigh-in, a line through each week's average and the Target Rate shaded over the 4 weeks to the latest), Measured TDEE and a strength graph for each Exercise, drawn over months. A switcher at its top shows History instead; the phone remembers which was chosen.
_Avoid_: Stats, insights, analytics, dashboard

**In-progress Workout**:
The Workout the user has started but not yet finished; there is at most one at a time. Finishing it makes it a Pending Workout.
_Avoid_: Active workout, current workout, draft workout

**Pending Workout**:
A finished Workout that hasn't reached the server yet.
_Avoid_: Unsynced workout, queued workout, offline workout

**Coach**:
The app itself, deciding what the user should train; there is no human coach.
_Avoid_: Trainer, AI coach, Plan (when meaning the coach)

**Goal**:
What the user is training for: losing fat, building muscle, recomposition, or athletic performance. Each has a Target Rate, which the Goal Check judges their weight against.
_Avoid_: Plan, objective, program

**Target Rate**:
The weekly weight change a Goal aims for, as a percentage of body weight: lose_fat −0.5 to −1.0%, build_muscle +0.1 to +0.5%, recomp and athletic within ±0.25%, both ends included. The Coach's to judge by; no setting changes it (ADR 0011).
_Avoid_: Target weight loss, pace, goal rate (for the band)

**Goal Check**:
Whether the user's Goal is happening: their rate, a line fitted through every Weigh-in in the 28 days up to the latest as a percentage of their average weight a week, against the Goal's Target Rate. One verdict: On track, Slower than planned, Faster than planned or Going the wrong way, given only when each of the last 3 weeks, Monday to Sunday, has a Weigh-in; otherwise it names the week without one. Lose_fat and build_muscle are judged on weight alone, build_muscle with the strength signal beside it ("7 of 9 Exercises up"); recomp and athletic, with weight steady, on whether the Waist or Body Fat is going up. Worked out live, at the top of Progress (ADR 0011). With a Goal Weight it says roughly how far away that is.
_Avoid_: Progress check, status, score

**Goal Weight**:
Where a user losing fat or building muscle is heading, optional and set on Profile in their unit; recomp and athletic have none. The Goal Check says roughly how many weeks away it is at the rate ("About 9 weeks to 165 lb at this rate"), from the latest week's average weight, except when heading away from it or under 0.1% a week. Losing fat, a Goal Weight below the weight sets protein (2.0 g/kg of it). When a week's average reaches it, that week's Week Summary offers to switch the Goal to recomp; accepting switches it, declining clears the Goal Weight. A change of Goal clears it too (ADR 0011).
_Avoid_: Target weight, ideal weight

**Manual Workout**:
A Workout whose exercises the user chose themselves, rather than having them prescribed by the coach. It has no rests between Sets, so the Rest Choice doesn't apply to it.
_Avoid_: Custom workout, freestyle workout

### Planning

**Planned Workout**:
What the Coach prescribes for the user's next training day, built for their primary Equipment Profile: the Exercises in priority order, their Sets and targets, at Long, with no more than 2 Exercises sharing a primary Muscle unless a third is needed to reach a Muscle's floor or min, or nothing else helps, and never in work past the Weekly Budget, with the Alternative Exercises for Full gym and Bodyweight only. There is one current at a time. It's rebuilt after an upload, on a new day, after an Assessment and after a change to the Profile fields it depends on. A rebuild that gives the same plan keeps it; otherwise the old one is kept, marked finished or replaced. Starting it begins a Workout linked to it.
_Avoid_: Session, planned session, program

**Day's Workout**:
The Workout on offer today: the Planned Workout on the Workout Length and equipment chosen for it, cut to fit, with its estimated time and any Exercise with no alternative left out. Choices stay on the phone, last for one Workout and never change the Planned Workout.
_Avoid_: Today's session, adjusted plan

**Rest Choice**:
How long the user wants the rests between Sets, chosen in the Next Workout sheet (with the Workout Length and equipment) and kept on the phone: Auto, each Exercise's own rest, or one length from 30 seconds to 3 minutes for every Exercise. It decides how many of the plan's Sets fit the Workout Length, but never changes the Planned Workout. An Assessment Workout always rests on Auto, and a Manual Workout doesn't rest.
_Avoid_: Rest setting, rest preference, rest timer (for the choice)

**Hold timer**:
The full-screen clock that times a Set of a timed Exercise or a carry. For a strength Exercise: 5 seconds to get into position, a countdown to the bottom of the target range, then up until the user stops it; it fills in the seconds to check and never logs the Set, and in an Assessment it only counts up. A one-sided Exercise is timed on each side, outside an Assessment: Next side, 5 seconds to switch, then side 2 counts down from side 1's seconds and on until Stop, and the lower side is filled in, as the Set's value is per side. For a Recovery Exercise it's the Guided flow's clock, which logs each hold as it ends, whether it runs the Workout's holds or the user starts it for one Recovery Exercise of a Manual Workout. It's never stored.
_Avoid_: Stopwatch, plank timer, rest timer (for this)

**Guided flow**:
How a Recovery Workout's holds are done hands-free: one after another on the Hold timer, 10 seconds to change position before each hold and side, each logged as its Set when it ends. The user can pause, skip, go Back to repeat the previous hold (replacing its Set), or leave it for the ordinary logging screen and come back. It ends on a screen offering Back and Finish. Where it is comes from the logged Sets, so it reopens, paused, at the first hold not logged.
_Avoid_: Routine player, follow-along, guided session

**Weekly Budget**:
How many credited Sets each of the budgeted Muscles should get in a week, set by the user's Goal and days per week. Workout Length decides how much of it is delivered, not the budget itself. Eight Muscles are budgeted for every Goal, and calves too for athletic and build_muscle; other Muscles aren't budgeted. The Coach plans a Muscle up to a cap of about 130% of its budget, counted from the Week Ledger and the Sets already planned: it adds no Exercise, a Jump included, that would take one of its primary Muscles over it, while secondary credit counts towards a Muscle's total but never keeps an Exercise out. Conditioning isn't in it: Activities add Conditioning Minutes, read against a budget of their own beside it.
_Avoid_: Weekly target, quota, weekly volume

**Week Ledger**:
The credited Sets each Muscle has had so far this week, counted from the Sets the user logged and read against the Weekly Budget. A Set credits 1 to each primary Muscle and 0.5 to each secondary, a Jump's 0.5 to quads and glutes only, and a one-sided Set counts once. Weeks run Monday to Sunday in the user's timezone.
_Avoid_: Tally, weekly progress

**Fatigue**:
How much recent training a Muscle is still carrying: each logged Set credits it as in the Week Ledger, in full when logged and fading in a straight line to nothing after 48 hours. An Activity adds Set-equivalents by its type, Effort and duration, capped at 8 a Muscle, fading the same way from when it ended; an "other" Activity adds none. The test of the table is the next morning after a 6 pm Activity: legs held back after a Hard run of 45 minutes, a Moderate run of 90 or a Hard ride of 75, and not after a Moderate 45-minute run or an Easy hour's ride. The Coach leaves out an Exercise while any of its primary Muscles is over the limit of 4, unless nothing else helps the Weekly Budget. Those Muscles are held back.
_Avoid_: Recovery score; soreness and readiness, which are the user's own Check-in

**Check-in**:
How the user says they feel on a day, before training: sleep, energy and soreness, each rated 1 to 5. It lasts for that day only.
_Avoid_: Daily survey, wellness check, mood

**Readiness**:
How ready to train a Check-in says the user is: sleep + energy + (6 − soreness), from 3 to 15. Low Readiness keeps fewer of the Day's Workout's Sets, and soreness 5 always keeps fewer, however good sleep and energy were.
_Avoid_: Recovery score, fatigue (for this)

**Equipment Profile**:
A named set of equipment the user trains with, and the loads it makes. One is primary. Full gym and Bodyweight only always exist, without the user creating them, for a day when the usual equipment isn't available.
_Avoid_: Gym setup, kit, mode

**Alternative Exercise**:
An Exercise the Coach suggests in place of a planned one that can't be done on Full gym or Bodyweight only, for one Workout. An Exercise that's still possible stays. Each has up to 3 options, the first chosen by default, with the same Sets and its own target.
_Avoid_: Substitute, swap, replacement

**Workout Length**:
The most the user wants a Workout to take, 5 minutes of warm-up included: Short (30 minutes), Standard (45) or Long (60), or Quick (20), which is only for one Workout. It's a most, not a target: once nothing is left to add under the 130% cap, the Workout ends short of it, and Today shows the real estimate. They choose their usual one during onboarding, can change it in Profile, and can change it for a single Workout. A user with none stored counts as Standard.
_Avoid_: Mode, session type

**Recovery Workout**:
A Mobility Workout or a walk with mobility holds ("Walk and mobility"), chosen by the user in place of the Day's Workout, for one day. The one with the walk is also what the Coach plans when the 130% cap leaves nothing else to add. Unlike a Rest Day, it's something they do. It credits no Sets. A hold the user's injuries or equipment rule out is replaced by one like it.
_Avoid_: Recovery day, recovery session

**Mobility Workout**:
A Recovery Workout with no walk: 10, 20 or 30 minutes of holds the app picks, leaning to the Muscles recent training left most tired and varying from the last one. The user can limit it to a focus: Full body, Hips and legs, or Back and shoulders. "Mobility" on screen.
_Avoid_: Mobility session, stretching, stretch routine

**Block**:
A run of weeks of training, started by an Assessment, with a set length and a deload week. A newer Assessment starts a new one; without one, the next starts the week after the deload.
_Avoid_: Program, mesocycle, cycle

**Rest Day**:
A day the Coach recommends not training: the user has trained today, or reached their days per week, or trained or did a hard Activity yesterday (Hard Effort for 30 minutes or more, or any Effort for 90 minutes or more) and the week's other Workouts still fit. It's advice, shown above the Planned Workout.
_Avoid_: Off day, recovery day

### Assessment

**Assessment Workout**:
The Workout the Coach prescribes to measure the user's starting strength: it tests squat, push, hinge, pull and core, in that order. Before, there were two: A (squat, hinge and core) and B (push and pull). An old A and B still make one Assessment; an A alone makes none. It can be finished with tests undone, as long as one was measured; with none, it stays in History and makes no Assessment.
_Avoid_: Test session, baseline session, test workout

**Assessment**:
The results of one Assessment Workout, or of an old A and B: for each tested Pattern, the Exercise used, its top Set, the maximum estimated from it and the Reference Strength that follows. A test is load-limited when the heaviest load available couldn't reach RPE 9, so its maximum is only a lower bound. A bodyweight or timed test is one Set of as many reps or seconds as the user can do. A Pattern is untested when no test was safe for the user's injuries, its test was left undone or its weighted test stopped short of RPE 9; its Reference Strength is then estimated from the other Patterns, or from typical values when none was measured in kg. The newest Assessment is the one that counts.
_Avoid_: Baseline, test results, fitness test

**Working Level**:
What the Coach will prescribe next for one Exercise for this user: a load and a target reps within a rep range for a weighted Exercise (8–12 by default, 6–10 for a barbell lift, a fixed 8 for a Ballistic Exercise, and for a carry just a load, prescribed for a fixed 40 seconds), a band level and reps within 10–15 for a band Exercise, reps up to 15 for a bodyweight one, seconds for a timed one. The target is an aim inside the range, not a limit: when every Set reaches it, the next is the lowest Set + 1 rep, or + 5 seconds, up to the top (15 reps once they're climbing past the range, then a Load Step; 20 at the heaviest load). Each records the Workout that last moved it and the run of Misses it is on. An Assessment sets the first one, at the bottom of the range; a bodyweight one above 15 reps, or a timed one above 60 seconds, starts on the harder variant.
_Avoid_: Exercise state, starting load, current weight

**Working Level log**:
Every move of one Exercise's Working Level, dated, with what moved it: a Workout's progression, an Assessment or retest, or a deload week lightening it. The strength graph on Progress draws its Working Level line from it, back up at the end of a deload week though nothing is logged then. Kept since the strength graph arrived, so earlier moves aren't in it.
_Avoid_: Level history, progression history

**Reference Strength**:
The user's estimated one-rep maximum in kg on a Pattern's barbell lift (for core, the seconds they can hold a plank), from which the Working Levels of every Exercise in that Pattern follow.
_Avoid_: Strength score, base e1RM

### Progression

**Load Step**:
The move from one load to the next an Equipment Profile has for one kind of equipment, such as from the 25 lb to the 30 lb dumbbells, or a set step for cable and machine. Progression moves a weighted Exercise up or down one Load Step at a time.
_Avoid_: Increment, jump, plate step

**Range**:
The reps or seconds that are valid for a target, shown with it: "8–12", or "15+" with no top. It stretches to take in a target outside it. A fixed dose, such as a carry's 40 seconds or the deload week's, has none and reads as one number: "20 lb each hand × 40 s".
_Avoid_: Rep window, bracket

**Aim**:
The target inside its Range that the Coach asks for today: "8–12 · aim for 9". A Set anywhere in the Range is valid; beating the Aim raises the next one.
_Avoid_: Goal (for this), limit

**Miss**:
A Workout in which an Exercise's Sets average more than 2 reps, or 10 seconds, short of their target and, where there's a rep range, under its bottom: Sets inside the range are valid, so never a Miss. Bodyweight and timed Exercises have no range, so only the shortfall counts. Two in a row, counted over the Workouts that include that Exercise, drop it a Load Step, or lower a bodyweight or timed target. A skipped Workout isn't one, nor is the first Workout after a Load Step taken at 15 reps, and nothing in a deload week is, though a deload week doesn't break the run either.
_Avoid_: Failure, failed set, stall

**PR**:
A new best on an Exercise: the highest estimated one-rep maximum for a weighted one, from Sets of 12 reps or fewer, the heaviest load for 8 reps for a weighted Ballistic Exercise, or the most reps or seconds for a bodyweight or timed variant. A carry has none. The first Workout on an Exercise sets a baseline, not a PR.
_Avoid_: Personal best, record, PB

**Weekly Streak**:
How many weeks in a row the user has finished at least one fewer Workout than their days per week, Recovery Workouts included. Weeks run Monday to Sunday, as the Week Ledger does.
_Avoid_: Streak (alone), consistency score

### The day and the week

**Day Summary**:
What the Coach says about the day in the evening, from 6 to 10 pm on Today: the Workout done, or a Rest Day kept, or none; a line for each of the day's Activities; the calories and protein logged against their ranges; and tomorrow, a training day with its Planned Workout or a Rest Day, with tomorrow's calories and protein. It's never sent, only shown when the app is open. Until the day is finished it's a receipt under the Coach's Nudge, with tomorrow in one line; once the user has trained or kept a Rest Day and their calories are in range or over, tomorrow leads, and it takes the place of the Coach's Nudge and the day's Workout card.
_Avoid_: Evening summary, daily summary, daily report

**Week Summary**:
What the Coach says about the week just ended, Monday to Sunday, shown on Today once, the first time the app is opened after 6 pm on Sunday on any of the user's devices, and found again from This week until the next one: Workouts done against planned, the Weekly Streak, the Weekly Budget met per Muscle, the Conditioning Minutes against 150 when there were Activities, PRs and Exercises that progressed or dropped, average calories and protein against their ranges, the change in the week's average weight since the week before with a Weigh-in, the Goal Check's verdict and rate as of the week's Sunday when there is one (the Coach's sentence ends with it), and the Readiness trend. It can make one offer, answered once: a calorie step after 3 weeks off track, or switching the Goal to recomp once the week's average reaches the Goal Weight, which comes first. It's worked out from the week whenever it's shown, so something logged late still counts.
_Avoid_: Weekly review, weekly report, recap

### Nutrition and activity

**Food Entry**:
One food the user ate, in a meal of a day: the portion and a snapshot of that food's calories, protein, carbs, fat and fibre when it was logged, so a later change to the food doesn't change the day.
_Avoid_: Meal log, food log item, intake

**Saved Food**:
A food that belongs to the user, made by them from a label when no source had it, and found again by its name or barcode. The foods they logged lately are Recent, not Saved Foods.
_Avoid_: Favourite, custom food, my foods

**Saved Meal**:
Something the user makes again and again: a name, its ingredients, each a food and a portion kept as they were when added, and how many servings they make. It's listed with the Saved Foods and logged as one Food Entry, by servings or, when it has a cooked weight, by grams too. The Food Entry opens to the ingredients. Another Saved Meal can't be an ingredient. A meal, alone, is Breakfast, Lunch, Dinner or Snacks.
_Avoid_: Recipe, meal (for this), custom meal

**Activity Level**:
How much the user moves in daily life, their strength Workouts included but never their Activities: sedentary, lightly active, active or very active.
_Avoid_: Activity (for this), lifestyle, exercise level

**Daily Targets**:
The calories, protein, fat, carbs, fibre and water the Coach sets the user for each day, the same every day (but for half an Activity's calories added to its day until there's a Measured TDEE), from their latest Weigh-in, Activity Level and Goal. Once there's a Measured TDEE, the calories start from it instead of the Activity Level, moving at most 150 kcal a week (ADR 0010). The Goal sets the calories as a percentage of that (80% to lose fat, 110% to build muscle, 100% otherwise) until the user accepts a calorie step a Week Summary offers after 3 weeks off track: 5 points of the percentage at a time, from the next day, within the Goal's bounds, shown on Profile with Reset and cleared by a change of Goal (ADR 0011). Protein is from the weight, or from a lower Goal Weight when losing fat. Fibre is the user's to change; the others follow the rules. Calories and protein are each a range around their target, 5% either side for calories and 90–120% for protein, and a day is below, in range or over each.
_Avoid_: Macros, budget (the Weekly Budget is for Sets), goals

**Measured TDEE**:
The calories a day the user really burns, worked out from their Weigh-ins and Food Entries: the average logged on days with a Food Entry, plus the weight lost × 7,700 kcal/kg over the days between up to their last 8 weeks with a Weigh-in, each week's weight the average of its Weigh-ins, from the first week's Monday to the last's. It needs 4 weeks with a Weigh-in spanning 3 weeks and food logged on 80% of those days, and is ignored more than 25% away from the Activity Level's estimate. Worked out at each Weigh-in, for that week.
_Avoid_: Adaptive TDEE, maintenance, metabolism

**Nutrition History**:
A week, Monday to Sunday, of the calories or protein the user ate each day against that day's range, with their daily average. The average leaves out today and days with no Food Entry; water alone doesn't count as one.
_Avoid_: History (alone, which is Workouts), food log, trends

**Weigh-in**:
The user's body weight on one day: any day, as often as they like, at most one a day, a second that day replacing the first. The latest by date is the body weight everything else reads. Each week's weight, Monday to Sunday, is the average of its Weigh-ins: Measured TDEE, the weight trend's line and its headline changes, and the Week Summary read that.
_Avoid_: Weight entry, weight log, body weight (for one entry)

**Weigh-in Day**:
The day of the week Today asks for a Weigh-in, Monday unless the user chooses another, when the week has none yet. It's only the reminder: a Weigh-in can be logged on any day.
_Avoid_: Weigh day, check-in day

**Waist**:
The user's waist measurement, entered optionally with any Weigh-in: at the navel, relaxed, tape level. In inches with lb and cm with kg, stored in cm. Progress charts it once there are 2. Under 0.5 cm over 4 weeks is steady. With weight held steady, it's what shows a recomp or athletic Goal working.
_Avoid_: Waistline, girth, measurements

**Body Fat**:
The user's body-fat percentage, as a smart scale shows it (3–60, to one decimal), entered optionally with any Weigh-in. Progress charts it once there are 2. Under 1 point over 4 weeks is steady; it counts in the Goal Check for recomp and athletic only.
_Avoid_: BF%, body composition, lean mass

**Diet**:
What the user eats and avoids: any, pescatarian, vegetarian or vegan, and the foods they avoid, such as dairy, gluten, nuts or pork. It only decides which Food Ideas the Coach offers.
_Avoid_: Dietary preference, restrictions, allergies (alone)

**Food Idea**:
A food from the Coach's own list, with a set portion, that it suggests to fill what's left of the day's calories and protein. It never suggests one the user's Diet rules out.
_Avoid_: Suggestion, recommendation, meal plan

**Coach's Nudge**:
The line under the rings on Today saying what's left of the day's calories and protein, and how a Food Idea could fill it. In the evening, once the day is finished, the Day Summary replaces it.
_Avoid_: Coach's summary, summary (alone), food summary

**Activity**:
Training done outside the app: a run, ride, hike, swim, sport or other (the last two with a name the user gives, such as "football"), with its duration, Effort and the time it ended (now for today, 6 pm for an earlier day, unless the user says otherwise). It's logged by hand or told to the Coach, and later imported from Strava. It's kept on the server like History, logged offline as Pending until uploaded, and can be edited or deleted; each change rebuilds the Planned Workout. It adds Fatigue to the Muscles its type works and Conditioning Minutes, but credits no Sets to the Week Ledger. Its calories are estimated as (MET − 1) × the latest Weigh-in's kg × hours, from the 2024 Adult Compendium by type and Effort; until there's a Measured TDEE, half of them are added to that day's target (ADR 0012). It's logged from Today's "Log activity". It shows in History and the Day Summary, but isn't a Workout: it doesn't count toward days per week, the Weekly Streak or "trained" in the Rest Day rule.
_Avoid_: Cardio, exercise (for this), conditioning session

**Effort**:
How hard an Activity was, by the talk test: Easy (could chat), Moderate (short sentences) or Hard (a few words at a time).
_Avoid_: RPE (that's a Set's), intensity, zone

**Conditioning Minutes**:
The minutes of Activities a week, counted beside the Week Ledger rather than in it, as moderate-equivalent minutes: a Hard minute counts 2, an Easy one ½. Read against a budget of 150 a week for every Goal (WHO 2020), shown in the Week Summary and Today's week but never changing the Planned Workout.
_Avoid_: Cardio minutes, conditioning Sets

**Training Load**:
How much one Workout or Activity asked of the user: its minutes × how hard it was, 0 to 10. A Workout's is asked, optionally, at Finish (5 if skipped; a Recovery Workout is 2 and isn't asked); an Activity's comes from its Effort (Easy 3, Moderate 5, Hard 7). Workouts from before it are counted at 5.
_Avoid_: TSS, stress score, volume

**Fitness**:
The average daily Training Load over the last 42 days, weighted to the recent: what the user is used to. Charted on Progress with Recent Load and Form; advice only.
_Avoid_: CTL, chronic load

**Recent Load**:
The average daily Training Load over the last 7 days, weighted the same way. A week more than about 130% of the 4 before it gets a line in the Week Summary.
_Avoid_: Fatigue (that's a Muscle's), ATL, acute load

**Form**:
Fitness minus Recent Load: below zero, the user is doing more than they're used to.
_Avoid_: TSB, freshness, readiness
