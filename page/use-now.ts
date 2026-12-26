import { useEffect, useState } from 'react';
import { toNzLocal } from '../shared/nz-time.ts';

const read = () => toNzLocal(new Date());

/** New Zealand time, to the minute. Right again as soon as the page comes back to the front. */
export function useNow(): string {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const update = () => setNow(read());
    const timer = setInterval(update, 20_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return now;
}
