# Manual checks on the phone

Checks still to run on a phone. Everything else has passed and been removed; `git log -p docs/manual-checks.md` has the past results.

For each check, tick the box and fill in the result. Leave **Notes** empty when it passes cleanly; write what you saw when it doesn't, or when something felt off even if it technically passed.

Result codes: **✅ pass** · **❌ fail** · **⚠️ works but feels off** · **⏭ skipped / couldn't test** · **🕒 skip for now: needs time to pass**

## What's left

- **Fixed after the 4 Dec phone run, to re-run on the phones' Release builds (a new build: the phone apps now have a sound module):** TP5 and TP7 (#242, the phones beep), C5 (#243), PG4 (#244), SG1 (#245).
- **Run on the phone now:** RS7, which no run has covered yet.
- **M7, on the phones:** WI4, WI6, F4, FL6, SC3, SC4, TC4, FI6, TB2, NA1. Session 5 passed the rest of M7 on the simulators and phones; these are the parts not yet seen, and the offline checks again after #170–#174.
- **Ranges (#189), on the phones:** RR1–RR3.
- **Nutrition History (#191), on the phones:** NH1–NH4.
- **Saved Meals (#192–#194), on the phones:** SM1–SM3.
- **Mobility and the hold timer (#195), on the phones:** HT1–HT6, GF1–GF10, R2–R5, RX1.
- **🕒 Week Summary card (#210), on a Sunday evening with both phones:** WC3, WC4.
- **Strength graph (#219), on the phones' Release builds:** SG5.
- **Blocks, deloads and Assessments on the strength graph (#220), on the phones' Release builds:** BG1–BG4.
- **Measured TDEE on Progress, Profile and the Week Summary (#221), on the phones' Release builds:** MT2–MT6.
- **The Goal Check card (#228), on the phones' Release builds:** GC1–GC4.
- **The Goal Check in the Week Summary (#230), on the phones' Release builds:** GW1–GW3.
- **Waist, Body Fat and strength in the Goal Check (#229), on the phones' Release builds:** GS1–GS3.
- **The calorie offer after 3 weeks off track (#231), on the phones' Release builds:** CO1–CO4.
- **Goal Weight (#232), on the phones' Release builds:** GT1–GT4.
- **Workout screen fixes and warm-up (#237–#240), on the phones' Release builds:** HT7, DK1–DK3, WS1–WS9, WU1–WU7.
- **Timed carries (#236), on the phones' Release builds, after `seed:exercises`:** TC1–TC4.
- **Tell the coach about Activities (#251), on the installed web app and the phones' Release builds, with a Gemini key:** TA1–TA6.
- **Run when you next train:** S1, a full Workout with a superset, timed, resting as the timer says.
- **🕒 Due later, while you use the app:** J2 (after a week with jumps on), P17 (after a few weeks), DL1 and DL2 (the 5th week of a Block: the week starting 4 Mondays after the Monday of the week Assessment B was done).
- **On hold:** E1–E3 need Sentry set up on production.

## Session

- Date: Wednesday 2 December 2026 (spec #226 on the iOS Simulator only, by Claude)
- Device(s) and OS version: iOS Simulator, iPhone 17 Pro, iOS 26.4. No Android, no phone
- Build: Expo Go 58.0.7 with Metro (development, not Release), `CLERK_STUB=1`, against the in-memory API with its clock movable and the phone's account switchable. Accounts seeded through the API's own endpoints, a day at a time from 12 Oct, with Weigh-ins and food at each day's target. No Workouts
- Branch and commit: spec/226-goal-check at 8d5031c
- Not run: WD2, WB3, GS2, GS3 (no Workouts), GC4 offline, CO1's food-over wording, CO2's weeks after, GT3 with a calorie step; WI4, PG3 and PG6 as changed by #233. Everything wants the Release builds on the phones still
- Write-up: (1) Was not mergeable: GT3, accepting the switch to recomp re-judges the week that offered it, every time. (4) A Weigh-in more than 7 days back can't be logged from the app, so a missed week can only be filled within the week after. (5) The recomp card repeats its signal lines under the headline (GS1); Profile's "Calories 115% of maintenance, from 110%" wraps beside Reset (CO2); the offer's kcal and the Targets card's "burn" are different days' figures (CO1); the checks' rates have one decimal where the app shows two (GC1). All but (4) since fixed (fix/226-manual-checks), to re-run: GT3 (a Week Summary is judged against the Goal it had when due, 6 pm on its Sunday), GS1 (the card lists only the signals its headline doesn't name), CO1 (the offer reads "…by 5%, to 3,540 kcal a day from tomorrow?"), CO2 (Reset under the Calories row); GC1's and GW1's examples now have two decimals. (4) stands: spec story 4 keeps the 7 days
- Re-run on 2726a9b (2 December, simulator): GT3, GS1, CO1 and CO2 pass. One new ⚠️ on GT3: after a Goal change before a week's Sunday 6 pm, that week's calorie offer counts the 2 weeks before it against the new Goal, though their own Week Summaries read on track. Since fixed (fix/226-gt3-goal-change-count): each of the 3 weeks is judged against its own Goal, and a Goal change starts a new count, so no advice until 3 weeks under the new Goal. GT3 to re-run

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

## Timing

- [x] **P9** The estimated time is honest: run a full Standard Workout with a timer. The 5-minute warm-up is a spec assumption "unless it proves wrong on a phone".
  - Result: ✅ (phone, 4 Dec) · Notes:

## Rest screen (#179)

On the installed web app on the iPhone, with the silent switch off and the volume up. Rest in a planned Workout or the Assessment: a Manual Workout has none (#206).

- [x] **RS1** Log a Set and put the phone down a few steps away: the countdown reads from across the room, in light and dark, and shows the next Set and its target.
  - Result: · Notes: Pass
- [x] **RS2** Keep music playing in another app and rest to the end: it beeps at 3, 2, 1 and 0, loud enough to notice, and the music carries on.
  - Result: Pass · Notes
- [x] **RS3** The phone vibrates at 3, 2, 1 and 0 where it can (Android; Safari on the iPhone can't). Where it can't, the rest works the same otherwise.
  - Result: PAss· Notes:
- [x] **RS4** At 0 the screen flashes twice and the logging screen is back, with the next Set's steppers ready. With Reduce Motion on (Settings → Accessibility → Motion), there's no flash.
  - Result: PAss· Notes: Flashing twice doesn't look good, just falsh once. No flash on mobility
- [x] **RS5** Turn Sound off during a rest: the rest ends silently. Close and reopen the app: the next rest still has it off. Turn it on mid-rest: it beeps again.
  - Result: Pass· Notes:
- [x] **RS6** Lock the phone, or switch apps, for part of a rest: on return the time left is right. Stay away past its end: it's closed, with no beep, vibration or flash. The next rest still beeps.
  - Result: Pass · Notes:
- [ ] **RS7** With VoiceOver, the countdown reads as "Rest, 1:05 left", and the buttons behind the rest screen can't be reached.
  - Result: · Notes:

- [x] **RS8** Log an Exercise's last planned Set: the rest screen has the rating, Next exercise and Log extra set, all in sight without scrolling. Next exercise opens the next Exercise with the rest as a bar (#180).
  - Result: Pass· Notes:
- [ ] **RS9** Today has no "Rest between Sets" link (#206). Open "See or change this Workout": under the Workout Length chips and above the equipment, one row reads "Rest between Sets" with the choice under it, an Auto chip and a slider. Auto is selected at first. Drag the slider: the length follows in 15 s steps from 30 s to 3 min, the thumb whole at both ends, Auto deselects and the count of Sets that fit the Length changes (Standard: 22 Sets on Auto, 27 at 1 min). Tap Auto: it's selected again and the slider's fill goes. Close and reopen the app: the choice is kept, and a rest after a Set of the planned Workout is that long.
  - iOS: Result: ✅ (simulator, iPhone 17 Pro, light and dark) No "Rest between Sets" link on Today. In "See or change this Workout" one row sits between the Length chips and the equipment: "Rest between Sets" / "Auto", the Auto chip and the slider, all on one line. Auto selected at first, Standard 22 Sets. Dragging the slider (touch): 1 min → Auto deselected, "1 min", 27 Sets; 3 min → 11 Sets; 30 s → 30 Sets. Tap Auto: selected again, fill gone, 22 Sets. Set 1 min, force-quit and reopen: Today said 27 Sets and the sheet kept 1 min. Rechecked after 448fb65 (simulator, touch): dragged fully right, 3 min, the thumb's ring is whole in light and dark; fully left, 30 s, whole with its shadow; a tap mid-track lands under the finger (1 min 45 s). A rest after a Set of the planned Workout at 1 min was 1:00 (RS10). Nit left: at 3 min the thumb's soft shadow is cut by a straight edge on its right (the row's right padding edge), not at 30 s. Rechecked after 5260c86 (simulator, touch, the sheet opened from "Train again ›"): still ❌ for the nit. At 3 min in light the shadow is still cut by a straight vertical line on its right, now about 5 pt from the ring at the sheet's padding edge (x ≈ 386 pt); on the left of the same thumb it fades out over about 9 pt, so 4 pt of room isn't enough for a 4 pt shadowRadius on iOS. In dark the shadow barely shows, so no cut is visible. At 30 s the ring and shadow are whole in light and dark. A tap mid-track lands under the finger (1 min 45 s) and the row stays on one line in both. Rechecked after 2d78976 (10 pt of room; simulator, touch, the sheet opened from "See or change this Workout ›"): ✅, the nit is gone. At 3 min the ring is whole and its shadow fades out evenly on both sides, about 9 pt either way, with no straight edge: measured from pixels in light it goes 234 → 255 over about 9 pt on the right just as on the left, the last of it inside the sheet's padding edge; in dark it's even (25 → 27) on both sides. At 30 s the same, in light and dark. A tap mid-track lands under the finger (1 min 45 s) and the row stays on one line in both. The styleguide's Training days slider (light) is the same at 6 days and at 2 days: ring whole, shadow even on both sides. Not checked: the iPhone SE width (needs another simulator boot) · Android: Result: · Notes:
- [x] **RS10** Choose 1 min in the sheet, then start a Manual Workout and log a few Sets of a strength Exercise: no rest screen and no rest bar over Finish, only the next Set's steppers (#206).
  - iOS: Result: ✅ (simulator) Rest between Sets at 1 min in the sheet, then Start manual workout, Goblet squat: Log set 1 and Log set 2 (17.5 lb × 2) each went straight to the next Set's steppers and the RPE chips, with no rest screen and no rest bar over Finish. Saved it, then Train again › → Start workout on the planned Workout: Log set 1 of Renegade row opened the rest screen at 1:00 · Android: Result: · Notes:
- [x] **RS11** Choose 30 s in the sheet, then start the Assessment and log a test's first Set: the rest is the Exercise's own Auto length (1:30 for a goblet squat), not 30 s (#206).
  - iOS: Result: ✅ (simulator) A fresh account that needs its Assessment has no sheet on Today (only Start assessment and Not now), so the Rest Choice can't be set from that account; as it's kept on the phone, it was set to 30 s on another account's sheet, then the phone switched to the fresh one. Start assessment, Goblet squat Set 1 (35.5 lb × 5, RPE 7): the rest screen showed 1:30, not 0:30, next "Set 2 · 39.5 lb × 5" · Android: Result: · Notes:

## Hold timer (#196)

On the installed web app on the iPhone, with the silent switch off and the volume up.

- [x] **HT1** On a planned plank, tap Start timer: 5 s to get into position, then a countdown to the bottom of the range and up past it, readable from a plank on the floor, in light and dark.
  - Result: Pass · Notes:
- [x] **HT2** It beeps and flashes (and vibrates on Android) at the bottom and again at the top of the range; once for a single number (a deload week, or 60 s). Music in another app carries on. With Sound off, it's silent.
  - Result: Pass · Notes:
- [x] **HT3** Stop fills in the seconds and logs nothing; they can be corrected before Log set, and the next Set starts from what was logged, then rests as usual. Cancel, in the 5 s or during the hold, leaves the seconds as they were. Starting during a rest ends the rest.
  - Result: PAss · Notes:
- [x] **HT4** In an Assessment it counts up from 0 after the 5 s, with no sound, vibration or flash. The walk and mobility Exercises have no Start timer (carries have one since #236: TC2).
  - Result: Pass · Notes:
- [x] **HT5** Lock the phone, or switch apps, for part of a hold: on return the seconds are right, with no late beep. Left alone, the screen stays awake.
  - Result: Pass · Notes:
- [x] **HT6** With VoiceOver, the clock reads as "Hold, 0:12 left", each change (Hold, Target reached, Top of the range) is announced, and the buttons behind can't be reached. With Reduce Motion on there's no flash.
  - Result: PAss · Notes:
- [ ] **HT7** (#237) On a planned side plank, Start timer: "Get into position, side 1 of 2", then the countdown and up past it; the button reads Next side. Tap it at, say, 0:38: "Switch sides" for 5 s, then a 0:38 countdown with "Side 1: 0:38" under the name, a beep and vibration at 0, and counting on until Stop. Stop fills in the lower of the two sides (stop side 2 at 0:25: 25 s; past 0:38: 38 s). Cancel on either side leaves the seconds as they were. A plank is still one hold, and the side plank in an Assessment is one hold with no Next side.
  - iOS: Result: · Android: Result: · Notes:

## Guided flow (#200)

On the installed web app on the iPhone, with the silent switch off and the volume up.

- [x] **GF1** Start a Mobility Workout: the flow opens by itself with 10 s to change position, and shows the hold's name, cues, what's next and how far through, readable from the floor. A one-sided hold says "Switch sides", with 10 s between.
  - Result: Pass · Notes:
- [x] **GF2** It beeps (and vibrates on Android) at the start, in the last 3 s and at the end of each side, and nothing but vibration with Sound off. Music in another app carries on. It goes on by itself, with no rest and no RPE.
  - Result: Pass · Notes: It flashes twice in mobility, no flash should happen at all
- [x] **GF3** Pause and Resume keep the time. Skip logs nothing. Lock the phone, or switch apps, mid-hold for a minute: it's paused where it was and nothing is logged. Left alone, the screen stays awake.
  - Result: Pass · Notes:
- [x] **GF4** Walk and mobility: the walk is logged in minutes as before, then the flow opens.
  - Result: Pass · Notes:
- [x] **GF5** After the last hold, the flow offers Back, which repeats it, and Finish, which shows the time taken and the holds done (a hold of two Sets once), and saves. Finish early keeps what's logged; with nothing logged, Save offers to discard.
  - Result: Pass· Notes:
- [x] **GF6** With VoiceOver, the clock reads as "Hold, 0:12 left", each change is announced with the next hold's name, and the buttons behind can't be reached. With Reduce Motion on there's no flash.
  - Result: Pass · Notes:
- [x] **GF7** Back repeats the previous hold, and when it ends there's still one Set for it; leaving before then keeps the old one. Back to a skipped hold logs it. Both go on to the first hold left.
  - Result: Pass · Notes:
- [x] **GF8** Mid-flow, force-quit the app and reopen it: Resume workout opens the flow, paused at the first hold not logged, and Resume sounds as before.
  - Result: Pass · Notes:
- [x] **GF9** Leave timer, log or delete a hold's Set, then Continue holds: it starts at the first hold left, and doesn't go back over the skipped ones.
  - Result: Pass · Notes:
- [x] **GF10** Add a Recovery Exercise (not the walk) to a Manual Workout: Start timer runs both sides and logs its Set with no rest, then returns to the logging screen. The walk has no timer.
  - Result: Pass · Notes:

## Supersets (#96)

A Workout pairs Exercises only when it wouldn't otherwise fit its Length. Pairs form where the Patterns go together (push with pull or hinge, squat with core), never with a one-sided Exercise or a carry. On the simulators, Bodyweight only on Short paired them. The sheet then says "Paired into supersets to fit the time" and shows "Superset with …" under each paired Exercise.

- [ ] **S1** P9's timing check on a paired Workout: start one whose sheet shows at least one superset, note its "About N min", and run it in full with a timer, resting as the timer says and skipping nothing. A pair is timed at Sets × (the longer Exercise's Set + 30 s): does the real time come out within a few minutes of the estimate?
  - Result: · Notes:

## Daily check-in (#92)

- [ ] **C5** 🕒 The next day the check-in is gone: the card is back (if there's a plan) and the Workout is full. Both after a force-quit and with the app left open overnight and brought back to the front (#243).
  - Result: · Notes:

## Recovery Workout (#97)

- [x] **R1** On a real Rest Day, Today shows the "Rest today." card with a "Mobility" link and a "Walk and mobility" link under it. "Walk and mobility" opens the Recovery Workout (a 20-minute walk, then four stretches). The Workout itself has passed from a training day's sheet; only the card hasn't been seen.
  - Result: Pass· Notes:

- [x] **R2** Mobility, from Today and from the plan's sheet: 20 min and Full body are chosen at first; changing either changes the list, and each hold's time and the total show. Start opens a Workout of those holds, and afterwards the same plan is on offer. Opened again, the length and focus are as last chosen and the holds mostly differ.
  - Result: Pass· Notes:
- [x] **R3** The day after hard leg training, Mobility starts with holds for the legs. In airplane mode, after closing the app, it still opens and starts.
  - Result: Pass · Notes:
- [x] **R4** History shows "Mobility · N min" (the time it took) and "Walk and mobility", and neither counts in This Week.
  - Result: Pass · Notes:
- [x] **R5** Before starting Mobility (#199): Swap opens similar holds under the row, and picking one changes the list and the total; Remove takes a hold out; the last hold has no Remove; a hold with nothing to swap to says so. Start opens the changed list.
  - Result: Pass · Notes:
- [x] **RX1** The new Recovery Exercises (#197) are in the library with the other Recovery Exercises, each with a page of cues. With an injury set, Walk and mobility swaps a hold it rules out for another. Without a foam roller in the Equipment Profile, no roller hold is offered. Run after `pnpm seed:exercises` on production.
  - Result: Pass · Notes:

## Units (#126, #148)

- [x] **U1** On a home Equipment Profile with dumbbells but no weights entered, the load stepper moves by 5 lb, or 2 kg once kg is picked.
  - Result: Pass · Notes:
- [x] **U2** A new account's onboarding asks "Weight (lb)". After saving 180 lb in Edit profile, picking kg reads 81.6 kg on Profile, and Edit profile asks "Weight (kg)".
  - Result: PAss · Notes:

## Load Steps (#127)

- [x] **LS2** On a home Equipment Profile with a cable machine selected, the weights stage shows "Cable and machine step (lb)" next to the other equipment, and the step saved there moves the cable targets and stepper.
  - Result: ✅ (phone, 4 Dec) · Notes:

## Bar-and-plates dumbbells (#181)

- [x] **BP1** In Edit profile, at home with dumbbells, choose **Bar and plates** and enter a 4 lb bar × 2, 3 lb × 4 and 5 lb × 4, adding and removing a row on the way. Profile's Equipment reads "Dumbbells (2 × 4 lb bars, 4 × 3 lb and 4 × 5 lb plates)", editing again shows it back, and a goblet squat's stepper goes 12, 13, 14.
  - Result: Pass · Notes:

## PRs (#130)

- [x] **PR1** Beat an Exercise's best with signal and Save workout. While the "Workout saved. New PR: …" toast is up (about 10 s), tap **See workout**: it opens the Workout in History with "New PR · …" under that Exercise.
  - Result: Pass · Notes:

## Jumps (#105)

- [ ] **J2** 🕒 Over a week with "Include jumps" on: the first 2 Workouts have jumps and the rest don't, and the second jump Workout has different jumps from the first. On a Quick Workout the jumps stay, all 3 Sets each, and something else is cut.
  - Result: · Notes:

## Over time

- [x] **P16** 🕒 A new week: open the app on Monday. The plan is built for the new week, with nothing carried over.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [ ] **P17** 🕒 Week after week, do the same Exercises carry on, and do Previous Sets stay useful?
  - Result: · Notes:

## Deload week and the retest (#137)

🕒 In the 5th week of a Block: the week starting 4 Mondays after the Monday of the week the Assessment was done.

- [ ] **DL1** In the deload week, open the Next Workout sheet on Today: the Exercises and Sets are as usual, weighted targets about 10% lighter (on a real dumbbell, plate or stack step), and bodyweight, band and timed targets about 70% of last week's (never under 5 reps or 15 s unless they were already). Below the plan, a "Retake the Assessment" section explains that only the Exercises it tests, and any not done this Block, get new levels, with Start assessment. The wording reads well and doesn't feel pushy.
  - Result: · Notes:
- [ ] **DL2** Dismiss the retest with the ×: it stays gone for the rest of the week. On the Monday after, the plan is back to the usual loads and there's no retest. Or, instead, take it in the deload week: the Results open as usual, and next week an Exercise you trained this Block but the Assessment didn't test keeps the target it had reached.
  - Result: · Notes:

## M7: Weigh-ins, food and water (#161–#168)

Run each offline check (WI6, F4, FL6, TC4) twice: once with airplane mode on before the app opens, and once turning it on with the app already open. Either way, the connection message shows at once, with no spinner first (#171), and the app doesn't call the server while the phone says it has no network.

- [x] **WI4** Log a Weigh-in for an earlier day this week, then another for today: Profile shows the second, dated today, and the rings follow it. Log one for a day last week (when the days offered reach into it): Profile still shows this week's.
  - iOS: Result: · Android: Result: · Notes:
- [x] **WI6** Offline, Log weight's Save shows "Couldn't log your weight" and Profile keeps the weight it had. Back online, logging works. Cancel, and on the iPhone a swipe down, close the sheet at any time, even while Save is loading (#172).
  - iOS: Result: · Android: Result: · Notes:
- [x] **F4** In airplane mode, a search says "Searching for food needs a connection." and nothing breaks; back online, searching again works.
  - iOS: Result: · Android: Result: · Notes:
- [x] **FL6** In airplane mode, open the Food tab (or step to another day): it says logging food needs a connection. With a day already showing, change a portion and Save, or Add a food: a toast says logging needs a connection and nothing was saved, and what you chose stays open to try again. Back online, Save or Add again: it's logged once, with nothing doubled.
  - iOS: Result: · Android: Result: · Notes:
- [x] **SC3** Scan a product Open Food Facts doesn't have (a store's own brand, or something small-batch): Create food opens, saying nothing has the barcode yet. Fill in the name, the serving ("1 bar", 45) and the label's kcal, protein, carbs and fat, leaving fibre empty, and tap Create food: it shows as "From your Saved Foods", opened on its serving with the figures you typed and 0 g fibre. Add it to a meal.
  - iOS: Result: · Android: Result: · Notes:
- [x] **SC4** Scan the same product again: it's found straight away as your Saved Food, without Create food. Search its name: it comes first, marked "Saved food", above the USDA results.
  - iOS: Result: · Android: Result: · Notes:
- [x] **SM1** On the Ideas half, tap "New saved meal", name it and set 2 servings. Scan a packaged food, choose a portion and Add ingredient; scan one nothing has, make it with Create food, and add that too. kcal and protein per serving show and follow each change, and a saved meal is never offered as an ingredient. Save: it opens to log, with servings and no Grams. Add 0.5: the day has one food with its name, and tapping it shows the ingredients at that portion. On Android, the system back leaves the editor for the Food tab. In airplane mode, Save says saving needs a connection and everything stays as typed (#192).
  - iOS: Result: · Android: Result: · Notes:
- [x] **SM2** On a past day, open a meal holding a food and a Saved Meal and tap "Save as meal": New saved meal opens with the food and the Saved Meal's own ingredients, at the portions logged. Change one, remove another, name it, set the servings and Save: the same day shows again, its meal unchanged, and the new Saved Meal is found by search. A meal with nothing logged doesn't offer it (#193).
  - iOS: Result: · Android: Result: · Notes:
- [x] **SM3** Edit a Saved Meal to give it a cooked weight: logging it now offers Grams beside servings. Log 350 g: the day has that share of it, and the Food Entry opens to its ingredients at 350 g. Change the entry to 1 serving and back to grams. Clear the cooked weight: only servings are offered, and the day logged stays as it was. A weight over 100,000 g is refused, saying so (#194).
  - iOS: Result: · Android: Result: · Notes:
- [x] **TC4** In airplane mode, Tell says telling the Coach needs a connection, stops loading at once, and the words stay in the box (#173). Back online, Tell works.
  - iOS: Result: · Android: Result: · Notes:
- [x] **FI6** After 21:00, the idea buttons read "+ Snacks", and a Recent or Saved Food chosen on the Ideas half has Snacks picked for it.
  - iOS: Result: · Android: Result: · Notes:
- [x] **TB2** From Profile's "Exercise library", tap an Exercise: its detail opens. Back (the header's arrow, and on the iPhone a swipe from the left edge; on Android the system back) returns to the library, and again to Profile.
  - iOS: Result: · Android: Result: · Notes:

## Ranges and rings (#189)

- [x] **RR1** On the Food tab, log food until kcal and protein pass through each state, in light and in dark: below, the ring is orange with what's left to the bottom of its range; in range, full and green with the amount and "in range"; over, a red second lap you can tell from the green under it, with how far over. Today's rings show the same, and the Coach's summary agrees with both.
  - iOS: Result: · Android: Result: · Notes:
- [x] **RR2** Log far too much (over twice a target): the red lap is full and goes no further. Fibre, water and the Workout rings stay orange.
  - iOS: Result: · Android: Result: · Notes:
- [x] **RR3** With VoiceOver or TalkBack on, each kcal and protein ring says its state in words: left to be in range, in range, or over the range.
  - iOS: Result: · Android: Result: · Notes:

## Nutrition History (#191)

- [x] **NH1** Tap the Food tab's kcal ring, then go back and tap protein: Nutrition History opens on each. Today's rings still open the Food tab itself. Back (the header's arrow, the iPhone's swipe, Android's system back) returns to the day.
  - iOS: Result: · Android: Result: · Notes:
- [x] **NH2** In light and in dark, this week and one with days below, in range and over: the bars are orange, green and red as those days' rings are, the band and the dotted average are clear behind and over them, and no number overlaps another. Change your Goal: from today the band steps, and the days before keep theirs. Days with nothing logged (or only water) are empty slots, and the average leaves them and today out.
  - iOS: Result: · Android: Result: · Notes:
- [x] **NH3** The arrows go back to the week of your first Food Entry and stop, and forward no later than this week. Tap each bar and an empty slot: its amount, range and state show below. Leave this week open in the background overnight and come back: today has moved on, and after a Sunday it's the new week, with the old one an arrow back.
  - iOS: Result: · Android: Result: · Notes:
- [x] **NH4** With VoiceOver or TalkBack on, each day says its name, amount, range and state, or that nothing is logged. In airplane mode, opening it says it needs a connection; back online, Try again loads it.
  - iOS: Result: · Android: Result: · Notes:

## Day Summary: the receipt (#208)

From 6 to 10 pm in your timezone. Change the phone's time in Settings (turn off automatic time) to reach the edges.

- [x] **DS1** At 5:59 pm Today is as before. Leave the app open and go to 6:00 pm, then bring it back to the front: a "TODAY" receipt sits under the Coach's Nudge, and the rest of Today is unchanged. At 10:00 pm, back to the front again, it's gone.
  - iOS: Result: ✅ (simulator; Mac clock untouched, the phone's zone set with SIMCTL_CHILD_TZ so the real time crossed the edges) Opened at 5:57 pm New York: no receipt. Left open, Home and back at 6:00 pm: the receipt (and, the day being finished, the Tomorrow card) appeared, the rest unchanged. Same at 9:58 pm Noronha, then back to the front at 10:00 pm: gone, Today as before 6 pm. Earlier in Halifax at 6:15 pm the "TODAY" receipt sat under the Nudge with the rest of Today as before · Android: Result: · Notes:
- [x] **DS2** With nothing done and no Rest Day, the receipt says "○ No Workout yet" and "○ No food logged". Log some food: on coming back to Today, Calories and Protein show against their targets, "○" while short, ✅ in range, and ❌ in red with how far over once over ("❌ Calories 3,262 / 2,980 kcal · 132 over"), agreeing with the rings.
  - iOS: Result: ✅ (simulator; phone in America/Halifax via SIMCTL_CHILD_TZ, 6:15–6:35 pm there) "○ No Workout yet" and "○ No food logged"; then "○ Calories 99 / 2,970 kcal", "✅ Protein 150 / 159 g" in green, and once over "212 / 159 g · 21 over" in red, matching the rings. Kcal over (3,262) reads "✅ Calories … · 132 over" in red. Re-checked after the ❌ fix: ✅ (#206, simulator; phone in America/New_York via SIMCTL_CHILD_TZ, 8:31 pm there; food logged through the API, then Home and back) 3,300 kcal / 165 g: "❌ Calories 3,300 / 2,980 kcal · 170 over" in red, "✅ Protein 165 / 160 g" in green, rings "170 kcal over" and "g protein in range". Then 3,630 kcal / 227 g: "❌ Calories … · 500 over" and "❌ Protein 227 / 160 g · 35 over", both red, matching the rings ("500 kcal over", "35 g protein over") · Android: Result: · Notes:
- [x] **DS3** Finish a Workout: the row names it by up to three Muscles with its Sets and time ("✅ Quads, glutes and chest · 10 Sets · 48 min"). Finish a second: they merge into one row. A Mobility Workout alone reads "✅ Mobility · 20 min", and a kept Rest Day "✅ Rest Day". Long names wrap; the numbers stay on one line.
  - iOS: Result: ✅ (simulator) "✅ Hamstrings, glutes and calves · 2 Sets · 1 min" wrapping onto two lines with the numbers on one; a second and a third Workout merged into one row ("4 Sets · 1 min"). Mobility alone "✅ Mobility · 1 min" (finished early); a kept Rest Day "✅ Rest Day". Workouts kept short, so 20 min wasn't seen · Android: Result: · Notes:
- [x] **DS4** The line at the receipt's foot gives tomorrow: rest or the Workout's Muscles, a reason, and tomorrow's kcal and protein. With no Planned Workout (before the Assessment) or a stale one, it's left out.
  - iOS: Result: ✅ (simulator) "Tomorrow: Triceps, front delts and upper back. Shoulders are furthest behind this week. 2,970 kcal · 159 g protein"; after training "Tomorrow: Rest. You've trained today, and this week's Workouts still fit." Left out for an account before the Assessment and with the plan stale after an offline Workout · Android: Result: · Notes:
- [ ] **DS5** In airplane mode, after Today has loaded the day once, the receipt still shows once you finish a Workout offline, counting it; with none finished offline today it hides rather than say "No Workout yet". Open the app fresh in airplane mode: no receipt. In light and dark, the receipt reads clearly.
  - iOS: Result: ✅ (simulator, partial) Offline approximated by refusing the API's connections (a proxy), not airplane mode: the day loaded but History refused → no receipt; finished a Workout → receipt counting only it ("1 Set · 0 min"); back online it merged with the rest. Fresh open with the API refused: no receipt. Clear in light and dark. Real airplane mode not run · Android: Result: · Notes:

## Day Summary: the finished day (#209)

From 6 to 10 pm in your timezone, as for #208. The day is finished once you've trained (Mobility and Walk and mobility included) or kept a recommended Rest Day, and kcal is in range or over. Protein never decides it.

- [ ] **DF1** Train, and log food short of the kcal range: Today is as in DS1, with the Nudge, "Done for today." and the links. Log enough food to reach the range and come back to Today: a big "TOMORROW · <day>" card now leads under the rings, with "Rest." or tomorrow's Workout's Muscles, the reason, "Eat … kcal · … g protein" and "See the next Workout ›", and the "TODAY" receipt under it with no tomorrow line. The Coach's Nudge, the Workout card, Mobility and Walk and mobility are gone; Tell the coach, This week, "Start manual workout" and Last workout stay where they were.
  - iOS: Result: ✅ (simulator) Trained and short: Nudge, "Done for today." and links. In range: "TOMORROW · FRIDAY", "Rest.", the reason, "Eat 2,970 kcal · 159 g protein", "See the next Workout ›", the receipt under it with no tomorrow line; Nudge, Workout card, Rest between Sets, Mobility and Walk and mobility gone; This week, Start manual workout and Last workout stay. Tell the coach not seen (no GEMINI_API_KEY in the dev API) · Android: Result: · Notes:
- [x] **DF2** On a recommended Rest Day with nothing done, reach the kcal range: the day finishes the same way, with "✅ Rest Day" in the receipt and "Rest today." gone. With kcal in range and protein short, it's still finished; with kcal over, too.
  - iOS: Result: ✅ (simulator) Account trained Mon and Wed, so Thursday is a recommended Rest Day: kcal 2,862 in range with protein 143 / 160 short → finished, "✅ Rest Day" in the receipt, Tomorrow card leads; still finished at 3,262 kcal (over) · Android: Result: · Notes:
- [x] **DF3** Tap "See the next Workout ›": the Planned Workout sheet opens on the next Workout's Exercises, as from the Workout card. Close it: Today is as it was.
  - iOS: Result: ✅ (simulator) Opens the "Next Workout" sheet on its Exercises; closed by dragging down, Today as it was · Android: Result: · Notes:
- [ ] **DF4** With no Planned Workout or a stale one (a Workout finished in airplane mode), a finished day shows the receipt alone in the Nudge's place, with no Tomorrow card. Start a Workout on a finished day: "Keep going." still shows. At 10 pm, back to the front, Today is as it was before 6 pm. In light and dark, the card and receipt read clearly and a three-Muscle name wraps without overlapping.
  - iOS: Result: ✅ (simulator) Stale plan after a Workout finished with the API refused (stand-in for airplane mode): the finished day showed the receipt alone in the Nudge's place, no Tomorrow card. A Workout started on a finished day: "Keep going." shows. At 10:00 pm (phone in America/Noronha) back to the front: Today as at 5:57 pm. Card and receipt clear in light and dark; "Front delts, triceps and abs." wraps without overlap · Android: Result: · Notes:

## Weekly Streak (#207)

Needs an account onboarded at least two weeks ago, with History behind it.

- [x] **WS1** In light and in dark, This week shows "🔥 N-week streak" under the day circles, where N is the weeks in a row since your first whole week (the week you onboarded counts when you onboarded on its Monday) with at least one fewer Workout than your days per week, Mobility and Walk and mobility included. This week adds to it only once it reaches the number; on a Monday with nothing done yet the streak is still there. With no streak, nothing shows, not "0-week streak". Both phones show the same N.
  - iOS: Result: ✅ (simulator, partial) "🔥 2-week streak" (weeks of 9 and 16 Nov; onboarded Wed 4 Nov, so that week skipped); an account onboarded on Monday 19 Oct shows 5 then 6, its first week counted. This week added only once it reached 2 of 3. None for an account onboarded this week. Light and dark fine. History seeded through the API at past times on a movable API clock. Monday-with-nothing and both phones not run · Android: Result: · Notes:
- [x] **WS2** Finish the Workout that brings this week to the number: once Today is back, N goes up by one. In airplane mode the streak is gone (only Pending Workouts are known), and back online it returns. Change your days per week in Profile: past weeks are judged again with the new number.
  - iOS: Result: ⚠️ (simulator) Finishing the 2nd Workout of the week took it from 2 to 3 once Today was back. API refused (stand-in for airplane mode): streak gone, "Last week ›" alone; back: returns. Profile has no way to change days per week on this build (read-only row), so changed through PATCH /user: at 5 days the past weeks fail and it reads "1-week streak" · Android: Result: · Notes:

## Week Summary card (#210)

Needs a Sunday evening, both phones signed in to the same account, and the iPhone and the Android phone both closed beforehand. While building, `DEV_NOW=<ISO time> pnpm --filter @fit/mobile web:signed-in` starts the API's clock there, and Playwright's `page.clock.install` does the browser's (docs/agents/workouts.md, "Running things").

- [x] **WC1** Before 6 pm on Sunday, open the app: Today has no Week Summary card. Send it to the background and bring it back after 6 pm: the card is on Today, under the rings and above every other card (above the Tomorrow card when there is one). In light and in dark it shows a ring of Workouts done against planned, "Last week", the week's dates and "🔥 N-week streak" (left out with no streak), then bars for Workouts, Calories, Protein and Weekly Budget. A week with no food logged has no Calories or Protein bar, and one with no Workouts no Weekly Budget bar. In your first, part week it reads "Your first week", with fewer Workouts planned.
  - Result: ✅ (phone, 4 Dec) · Notes: Earlier on the simulator, partial; Thursday, not Sunday) The unseen week of 16 Nov showed on Thursday under the rings, above the Nudge and above the Tomorrow card; ring, "Last week", "16 Nov – 22 Nov · 🔥 2-week streak", bars for Workouts, Calories, Protein, Weekly Budget, in light and dark. No food → no Calories/Protein bars; no Workouts → no Weekly Budget bar; part first week reads "Your first week", 1 of 2. Before/after 6 pm on Sunday not run
- [x] **WC2** With the card up, go to Food and History and back to Today: it's still there. Send the app to the background and bring it back: it's gone, and it doesn't come back however often the app is opened that week.
  - iOS: Result: ✅ (simulator) Still there after Food and History; gone after Home and back; never back across several force-quits and reopens · Android: Result: · Notes:
- [ ] **WC3** Across both phones: after WC1 on the iPhone, open the app on the Android phone (after 6 pm on Sunday, or any day that week): no card. Next Sunday, do it the other way round, Android first.
  - iOS: Result: ⏭ (simulator) One simulator only. Approximated: after it was seen, a cold start (forgets what it saw) asked the API, which answered seen, so no card · Android: Result: · Notes:
- [ ] **WC4** In airplane mode on a Sunday after 6 pm (or later in the week, before the card has been seen), open the app: no card. Turn airplane mode off and bring the app back to the front: the card shows, so the offline open didn't count as seen. If you opened it on Monday instead, the card is still the week just ended.
  - iOS: Result: ✅ (simulator, Thursday) Cold open with the API refused (stand-in for airplane mode): no card; API back and the app brought to the front: card shows, so the offline open didn't count. Monday not run · Android: Result: · Notes:

## Week Summary screen and Last week (#211)

Needs a week with Workouts, food, a Weigh-in and Check-ins, and for WS4 the deload week (the 5th week of the Block, counted from the Monday of the Assessment's week). Light and dark for each.

- [x] **WS1** Tap the Week Summary card: the Week Summary screen opens (prototype variant B), with the week's dates, the Coach's sentence ("A full week, and two PRs.") and the line under it, then tiles for Workouts, the streak, kcal and protein a day, the change since the last Weigh-in, and Readiness against the week before. Back returns to Today.
  - iOS: Result: ✅ (simulator) Card's "See your week ›" opens it: "16 NOV–22 NOV", "A full week, and 12 PRs.", "Every Workout done, calories under on average, and 1.3 lb down.", tiles 3/3, 🔥 2, 2,774 kcal, 166 g, −1.3 lb, Readiness 13.3 · ↑ 3.3. Back returns to Today. Light and dark · Android: Result: · Notes:
- [ ] **WS2** Under the tiles: "Weekly Budget · N of M met" with a chip for each Muscle short of it ("Calves 2/5"), then Progress with each PR ("⭐ PR · …" over what it beat) and each Exercise whose Working Level moved ("↑ 44 lb × 10", or "↓ back to … , missed twice"), then a bar for each day's kcal: green in range, orange under, red over, none on a day with no food logged. Weights are in your unit: switch kg and lb on Profile and open it again.
  - iOS: Result: ✅ (simulator, partial) "Weekly Budget · 7 of 9 met" with "Quads 9/14", "Hamstrings 9.5/14"; PRs with what they beat; ↑ moves ("↑ 17.5 lb × 12" → "↑ 8 kg × 12" after switching to kg); day bars red over, orange under, green in range, none on Sunday. No ↓ move in the seeded week, so that wasn't seen · Android: Result: · Notes:
- [ ] **WS3** On Today from Monday to Sunday before 6 pm, This week has "Last week ›" at the right of the streak row (with no streak, on its own). It opens the screen for the week before. From 6 pm on Sunday it opens the week just ended, as the new card does, and still does once the card has gone. It isn't there in the week you onboarded until 6 pm on its Sunday.
  - iOS: Result: ✅ (simulator, partial; Thursday) "Last week ›" right of the streak row opens 16–22 Nov, still there after the card went; with no streak it's alone; absent for an account onboarded this Tuesday. Sunday 6 pm switch-over not run · Android: Result: · Notes:
- [x] **WS4** In the week after a deload week, open "Last week": the screen says "DELOAD WEEK" over the dates and "A deload week, lighter on purpose.", and the Weekly Budget reads "Deload: lighter on purpose" with no Muscles listed as short. The card's Weekly Budget bar says the same.
  - iOS: Result: ✅ (simulator) Account assessed in the week of 19 Oct through the API on a movable clock, so 16–22 Nov was its deload week: "DELOAD WEEK · 16 NOV–22 NOV", "A deload week, lighter on purpose.", "Deload: lighter on purpose" with no Muscles; the card's bar says the same. Light and dark · Android: Result: · Notes:
- [ ] **WS5** A week with no Weigh-in and no Check-ins has no Weigh-in or Readiness tile, and one with no food logged no kcal or protein tile and no "Calories each day". A week with nothing logged at all says "A quiet week." In airplane mode the screen says it needs a connection, with Try again.
  - iOS: Result: ✅ (simulator) No Weigh-in, Check-ins or food: no Weigh-in, Readiness, kcal or protein tiles and no "Calories each day"; nothing logged: "A quiet week." With the API refused (not airplane mode) it says "Fit Coach isn't answering, so the Week Summary can't load just now" with Try again, which loads it once back; the no-connection wording wasn't seen · Android: Result: · Notes:

## Today polish (#213)

Needs an account with History, and for TP3 and TP4 a Weekly Streak of at least 1. Light and dark for each. Supersedes the streak pill in WS1 (#207) and WS3's "right of the streak row" (#211).

- [x] **TP1** At the bottom of Today, the last Workout is one row: "Last workout · Chest, back and quads · Yesterday ›", named by up to three of its most-credited Muscles as the Day Summary names it, with "Today", "Yesterday", the weekday within the week, then the date. A Mobility Workout reads "Mobility", a Walk and mobility "Walk and mobility". No Time, Sets, Volume, Exercise rows or "See History" under it. A long name wraps rather than running under the chevron.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **TP2** Cold start, without opening Progress first. Tap the row: the Workout's detail opens over the tabs, the same screen History opens for it, and Back (or the edge swipe) returns to Today. The Progress tab then opens on Progress, not on the Workout. The same from a PR's "See workout ›" and the upload toast's "See workout". Finish a Workout in airplane mode: the row names it, with "Waiting to sync" under it, and tapping it opens its detail with the waiting note. Force-quit with no Pending Workout and open the app in airplane mode: "Your last Workout needs a connection." A new account with no Workout still reads "Nothing yet. Your last Workout shows here once you finish one."
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **TP3** With a Weekly Streak of N, "🔥 N" is at the right of the row with today's date at the top of Today, the same N as the Week Summary's streak tile. Tapping it does nothing. VoiceOver / TalkBack reads it as "N-week streak". With no streak (0), or in airplane mode, nothing is there and the date stands alone.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **TP4** This week has no "🔥 N-week streak" any more. "Last week ›" is still there on its own, a plain link on the left with no grey row around it, and opens the week before's Week Summary. The Week Summary card and screen still show the streak as before.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [ ] **TP5** Log a Set and let the rest run out, with Sound on (the switch now shows on the phones, #242) and the silent switch off: it beeps and vibrates at 3, 2, 1 and 0, higher and longer at 0, and the screen doesn't flash. Again with the rest minimised to the bar: no flash. With music playing in another app, the music carries on under the beeps.
  - Result: · Notes:
- [ ] **TP7** (#242) On the iPhone with the silent switch on, rest to the end: it vibrates but doesn't beep. With Sound off, it doesn't beep either way. A hold reaching its target and the guided flow's cues beep the same way.
  - Result: · Notes:
- [x] **TP6** Start a hold with a target on the hold screen, and run a Mobility Workout's guided flow: as a hold reaches its target, the screen still flashes (not with reduced motion on), beeps and vibrates.
  - Result: ✅ (phone, 4 Dec) · Notes:

## Progress tab and weight trend (#216)

Needs an account with several weekly Weigh-ins over a few months (the dev account's History seeded through the API, or yours), and one new account with only its onboarding Weigh-in. Light and dark for each, in lb and in kg.

- [x] **PG1** The third tab reads "Progress" with a chart icon. The first time it opens on Progress, with "Progress | History" at its top. Choose History, leave the tab, force-quit and reopen: it opens on History. Choose Progress again and it stays on Progress the same way.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **PG2** History under the switcher works as before: the weeks and their rings, Weekly Volume bars, scrolling and older weeks loading at the bottom, "Waiting to sync" on a Pending Workout. Tapping a Workout opens its detail over the tabs and Back returns to the tab, still on History. From Today, a PR's note and the Last workout row open the Workout's detail and Back returns to Today (TP2). Scrolled down, nothing shows between the Progress | History switcher and the content under it.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **PG3** Progress shows "Weight trend" with the change since the first Weigh-in and over the last 4 weeks ("−1.3 lb", with a real minus), then 3 months | 6 months | All on All, then a dot for each Weigh-in and a line through each week's average (#233), months along the bottom and weights on the right, matching your Weigh-ins in your lb or kg setting. Switch the unit in Profile: the chart follows.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [ ] **PG4** Tap a point: it fills in and the panel under the chart shows its date and weight ("Wed 9 Sep", "175 lb"), fitting those two lines with no empty space under them (#244), and the page doesn't move. Tap near, but not on, another: that one is chosen. VoiceOver / TalkBack reads each point as its date and weight, and not the chart's lines or numbers.
  - Result: · Notes:
- [x] **PG5** 3 months and 6 months show only the Weigh-ins since then, the line starting at the left edge; a range with none says "No Weigh-ins in the last 3 months". All shows them all again.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **PG6** The new account with one Weigh-in reads "Your trend shows after 2 Weigh-ins". Log a Weigh-in in a later week (or a past day of last week) and come back: the chart shows both, in their own weeks; a second Weigh-in the same day replaces the first (#233).
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **PG7** With the chart loaded once, turn on airplane mode, force-quit and reopen on Progress: "No connection. Showing your charts as they last loaded." over the same chart, with Try again. With the Mac's API stopped instead: "Can't reach Fit Coach. …". Sign out, sign in as another account without opening the tab, turn on airplane mode, then open Progress: none of the first account's chart, and "The weight trend needs a connection."
  - Result: ✅ (phone, 4 Dec) · Notes:

## Assessment results leave Today (#218)

Needs an account that has just done its Assessment Workout, with nothing logged since, and History scrolled far enough back for an older Assessment Workout in AR4 (or a second Assessment done since). Light and dark for each.

- [x] **AR1** Right after the Assessment Workout uploads, Today shows "Assessment results ›" and it opens the results, Working Levels included. Leave and come back: still there.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **AR2** Finish any other Workout (a Planned one, a Manual one, a Recovery Workout): back on Today, "Assessment results" is gone, and stays gone once it syncs. Again with a past Workout logged for a day before the Assessment: it goes too. In airplane mode, a Workout still Pending ends it as well.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **AR3** With the results still on Today, dismiss them (×): they stay gone after leaving Today and force-quitting.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **AR4** Open the Assessment Workout in History: "Assessment results ›" sits under Volume, Sets and Time and opens that Assessment's results. For an older Assessment, its tests show and no Starting Working Levels. Back returns to the Workout. A Workout that isn't an Assessment Workout, or one still waiting to sync, has no such link.
  - Result: ✅ (phone, 4 Dec) · Notes:

## Strength graph (#219)

Needs an account with Workouts over a few months: weighted, bodyweight and timed Exercises, a weighted Ballistic one (kettlebell swings), a carry, a ladder's easier then harder variant (push-ups, then decline push-ups), and a Workout older than 8 weeks (the dev account's History seeded through the API, or yours). Some Working Level moves since M12 shipped, ideally a deload week. Light and dark for each, in lb and in kg.

- [ ] **SG1** Under the weight trend, "Strength" opens on the Exercise you did most recently. The picker lists every Exercise you've logged Sets on, most recent first, with no carry. Pick another, scrolled down to the graph: its graph shows where the last one was, with no jump in the page. Scrolled to the bottom, switch between an Exercise with Assessment dots and one without (a longer and a shorter hint under the chart): the page doesn't move. Leave the tab, force-quit and reopen: it opens on the one you picked. A reps or seconds graph's axis is in whole numbers, even with best Sets of 5 and 6 (#245).
  - Result: · Notes:
- [x] **SG2** A weighted Exercise reads "Best estimated max from each Workout" with a point per Workout, matching your best Set of 12 reps or fewer by Epley; each PR's Workout is higher than every point before it. A bodyweight one reads "Most reps in a Set", a timed one "Longest Set in seconds", kettlebell swings "Heaviest load for 8 reps". Switch the unit in Profile: the values on the right follow.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **SG3** Tap a point: the panel shows its Set and date ("100 kg × 5 · 3 Dec") and "Open Workout", which opens that Workout's detail; Back returns to Progress. Tapping a point, a deload bar or empty space never moves the page: the panel keeps its height. Again with a point from a Workout older than 8 weeks: its detail opens too, not "This Workout isn't in your History."
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **SG4** An Exercise whose Working Level has moved since M12 shows it as a dashed stepped line, stepping where it moved, running to today; in a deload week it dips for that week and comes back up the Monday after, unless it moves again in the week after (a retest the next day, say): then it goes straight from the dip to that move, with no one-day spike. A Workout's move the day before a retest (the new Block's first Workout, done before the retest) isn't drawn either: the line goes straight to the retest's level. An Exercise with no logged moves has no line, and the hint under the chart doesn't mention one.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [ ] **SG5** The harder ladder variant has its own graph, reading "Moved up from Push-up on 3 Dec" with the date of its first Workout; the easier one's graph has only its own points. An Exercise with one Workout shows its single point.
  - iOS: Result: · Android: Result: · Notes:
- [x] **SG6** 3 months | 6 months | All work as on the weight trend, the Working Level line held from the range's left edge.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **SG7** With the graph loaded once, turn on airplane mode, force-quit and reopen on Progress: the same Exercise's graph under the banner. Pick an Exercise never opened online: "This Exercise's graph needs a connection." Sign out, sign in as another account, airplane mode, open Progress: none of the first account's graph, and "The strength graph needs a connection."
  - Result: ✅ (phone, 4 Dec) · Notes:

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

- [x] **MT1** Progress shows "Measured TDEE" between the weight trend and the strength graph. Not yet: "Needs 4 Weigh-ins and 3 weeks of food: 1 of 4 so far" for the new account; "…: 14 of 21 days so far" for 2 weeks; "Needs food logged on 17 of 21 days: 15 so far" (its own numbers) for the lapsed logger; each with "Until then your targets start from your Activity Level's estimate, 2,406 kcal a day." under it. In use: "Your data: 2,700 kcal a day", with "Your targets are moving to it, 150 kcal a week: they start from 2,556 now." the first week and "Your targets start from it, in place of your Activity Level's estimate of 2,406." once landed. Too far: "Your data gives 1,650 kcal a day, too far from the estimate to trust yet". The numbers read in the phone's locale ("2,700").
  - Result: ✅ (phone, 4 Dec) · Notes:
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

## When the server isn't answering (#170, #174)

Needs the phone online with the API stopped, or the server otherwise unreachable while the phone has a network.

- [x] **NA1** With the app already open, stop the API, then search for a food, Save a food's portion and Log weight. Each stops loading within 15 s and says "Fit Coach isn't answering. Check your connection, or try again in a minute.", not that it needs a connection. Today, the Food tab and History say Fit Coach can't be reached, not "No connection". Start the API again: everything works without restarting the app.
  - iOS: Result: ✅ reload on coming to the front (#206, simulator; offline approximated by a proxy in front of the in-memory API refusing every connection, the simulator's network up) Cold-started Expo Go with the API unreachable: Today showed "Can't reach Fit Coach. Workouts save on this phone until it's back.", "The rest of this week needs a connection" and "Your last Workout needs a connection", no rings data. API restored, then Home and back without switching tabs: within ~1 s Today had the rings, the Day, the receipt (phone at 8:30 pm New York via SIMCTL_CHILD_TZ), the week card and the Last Workout from History. Requests on coming back: GET /user, /week-summaries/latest, /assessments/latest, /workouts?limit=20, /days/today (twice), /tell-the-coach, POST /planned-workouts/current (twice), plus PATCH /user and PUT /week-summaries/…/seen the first time. Done twice (Settings app as the background, then the Home button), same result. The NA1 search/Save/Log weight steps weren't redone here · Android: Result: · Notes:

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

## Weigh-ins on any day (#233)

Needs an account a few weeks old with Weigh-ins (yours, or the dev account seeded through the API on `DEV_NOW`), in lb and in kg. While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **WD1** Log a Weigh-in today, then one for yesterday, then one for two days ago, each with a different weight. Profile shows today's, and the rings follow it, whichever was logged last. On Progress, the weight trend has a dot for each, and the line passes through the week's average (with three dots in one week, between them, not through the lowest). Log today's again with another weight: its dot moves, and there's still one for today.
  - iOS: Result: ✅ (simulator, Expo Go, light) Three Weigh-ins in one week at different weights: three dots, the line through their average, not the lowest; Profile, the rings, the headlines and the rate followed. Re-logging today moved its dot, still one for today. · Android: Result: · Notes:
- [x] **WD2** The weight trend's "since your first week" and "over the last 4 weeks" read from the weekly averages: weigh in light one morning, and the headlines move by that day's share of its week's average, not the whole drop. Tap a dot: its own date and weight, as before. VoiceOver / TalkBack reads each dot, not the line.
  - Result: ✅ (phone, 4 Dec) · Notes:
- [x] **WD3** On the Weigh-in Day with no Weigh-in this week yet, Today asks for one. Log one on an earlier day this week instead (with the Weigh-in Day later in the week): on the Weigh-in Day, Today doesn't ask. On another day of the week, Today never asks, though logging still works from the Food tab or Profile.
  - iOS: Result: ✅ (simulator, Expo Go, light) Weigh-in Day Wednesday with no Weigh-in this week: Today asked ("Log this week's weight"). With Monday's logged: no ask on the Wednesday. Weigh-in Day Friday, on the Wednesday: no ask. · Android: Result: · Notes:
- [x] **WD4** The Week Summary screen for a week with several Weigh-ins shows the change in the week's average "since the week before", and the Coach's sentence uses the same number. Log weight's sheet reads "another Weigh-in the same day replaces it". The Measured TDEE card, for an account short of data, reads "Needs a Weigh-in in 4 weeks and 3 weeks of food: N of 4 so far", where N counts weeks, not Weigh-ins.
  - iOS: Result: ✅ (simulator, Expo Go, light) The Week Summary's "since the week before" and the Coach's sentence use the week's average; the sheet and the Measured TDEE card read as written. · Android: Result: · Notes:

## The Goal Check card (#228)

Needs an account with a Weigh-in in each of the last 3 weeks (yours, or the dev account seeded through the API on `DEV_NOW`), and one missing a week, in lb and in kg. While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **GC1** Progress opens with the Goal Check card above the weight trend: the verdict in large type ("On track" in green; "Slower than planned", "Faster than planned" or "Going the wrong way" plain), then the rate against the Target Rate ("−0.73% a week · aim −0.5 to −1.0%", two decimals where the rate has them; "aim within ±0.25%" for recomp and athletic). Weigh in a few times to move the rate across an edge of the band: the verdict follows on the next visit.
  - iOS: Result: ✅ (simulator, Expo Go, light) "On track" in green, "−0.73% a week · aim −0.5 to −1.0%". ⚠️ The rate shows two decimals where it has them (−0.73%, −0.89%), not one as the check's "−0.7%"; `percent()` in progress/goal-check.ts does this on purpose, so the check's examples need updating, not the code. · Android: Result: · Notes:
- [x] **GC2** With no Weigh-in in one of the last 3 weeks, the card has no verdict and reads "Weigh in every week to see if you're on track: none in the week of 16 Nov", naming the earliest such week's Monday. Log a Weigh-in late for that week: the card gives a verdict.
  - iOS: Result: ✅ (simulator, Expo Go, light) "…none in the week of 16 Nov". A late Weigh-in for that week (logged through the API, as the app only reaches 7 days back) brought the verdict. · Android: Result: · Notes:
- [x] **GC3** The weight trend shades the Target Rate from 4 weeks before the latest Weigh-in, on to today, widening from where the line through the Weigh-ins was that day, with "Shaded: your Target Rate over the 4 weeks to your latest Weigh-in, and on to today." under the chart. For lose_fat it slopes down, build_muscle up, recomp level. On 3 months and All it's the same band; the value axis takes it in. Dark and light themes both show it faintly behind the dots.
  - iOS: Result: ✅ (simulator, Expo Go, light) The band slopes down for lose_fat, up for build_muscle, level for recomp, with the line under the chart. Dark checked on lose_fat: the band shows, faintly. · Android: Result: · Notes:
- [x] **GC4** Profile shows the Target Rate under the Goal, in the unit chosen: "Lose 0.5–1% a week: 0.9–1.8 lb at your weight" at 80 kg in lb, "0.4–0.8 kg" in kg, "Hold steady within ±0.25% a week" for recomp. Offline, the card and band show as they last loaded under the Progress banner, and with nothing kept the card reads "The Goal Check needs a connection."
  - iOS: Result: ✅ (simulator, Expo Go, light) "Lose 0.5–1% a week: 0.9–1.9 lb at your weight" at 188.5 lb, "0.4–0.9 kg" in kg; build_muscle "Gain 0.1–0.5% a week: 0.1–0.4 kg"; recomp "Hold steady within ±0.25% a week: ±0.2 kg". Offline not checked. · Android: Result: · Notes:

## The Goal Check in the Week Summary (#230)

Needs an account with a Weigh-in in each of the 3 weeks up to a week whose Week Summary is shown, and another account (or an earlier week) with one of those weeks missing. While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **GW1** With a verdict, the Week Summary card on Today ends with a fifth row, "Goal Check", reading the verdict and rate ("On track · −0.73% a week"), its bar full and green for on track, amber for slower or faster than planned, red for the wrong way. The Week Summary screen's Coach's sentence ends with it ("A full week, and on track: 0.73% down a week.") and a tile after the weight change reads "−0.73%" over "a week · on track".
  - iOS: Result: ✅ (simulator, Expo Go, light) Goal Check row green for on track, amber for slower than planned; the screen's tile and sentence match. · Android: Result: · Notes:
- [x] **GW2** Without a verdict (one of the week's last 3 weeks has no Weigh-in), the card has its four rows only, the screen no Goal Check tile, and the sentence reads as before ("A full week."). Today shows nothing else new.
  - iOS: Result: ✅ (simulator, Expo Go, light) No row, tile or Goal Check sentence with a week missing. · Android: Result: · Notes:
- [x] **GW3** Log a Weigh-in late for the missing week and open the Week Summary again from "Last week": the row, tile and sentence appear. A Weigh-in after the week's Sunday doesn't change that week's verdict.
  - iOS: Result: ✅ (simulator, Expo Go, light) After a late Weigh-in the screen, opened again, shows the row, tile and sentence; Weigh-ins after the Sunday don't change the verdict. Today's card stays as first shown, by design (#206). · Android: Result: · Notes:

## Waist and Body Fat (#227)

Needs an account with Weigh-ins over at least 5 weeks, in lb and in kg (Profile's "Weights in"). While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **WB1** Open Log weight with "Weights in" lb: under the weight are Waist (optional), in inches, with "At your navel, relaxed, tape level", and Body fat (optional), in %. Log 34 in and 18.5%, then switch to kg: the Waist chart's dot for that day reads 86.4 cm, and back in lb, 34 in. Log one in kg at 86.5 cm.
  - iOS: Result: ✅ (simulator, Expo Go, light) 34 in reads 86.4 cm in kg and 34 in back in lb. · Android: Result: · Notes:
- [x] **WB2** Out of range is refused with a message under its field, the rest kept: 15 in ("Must be 16 in or more"), 201 cm ("Must be 200 cm or less"), 2.9% ("Must be 3% or more"), 61% and 18.25% ("To one decimal, such as 18.5"). Leaving both blank saves the weight alone, as before.
  - iOS: Result: ✅ (simulator, Expo Go, light) "Must be 16 in or more", "Must be 3% or more", "To one decimal, such as 18.5", the rest kept. The first Save tap after dismissing the keyboard didn't register once. · Android: Result: · Notes:
- [x] **WB3** On an account that never entered either, Progress is as it was: no Waist or Body fat chart. With one Waist, still none; with a second, the Waist chart shows under the weight trend, and the Body fat chart under that once it has 2. Each headlines its change "over the last 4 weeks", the line through its readings in the 28 days to the latest Weigh-in, once 2 of them are at least 14 days apart (in in or cm, and in %), and tapping a dot shows its date and value. A second Weigh-in the same day without a Waist takes that day's Waist off the chart.
  - Result: ✅ (phone, 4 Dec) · Notes:

---

## Waist, Body Fat and strength in the Goal Check (#229)

Needs accounts with a Weigh-in in each of the last 3 weeks, Waists and Body Fats at least 14 days apart within the last 4 weeks, and Workouts with the same Exercises in the 4 weeks before and the 4 weeks to the latest Weigh-in: one on recomp, one on athletic, one on build_muscle (Goals change through `PATCH /user`). While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **GS1** Recomp, weight steady: with the Waist down, the card reads "On track: weight steady, Waist down 1.5 cm" (inches in lb), adding "Body Fat down 1.2%" and "7 of 9 Exercises up" when they improved; with nothing improved, "On track: weight steady, Waist and strength not moving yet". Log a Waist up a few cm: "Going the wrong way: weight steady, but Waist up 1 cm". Log a Body Fat down as well: back to On track, naming both. Under the headline, the card lists only the signals it doesn't already name ("Body Fat steady" under "On track: weight steady, Waist down 1.5 cm"), none when it names them all. The Waist chart's "over the last 4 weeks" is the same number the card gives.
  - iOS: Result: ✅ (simulator, Expo Go, light, re-run on 2726a9b) Waist and Body Fat down: "On track: weight steady, Waist down 1.6 cm, Body Fat down 1.2%" and nothing under the rate. Body Fat steady: "On track: weight steady, Waist down 1.6 cm" with "Body Fat steady" under it. Waist up: "Going the wrong way: weight steady, but Waist up 1.8 cm" with "Body Fat steady" under it. The repeated lines are gone. · Android: Result: · Notes:
- [ ] **GS2** Athletic: the same, but strength leads: "On track: 7 of 9 Exercises up, weight steady". A deload week's lighter Sets don't count an Exercise down, and carries and Jumps aren't counted.
  - iOS: Result: ⏭ Needs Workouts for the strength signal; none were seeded. · Android: Result: · Notes:
- [ ] **GS3** Build_muscle: the verdict on weight with the strength signal, "On track: +0.3% a week, 7 of 9 Exercises up, 1 down"; a Body Fat going up changes nothing. Lose_fat's card is the weight verdict alone.
  - iOS: Result: ⏭ Needs Workouts for the strength signal; none were seeded. · Android: Result: · Notes:

## The calorie offer after 3 weeks off track (#231)

Needs an account whose targets start from Measured TDEE (Profile's Targets), with a Weigh-in every week and food logged on most days, whose weight has been off track the same way for the 3 Week Summaries up to a week (holding steady on build_muscle is slower than planned), and another account still on the Activity Level's estimate. While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **CO1** Open that week's Week Summary: under the other cards, a "Calories" card asks "You've hit your calories and gained slower than planned for 3 weeks. Raise your target by 5%, to 3,090 kcal a day from tomorrow?" with Accept and Not now; the kcal is tomorrow's target, today's maintenance on Profile's Targets at the new percentage, not the Targets card's "burn" for that week. The account on the estimate gets an "Off track" card instead, "Your Daily Targets will correct themselves once there's 4 weeks of data.", with no buttons; with food over on many days it says so ("You were over your calories on 10 days in 21. …").
  - iOS: Result: ✅ (simulator, Expo Go, light, re-run on 2726a9b) "You've hit your calories and gained slower than planned for 3 weeks. Raise your target by 5%, to 3,540 kcal a day from tomorrow?" with Accept and Not now; tomorrow's target is 3,540 (115% of Profile's 3,080). The account on the estimate: "Your Daily Targets will correct themselves once there's 4 weeks of data." (API), no offer. Food-over wording not checked. · Android: Result: · Notes:
- [x] **CO2** Tap Accept: the card reads "Accepted: 115% of maintenance, 3,090 kcal, from the day after" and the buttons go. Today's targets are as they were; tomorrow's kcal target is the offered one; Nutrition History's past days are unchanged. Profile, under Targets, shows "Calories 115% of maintenance, from 110%", wrapping like the rows above it, with Reset on its own line under it. The weeks after show no offer until 3 more weeks off track.
  - iOS: Result: ✅ (simulator, Expo Go, light, re-run on 2726a9b) "Accepted: 115% of maintenance, 3,540 kcal, from the day after", buttons gone; today stayed 3,390, tomorrow 3,540 (API, clock a day on). The Week Summary otherwise unchanged (verdict, Targets line +160). Profile: "Calories 115% of maintenance, from 110%" on one line like the rows above, Reset on its own line under it. The weeks-after wait not checked. · Android: Result: · Notes:
- [x] **CO3** On another account (or a later offer), tap Not now: the card reads "Not now", nothing on Profile changes, and opening the Week Summary again on the other phone shows it answered, with no buttons.
  - iOS: Result: ✅ (simulator, Expo Go, light) Not now on a second account: the card reads "Not now", Profile unchanged (no Calories row). Second phone not available. · Android: Result: · Notes:
- [x] **CO4** On Profile, tap Reset beside Calories: the row goes and today's kcal target is back to the Goal's own percentage. Accept a step again, then change Goal: the Calories row goes too.
  - iOS: Result: ✅ (simulator, Expo Go, light) Reset removed the row. Accepted again on a third account, then changed Goal through Edit profile: the Calories row went. · Android: Result: · Notes:

## Goal Weight (#232)

Needs a lose_fat or build_muscle account with a Goal Check verdict (a Weigh-in in each of the last 3 weeks) whose rate is heading somewhere at 0.1% a week or more, in lb on one phone and kg on the other, and a recomp or athletic account. For the reached offer, set the Goal Weight to just past the latest week's average. While building, `pnpm --filter @fit/mobile web:signed-in` shows the same screens.

- [x] **GT1** On Profile, under the Goal's Target Rate line, a "Goal Weight" row reads "Not set". Tap it, enter a weight in your unit and Save: the row shows it as entered ("165 lb"). Open it again and Save unchanged: it still reads the same. Clear removes it. The recomp or athletic account has no Goal Weight row. Losing fat, a Goal Weight below your weight lowers today's protein target to 2.0 g per kg of it; a higher one leaves it.
  - iOS: Result: ✅ (simulator, Expo Go, light) "Not set"; 78.5 → "78.5 kg", 190 → "190 lb"; reopened and saved unchanged, same. Clear offered once set. Recomp has no Goal Weight row. Lose_fat at 84.9 kg: 78.5 kg dropped protein 170 → 157 g; 95 kg left it at 170. ⚠️ The first Save tap after typing didn't register twice (likely the simulator's keyboard; check on a phone). · Android: Result: · Notes:
- [x] **GT2** With a Goal Weight the rate is heading towards, Progress's Goal Check card adds "About N weeks to 165 lb at this rate" under the rate. Set one the rate is heading away from (or on an account under 0.1% a week): the line goes.
  - iOS: Result: ✅ (simulator, Expo Go, light) "About 10 weeks to 78.5 kg at this rate" under the rate; at 95 kg the line goes. · Android: Result: · Notes:
- [ ] **GT3** With the Goal Weight set just past a week's average, open that week's Week Summary: a "Goal" card asks "You've reached 165 lb. Switch your Goal to recomp?" with Accept and Not now, in place of any calorie offer. Tap Accept: the card reads "Accepted: your Goal is now recomp", Profile's Goal is Recomp with no Goal Weight row, and the calorie step, if there was one, is gone. The Week Summary that made the offer, and the weeks before it, read as before Accept: the same verdict, sentence, tile and Targets line ("went up 80 kcal"), judged against the Goal they had then. The same after accepting a calorie step, and after changing Goal through Edit profile; a Goal change before the week's Sunday 6 pm is that week's own. A Goal change starts a new count: that week, though off track for the new Goal, has no calorie offer and no Coach's line on 3 weeks off track, nor do the next 2 weeks; the third week due after the change can have one again.
  - iOS: Result: · Android: Result: · Notes: Previous result, before the new count after a Goal change (simulator, Expo Go, light, re-run on 2726a9b): ✅ "You've reached 85.5 kg. Switch your Goal to recomp?"; Accept: "Accepted: your Goal is now recomp", Profile's Goal Recomp with no Goal Weight row. The week stays "…and on track: 0.89% down a week.", the tile green "−0.89% a week · on track", Targets "went up 80 kcal", on the screen and reopened; the week before unchanged too (API: only the offer's answer and seen differ). After accepting a calorie step (CO2's account): the week unchanged. A Goal change on Profile today (through `PATCH /user`, as Edit profile sends): the week's verdict and the weeks before unchanged, its recomp offer gone with the Goal Weight. A Goal change on Saturday 28 Nov (API clock): the week of 23 Nov is judged against recomp ("going the wrong way", +90 kcal), the week of 16 Nov not. ⚠️ That week then offers "You've hit your calories and lost weight for 3 weeks. Raise your target by 5%…?", though the two weeks before it read on track: the advice judges all 3 weeks against the week's Goal. Fine if the offer is meant to act on the Goal the user has now.
- [x] **GT4** On another account (or after setting the Goal Weight again), tap Not now: the card reads "Not now: your Goal Weight is cleared", Profile's Goal Weight reads "Not set", and no later Week Summary asks again. Separately, set a Goal Weight, then change Goal: the Goal Weight is cleared.
  - iOS: Result: ✅ (simulator, Expo Go, light) On a lose_fat account in lb, Not now: "Not now: your Goal Weight is cleared", Profile "Not set". With the API's clock a week on, no offer. Goal Weight set, then Goal changed (API): cleared. · Android: Result: · Notes:

## Dialogs over the keyboard on the web app (#238)

In Safari in the iOS Simulator (`pnpm --filter @fit/mobile web:signed-in`, I/O → Keyboard → Toggle Software Keyboard on), then on the installed web app on the iPhone. Scroll the page behind a little first.

- [ ] **DK1** Profile → Log weight: tap the weight, then Waist, then Body Fat. Neither the page behind nor the dialog moves on any tap; the dialog sits above the keyboard, its body scrolls, and Cancel and Save can be seen and tapped.
  - iOS: Result: · Notes:
- [ ] **DK2** The same in Goal Weight (Profile), the saved-food editor (Food → a Saved Food) and a nutrition row's dialog (Profile → Targets). Turn the phone sideways with the keyboard up: the dialog still fits.
  - iOS: Result: · Notes:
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
- [ ] **WS9** A Mobility or Walk and mobility Workout still opens its guided flow over the list, as before (GF1–GF10).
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

On the installed web app and both phones' Release builds. Nothing in the plan reads Activities yet (#248 on), so these check the logging, not what it changes.

- [ ] **AC1** Today's "Log activity" opens the sheet: Run picked, today picked, the end time now, Minutes blank, no Effort. Easy, Moderate and Hard each say their talk test ("You could chat", "Short sentences", "A few words at a time"). Save with nothing filled says "Give the minutes" and "Pick how hard it was".
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **AC2** Sport and Other ask for a Name, and Save without one says "Name it"; Run, Ride, Hike and Swim don't ask. Pick Yesterday: the end time turns 6:00 PM; Today again: now. Set the end time to 7:15 AM, then pick another day: it stays 7:15 AM. A time later than now today says "The end can't be in the future".
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **AC3** Log a 45-minute Hard run for yesterday: the sheet closes at once. History (Progress → History) shows "Yesterday, 6:00 PM · Run · 45 min · Hard" among the Workouts by date, with no "Waiting to sync", and the week's Workout count and Volume don't change.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **AC4** Tap the run in History: the sheet opens filled in. Change it to a 60-minute Moderate ride and Save: History shows the change. Open it again and Delete: it's gone, and stays gone after pulling History again.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **AC5** In airplane mode, log a football match (Sport, "Football", 90 min, Hard). History says it's showing only what's on this phone and lists it with "Waiting to sync"; tap it, change the minutes and Save, or Delete it, both offline. Log another, force-quit, reopen: it's still there. Turn airplane mode off: it uploads, "Waiting to sync" goes, and it shows once, not twice.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **AC6** Offline, open an uploaded Activity and Save or Delete: a toast says it couldn't, and the Activity stays as it was. With a Pending Activity on the phone, Sign out warns "1 Workout or Activity hasn't uploaded and will be lost."
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

## Rest Day and the Day Summary after an Activity (#249)

On the installed web app and both phones' Release builds, with a Planned Workout and no Workout yesterday or today, early enough in the week that this week's Workouts fit around a rest day (Monday to Wednesday at 3 days a week).

- [ ] **RA1** Log a 45-minute Hard run for yesterday: Today's card turns to "Rest today." with "Yesterday's run was hard (45 min), and this week's Workouts still fit. You can still train if you want to.", and Train anyway, Mobility and Walk and mobility under it. Change the run to 25 minutes, or to an 80-minute Moderate run: the card goes back to "Time to train.". A 95-minute Easy ride reads "Yesterday's ride was long (95 min), …".
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **RA2** In airplane mode, log a Hard 45-minute run for yesterday: "Rest today." shows at once, naming the run, before it uploads. Late in the week, when the Workouts left need every remaining day, a hard run yesterday brings no Rest Day.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **RA3** Log a run for today: Today doesn't say "Done for today.", This week's days and Workout count, and the 🔥 Weekly Streak, are unchanged. Logged for yesterday, Last workout is unchanged too.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **RA4** From 6 to 10 pm (as for #208), with a 45-minute Moderate run and a football match logged for today, the "TODAY" receipt has "✅ Run · 45 min · Moderate" and "✅ Football · 90 min · Hard" under the Workout row, in the order they ended; "○ No Workout yet" stays, and the day doesn't finish on them alone. Yesterday's Activities aren't listed. With a Hard 45-minute run today and the week still fitting, the foot reads "Tomorrow: Rest. Today's run was hard (45 min), and this week's Workouts still fit. …".
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

## Conditioning Minutes (#99)

On the installed web app and both phones' Release builds, in a week with no Activities yet. A Hard minute counts 2 and an Easy one ½.

- [ ] **CM1** Today's This week has no Conditioning Minutes row. Log a 30-minute Hard run for today: a "Conditioning Minutes · 60 of 150" bar shows under the tiles at once, before it uploads. Add a 45-minute Moderate ride and a 90-minute Easy hike: "150 of 150", the bar full and green. The Workout count, Sets, Volume and day circles don't change. Any change to the Planned Workout is Fatigue's (#248), with its "recovering" reason: none says conditioning.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **CM2** Edit the hike to 45 minutes Easy: "128 of 150" (22.5 rounds up). Delete it, then log an Activity for last Sunday: neither counts in this week's bar. In airplane mode the bar goes, as the Sets tile says the rest needs a connection.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **CM3** Once that week's Week Summary is due (6 pm Sunday), its card has a "Conditioning Minutes" bar after the Weekly Budget, with the week's total "of 150", and the screen a "Conditioning Minutes" tile after the Weekly Streak with the same number. A week with no Activities has neither.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

## Tell the coach about Activities (#251)

On the installed web app and both phones' Release builds, against an API with `GEMINI_API_KEY` set, in the evening (after 6 pm), with no Activity logged yet today or yesterday.

- [ ] **TA1** Tell the coach "eggs and toast, ran 10k yesterday after work": one sheet, "Is this right?", with a Food section (the eggs and toast at today's breakfast, sliders as before) and an Activities section with a Run, "Yesterday · ended 6:00 PM", Minutes about 55 and Moderate picked, both marked "Guessed". The button says "Log 2 foods and 1 activity" (or however many foods it found). Nothing is in History or the day yet.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TA2** In that sheet, change the minutes to 50 and pick Hard: each "Guessed" goes as it's changed, and Hard says "A few words at a time". Set the end time to 7:00 PM: the line reads "ended 7:00 PM". Log: one toast "Logged 2 foods and 1 Activity"; the foods are on today's breakfast, and History shows "Yesterday, 7:00 PM · Run · 50 min · Hard".
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TA3** Activity only: "football this morning for 90 minutes, hard". The sheet has no section labels, just the football: named "Football", "Today · ended 8:00 AM", 90 minutes and Hard with nothing marked "Guessed". The button says "Log 1 activity". Leave it out with ✕: the sheet says "Nothing found".
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TA4** "two eggs, a yoga class and a 45-minute easy ride": the eggs, an Other named "Yoga" with its minutes guessed, and an Easy 45-minute Ride. Leave out the eggs and log the two Activities: both show in History; the eggs aren't logged. Clear the yoga's name before Log: it says "Name it" and nothing is logged until it's named.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TA5** Before 8 am (or with the end time set later than now on a today Activity), Log says "The end can't be in the future" under that Activity and logs nothing, foods included, until it's fixed.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TA6** Tell it "ran 5k", then in airplane mode tap Log: the Activity logs as Pending ("Waiting to sync" in History) and uploads once back online. Tell it "toast and a 5k run", then go offline and Log: the food fails with the usual toast, nothing is logged, and both stay to try again. With the API's Gemini key removed, the box is gone and Today's "Log activity" still logs a run.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

## Activity kcal and a running day's target (#250)

On the installed web app and both phones' Release builds, with Daily Targets that start from the Activity Level (Profile shows the estimate in use, no Measured TDEE). A Moderate run's kcal are 8.3 × your weight in kg × hours: 498 kcal for 45 minutes at 80 kg, of which 250 (half, to 10 kcal) go on the day's target.

- [ ] **AK1** Note today's kcal target on Today's rings. Open "Log activity", pick Run and Moderate and type 45 minutes: the sheet says "About 498 kcal" (at 80 kg; your weight's figure otherwise), changing as the minutes or Effort change, and nothing until both are given. Save: History's row reads "Run · 45 min · Moderate · 498 kcal", and its sheet says the same.
  - iOS: Result: · Android: Result: · Web: Result: ✅ (web:signed-in, 7 Dec, 80 kg) · Notes: "About 498 kcal" only once Moderate was picked; History "Run · 45 min · Moderate · 498 kcal"
- [ ] **AK2** Back on Today, once the run has uploaded: the kcal target is up by half the run's kcal (250 at 80 kg), and the Coach's Nudge counts what's left from the raised target. Food's day shows the same target. Yesterday's and tomorrow's targets don't change.
  - iOS: Result: · Android: Result: · Web: Result: ✅ (web:signed-in, 7 Dec) · Notes: 2,980 → 3,230 kcal; the Nudge read "3,390 kcal … left" (95% of 3,230 = 3,070 to the bottom). Food, yesterday and tomorrow not checked
- [ ] **AK3** Edit the run in History to Hard for 60 minutes: today's target is up by half its new kcal (400 at 80 kg). Move it to Yesterday: today's target is back, and yesterday's in Nutrition History is up. Delete it: yesterday's is back too.
  - iOS: Result: · Android: Result: · Web: Result: partly (web:signed-in, 7 Dec) · Notes: the edit to Hard 60 min showed "About 800 kcal" and the target followed it; moving and deleting not checked in the browser (route tests cover them)
- [ ] **AK4** Between 6 and 10 pm with the run logged today, the Day Summary's Calories row reads against the raised target, and the Tomorrow line's kcal is the target without the run.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **AK5** As a user whose targets start from Measured TDEE, log a run: History and its sheet still show its kcal, but today's target doesn't move.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

## Training Load: the Finish question and the chart (#252)

On the installed web app and both phones' Release builds. Advice only: nothing here changes the plan.

- [ ] **TL1** Finish a Workout with Sets: above Save workout, "How hard was that?" with "Optional" beside it, a row of 0 to 10 and under it "3 Easy · 5 Moderate · 7 Hard · 10 Max". Tap 7: it's highlighted and "Optional" reads "7 · Hard"; tap 7 again: back to "Optional". The row fits the screen on the smaller phone, each number easy to hit.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TL2** A Mobility or Walk and mobility Workout's Finish doesn't ask. Save one Workout with 8 and another without answering: both save as before, with no extra step. With VoiceOver / TalkBack, each number is read with its label ("7, Hard") and whether it's selected.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TL3** Progress, at the bottom: "Training Load". With under 4 weeks since the first Workout or Activity it says "Shows from <date>, 4 weeks after your first Workout or Activity." (a brand-new account: "Shows 4 weeks after your first Workout or Activity.").
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TL4** With 4 weeks or more: today's Fitness, Recent Load and Form as big numbers (Form signed, "−14"), each with its line's colour as a key; three lines (Fitness solid in the accent, Recent Load solid in yellow, Form dashed grey) over the months, the axis going below zero for Form; the 3 months / 6 months / All switcher; and the sentence on what Form means, "Advice only: it never changes your plan."
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TL5** Log a 60-minute Hard run for today, then pull Progress again: Recent Load goes up more than Fitness, and Form goes down. Delete the run: they go back. Offline, Progress still shows the chart as it last loaded, under the banner.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

## The Week Summary's Training Load jump line (#253)

On the installed web app and both phones' Release builds, with an account that has trained for at least 5 weeks. Advice only: nothing here changes the plan.

- [ ] **TJ1** After a big week (well over your usual: say an extra Workout and a 90-minute Moderate run on top of a usual week), open that week's Week Summary on Sunday evening: a "Training Load" section, above any off-track advice, reads "This week's Training Load was <N>% of your average over the 4 weeks before. A jump that big is worth easing into: see how you recover before adding more", N over 130. The next morning's Planned Workout is the same as it would have been without the line.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:
- [ ] **TJ2** A usual week's Week Summary has no "Training Load" section, and neither does any week of an account under 4 weeks past its first Workout or Activity, however big the week.
  - iOS: Result: · Android: Result: · Web: Result: · Notes:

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
