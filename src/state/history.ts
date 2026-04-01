export type HistoryState<T> = {
  past: T[];
  present: T;
  future: T[];
};

export function makeHistory<T>(initial: T): HistoryState<T> {
  return { past: [], present: initial, future: [] };
}

export function canUndo<T>(h: HistoryState<T>) {
  return h.past.length > 0;
}

export function canRedo<T>(h: HistoryState<T>) {
  return h.future.length > 0;
}

export function pushPresent<T>(h: HistoryState<T>, next: T, limit = 80): HistoryState<T> {
  if (Object.is(h.present, next)) return h;
  const past = h.past.length >= limit ? h.past.slice(1).concat([h.present]) : h.past.concat([h.present]);
  return { past, present: next, future: [] };
}

export function undo<T>(h: HistoryState<T>): HistoryState<T> {
  if (!h.past.length) return h;
  const prev = h.past[h.past.length - 1];
  return {
    past: h.past.slice(0, -1),
    present: prev,
    future: [h.present, ...h.future],
  };
}

export function redo<T>(h: HistoryState<T>): HistoryState<T> {
  if (!h.future.length) return h;
  const next = h.future[0];
  return {
    past: [...h.past, h.present],
    present: next,
    future: h.future.slice(1),
  };
}

