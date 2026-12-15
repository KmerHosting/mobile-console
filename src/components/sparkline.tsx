import { View } from "react-native";

import { useColors } from "@/theme";

/** Bars for a short series of values between 0 and max. */
export function Sparkline({ values, max, height = 44 }: { values: Array<number | null>; max?: number; height?: number }) {
  const colors = useColors();
  const points = values.slice(-48);
  const top = max ?? Math.max(1, ...points.map((value) => value ?? 0));
  if (!points.length) return <View style={{ height }} />;
  return (
    <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
      {points.map((value, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: Math.max(2, ((value ?? 0) / top) * height),
            borderRadius: 2,
            backgroundColor: value == null ? colors.border : colors.brand,
            opacity: 0.35 + (0.65 * (index + 1)) / points.length,
          }}
        />
      ))}
    </View>
  );
}
