import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
  type AccessibilityActionEvent,
  type ViewStyle,
} from "react-native";
import { Pressable } from "@/components/pressable";
import { HStack } from "@/components/stack";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { spacing, useTheme } from "@/theme";
import { isCardSwipe, swipedTo } from "../card-swipe";

const SLIDE_MS = 250;
// Cards this far from the one shown are left empty, as nobody can see them
const RENDERED_AROUND = 1;
// The web leaves vertical scrolling to the browser and sends the sideways drags here, and a drag selects no text, as a
// change of selection ends the swipe
const PAN_Y = (Platform.OS === "web" ? { touchAction: "pan-y", userSelect: "none" } : {}) as ViewStyle;

export const cardLabel = (index: number, count: number) => `Exercise ${index + 1} of ${count}`;

// One full-screen card at a time, swiped left and right, with page dots under them (#239). A swipe starts clear of the
// screen's edges, leaving those to iOS's swipe-back. A change of `index` from outside (Next exercise, a dot) slides to it
export function CardPager({
  count,
  index,
  onIndexChange,
  renderCard,
  labelOf = (i) => cardLabel(i, count),
}: {
  count: number;
  index: number;
  onIndexChange: (index: number) => void;
  renderCard: (index: number) => ReactNode;
  // What a card is called, for screen readers: "Exercise 2 of 6" unless given
  labelOf?: (index: number) => string;
}) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const reducedMotion = useReducedMotion();
  // The PanResponder is made once, so it reads these through a ref
  const screenWidth = useWindowDimensions().width;
  const latest = useRef({ index, count, width, screenWidth, onIndexChange });
  latest.current = { index, count, width, screenWidth, onIndexChange };

  // Slides to the card shown, after a swipe or a change from outside
  useEffect(() => {
    const toValue = -index * width;
    if (reducedMotion || width === 0) x.setValue(toValue);
    else Animated.timing(x, { toValue, duration: SLIDE_MS, useNativeDriver: Platform.OS !== "web" }).start();
  }, [index, width, reducedMotion, x]);

  // Says which card is shown when it changes, not on opening
  const shown = useRef(index);
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    AccessibilityInfo.announceForAccessibility(labelOf(index));
  }, [index, labelOf]);

  const pan = useMemo(() => {
    const settle = (to: number) => {
      const { index: from, width: w, onIndexChange: change } = latest.current;
      if (to !== from) change(to);
      else
        Animated.timing(x, { toValue: -from * w, duration: SLIDE_MS, useNativeDriver: Platform.OS !== "web" }).start();
    };
    return PanResponder.create({
      // Takes a sideways drag from a button on the card too, which a tap leaves alone
      // Where the drag began on the screen: moveX less the way it's come, as x0 is only set once a responder has it
      onMoveShouldSetPanResponderCapture: (_, { moveX, dx, dy }) =>
        latest.current.count > 1 && isCardSwipe({ x0: moveX - dx, dx, dy }, latest.current.screenWidth),
      // A card's scroll view mustn't take a swipe back once it's under way
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, { dx }) => x.setValue(-latest.current.index * latest.current.width + dx),
      onPanResponderRelease: (_, { dx, vx }) => {
        const { index: from, count: cards, width: w } = latest.current;
        settle(swipedTo({ index: from, count: cards, dx, vx }, w));
      },
      onPanResponderTerminate: () => settle(latest.current.index),
    });
  }, [x]);

  const move = (step: number) => {
    const to = Math.min(count - 1, Math.max(0, index + step));
    if (to !== index) onIndexChange(to);
  };
  const onAccessibilityAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    if (nativeEvent.actionName === "next" || nativeEvent.actionName === "increment") move(1);
    if (nativeEvent.actionName === "previous" || nativeEvent.actionName === "decrement") move(-1);
  };

  return (
    <View style={styles.pager}>
      <View
        style={[styles.viewport, PAN_Y]}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        {...pan.panHandlers}
      >
        <Animated.View
          style={[styles.row, width ? { width: width * count, transform: [{ translateX: x }] } : styles.unmeasured]}
        >
          {Array.from({ length: count }, (_, i) => {
            const isShown = i === index;
            if (!width && !isShown) return null;
            return (
              <View
                key={i}
                style={width ? { width } : styles.unmeasured}
                accessibilityElementsHidden={!isShown}
                importantForAccessibility={isShown ? "auto" : "no-hide-descendants"}
                aria-hidden={!isShown}
              >
                {Math.abs(i - index) <= RENDERED_AROUND ? renderCard(i) : null}
              </View>
            );
          })}
        </Animated.View>
      </View>
      {count > 1 ? (
        <PageDots
          count={count}
          index={index}
          labelOf={labelOf}
          onChoose={onIndexChange}
          onAccessibilityAction={onAccessibilityAction}
        />
      ) : null}
    </View>
  );
}

// A dot per card, the shown one filled; a tap goes to its card. Screen readers get the dots as one element that says
// which card is shown, with Previous and Next
function PageDots({
  count,
  index,
  labelOf,
  onChoose,
  onAccessibilityAction,
}: {
  count: number;
  index: number;
  labelOf: (index: number) => string;
  onChoose: (index: number) => void;
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
}) {
  const { colors } = useTheme();
  return (
    <HStack
      spacing={0}
      align="center"
      style={styles.dots}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={labelOf(index)}
      accessibilityValue={{ min: 1, max: count, now: index + 1 }}
      accessibilityActions={[
        { name: "previous", label: "Previous" },
        { name: "next", label: "Next" },
        { name: "decrement", label: "Previous" },
        { name: "increment", label: "Next" },
      ]}
      onAccessibilityAction={onAccessibilityAction}
    >
      {Array.from({ length: count }, (_, i) => (
        <Pressable key={i} onPress={() => onChoose(i)} accessibilityLabel={labelOf(i)} style={styles.dotTarget}>
          <View style={[styles.dot, { backgroundColor: i === index ? colors.accent : colors.line }]} />
        </Pressable>
      ))}
    </HStack>
  );
}

const styles = StyleSheet.create({
  pager: { flex: 1 },
  viewport: { flex: 1, overflow: "hidden" },
  row: { flex: 1, flexDirection: "row" },
  unmeasured: { flex: 1 },
  dots: { justifyContent: "center", flexWrap: "wrap", paddingTop: spacing[2] },
  // Big enough to tap, the dot small inside it
  dotTarget: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
