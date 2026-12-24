import { useShowFormer } from '../lib/former';

/** The site-wide switch, as a small button to put beside any list that leaves former members out. */
export function FormerSwitch({ className = 'chip' }: { className?: string }) {
  const [show, set] = useShowFormer();
  return <button type="button" className={`${className}${show ? ' on' : ''}`} aria-pressed={show} onClick={() => set(!show)}>{show ? 'Hide former members' : 'Show former members'}</button>;
}
