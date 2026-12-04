import type { ViewStyle } from "react-native";

// The native apps lay a dialog out over the keyboard themselves; only the web build needs a frame (#238). Takes
// whether the dialog is open, as the web build does
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function useKeyboardFrame(open: boolean): ViewStyle | undefined {
  return undefined;
}
