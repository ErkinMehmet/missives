import { useColorScheme } from "react-native";

const palettes = {
  clair: {
    fond: "#f6f6fb",
    carte: "#ffffff",
    carteDouce: "#eef0f8",
    texte: "#161a2e",
    texteDoux: "#646a85",
    bordure: "#e2e4f0",
    accent: "#db2777",
    accentFonce: "#be185d",
    accentDoux: "#fce7f3",
    ia: "#7c3aed",
    iaDoux: "#ede9fe",
    bulleMoi: "#db2777",
    bulleAutre: "#ffffff",
    succes: "#16a34a",
    succesDoux: "#dcfce7",
    danger: "#dc2626",
    dangerDoux: "#fee2e2",
    or: "#f59e0b",
    orDoux: "#fef3c7",
  },
  sombre: {
    fond: "#0c0d17",
    carte: "#151728",
    carteDouce: "#1c1f36",
    texte: "#e9eafb",
    texteDoux: "#9a9fc0",
    bordure: "#272a45",
    accent: "#f472b6",
    accentFonce: "#f9a8d4",
    accentDoux: "#3b1028",
    ia: "#a78bfa",
    iaDoux: "#261c47",
    bulleMoi: "#be185d",
    bulleAutre: "#1c1f36",
    succes: "#4ade80",
    succesDoux: "#12301e",
    danger: "#f87171",
    dangerDoux: "#3b1414",
    or: "#fbbf24",
    orDoux: "#3a2a07",
  },
};

export type Palette = { readonly [K in keyof typeof palettes.clair]: string };

export function useCouleurs(): Palette {
  return useColorScheme() === "dark" ? palettes.sombre : palettes.clair;
}

export const espace = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const rayon = { sm: 8, md: 12, lg: 18, plein: 999 } as const;
