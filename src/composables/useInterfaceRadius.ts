import { theme, useStyleProvider, type CSSObject } from "ant-design-vue";
import { readonly, ref, watchEffect } from "vue";

const STORAGE_KEY = "riic-tools:interface-radius:v1";
const DEFAULT_RADIUS_PERCENT = 0;
export const MAX_RADIUS_PERCENT = 200;

function isRadiusPercent(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_RADIUS_PERCENT
  );
}

function readRadiusPercent(): number {
  if (typeof window === "undefined") return DEFAULT_RADIUS_PERCENT;
  try {
    const value: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "null",
    );
    if (isRadiusPercent(value)) return value;
  } catch {}
  return DEFAULT_RADIUS_PERCENT;
}

const radiusPercent = ref(readRadiusPercent());

function setRadiusPercent(value: unknown) {
  if (!isRadiusPercent(value)) return;
  radiusPercent.value = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {}
}

function resetRadiusPercent() {
  setRadiusPercent(DEFAULT_RADIUS_PERCENT);
}

function scaleComponentRadii(style: CSSObject, maxRadius: number): CSSObject {
  let result = style;
  for (const [property, value] of Object.entries(style)) {
    if (!property.startsWith("border") || !property.endsWith("Radius"))
      continue;
    if (typeof value !== "number" && typeof value !== "string") continue;
    const radius = typeof value === "number" ? `${value}px` : value;
    const scaled = radius.replace(/\d+(?:\.\d+)?px/g, (length) => {
      const pixels = Number.parseFloat(length);
      if (pixels === 0 || pixels > maxRadius) return length;
      return `calc(${length} * var(--ui-radius-scale, 1))`;
    });
    if (radius === scaled) continue;
    if (result === style) result = { ...style };
    result[property] = scaled;
  }
  return result;
}

export function useInterfaceRadiusProvider() {
  const maxRadius = theme.useToken().token.value.borderRadiusLG;
  useStyleProvider({
    transformers: [{ visit: (style) => scaleComponentRadii(style, maxRadius) }],
  });
  if (typeof document === "undefined") return;
  watchEffect(() => {
    document.documentElement.style.setProperty(
      "--ui-radius-scale",
      String(radiusPercent.value / 100),
    );
  });
}

export function useInterfaceRadius() {
  return {
    radiusPercent: readonly(radiusPercent),
    setRadiusPercent,
    resetRadiusPercent,
  };
}
