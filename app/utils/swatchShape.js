export const SWATCH_CLIP_PATHS = {
  hexagon:       "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)",
  diamond:       "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
  trapezoid:     "polygon(10% 0%, 90% 0%, 100% 100%, 0% 100%)",
  star:          "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)",
  parallelogram: "polygon(18% 0%, 100% 0%, 82% 100%, 0% 100%)",
};

export function isClippedShape(shape) {
  return Object.prototype.hasOwnProperty.call(SWATCH_CLIP_PATHS, shape);
}

export function swatchBorderRadius(shape) {
  if (shape === "circle") return "999px";
  if (shape === "rounded") return "14px";
  if (shape === "pill") return "999px";
  return "4px";
}

export function swatchDim(size) {
  if (size === "large") return 44;
  if (size === "small") return 26;
  return 36;
}
