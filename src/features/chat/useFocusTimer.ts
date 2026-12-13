import { useEffect, useRef, useState } from 'react';
import { triggerHaptic } from '../../utils/haptics';

export function formatPomodoroTime(seconds: number): string {
  return [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
}

export function useFocusTimer(haptics: boolean) {
  const [focusPhase, setFocusPhase] = useState<'focus' | 'break'>('focus');
  const [focusSecondsLeft, setFocusSecondsLeft] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const remaining = useRef(focusSecondsLeft);
  remaining.current = focusSecondsLeft;
  useEffect(() => {
    if (!focusRunning) return;
    // Use a deadline because background tabs throttle timer ticks.
    const deadline = Date.now() + remaining.current * 1000;
    const timer = window.setInterval(() => {
      const seconds = Math.ceil((deadline - Date.now()) / 1000);
      if (seconds > 0) {
        setFocusSecondsLeft(seconds);
        return;
      }
      window.clearInterval(timer);
      setFocusPhase(focusPhase === 'focus' ? 'break' : 'focus');
      setFocusSecondsLeft(focusPhase === 'focus' ? 5 * 60 : 25 * 60);
      setFocusRunning(false);
      triggerHaptic(haptics, 'success');
    }, 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning, focusPhase, haptics]);
  return { focusPhase, setFocusPhase, focusSecondsLeft, setFocusSecondsLeft, focusRunning, setFocusRunning };
}
