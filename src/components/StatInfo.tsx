// A small ⓘ beside a stat's name: the one-line meaning from the stat glossary, with a link to the full entry.
import { Info } from './kit';
import { KIND_LABEL, statByKey } from '../lib/glossary';

export function StatInfo({ k, title }: { k: string; title?: string }) {
  const s = statByKey.get(k);
  if (!s) return null;
  return <Info title={title ?? s.name} text={`${s.short} ${KIND_LABEL[s.kind]}.`} more={`/explore/glossary#${s.key}`} />;
}
