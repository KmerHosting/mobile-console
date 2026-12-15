import { useColorScheme } from "react-native";

const brand = "#1a73e8";

export const palette = {
  light: {
    brand,
    brandPressed: "#185abc",
    brandTint: "#e8f0fe",
    onBrand: "#ffffff",
    background: "#f4f6f9",
    surface: "#ffffff",
    surfaceMuted: "#eef1f5",
    border: "#e1e5ea",
    text: "#14171c",
    textSecondary: "#5b6472",
    textMuted: "#8a93a1",
    success: "#1e8e3e",
    successTint: "#e6f4ea",
    warning: "#b06000",
    warningTint: "#fef7e0",
    danger: "#d93025",
    dangerTint: "#fce8e6",
    info: brand,
    infoTint: "#e8f0fe",
    neutralTint: "#eef1f5",
    overlay: "rgba(10, 14, 20, 0.45)",
    terminal: "#0d1117",
  },
  dark: {
    brand: "#8ab4f8",
    brandPressed: "#aecbfa",
    brandTint: "#1c2b45",
    onBrand: "#0b1a33",
    background: "#0e1013",
    surface: "#181b20",
    surfaceMuted: "#21252c",
    border: "#2c313a",
    text: "#eef1f5",
    textSecondary: "#aab2bf",
    textMuted: "#7c8592",
    success: "#81c995",
    successTint: "#16301f",
    warning: "#fdd663",
    warningTint: "#3a2f10",
    danger: "#f28b82",
    dangerTint: "#3b1714",
    info: "#8ab4f8",
    infoTint: "#1c2b45",
    neutralTint: "#252a31",
    overlay: "rgba(0, 0, 0, 0.6)",
    terminal: "#0d1117",
  },
} as const;

export type Palette = { [K in keyof typeof palette.light]: string };

export function useColors(): Palette {
  return useColorScheme() === "dark" ? palette.dark : palette.light;
}

export function useIsDark() {
  return useColorScheme() === "dark";
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
export const font = {
  title: { fontSize: 28, fontWeight: "700" as const, letterSpacing: -0.4 },
  h2: { fontSize: 20, fontWeight: "700" as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, fontWeight: "600" as const },
  body: { fontSize: 15, fontWeight: "400" as const },
  small: { fontSize: 13, fontWeight: "400" as const },
  tiny: { fontSize: 11, fontWeight: "600" as const, letterSpacing: 0.4 },
  mono: { fontFamily: "monospace", fontSize: 13 },
};
