# Manual checks on the phone

Checks still to run on a phone. Everything else has passed and been removed; `git log -p docs/manual-checks.md` has the past results.

For each check, tick the box and fill in the result. Leave **Notes** empty when it passes cleanly; write what you saw when it doesn't, or when something felt off even if it technically passed.

Result codes: **✅ pass** · **❌ fail** · **⚠️ works but feels off** · **⏭ skipped / couldn't test** · **🕒 skip for now: needs time to pass**

## What's left

### For the spec #246 merge (PR #254)

On the installed web app and both phones' Release builds, rebuilt from `spec/246-activities` (the phone apps have a new sound module, #242), after `pnpm --filter @fit/api seed:exercises`.

- **Fixes from the 4 Dec phone run (#242–#245):** TP5, TP7, C5, PG4, SG1.
- **Log an Activity (#247):** AC1–AC6.
- **Fatigue and the plan (#248):** FA1–FA4.
- **Rest Day and the Day Summary (#249):** RA1–RA4.
- **Conditioning Minutes (#99):** CM1–CM3. CM3 waits for a Sunday 6 pm.
- **Activity kcal (#250):** AK1–AK5.
- **Tell the coach about Activities (#251), with a Gemini key:** TA1–TA6.
- **Training Load (#252):** TL1–TL5. TL4 and TL5 need 4 weeks of History.
- **The jump line (#253):** TJ1, TJ2. They need 5 weeks of History and a Sunday 6 pm.

The iOS simulator run on 7 Dec covered most of these: results are on each check. Nothing it found blocks the merge. Still for the phones: everything offline (AC5, AC6, RA2, and the offline parts of CM2 and TL5), sound and the silent switch (TP5, TP7), TA1–TA6 (with a Gemini key), AK5 (with a Measured TDEE), C5 and PG4, and the parts each partial result names.

#### Fixed after the iOS simulator run, 7 Dec: recheck on the phones

Rechecked on the iOS simulator on 7 Dec, after 3610629, bdf4c65 and 1abdc6b. Typecheck and all unit tests pass (3,049). Items 1–10 are all fixed, and each check's result line has the detail. There are two things still to fix, listed under the items. Not rechecked on the simulator: the Mobility Finish's "Left out, not done:" (read in the code only), a future end time refused alongside other fields' errors, and This week's ring (no user met this week's target). The FA3 holds were rechecked through the API with a moved clock, not on the phone's clock.

1. **AC2:** a refused Save scrolls the sheet to the first wrong field, the end time included. The future end time is refused alongside the other fields' errors.
2. **AC1:** "Ended at" and "Day" have the same label style as Minutes (in every date and time field, Finish and Tell the coach too), and the sheet's scroll bar flashes when it opens.
3. **FA1:** the day after reads "recovering from yesterday", and only the held-back Muscles are named when a group is only partly held back: "Quads are recovering from yesterday." The same for Workouts.
4. **FA3:** an Activity from an earlier day holds back what it did at 8 am, all day, so the holds last as long as the Rest Day card does.
5. **RA4:** the Rest Day and the Day Summary's foot pick a day's Activities by their date, as the receipt does.
6. **TL4:** Fitness and Recent Load start at the first day's load rather than from zero, so a steady user's Form sits near zero. Recheck the numbers: they've all changed.
7. **RA1:** Today also has pull-to-refresh, reloading everything a visit does: pull it down after editing an Activity from elsewhere.
8. **TJ1:** the jump line and the targets-change line end with a full stop.
9. **Nits:** History with nothing in it says "Nothing yet. Finished Workouts and logged Activities show up here."; deleting an Activity asks first, in the sheet, as deleting a Workout does; TL5 says Progress reloads when you open the tab; a Mobility Finish says "Left out, not done:".
10. **History's and This week's rings** are green once the week's target is met, as the Week Summary card's is. **Goal Check's week:** a new account now reads "Weigh in each week for 3 weeks to see if you're on track (1 of 3 so far)", and with no Weigh-in this week or last it reads "No Weigh-in since 26 Oct: weigh in every week to see if you're on track". Check both on Progress, and that a single missed week still names it.

#### To fix: found on the recheck, 7 Dec

1. **FA1 fix, in the Day Summary:** the foot's "Tomorrow:" line reuses today's plan reason, so after Sunday's hard ride Monday evening reads "Tomorrow: Hamstrings, glutes and upper back. Quads are recovering from yesterday." Tomorrow the ride is two days old, and the hold may have lapsed by then. Before the fix it said "from Sunday", which still read right. The cause is `tomorrowOf` in `apps/mobile/src/features/today/day-summary.ts`, which calls `planReasonLines(plannedWorkout.reasons, now)` with today's `now`. Word it from tomorrow's point of view, or leave the reason out of the Tomorrow line.
2. **Nit, FA3 fix and Mobility:** `mobilityWorkout` in `packages/engines/src/mobility-workout.ts` still calls `muscleFatigue(workouts, now, activities)` with no time zone, unlike `planWorkout`. Mobility picks its holds by how tired each Muscle is next to the most tired one, so this rarely changes what it shows. It only matters when an earlier day's Activity and a recent Workout are weighed against each other. Pass the user's time zone so the two agree.

### Earlier, still to run on the phones

- **Run on the phone now:** RS7, which no run has covered yet.
- **M7, on the phones:** WI4, WI6, F4, FL6, SC3, SC4, TT4, FI6, TB2. These were ticked in an earlier run with no result recorded.
- **Ranges (#189), on the phones:** RR1–RR3.
- **Nutrition History (#191), on the phones:** NH1–NH4.
- **Saved Meals (#192–#194), on the phones:** SM1–SM3.
- **Day Summary offline (#208), in real airplane mode:** DS5.
- **Weekly Streak (#207) and the Week Summary screen (#211), on the phones:** WK1, WK2, SU2, SU3.
- **🕒 Week Summary card (#210), on a Sunday evening with both phones:** WC3.
- **Strength graph (#219), on the phones' Release builds:** SG5.
- **Blocks, deloads and Assessments on the strength graph (#220), on the phones' Release builds:** BG1–BG4.
- **Measured TDEE on Progress, Profile and the Week Summary (#221), on the phones' Release builds:** MT2–MT6.
- **Waist, Body Fat and strength in the Goal Check (#229), with Workouts:** GS2, GS3.
- **Goal Weight (#232), on the phones' Release builds:** GT3.
- **Workout screen fixes and warm-up (#237–#240), on the phones' Release builds:** HT7, DK1–DK3, WS1–WS9, WU1–WU7.
- **Timed carries (#236), on the phones' Release builds, after `seed:exercises`:** TC1–TC4.
- **Run when you next train:** S1, a full Workout with a superset, timed, resting as the timer says.
- **🕒 Due later, while you use the app:** J2 (after a week with jumps on), P17 (after a few weeks), DL1 and DL2 (the 5th week of a Block: the week starting 4 Mondays after the Monday of the week Assessment B was done).
- **On hold:** E1–E3 need Sentry set up on production.

## Session

- Date:
- Device(s) and OS version:
- Build:
- Branch and commit:

## Setting up the phones

### What you're building, and why

- **A Release build.** Its JavaScript is inside the app, so it opens with no Metro and no signal, which the airplane-mode checks need. Expo Go and `pnpm ios` can't do that, and a development build keeps the screen awake the whole time.
- **It talks to the API on your Mac, over Wi-Fi.**
  - Production (Render and Cloudflare) runs `main`, and `dev` isn't deployed anywhere, by choice.
  - So the Mac stays awake, with its lid open, on the same Wi-Fi as the phones, with the API running for the whole session.
  - Offline checks still work: the phone keeps the Workout Pending and uploads it when it's back on the Mac's Wi-Fi.
- **Changed the app's code?** Rebuild and reinstall (step 10 or 14): a Release build doesn't reload. The API restarts by itself when its code changes.
- **At home.** Away from the Mac's Wi-Fi, the app logs offline but can't upload or get a new plan until it's back.

### Once, before the first session

1. **`.env` files.** `apps/api/.env` and `apps/mobile/.env` exist, filled in from their `.env.example`.
   - `apps/mobile/.env` needs `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`.
   - `CLERK_STUB` must not be set anywhere: these builds use the real Clerk development instance.
2. **Check which database you'll change.**
   - `apps/api/.env`'s `MONGODB_URI` is the database these checks use.
   - When the API starts from `dev`, it runs any new migrations on that database.
   - Production's API on Render runs `main`. Make sure it doesn't use the same `MONGODB_URI`, or the `dev` API's migrations change what production reads. Check its environment variables in Render.
3. **Seed the Exercise library**, from the repo root:

   ```bash
   pnpm --filter @fit/api seed:exercises
   ```

   It adds the jumps, the Recovery Exercises and the library gaps that the checks use. It's safe to run again.

4. **A test account** on the Clerk development instance: any email with `+clerk_test` in it, such as `you+clerk_test@example.com`, signs in with the code `424242`.

**iPhone, once**

5. In Xcode, open **Settings → Apple Accounts** (**Accounts** in older Xcode). Press **+** and add your Apple ID. A free one works: it shows up as "Your Name (Personal Team)".
6. Plug the phone into the Mac, unlock it and tap **Trust**. In Xcode, open **Window → Devices and Simulators** and wait until the phone appears. Then on the phone, go to **Settings → Privacy & Security → Developer Mode**. Turn it on, let the phone restart, then tap **Turn On** after unlocking.

**Android phone, once**

7. **Settings → About phone**: tap **Build number** 7 times. Then in **Settings → System → Developer options**, turn on **USB debugging**. Plug the phone in and allow debugging from this Mac. This should list it as `device`:

   ```bash
   ~/Library/Android/sdk/platform-tools/adb devices
   ```

### Each session: start the API

8. Put the Mac and both phones on the same Wi-Fi. From the repo root, start the API. `caffeinate` keeps the Mac from sleeping while it runs:

   ```bash
   caffeinate -i pnpm --filter @fit/api dev
   ```

   Leave it running in its own terminal. It reads `apps/api/.env` and listens on port 3000.

9. Find the Mac's addresses. The iPhone uses its name, and the Android phone uses its IP address:

   ```bash
   echo "iPhone:  http://$(scutil --get LocalHostName).local:3000"
   ```

   ```bash
   echo "Android: http://$(ipconfig getifaddr en0):3000"
   ```

   On each phone, open its address with `/health` on the end in the browser. You should see `"status":"ok"`. If it doesn't load, the app can't reach the API either: check the Wi-Fi, and that the macOS firewall lets `node` accept connections (System Settings → Network → Firewall).

### Build and install: iPhone

10. **Plug in and unlock the phone.** From `apps/mobile`, build and install. Keep the existing `ios/` folder.
    - Your 9 Nov build already set it up: bundle identifier `com.asjscott.mobile`, and Sign in with Apple removed.
    - **`expo-camera` is new native code (#164), with a camera permission in `app.json`.** Once, before this build, run `pnpm install`, then `npx expo prebuild --platform ios` so `ios/` gets it, then remove Sign in with Apple again (below). On Android, run `npx expo prebuild --platform android` and redo step 13.
    - **The Expo packages moved to 58.0.26 with it** (the precompiled camera needs the newer ExpoModulesCore, or the app crashes at launch). An existing `ios/` keeps the old React Native it locked, which crashes the same way ("Symbol not found: _OBJC_CLASS_$_RCTStatusBarAppearance"): from `apps/mobile`, run `rm -rf ios/Pods ios/Podfile.lock` before the build so CocoaPods installs afresh.
    - The `LANG` settings stop CocoaPods failing (the error is easy to miss).
    - `EXPO_PUBLIC_API_URL` overrides `.env` for this build only.

    ```bash
    LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 EXPO_PUBLIC_API_URL="http://$(scutil --get LocalHostName).local:3000" npx expo run:ios --configuration Release --device
    ```

    - Pick your iPhone from the list, not a simulator.
    - If it asks for a signing team, pick your Personal Team.
    - The first build takes several minutes, and ends by installing the app on the phone.

    If it fails:
    - **On signing:** open `ios/mobile.xcworkspace` in Xcode and select the **mobile** target, then **Signing & Capabilities**. Tick **Automatically manage signing**, pick your team, and run the command again.
    - **"No Accounts"**, with **"No profiles for '…' were found"**: Xcode isn't signed in to an Apple account. Do step 5, then run the command again.
    - **"Personal development teams … do not support the Sign In with Apple capability"**: `@clerk/expo` adds Sign in with Apple to the build by default. The app doesn't use it, but a free Apple ID can't sign an app that asks for it. Remove it from the generated project, which isn't committed, then run the command again:

      ```bash
      /usr/libexec/PlistBuddy -c 'Delete :com.apple.developer.applesignin' ios/mobile/mobile.entitlements
      ```

    - **Starting `ios/` again:** run `rm -rf ios`, then the command again. It asks for a bundle identifier: enter `com.asjscott.mobile`. Then remove Sign in with Apple as above.

11. **First launch.**
    - If the phone says "Untrusted Developer", go to **Settings → General → VPN & Device Management**. Tap your Apple ID under Developer App, then **Trust**.
    - When the app asks to find devices on your local network, tap **Allow**. Without it, the app can't reach the API.
    - Sign in with the test account and finish the Assessment, so Today has a plan.

### Build and install: Android

12. **Plug in the phone.** From `apps/mobile`, generate `android/` once. It asks for a package name, as `app.json` has none: enter `com.asjscott.mobile`.

    ```bash
    npx expo prebuild --platform android
    ```

13. **Let the app use plain `http`.** A Release build on Android refuses `http://` by default, so the app couldn't reach the API on the Mac. This allows it in the generated manifest, which is gitignored, and does nothing if it's already allowed:

    ```bash
    grep -q usesCleartextTraffic android/app/src/main/AndroidManifest.xml || sed -i '' 's/<application /<application android:usesCleartextTraffic="true" /' android/app/src/main/AndroidManifest.xml
    ```

    Do it again whenever `android/` is removed and generated again.

14. **Build and install:**

    ```bash
    EXPO_PUBLIC_API_URL="http://$(ipconfig getifaddr en0):3000" npx expo run:android --variant release --device
    ```

    - Pick the phone from the list, not the emulator.
    - If the Mac's IP address changes (a new Wi-Fi network, or the next day), step 9's `/health` stops loading. Build again.
    - Then open the app, sign in with the test account and finish the Assessment.

### Airplane mode

- **iPhone:** iOS turns Wi-Fi back on in airplane mode if you've done that before. Check in Control Center that Wi-Fi and Bluetooth are both off, or the "offline" checks aren't offline.
- **Android:** check in Quick Settings that Wi-Fi is off too.
- **A USB cable** to the Mac doesn't carry the app's traffic, so it can stay plugged in.
- **To force-quit:**
  - iPhone: swipe up from the bottom, pause, then swipe the app's card away.
  - Android: open Recents and swipe the app away.

### Afterwards

- The bundle identifier and package name these builds wrote into `app.json` aren't for committing. Undo them, from `apps/mobile`, once you're done building for the phones:

  ```bash
  git checkout app.json
  ```

- With a free Apple ID, the iPhone app stops opening after 7 days. Run step 10 again to reinstall.

### Tooling: driving the simulators

- **iOS:** Claude Code's iOS Simulator tool taps, types and takes screenshots, and typing works there. Plain `xcrun simctl` gives screenshots, `openurl` and `ui … appearance` only. Expo Go's gear sits on the header ⋯: drag it out of the way.
- **Android:** `adb` (in `~/Library/Android/sdk/platform-tools`, not on `PATH`) works for taps, typing, screenshots and `uiautomator dump`. The Clerk custom tab's contents aren't in the uiautomator tree, but `adb forward tcp:9222 localabstract:chrome_devtools_remote` exposes the page over the Chrome DevTools Protocol.
- **Offline on the emulator:** `adb reverse` carries the app's traffic, so remove it (`adb reverse --remove-all`) and restart the adb server to cut open connections. Airplane mode alone isn't enough.

---

## Rest screen (#179)

On the installed web app on the iPhone, with the silent switch off and the volume up. Rest in a planned Workout or the Assessment: a Manual Workout has none (#206).

- [ ] **RS7** With VoiceOver, the countdown reads as "Rest, 1:05 left", and the buttons behind the rest screen can't be reached.
  - Result: · Notes:

## Hold timer (#196)

On the installed web app on the iPhone, with the silent switch off and the volume up.

- [ ] **HT7** (#237) On a planned side plank, Start timer: "Get into position, side 1 of 2", then the countdown and up past it; the button reads Next side. Tap it at, say, 0:38: "Switch sides" for 5 s, then a 0:38 countdown with "Side 1: 0:38" under the name, a beep and vibration at 0, and counting on until Stop. Stop fills in the lower of the two sides (stop side 2 at 0:25: 25 s; past 0:38: 38 s). Cancel on either side leaves the seconds as they were. A plank is still one hold, and the side plank in an Assessment is one hold with no Next side.
  - iOS: Result: · Android: Result: · Notes:

## Supersets (#96)

A Workout pairs Exercises only when it wouldn't otherwise fit its Length. Pairs form where the Patterns go together (push with pull or hinge, squat with core), never with a one-sided Exercise or a carry. On the simulators, Bodyweight only on Short paired them. The sheet then says "Paired into supersets to fit the time" and shows "Superset with …" under each paired Exercise.

- [ ] **S1** Is the estimated time honest for a paired Workout? Start one whose sheet shows at least one superset, note its "About N min", and run it in full with a timer, resting as the timer says and skipping nothing. A pair is timed at Sets × (the longer Exercise's Set + 30 s): does the real time come out within a few minutes of the estimate?
  - Result: · Notes:

## Daily check-in (#92)

- [ ] **C5** 🕒 The next day the check-in is gone: the card is back (if there's a plan) and the Workout is full. Both after a force-quit and with the app left open overnight and brought back to the front (#243).
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Notes: Needs the next day.

## Jumps (#105)

- [ ] **J2** 🕒 Over a week with "Include jumps" on: the first 2 Workouts have jumps and the rest don't, and the second jump Workout has different jumps from the first. On a Quick Workout the jumps stay, all 3 Sets each, and something else is cut.
  - Result: · Notes:

## Over time

- [ ] **P17** 🕒 Week after week, do the same Exercises carry on, and do Previous Sets stay useful?
  - Result: · Notes:

## Deload week and the retest (#137)

🕒 In the 5th week of a Block: the week starting 4 Mondays after the Monday of the week the Assessment was done.

- [ ] **DL1** In the deload week, open the Next Workout sheet on Today: the Exercises and Sets are as usual, weighted targets about 10% lighter (on a real dumbbell, plate or stack step), and bodyweight, band and timed targets about 70% of last week's (never under 5 reps or 15 s unless they were already). Below the plan, a "Retake the Assessment" section explains that only the Exercises it tests, and any not done this Block, get new levels, with Start assessment. The wording reads well and doesn't feel pushy.
  - Result: · Notes:
- [ ] **DL2** Dismiss the retest with the ×: it stays gone for the rest of the week. On the Monday after, the plan is back to the usual loads and there's no retest. Or, instead, take it in the deload week: the Results open as usual, and next week an Exercise you trained this Block but the Assessment didn't test keeps the target it had reached.
  - Result: · Notes:

## M7: Weigh-ins, food and water (#161–#168)

Run each offline check (WI6, F4, FL6, TT4) twice: once with airplane mode on before the app opens, and once turning it on with the app already open. Either way, the connection message shows at once, with no spinner first (#171), and the app doesn't call the server while the phone says it has no network.

- [ ] **WI4** Log a Weigh-in for an earlier day this week, then another for today: Profile shows the second, dated today, and the rings follow it. Log one for a day last week (when the days offered reach into it): Profile still shows this week's.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WI6** Offline, Log weight's Save shows "Couldn't log your weight" and Profile keeps the weight it had. Back online, logging works. Cancel, and on the iPhone a swipe down, close the sheet at any time, even while Save is loading (#172).
  - iOS: Result: · Android: Result: · Notes:
- [ ] **F4** In airplane mode, a search says "Searching for food needs a connection." and nothing breaks; back online, searching again works.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **FL6** In airplane mode, open the Food tab (or step to another day): it says logging food needs a connection. With a day already showing, change a portion and Save, or Add a food: a toast says logging needs a connection and nothing was saved, and what you chose stays open to try again. Back online, Save or Add again: it's logged once, with nothing doubled.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **SC3** Scan a product Open Food Facts doesn't have (a store's own brand, or something small-batch): Create food opens, saying nothing has the barcode yet. Fill in the name, the serving ("1 bar", 45) and the label's kcal, protein, carbs and fat, leaving fibre empty, and tap Create food: it shows as "From your Saved Foods", opened on its serving with the figures you typed and 0 g fibre. Add it to a meal.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **SC4** Scan the same product again: it's found straight away as your Saved Food, without Create food. Search its name: it comes first, marked "Saved food", above the USDA results.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **SM1** On the Ideas half, tap "New saved meal", name it and set 2 servings. Scan a packaged food, choose a portion and Add ingredient; scan one nothing has, make it with Create food, and add that too. kcal and protein per serving show and follow each change, and a saved meal is never offered as an ingredient. Save: it opens to log, with servings and no Grams. Add 0.5: the day has one food with its name, and tapping it shows the ingredients at that portion. On Android, the system back leaves the editor for the Food tab. In airplane mode, Save says saving needs a connection and everything stays as typed (#192).
  - iOS: Result: · Android: Result: · Notes:
- [ ] **SM2** On a past day, open a meal holding a food and a Saved Meal and tap "Save as meal": New saved meal opens with the food and the Saved Meal's own ingredients, at the portions logged. Change one, remove another, name it, set the servings and Save: the same day shows again, its meal unchanged, and the new Saved Meal is found by search. A meal with nothing logged doesn't offer it (#193).
  - iOS: Result: · Android: Result: · Notes:
- [ ] **SM3** Edit a Saved Meal to give it a cooked weight: logging it now offers Grams beside servings. Log 350 g: the day has that share of it, and the Food Entry opens to its ingredients at 350 g. Change the entry to 1 serving and back to grams. Clear the cooked weight: only servings are offered, and the day logged stays as it was. A weight over 100,000 g is refused, saying so (#194).
  - iOS: Result: · Android: Result: · Notes:
- [ ] **TT4** In airplane mode, Tell says telling the Coach needs a connection, stops loading at once, and the words stay in the box (#173). Back online, Tell works.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **FI6** After 21:00, the idea buttons read "+ Snacks", and a Recent or Saved Food chosen on the Ideas half has Snacks picked for it.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **TB2** From Profile's "Exercise library", tap an Exercise: its detail opens. Back (the header's arrow, and on the iPhone a swipe from the left edge; on Android the system back) returns to the library, and again to Profile.
  - iOS: Result: · Android: Result: · Notes:

## Ranges and rings (#189)

- [ ] **RR1** On the Food tab, log food until kcal and protein pass through each state, in light and in dark: below, the ring is orange with what's left to the bottom of its range; in range, full and green with the amount and "in range"; over, a red second lap you can tell from the green under it, with how far over. Today's rings show the same, and the Coach's summary agrees with both.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **RR2** Log far too much (over twice a target): the red lap is full and goes no further. Fibre, water and the Workout rings stay orange.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **RR3** With VoiceOver or TalkBack on, each kcal and protein ring says its state in words: left to be in range, in range, or over the range.
  - iOS: Result: · Android: Result: · Notes:

## Nutrition History (#191)

- [ ] **NH1** Tap the Food tab's kcal ring, then go back and tap protein: Nutrition History opens on each. Today's rings still open the Food tab itself. Back (the header's arrow, the iPhone's swipe, Android's system back) returns to the day.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **NH2** In light and in dark, this week and one with days below, in range and over: the bars are orange, green and red as those days' rings are, the band and the dotted average are clear behind and over them, and no number overlaps another. Change your Goal: from today the band steps, and the days before keep theirs. Days with nothing logged (or only water) are empty slots, and the average leaves them and today out.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **NH3** The arrows go back to the week of your first Food Entry and stop, and forward no later than this week. Tap each bar and an empty slot: its amount, range and state show below. Leave this week open in the background overnight and come back: today has moved on, and after a Sunday it's the new week, with the old one an arrow back.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **NH4** With VoiceOver or TalkBack on, each day says its name, amount, range and state, or that nothing is logged. In airplane mode, opening it says it needs a connection; back online, Try again loads it.
  - iOS: Result: · Android: Result: · Notes:

## Day Summary: the receipt (#208)

From 6 to 10 pm in your timezone. Change the phone's time in Settings (turn off automatic time) to reach the edges.

- [ ] **DS5** In airplane mode, after Today has loaded the day once, the receipt still shows once you finish a Workout offline, counting it; with none finished offline today it hides rather than say "No Workout yet". Open the app fresh in airplane mode: no receipt. In light and dark, the receipt reads clearly.
  - iOS: Result: · Android: Result: · Notes:

## Weekly Streak (#207)

Needs an account onboarded at least two weeks ago, with History behind it.

- [ ] **WK1** In light and in dark, This week shows "🔥 N-week streak" under the day circles, where N is the weeks in a row since your first whole week (the week you onboarded counts when you onboarded on its Monday) with at least one fewer Workout than your days per week, Mobility and Walk and mobility included. This week adds to it only once it reaches the number; on a Monday with nothing done yet the streak is still there. With no streak, nothing shows, not "0-week streak". Both phones show the same N.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WK2** Finish the Workout that brings this week to the number: once Today is back, N goes up by one. In airplane mode the streak is gone (only Pending Workouts are known), and back online it returns. Change your days per week in Profile: past weeks are judged again with the new number.
  - iOS: Result: · Android: Result: · Notes:

## Week Summary card (#210)

Needs a Sunday evening, both phones signed in to the same account, and the iPhone and the Android phone both closed beforehand. While building, `DEV_NOW=<ISO time> pnpm --filter @fit/mobile web:signed-in` starts the API's clock there, and Playwright's `page.clock.install` does the browser's (docs/agents/workouts.md, "Running things").

- [ ] **WC3** Across both phones: once the Week Summary card has shown on the iPhone, open the app on the Android phone (after 6 pm on Sunday, or any day that week): no card. Next Sunday, do it the other way round, Android first.
  - iOS: Result: · Android: Result: · Notes:

## Week Summary screen and Last week (#211)

Needs a week with Workouts, food, a Weigh-in and Check-ins. Light and dark for each.

- [ ] **SU2** Under the tiles: "Weekly Budget · N of M met" with a chip for each Muscle short of it ("Calves 2/5"), then Progress with each PR ("⭐ PR · …" over what it beat) and each Exercise whose Working Level moved ("↑ 44 lb × 10", or "↓ back to … , missed twice"), then a bar for each day's kcal: green in range, orange under, red over, none on a day with no food logged. Weights are in your unit: switch kg and lb on Profile and open it again.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **SU3** On Today from Monday to Sunday before 6 pm, This week has "Last week ›" at the right of the streak row (with no streak, on its own). It opens the screen for the week before. From 6 pm on Sunday it opens the week just ended, as the new card does, and still does once the card has gone. It isn't there in the week you onboarded until 6 pm on its Sunday.
  - iOS: Result: · Android: Result: · Notes:

## Today polish (#213)

On both phones' Release builds, built since #242 (the phone apps now have a sound module), with the volume up.

- [ ] **TP5** Log a Set and let the rest run out, with Sound on (the switch now shows on the phones, #242) and the silent switch off: it beeps and vibrates at 3, 2, 1 and 0, higher and longer at 0, and the screen doesn't flash. Again with the rest minimised to the bar: no flash. With music playing in another app, the music carries on under the beeps.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Notes: Needs sound, which the simulator run didn't check.
- [ ] **TP7** (#242) On the iPhone with the silent switch on, rest to the end: it vibrates but doesn't beep. With Sound off, it doesn't beep either way. A hold reaching its target and the guided flow's cues beep the same way.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Notes: Needs the silent switch.

## Progress tab and weight trend (#216)

Needs an account with several weekly Weigh-ins over a few months (the dev account's History seeded through the API, or yours), and one new account with only its onboarding Weigh-in. Light and dark for each, in lb and in kg.

- [ ] **PG4** Tap a point: it fills in and the panel under the chart shows its date and weight ("Wed 9 Sep", "175 lb"), fitting those two lines with no empty space under them (#244), and the page doesn't move. The Waist and Body fat charts' panels fit theirs the same way. Tap near, but not on, another: that one is chosen. VoiceOver / TalkBack reads each point as its date and weight, and not the chart's lines or numbers.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Notes: Not run: needs Weigh-ins.

## Strength graph (#219)

Needs an account with Workouts over a few months: weighted, bodyweight and timed Exercises, a weighted Ballistic one (kettlebell swings), a carry, a ladder's easier then harder variant (push-ups, then decline push-ups), and a Workout older than 8 weeks (the dev account's History seeded through the API, or yours). Some Working Level moves since M12 shipped, ideally a deload week. Light and dark for each, in lb and in kg.

- [ ] **SG1** Under the weight trend, "Strength" opens on the Exercise you did most recently. The picker lists every Exercise you've logged Sets on, most recent first, with no carry. Pick another, scrolled down to the graph: its graph shows where the last one was, with no jump in the page. Scrolled to the bottom, switch between an Exercise with Assessment dots and one without (a longer and a shorter hint under the chart): the page doesn't move. Leave the tab, force-quit and reopen: it opens on the one you picked. A reps or seconds graph's axis is in whole numbers, even with best Sets of 5 and 6 (#245).
  - iOS: Result: ⚠️ partial (simulator, 7 Dec) · Android: Result: · Notes: Picker lists the logged Exercises, switching to push-up doesn't move the page, reps axis in whole numbers (11/12/13). Not checked: the choice surviving a force-quit.
- [ ] **SG5** The harder ladder variant has its own graph, reading "Moved up from Push-up on 3 Dec" with the date of its first Workout; the easier one's graph has only its own points. An Exercise with one Workout shows its single point.
  - iOS: Result: · Android: Result: · Notes:

## Blocks, deloads and Assessments on the strength graph (#220)

Needs an account with an Assessment at least 6 weeks ago and a retest since, a Workout of a tested Exercise in most weeks, and an Exercise no Assessment tested (the dev account seeded through the API, or yours). Light and dark.

- [ ] **BG1** On a tested Exercise's graph (All), a solid vertical line starts each Block: the Monday of each Assessment's week, then every 5 weeks until the retest's week starts a new one. The hint under the chart says "A solid line starts each Block."
  - iOS: Result: · Android: Result: · Notes:
- [ ] **BG2** Each deload week (the 5th of a Block the retest didn't cut short) is shaded across the plot, with a bar above it. Tap the bar: the panel reads "Deload" and the week's dates, and the shading darkens. Tap a point: the panel goes back to its Set.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **BG3** A dashed line with a dot above the plot marks each Assessment on the day it finished. Tap the first dot: that Assessment's results open (its top Sets, not the retest's); Back returns to Progress. The retest's dot opens the retest's results with its Working Levels.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **BG4** The Exercise no Assessment tested has the Block lines and deload shading but no Assessment dots. 3 months | 6 months leave out lines, shading and dots before the range, a deload week cut at its left edge. With VoiceOver / TalkBack, the bars read "Deload, <dates>" and the dots "Assessment on <date>, open its results".
  - iOS: Result: · Android: Result: · Notes:

## Measured TDEE on Progress, Profile and the Week Summary (#221)

Needs accounts in each state of Measured TDEE, seeded through the API on a movable clock (`DEV_NOW`) as `routes/measured-tdee.test.ts` does: a new one (1 Weigh-in), one with 4 Weigh-ins 2 weeks apart, one with food logged on under 80% of days, one whose value is too far from the estimate (eat 1,200 kcal a day at a steady weight), one the week its 4th Weigh-in qualified (targets still moving), one a week later (landed), one whose logging then lapsed, and one whose data already qualifies but has had no Weigh-in since M12 (seed its Weigh-ins and food before the API runs M12's code, or straight into the database). Light and dark for each.

- [ ] **MT2** Profile's Nutrition starts with "Targets": "From your data (2,700 kcal)" once landed, "Moving to your data (2,700 kcal)" the week before, "From your Activity Level" without one, and "Moving back to your Activity Level" for the account whose logging lapsed. For the too-far account, "Your data gives 1,650 kcal, too far from the estimate to trust yet" under the row. Activity Level is still under it and still opens its picker and saves.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **MT3** With Progress loaded once, turn on airplane mode, force-quit and reopen on Progress: the TDEE card shows the same as before. Sign out, sign in as another account, airplane mode before Progress loads: none of the first account's card.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **MT4** Open the Week Summary screen for the week Measured TDEE started: a "Targets" card at the bottom reads "Your targets went up 160 kcal: your data says you burn 2,700 a day". The week it landed says the same with that week's change; the week logging lapsed "Your targets went down 160 kcal, back towards your Activity Level's estimate: your Weigh-ins and food no longer say what you burn"; the week after "Your targets went down 160 kcal, back towards your Activity Level's estimate". A week where nothing changed has no Targets card.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **MT5** On a Sunday evening, the Week Summary card on Today for a week Measured TDEE changed the targets says nothing about it: its bars are as for any week.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **MT6** The account whose data qualifies but has had no Weigh-in since M12 (as after M12 ships): the card reads "Your data: 2,700 kcal a day" with "Your targets start moving to it at your next Weigh-in, 150 kcal a week: they start from 2,406 now." Profile's Targets row reads "From your Activity Level" with "Your data gives 2,700 kcal: your targets start moving to it at your next Weigh-in" under it. Log a Weigh-in: the card and Profile change to "moving to it", and today's targets move by at most 150 kcal.
  - iOS: Result: · Android: Result: · Notes:

## Sentry (#122)

On hold until Sentry is set up on production: see "Error reporting" in `docs/agents/workouts.md`. Run these on the installed web app on the iPhone, signed in.

- [ ] **E1** The web app: open `/debug-error` on the production web app (type it after the address in Safari). Within a minute, Sentry has "Test error from the web app (/debug-error)" under the production environment, with a stack trace and your Clerk user id (`user_…`) as the user, and no email, IP address or headers.
  - Result: · Notes:
- [ ] **E2** The API: the same page also asks the API to throw, and says "the API answered: … Test error from the API". Sentry has "Test error from the API (GET /debug/error)" under production, with a stack trace, the transaction `GET /debug/error` and your Clerk user id, and no headers, body or query string.
  - Result: · Notes:
- [ ] **E3** The local app and API (no DSN) send nothing to Sentry.
  - Result: · Notes:

## Your call

Not a bug, but it needs your judgement once you've done some Workouts. Details in `docs/research/planner-simulation.md`.

- With jumps on, 2 Short days a week lose most of their upper-body work to the jumps' 15 minutes (chest 1 of 12, side delts 0 of 8 in the simulation). Should the switch warn, or jumps give way, at 2 Short days? (2026-11-10)
- Do Workouts that fill their Length, at up to 214% of a Muscle's budget, feel like too much? Should a Workout stop at the budget? Left until after real use (2026-11-09).
- Pistol squat at "3 sets · 15 reps per side" looked heavy on the simulators. Does it feel right? (2026-11-13)

## Waist, Body Fat and strength in the Goal Check (#229)

Needs accounts with a Weigh-in in each of the last 3 weeks, Waists and Body Fats at least 14 days apart within the last 4 weeks, and Workouts with the same Exercises in the 4 weeks before and the 4 weeks to the latest Weigh-in: one on recomp, one on athletic, one on build_muscle (Goals change through `PATCH /user`). While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [ ] **GS2** Athletic: the same, but strength leads: "On track: 7 of 9 Exercises up, weight steady". A deload week's lighter Sets don't count an Exercise down, and carries and Jumps aren't counted.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **GS3** Build_muscle: the verdict on weight with the strength signal, "On track: +0.3% a week, 7 of 9 Exercises up, 1 down"; a Body Fat going up changes nothing. Lose_fat's card is the weight verdict alone.
  - iOS: Result: · Android: Result: · Notes:

## Goal Weight (#232)

Needs a lose_fat or build_muscle account with a Goal Check verdict (a Weigh-in in each of the last 3 weeks) whose rate is heading somewhere at 0.1% a week or more, in lb on one phone and kg on the other, and a recomp or athletic account. For the reached offer, set the Goal Weight to just past the latest week's average. While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [ ] **GT3** With the Goal Weight set just past a week's average, open that week's Week Summary: a "Goal" card asks "You've reached 165 lb. Switch your Goal to recomp?" with Accept and Not now, in place of any calorie offer. Tap Accept: the card reads "Accepted: your Goal is now recomp", Profile's Goal is Recomp with no Goal Weight row, and the calorie step, if there was one, is gone. The Week Summary that made the offer, and the weeks before it, read as before Accept: the same verdict, sentence, tile and Targets line ("went up 80 kcal"), judged against the Goal they had then. The same after accepting a calorie step, and after changing Goal through Edit profile; a Goal change before the week's Sunday 6 pm is that week's own. A Goal change starts a new count: that week, though off track for the new Goal, has no calorie offer and no Coach's line on 3 weeks off track, nor do the next 2 weeks; the third week due after the change can have one again.
  - iOS: Result: · Android: Result: · Notes:

## Dialogs over the keyboard on the web app (#238)

In Safari in the iOS Simulator (`pnpm --filter @fit/mobile web:signed-in`, I/O → Keyboard → Toggle Software Keyboard on), then on the installed web app on the iPhone. Scroll the page behind a little first.

- [ ] **DK1** Profile → Log weight: tap the weight, then Waist, then Body Fat. Neither the page behind nor the dialog moves on any tap; the dialog sits above the keyboard, its body scrolls, and Cancel and Save can be seen and tapped.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **DK2** The same in Goal Weight (Profile), the saved-food editor (Food → a Saved Food) and a nutrition row's dialog (Profile → Targets). Turn the phone sideways with the keyboard up: the dialog still fits.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **DK3** Close each dialog by Cancel, Save and the backdrop: the page behind is where it was, and scrolls again. On the native apps (phone builds) the dialogs look and behave as before.
  - iOS: Result: · Android: Result: · Notes:

## The Workout screen's cards (#239)

On the installed web app on the iPhone and on the phones' Release builds, with a planned Workout that has a superset (a short Length), a Manual Workout, a past Workout and an Assessment.

- [ ] **WS1** A planned Workout opens on its first Exercise with Sets left, one card filling the screen, page dots under it, and the top bar fixed above: the time ticking and "Sets 0 of 18". A superset pair is one card with both Exercises, alternating as before.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS2** Swipe left and right from the middle of a card: it follows the finger and settles on the next or previous card; a short drag springs back. Scroll a long card up and down: it scrolls without swiping. A drag from the very left edge goes back (iOS) or does nothing on the web app, never moving a card.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS3** Tap a page dot: it slides to that card. With VoiceOver or TalkBack, the dots read "Exercise 2 of 6", swipe up/down (or the actions rotor) offers Previous and Next, and each change is announced.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS4** Log a Set: the full-screen rest shows over the card as before; minimise it and it sits under the top bar, with −15 s, +15 s and Skip, while the cards swipe beneath it. The top bar's Sets go up.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS5** Once an Exercise has its Sets, Next exercise slides to the next one with Sets left (wrapping to one skipped earlier). Log extra set, the hold timer (a plank), Previous Sets, the card's ⋯ (swap, remove) and the RPE row work as before.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS6** End workout is greyed out on every card but the last, even when earlier cards have Sets left; on the last it opens Finish. The top bar's ⋯ has Add exercise, which adds a card after the last and slides to it, and Discard workout.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS7** In an Assessment, Next test and Skip test slide to the next test's card, End workout is the main button once every test is done, and the top bar reads "Assessment · Sets 3". There's no Add exercise.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS8** Log a past Workout from Today: the top bar shows "Done Yesterday, 6:00 PM" in place of the clock, and no Set starts a rest. A Manual Workout reads "Sets 3" with no "of".
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WS9** A Mobility or Walk and mobility Workout still opens its guided flow over the list, as before (#200).
  - iOS: Result: · Android: Result: · Notes:

## The warm-up (#240)

On the installed web app on the iPhone and the phones' Release builds, with the silent switch off and the volume up. Run `pnpm --filter @fit/api seed:exercises` first, so the library has the new moves.

- [ ] **WU1** Start the Day's Workout: it opens on a "Warm up · 5 min" card before the first Exercise card, listing 6 to 8 moves, with Start warm-up and Skip. The same for a Manual Workout and the Assessment; not for a past Workout, Mobility, or Walk and mobility.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WU2** Skip: one tap and the first Exercise card shows, the warm-up card gone (one dot fewer).
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WU3** A leg day's warm-up is hips and ankles (leg swings, squats, hinges…) after a full-body move, an upper day's is shoulders and upper back (arm circles, wall slides…), with no static stretches. Band pull-aparts only once a band is in the Equipment Profile. With a knee injury, no squats or ankle rocks.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WU4** Start warm-up: each move shows its name, cues, a countdown, what's next and "move 2 of 7", with 5 s to get ready before each (and "Switch sides" between a one-sided move's sides), beeping and vibrating as Mobility does, readable from a few feet away, the screen staying awake. With Sound off it's silent.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WU5** Pause and Resume keep the time; Skip goes to the next move; End warm-up goes to the first Exercise card. After the last move it goes there by itself. Lock the phone mid-move: it's paused on return.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WU6** Nothing is logged: Sets stays at 0, and History shows no warm-up rows after Finish. The top bar's clock includes the warm-up's minutes.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **WU7** Mid-warm-up, force-quit the app and reopen it: Resume workout opens on the first Exercise card, with no warm-up card. In the Exercise library the five new moves are under "Warm-up", and their page says "Warm-up"; Add exercise doesn't offer them. With VoiceOver, each move is announced.
  - iOS: Result: · Android: Result: · Notes:

## Timed carries (#236)

With a carry in the Planned Workout (a farmer's carry, or a suitcase carry from Add exercise), in pounds.

- [ ] **TC1** The farmer's carry's target reads "3 Sets · 40 lb each hand × 40 s", with no rep count anywhere in the Workout; a suitcase carry's reads "… × 40 s per side", an overhead carry's has neither. The Set entry asks for the load and seconds, filled with the target.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **TC2** Start timer on a carry: 5 s to get ready, a countdown from 40 with a beep at 0, on until Stop, which fills in the seconds and keeps the load. A suitcase carry times each side, as a side plank does.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **TC3** Finish with the carry at the prescribed load for fewer seconds: the next plan has the same load. Again at a heavier load: the next plan prescribes that load, still for 40 s. History and the Workout's detail read "40 lb each hand × 40, 35 s"; no PR, and no strength graph for it.
  - iOS: Result: · Android: Result: · Notes:
- [ ] **TC4** A Workout with a carry logged before this change still opens in History as "… × 8", and Previous Sets show it; a Pending Workout from before uploads.
  - iOS: Result: · Android: Result: · Notes:

## Log an Activity by hand (#247)

On the installed web app and both phones' Release builds. These check the logging; what an Activity changes is in the sections after.

- [ ] **AC1** Today's "Log activity" opens the sheet: Run picked, today picked, the end time now, Minutes blank, no Effort. Easy, Moderate and Hard each say their talk test ("You could chat", "Short sentences", "A few words at a time"). Save with nothing filled says "Give the minutes" and "Pick how hard it was".
  - iOS: Result: ⚠️ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Works, but the end time is below the fold with nothing to say it's there, and the "Ended at" label is larger than the other labels. Fix 2 in What's left. Rechecked after the fixes: ✅ "Day" and "Ended at" match the Minutes label, and the scroll bar flashes on open.
- [ ] **AC2** Sport and Other ask for a Name, and Save without one says "Name it"; Run, Ride, Hike and Swim don't ask. Pick Yesterday: the end time turns 6:00 PM; Today again: now. Set the end time to 7:15 AM, then pick another day: it stays 7:15 AM. A time later than now today says "The end can't be in the future".
  - iOS: Result: ⚠️ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: The future end time is refused, but the error only shows once every other field is valid, and it's off-screen: the sheet doesn't scroll to it, so Save looks dead. Fix 1 in What's left. Rechecked after the fixes: ✅ from the top of the sheet, Save scrolls down to "The end can't be in the future".
- [ ] **AC3** Log a 45-minute Hard run for yesterday: the sheet closes at once. History (Progress → History) shows "Yesterday, 6:00 PM · Run · 45 min · Hard" among the Workouts by date, with no "Waiting to sync", and the week's Workout count and Volume don't change.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **AC4** Tap the run in History: the sheet opens filled in. Change it to a 60-minute Moderate ride and Save: History shows the change. Open it again and Delete: it's gone, and stays gone after pulling History again.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Delete has no confirmation, and History with only Activities still says "No Workouts yet" (fix 9). Rechecked after the fixes: ✅ Delete asks "Delete this Activity? This can't be undone." with Keep and Delete, and an empty History says "Nothing yet. Finished Workouts and logged Activities show up here."
- [ ] **AC5** In airplane mode, log a football match (Sport, "Football", 90 min, Hard). History says it's showing only what's on this phone and lists it with "Waiting to sync"; tap it, change the minutes and Save, or Delete it, both offline. Log another, force-quit, reopen: it's still there. Turn airplane mode off: it uploads, "Waiting to sync" goes, and it shows once, not twice.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Offline: the simulator has no airplane mode.
- [ ] **AC6** Offline, open an uploaded Activity and Save or Delete: a toast says it couldn't, and the Activity stays as it was. With a Pending Activity on the phone, Sign out warns "1 Workout or Activity hasn't uploaded and will be lost."
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Offline: the simulator has no airplane mode.

## An Activity's Fatigue and the plan (#248)

On the installed web app and both phones' Release builds, with leg Exercises (squats, lunges, hinges) due in the next Workout and no Workout yesterday or today. Log each Activity for yesterday, ending at 6:00 PM, and read the plan the morning after: edit yesterday's Activity in History to try the next case, and Today's plan follows straight away. Where Today says "Rest today." (#249), read the plan from Train anyway.

- [ ] **FA1** After a 45-minute Hard run yesterday, this morning's Workout holds back the leg Exercises, and the plan's "recovering" line names the legs as recovering from yesterday. The same after a 90-minute Moderate run and a 75-minute Hard ride.
  - iOS: Result: ⚠️ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Holds back the right Exercises, but the sheet says "recovering from Sunday" the day after, not "yesterday", and "Legs are recovering" when only quads are held back (RDL, glute bridge and calf raise stay in). Fix 3. Rechecked after the fixes: ✅ "Quads are recovering from yesterday." But the Day Summary's "Tomorrow:" line now says it too (see What's left).
- [ ] **FA2** After a 45-minute Moderate run, or a 60-minute Easy ride, the legs aren't held back and no "recovering" line names them. Delete the run: the plan is as it was before it was logged.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **FA3** A 60-minute Hard swim holds back pulling (lats and upper back) the next morning, not the legs. An Other Activity ("Yoga", 90 minutes, Hard) holds nothing back.
  - iOS: Result: ⚠️ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: The holds lapse by mid-afternoon while the Rest Day card still says rest all day. Fix 4. Rechecked after the fixes: ✅ through the API, with the plan rebuilt at 8 am, 3:30 pm and 10:30 pm: the swim holds lats all day, Yoga holds nothing, and a Hard run holds quads all day. The Rest Day card at 2 pm still says rest.
- [ ] **FA4** Two mornings after a 45-minute Hard run, the legs are back in the plan. The morning after one, Mobility starts with holds for the legs. However many Activities the week has, This week's Sets and Volume and the Week Summary's Weekly Budget count only Workouts.
  - iOS: Result: ✅ partial (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Legs back two mornings later. Not checked: the Mobility holds.

## Rest Day and the Day Summary after an Activity (#249)

On the installed web app and both phones' Release builds, with a Planned Workout and no Workout yesterday or today, early enough in the week that this week's Workouts fit around a rest day (Monday to Wednesday at 3 days a week).

- [ ] **RA1** Log a 45-minute Hard run for yesterday: Today's card turns to "Rest today." with "Yesterday's run was hard (45 min), and this week's Workouts still fit. You can still train if you want to.", and Train anyway, Mobility and Walk and mobility under it. Change the run to 25 minutes, or to an 80-minute Moderate run: the card goes back to "Time to train.". A 95-minute Easy ride reads "Yesterday's ride was long (95 min), …".
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Edits made from elsewhere (another device, the API) don't show on Today until the app comes back to the front or is relaunched. Rechecked after the fixes: ✅ after an edit through the API, pulling Today down shows it ("Yesterday's ride was hard (75 min)").
- [ ] **RA2** In airplane mode, log a Hard 45-minute run for yesterday: "Rest today." shows at once, naming the run, before it uploads. Late in the week, when the Workouts left need every remaining day, a hard run yesterday brings no Rest Day.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Offline: the simulator has no airplane mode.
- [ ] **RA3** Log a run for today: Today doesn't say "Done for today.", This week's days and Workout count, and the 🔥 Weekly Streak, are unchanged. Logged for yesterday, Last workout is unchanged too.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **RA4** From 6 to 10 pm (as for #208), with a 45-minute Moderate run and a football match logged for today, the "TODAY" receipt has "✅ Run · 45 min · Moderate" and "✅ Football · 90 min · Hard" under the Workout row, in the order they ended; "○ No Workout yet" stays, and the day doesn't finish on them alone. Yesterday's Activities aren't listed. With a Hard 45-minute run today and the week still fitting, the foot reads "Tomorrow: Rest. Today's run was hard (45 min), and this week's Workouts still fit. …".
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Run with the phone's time zone set to UTC to reach the evening. Receipt rows "✅ Run · 45 min · Moderate", "✅ Football · 90 min · Hard" in the order they ended; "✅ Rest Day" as the first row; the foot read "Tomorrow: Rest. Today's Football was hard (90 min), and this week's Workouts still fit." A ride dated yesterday that ended after midnight UTC was named "Today's ride" in the foot while the receipt left it out. Fix 5. Rechecked after the fixes: ✅ in UTC, a Hard ride dated yesterday that ended at 01:00 UTC is left off the receipt, and the cards name it "Yesterday's ride".

## Conditioning Minutes (#99)

On the installed web app and both phones' Release builds, in a week with no Activities yet. A Hard minute counts 2 and an Easy one ½.

- [ ] **CM1** Today's This week has no Conditioning Minutes row. Log a 30-minute Hard run for today: a "Conditioning Minutes · 60 of 150" bar shows under the tiles at once, before it uploads. Add a 45-minute Moderate ride and a 90-minute Easy hike: "150 of 150", the bar full and green. The Workout count, Sets, Volume and day circles don't change. Any change to the Planned Workout is Fatigue's (#248), with its "recovering" reason: none says conditioning.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **CM2** Edit the hike to 45 minutes Easy: "128 of 150" (22.5 rounds up). Delete it, then log an Activity for last Sunday: neither counts in this week's bar. In airplane mode the bar goes, as the Sets tile says the rest needs a connection.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Offline part not run.
- [ ] **CM3** Once that week's Week Summary is due (6 pm Sunday), its card has a "Conditioning Minutes" bar after the Weekly Budget, with the week's total "of 150", and the screen a "Conditioning Minutes" tile after the Weekly Streak with the same number. A week with no Activities has neither.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Run with a moved API clock rather than a real Sunday.

## Tell the coach about Activities (#251)

On the installed web app and both phones' Release builds, against an API with `GEMINI_API_KEY` set, in the evening (after 6 pm), with no Activity logged yet today or yesterday.

- [ ] **TA1** Tell the coach "eggs and toast, ran 10k yesterday after work": one sheet, "Is this right?", with a Food section (the eggs and toast at today's breakfast, sliders as before) and an Activities section with a Run, "Yesterday · ended 6:00 PM", Minutes about 55 and Moderate picked, both marked "Guessed". The button says "Log 2 foods and 1 activity" (or however many foods it found). Nothing is in History or the day yet.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: No Gemini key locally.
- [ ] **TA2** In that sheet, change the minutes to 50 and pick Hard: each "Guessed" goes as it's changed, and Hard says "A few words at a time". Set the end time to 7:00 PM: the line reads "ended 7:00 PM". Log: one toast "Logged 2 foods and 1 Activity"; the foods are on today's breakfast, and History shows "Yesterday, 7:00 PM · Run · 50 min · Hard".
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: No Gemini key locally.
- [ ] **TA3** Activity only: "football this morning for 90 minutes, hard". The sheet has no section labels, just the football: named "Football", "Today · ended 8:00 AM", 90 minutes and Hard with nothing marked "Guessed". The button says "Log 1 activity". Leave it out with ✕: the sheet says "Nothing found".
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: No Gemini key locally.
- [ ] **TA4** "two eggs, a yoga class and a 45-minute easy ride": the eggs, an Other named "Yoga" with its minutes guessed, and an Easy 45-minute Ride. Leave out the eggs and log the two Activities: both show in History; the eggs aren't logged. Clear the yoga's name before Log: it says "Name it" and nothing is logged until it's named.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: No Gemini key locally.
- [ ] **TA5** Before 8 am (or with the end time set later than now on a today Activity), Log says "The end can't be in the future" under that Activity and logs nothing, foods included, until it's fixed.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: No Gemini key locally.
- [ ] **TA6** Tell it "ran 5k", then in airplane mode tap Log: the Activity logs as Pending ("Waiting to sync" in History) and uploads once back online. Tell it "toast and a 5k run", then go offline and Log: the food fails with the usual toast, nothing is logged, and both stay to try again. With the API's Gemini key removed, the box is gone and Today's "Log activity" still logs a run.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: No Gemini key locally.

## Activity kcal and a running day's target (#250)

On the installed web app and both phones' Release builds, with Daily Targets that start from the Activity Level (Profile shows the estimate in use, no Measured TDEE). A Moderate run's kcal are 8.3 × your weight in kg × hours: 498 kcal for 45 minutes at 80 kg, of which 250 (half, to 10 kcal) go on the day's target.

- [ ] **AK1** Note today's kcal target on Today's rings. Open "Log activity", pick Run and Moderate and type 45 minutes: the sheet says "About 498 kcal" (at 80 kg; your weight's figure otherwise), changing as the minutes or Effort change, and nothing until both are given. Save: History's row reads "Run · 45 min · Moderate · 498 kcal", and its sheet says the same.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **AK2** Back on Today, once the run has uploaded: the kcal target is up by half the run's kcal (250 at 80 kg), and the Coach's Nudge counts what's left from the raised target. Food's day shows the same target. Yesterday's and tomorrow's targets don't change.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Fibre rises with the kcal too (119 → 129 g), as "Follows calories" says. The ring shows kcal left to the bottom of the range, so it moves by about 5% less than half the Activity's kcal: checked against the API's targets, which were exact.
- [ ] **AK3** Edit the run in History to Hard for 60 minutes: today's target is up by half its new kcal (400 at 80 kg). Move it to Yesterday: today's target is back, and yesterday's in Nutrition History is up. Delete it: yesterday's is back too.
  - iOS: Result: ✅ partial (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Moving the run to Yesterday and deleting it moved the targets. Not run: the Hard 60-minute edit.
- [ ] **AK4** Between 6 and 10 pm with the run logged today, the Day Summary's Calories row reads against the raised target, and the Tomorrow line's kcal is the target without the run.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **AK5** As a user whose targets start from Measured TDEE, log a run: History and its sheet still show its kcal, but today's target doesn't move.
  - iOS: Result: ⏭ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Needs a user with a Measured TDEE.

## Training Load: the Finish question and the chart (#252)

On the installed web app and both phones' Release builds. Advice only: nothing here changes the plan.

- [ ] **TL1** Finish a Workout with Sets: above Save workout, "How hard was that?" with "Optional" beside it, a row of 0 to 10 and under it "3 Easy · 5 Moderate · 7 Hard · 10 Max". Tap 7: it's highlighted and "Optional" reads "7 · Hard"; tap 7 again: back to "Optional". The row fits the screen on the smaller phone, each number easy to hit.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Only on the iPhone 17 Pro, not a smaller phone.
- [ ] **TL2** A Mobility or Walk and mobility Workout's Finish doesn't ask. Save one Workout with 8 and another without answering: both save as before, with no extra step. With VoiceOver / TalkBack, each number is read with its label ("7, Hard") and whether it's selected.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Saved with 8, stored as howHard 8. The Mobility Finish doesn't ask. Not checked: VoiceOver.
- [ ] **TL3** Progress, at the bottom: "Training Load". With under 4 weeks since the first Workout or Activity it says "Shows from <date>, 4 weeks after your first Workout or Activity." (a brand-new account: "Shows 4 weeks after your first Workout or Activity.").
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:
- [ ] **TL4** With 4 weeks or more: today's Fitness, Recent Load and Form as big numbers (Form signed, "−14"), each with its line's colour as a key; three lines (Fitness solid in the accent, Recent Load solid in yellow, Form dashed grey) over the months, the axis going below zero for Form; the 3 months / 6 months / All switcher; and the sentence on what Form means, "Advice only: it never changes your plan."
  - iOS: Result: ⚠️ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: Everything shows as described, but Form sits below zero all along for a steady user with 6 weeks of History (114 / 212 / −97), which reads as overreaching. Fix 6. Rechecked after the fixes: ✅ Form sits at +4 through the steady weeks (156 / 152), and only last week's bigger load takes it to −35 (177 / 212 / −35).
- [ ] **TL5** Log a 60-minute Hard run for today, then go back to Progress (it reloads each time you open the tab): Recent Load goes up more than Fitness, and Form goes down. Delete the run: they go back. Offline, Progress still shows the chart as it last loaded, under the banner.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: 124 / 272 / −147 with the run, back to 114 / 212 / −97 without. There's no pull-to-refresh on Progress; it reloads when you revisit the tab. Offline part not run.

## The Week Summary's Training Load jump line (#253)

On the installed web app and both phones' Release builds, with an account that has trained for at least 5 weeks. Advice only: nothing here changes the plan.

- [ ] **TJ1** After a big week (well over your usual: say an extra Workout and a 90-minute Moderate run on top of a usual week), open that week's Week Summary on Sunday evening: a "Training Load" section, above any off-track advice, reads "This week's Training Load was <N>% of your average over the 4 weeks before. A jump that big is worth easing into: see how you recover before adding more", N over 130. The next morning's Planned Workout is the same as it would have been without the line.
  - iOS: Result: ✅ partial (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes: The line has no closing full stop (fix 8). Not checked: the next morning's plan. Rechecked after the fixes: ✅ the line ends with a full stop.
- [ ] **TJ2** A usual week's Week Summary has no "Training Load" section, and neither does any week of an account under 4 weeks past its first Workout or Activity, however big the week.
  - iOS: Result: ✅ (simulator, 7 Dec) · Android: Result: · Web: Result: · Notes:

## Write-up

Answer these after the run, while it's fresh. Short answers are fine.

1. Would you merge as it is? If not, what's the one thing that blocks it?
2. Which checks failed (IDs)? For each: what you did, what you expected, what happened, and whether it happens every time.
3. Which checks did you skip, and why?
4. Anything that broke or looked wrong that no check covers?
5. Any wording on screen that was confusing, too long, or didn't match what the app did? Quote it.
6. Did the Exercises, Set counts and targets feel believable for you? Too light, too heavy, or about right?
7. Any difference between iOS and Android worth noting?

### Handing it back to Claude

Paste this file, filled in, with the prompt below:

> Here are my manual test results. For each failed or ⚠️ check, and each problem in the write-up: say whether it's a bug, a spec gap, or working as intended, and draft a GitHub issue (title, steps to reproduce, expected, actual) for the ones that need fixing. Show me the drafts before posting anything.
