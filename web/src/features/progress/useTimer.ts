import { useCallback, useEffect, useRef, useState } from "react";

const STEP = 50;

/**
 * Counts a progress from 0 to 100. Uses timers, not animation frames, because the
 * game waits for the end even when the page is not being drawn.
 */
export function useTimer() {
  const [value, setValue] = useState(0);
  const [visible, setVisible] = useState(false);
  const timers = useRef<{ tick?: ReturnType<typeof setInterval>; end?: ReturnType<typeof setTimeout> }>({});
  const completed = useRef(false);

  const stop = useCallback(() => { clearInterval(timers.current.tick); clearTimeout(timers.current.end); }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback((duration: number) => {
    stop();
    completed.current = false;
    setValue(0);
    setVisible(true);
    const began = performance.now();
    timers.current.tick = setInterval(() => setValue(Math.min(100, ((performance.now() - began) / duration) * 100)), STEP);
    timers.current.end = setTimeout(() => { stop(); completed.current = true; setValue(100); setVisible(false); }, duration);
  }, [stop]);

  const cancel = useCallback(() => { stop(); setVisible(false); }, [stop]);

  return { value, visible, start, cancel, completed };
}
