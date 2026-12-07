export type PublicTheme = "crayon" | "minimal" | "studio";

export const PUBLIC_THEME_OPTIONS = [
  { label: "Crayon", value: "crayon" },
  { label: "Minimal", value: "minimal" },
  { label: "Studio 3D", value: "studio" },
] as const;

export const DEFAULT_PUBLIC_THEME: PublicTheme = "crayon";
export const PUBLIC_THEME_STORAGE_KEY = "portfolio-public-theme";
export const PUBLIC_THEME_COOKIE_KEY = "portfolio-public-theme";
export const PUBLIC_THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isPublicTheme(
  value: string | null | undefined,
): value is PublicTheme {
  return PUBLIC_THEME_OPTIONS.some((option) => option.value === value);
}

export function themeOnlyClass(theme: PublicTheme) {
  return `theme-only-${theme}`;
}

// Fonts are self-hosted (src/styles/fonts.css). These are the files each
// theme's first screen needs, preloaded so text does not repaint late.
export const PUBLIC_THEME_FONT_PRELOADS: Record<PublicTheme, readonly string[]> = {
  crayon: [],
  studio: ["/fonts/satoshi-400.woff2", "/fonts/cabinet-grotesk-700.woff2"],
  minimal: ["/fonts/satoshi-400.woff2"],
};
