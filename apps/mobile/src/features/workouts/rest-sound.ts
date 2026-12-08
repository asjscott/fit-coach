// The rest's beep on the phone apps (#242), the same two tones rest-sound.web.ts plays on the web build. It mixes with
// music in another app, and the silent switch mutes it, leaving the vibration

import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import BEEP from "@/assets/sounds/rest-beep.wav";
import END_BEEP from "@/assets/sounds/rest-beep-end.wav";

let players: { beep: AudioPlayer; end: AudioPlayer } | undefined;
// Set before the first beep, so it mixes with music rather than taking over from it
let modeSet: Promise<void> = Promise.resolve();

export const hasRestSound = () => true;

// Called from a tap, as on the web. Loads the two beeps once, so the first plays on time
export function unlockRestSound() {
  if (players) return;
  try {
    modeSet = setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers" }).catch(() => {});
    players = { beep: createAudioPlayer(BEEP), end: createAudioPlayer(END_BEEP) };
  } catch {
    // No sound here: the rest still counts down and vibrates
  }
}

// Higher and longer at zero. Each plays from its start once the seek back has landed: a player left at its end
// doesn't play, so the 2 and 1 would be silent (#242)
export function playRestBeep(end: boolean) {
  unlockRestSound();
  const player = end ? players?.end : players?.beep;
  if (!player) return;
  modeSet
    .then(() => player.seekTo(0))
    .then(() => player.play())
    .catch(() => {});
}
