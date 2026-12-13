// Canonical single-code-unit forms keep pair IDs stable across pasted emoji variants.
export const symbols = {
  '♥': 'Heart',
  '★': 'Star',
  '⚡': 'Lightning',
  '✿': 'Flower',
  '◆': 'Diamond',
  '☾': 'Moon',
}
export function normalizeSymbols(s: string) {
  return s
    .replace(/[\uFE0E\uFE0F]/g, '')
    .replace(/[❤💕💗💖💙💚💛🧡💜🖤🤍🤎🩵🩷🩶]/gu, '♥')
    .replace(/[⭐🌟]/gu, '★')
    .replace(/[🌸🌼🌺]/gu, '✿')
    .replace(/🌙/gu, '☾')
    .replace(/[🔷🔶]/gu, '◆')
}
export const cleanLabel = (s: string) =>
  normalizeSymbols(s)
    .replace(/[^ -~♥★⚡✿◆☾]/g, '')
    .slice(0, 48)
