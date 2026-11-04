export interface RevealStep { at: number; count: number }

/** Word-sized chunks with brief punctuation pauses, using Unicode code points. */
export function revealTimeline(fields: readonly string[]): RevealStep[] {
  const steps: RevealStep[] = [{ at: 0, count: 0 }];
  let at = 0, count = 0;
  for (const field of fields) {
    if (!field) continue;
    if (count) at += 100;
    for (const chunk of field.match(/[^\s]{1,12}\s*|\s+/gu) ?? []) {
      const length = Array.from(chunk).length;
      count += length;
      at += Math.max(35, length * 7.5) + (/[.!?:;]\s*$/u.test(chunk) ? 65 : 0) + (/\n\s*\n/u.test(chunk) ? 90 : 0);
      steps.push({ at, count });
    }
  }
  if (!at) return steps;
  const scale = Math.min(45_000, Math.max(500, at)) / at;
  return steps.map(step => ({ ...step, at: step.at * scale }));
}

export function revealCount(steps: readonly RevealStep[], elapsed: number): number {
  let low = 0, high = steps.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (steps[middle].at <= elapsed) low = middle; else high = middle - 1;
  }
  return steps[low]?.count ?? 0;
}
