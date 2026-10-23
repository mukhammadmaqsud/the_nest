export const notebookColors = [
  { name: 'rose', value: '#fb7185' },
  { name: 'blue', value: '#60a5fa' },
  { name: 'purple', value: '#a78bfa' },
  { name: 'green', value: '#4ade80' },
  { name: 'amber', value: '#fbbf24' },
  { name: 'cyan', value: '#22d3ee' },
  { name: 'orange', value: '#fb923c' },
  { name: 'slate', value: '#94a3b8' },
] as const;

export const isNotebookColor = (value: unknown): value is string => typeof value === 'string' && value.length === 7 && /^#[0-9a-f]{6}$/i.test(value);

export function notebookColor(id: string, color?: string) {
  if (isNotebookColor(color)) return color.toLowerCase();
  let hash = 0;
  for (const char of id) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  // Preserve the six-color defaults of notebooks created before custom colors.
  return notebookColors[Math.abs(hash) % 6].value;
}
