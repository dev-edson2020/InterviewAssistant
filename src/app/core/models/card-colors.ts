export const CARD_COLORS = ['#2979FF', '#7C3AED', '#E91E63', '#FF5722', '#FFB300', '#22C55E', '#00C9A7', '#00B8F0', '#F43F5E', '#D946EF', '#D00000', '#FFDD00', '#0000CD', '#4169E1', '#009B3A', '#FF6600', '#8000FF', '#FF0080', '#00D9FF', '#76FF03', '#FF00FF', '#FF0000'] as const;

// A missing stored color must remain tied to the card even when its order changes.
export function cardColor(id: string, color?: string | null): string {
  if (color) return color;
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  return CARD_COLORS[(hash >>> 0) % CARD_COLORS.length];
}
