// Every graded pick by its Sleeper draft event, for the draft board: the same saved calls as The Perfect GM, so a pick is
// never judged two ways. (A trade's calls are in TradeStory.)
import { useMemo } from 'react';
import { useGm } from '../lib/gmData';
import type { DraftCall } from '../lib/gm';

/** Every graded pick by its Sleeper draft event, for draft boards. */
export function useDraftCalls(): Map<string, DraftCall> { const G = useGm(); return useMemo(() => new Map((G.data?.drafts ?? []).map((d) => [d.id, d])), [G.data]); }
