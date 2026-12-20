// Saves today's player values once per day, the first time any signed-in member opens any page. Runs after the
// page has settled, waits for the outside market (so the saved values are the final ones), and never blocks.
import { useEffect, useState } from 'react';
import { useValues } from './valueData';
import { useSnapshotSaver } from '../lib/snapshots';

function Saver() {
  const V = useValues();
  const rostered = new Set(V.cur?.rosters.flatMap((r) => [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) ?? []);
  useSnapshotSaver(V.marketLoading ? undefined : V.vals, rostered);
  return null;
}

export default function DailySnapshot() {
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 8000); return () => clearTimeout(t); }, []);
  return go ? <Saver /> : null;
}
