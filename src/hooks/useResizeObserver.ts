"use client";

import { useCallback, useEffect, useState } from "react";

export function useResizeObserver<T extends HTMLElement>() {
  const [bounds, setBounds] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const [node, setNode] = useState<T | null>(null);

  useEffect(() => {
    if (!node) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      setBounds({ width: w, height: h });
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);

  const ref = useCallback((n: T | null) => setNode(n), []);

  return { bounds, ref };
}

