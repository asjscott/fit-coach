import { StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useCurrentUser } from "@/features/user/current-user-provider";
import { spacing } from "@/theme";
import { tdeeCard } from "../targets-start";

// The TDEE card (spec #214 stories 35 and 36), from the User's targetsStart, which the phone keeps with the rest of the
// User, so it shows offline too. A User kept before M12 has none until it loads again
export function TdeeCard() {
  const targetsStart = useCurrentUser().user?.targetsStart;
  const card = targetsStart && tdeeCard(targetsStart);
  return (
    <View style={styles.card}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        Measured TDEE
      </Text>
      {card ? (
        <>
          <Text weight="semiBold">{card.headline}</Text>
          <Text size="sm" color="muted">
            {card.detail}
          </Text>
        </>
      ) : (
        <Text color="muted">Measured TDEE needs a connection.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[2] },
});
