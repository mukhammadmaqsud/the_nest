import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';

export function useDemoVisibility() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.08 });
  const [foreground, setForeground] = useState(true);
  useEffect(() => {
    const update = () => setForeground(document.visibilityState !== 'hidden');
    update(); document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return { ref, visible: inView && foreground };
}
