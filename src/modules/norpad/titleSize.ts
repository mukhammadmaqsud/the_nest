export function resizeTitle(field: HTMLTextAreaElement): void {
  // A mounted editor can be hidden behind the mobile notes list.
  // Measuring it there gives an invalid height; wait for a visible width.
  if (field.clientWidth === 0) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}

export function observeTitleSize(field: HTMLTextAreaElement): () => void {
  let previousWidth = -1;
  const observer = new ResizeObserver(() => {
    const width = field.clientWidth;
    if (width === previousWidth) return;
    previousWidth = width;
    resizeTitle(field);
  });
  observer.observe(field);
  resizeTitle(field);
  return () => observer.disconnect();
}
