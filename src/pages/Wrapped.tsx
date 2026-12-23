// Season Wrapped, rebuilt as a full-screen story: one big moment per screen. Tap the right side for the next
// card, the left side to go back, press and hold to pause, swipe down or ✕ to leave. It opens on the season in
// three numbers and ends with a recap of every card, sharing and comparisons. Nothing is ever posted.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStories, useCards, CompareAll, NoLineups, type Card } from './AroundLeague';
import { shortPeople, shortTeam, standings, teamPeopleLabel, type Team } from '../lib/model';
import { useWrappedExtras } from '../components/WrappedExtras';
import { ordinal, whole } from '../lib/format';
import { TeamBadge, Skeleton } from '../components/kit';

const SLIDE_MS = 7000;
// GLDL stripe colors, one per card, each with the text color that reads on it
const THEMES: [string, string][] = [['#10243a', '#fffcf1'], ['#ffbc43', '#10243a'], ['#007eae', '#ffffff'], ['#f36032', '#10243a'], ['#8cc3cc', '#10243a'], ['#c93624', '#ffffff'], ['#1a3350', '#fffcf1']];

interface Slide { key: string; kind: 'intro' | 'card' | 'outro'; card?: Card; theme: [string, string] }

export default function Wrapped() {
  const { season = '', rid = '0' } = useParams();
  const me = Number(rid);
  const S = useStories(season);
  const base = useCards(S, me), who = S.sd?.teams.find((x) => x.rosterId === me)?.people, extra = useWrappedExtras(season, me, who ? shortTeam(who) : ''), more = extra.map((x) => x.key).join();
  // the look-back cards come second, after the season's core; the older cards keep their order
  const cards = useMemo(() => (base ? [...base.slice(0, 1), ...extra, ...base.slice(1)] : null), [base, more]); // eslint-disable-line react-hooks/exhaustive-deps
  const nav = useNavigate();
  const [qs, setQs] = useSearchParams();
  const team = S.sd?.teams.find((x) => x.rosterId === me);
  const slides: Slide[] = useMemo(() => [
    { key: 'intro', kind: 'intro', theme: THEMES[0] },
    ...(cards ?? []).map((c, i) => ({ key: c.key, kind: 'card' as const, card: c, theme: THEMES[(i + 1) % THEMES.length] })),
    { key: 'outro', kind: 'outro', theme: THEMES[0] },
  ], [cards]);
  const n = slides.length;
  const [i, setI] = useState(() => Math.max(0, Number(qs.get('card')) || 0));
  const [held, setHeld] = useState(false);
  const [manual, setManual] = useState(() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } });
  const go = useCallback((d: number) => setI((x) => Math.max(0, Math.min(n - 1, x + d))), [n]);
  const exit = useCallback(() => nav(team ? `/team/${season}/${me}` : '/league/around'), [nav, team, season, me]);
  useEffect(() => { if (cards && i > n - 1) setI(n - 1); }, [cards, n, i]);
  // keep the address on the current card, so a shared link opens right here
  useEffect(() => { const q = new URLSearchParams(qs); if (i) q.set('card', String(i)); else q.delete('card'); setQs(q, { replace: true }); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  // full-screen: the page behind doesn't scroll
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') exit();
      else if (e.key === ' ') { e.preventDefault(); setManual((m) => !m); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [go, exit]);
  // pause while the tab is hidden
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const v = () => setHidden(document.hidden); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, []);
  const s = slides[Math.min(i, n - 1)];
  const playing = !held && !manual && !hidden && s.kind !== 'outro' && !!cards;

  // tap right = next, tap left = back, hold = pause, swipe down = leave. Links and buttons inside a card work normally.
  const down = useRef<{ x: number; y: number; t: number; scroll: boolean } | null>(null);
  const holdT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('a, button, select, input, summary, table')) return;
    down.current = { x: e.clientX, y: e.clientY, t: Date.now(), scroll: !!(e.target as Element).closest('.wr2-scroll') };
    holdT.current = setTimeout(() => setHeld(true), 220);
  };
  const onUp = (e: React.PointerEvent) => {
    clearTimeout(holdT.current);
    const d = down.current; down.current = null;
    if (!d) return;
    const wasHeld = held; setHeld(false);
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) { if (dy > 90 && !d.scroll) exit(); return; } // vertical: scrolling a card's list, or swipe down to leave
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    if (wasHeld || Date.now() - d.t > 400) return;
    const w = (e.currentTarget as HTMLElement).getBoundingClientRect();
    go(e.clientX - w.left < w.width * 0.3 ? -1 : 1);
  };

  return (
    <div className="wr2" style={{ ['--wr-bg' as string]: s.theme[0], ['--wr-ink' as string]: s.theme[1] }} role="dialog" aria-modal="true" aria-label={`${season} Season Wrapped`}>
      <div className="wr2-top">
        <div className="wr2-bars" aria-hidden="true">
          {slides.map((x, k) => <span key={x.key} className={k < i ? 'done' : k === i ? 'now' : ''}>{k === i && <i key={`${i}-${s.key}`} className={playing ? 'run' : 'stop'} style={{ animationDuration: `${SLIDE_MS}ms` }} onAnimationEnd={() => go(1)} />}</span>)}
        </div>
        <div className="wr2-head">
          {team && <span className="who"><TeamBadge people={team.people} size="sm" /><span><b>{teamPeopleLabel(team.people)}</b><small>{season} {S.partial ? 'season so far' : 'Wrapped'}</small></span></span>}
          <span className="wr2-tools">
            <button onClick={() => setManual((m) => !m)} aria-label={manual ? 'Play' : 'Pause'} aria-pressed={manual}>{manual ? '▶' : '❚❚'}</button>
            <button onClick={exit} aria-label="Close Wrapped">✕</button>
          </span>
        </div>
      </div>
      <div className="wr2-stage" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { clearTimeout(holdT.current); setHeld(false); down.current = null; }}>
        <div className="wr2-slide" key={s.key} aria-live="polite">
          {!S.sd ? <Skeleton rows={4} /> : s.kind === 'intro' ? <Intro team={team} S={S} season={season} />
            : s.kind === 'outro' ? <Outro S={S} me={me} cards={cards ?? []} jump={(k) => setI(k + 1)} season={season} />
            : <CardSlide c={s.card!} n={i} total={n - 2} />}
          {S.ctx && !S.hasLineups && s.kind === 'intro' && <div className="wr2-note"><NoLineups season={season} /></div>}
        </div>
        {s.kind !== 'outro' && <div className="wr2-hint" aria-hidden="true">{i === 0 ? 'Tap to start · hold to pause' : held ? 'Paused' : ''}</div>}
      </div>
    </div>
  );
}

/** First screen: the season in three numbers. */
function Intro({ team, S, season }: { team?: Team; S: ReturnType<typeof useStories>; season: string }) {
  if (!team || !S.sd) return <p className="wr2-lede">Loading your season…</p>;
  const reg = S.all.data?.games.filter((g) => g.season === season && g.type === 'regular') ?? [];
  const rank = standings(S.sd.teams, reg).overall.find((r) => r.team.key === team.key)?.rank;
  const pfRank = 1 + S.sd.teams.filter((t) => t.pf > team.pf).length;
  return (
    <>
      <div className="wr2-eyebrow">{season} Season Wrapped</div>
      <h1 className="wr2-title" data-crumb={`${shortPeople(team.people)}’s ${season} Wrapped`}>{team.teamName}</h1>
      <div className="wr2-trio">
        <div><b>{team.wins}–{team.losses}{team.ties ? `–${team.ties}` : ''}</b><span>record</span></div>
        {rank != null && <div><b>{ordinal(rank)}</b><span>of {S.sd.teams.length}</span></div>}
        <div><b>{whole(team.pf)}</b><span>points · {ordinal(pfRank)}</span></div>
      </div>
      <p className="wr2-lede">{S.partial ? 'The season so far, card by card.' : 'Your season, card by card.'} Made to look back on and share; the full numbers are in the <Link to={`/team/${season}/${team.rosterId}?tab=report`}>season report</Link> on the team page.</p>
    </>
  );
}

function CardSlide({ c, n, total }: { c: Card; n: number; total: number }) {
  return (
    <>
      <div className="wr2-eyebrow">{n} of {total} · {c.title}</div>
      {c.big && c.big !== '—' ? <div className="wr2-big">{c.big}</div> : null}
      <h2 className="wr2-headline">{c.headline}</h2>
      <div className="wr2-body wr2-scroll">{c.body}</div>
    </>
  );
}

/** Last screen: every card at a glance, then sharing and comparisons. */
function Outro({ S, me, cards, jump, season }: { S: ReturnType<typeof useStories>; me: number; cards: Card[]; jump: (k: number) => void; season: string }) {
  const [copied, setCopied] = useState(false);
  const [cmp, setCmp] = useState<'' | 'all' | number>('');
  const [cardKey, setCardKey] = useState(cards[0]?.key ?? '');
  const other = useCards(S, typeof cmp === 'number' ? cmp : me);
  const share = async () => {
    const url = `${location.origin}${location.pathname}#/wrapped/${season}/${me}`;
    try { if (navigator.share) { await navigator.share({ title: `GLDL ${season} Wrapped`, url }); return; } await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* cancelled */ }
  };
  const nm = (r: number) => teamPeopleLabel(S.sd?.teams.find((t) => t.rosterId === r)?.people ?? []);
  return (
    <div className="wr2-scroll wr2-outro">
      <div className="wr2-eyebrow">That’s a wrap</div>
      <h2 className="wr2-headline" style={{ marginTop: 2 }}>Your {season} in {cards.length} cards</h2>
      <div className="wr2-grid">{cards.map((c, k) => <button key={c.key} onClick={() => jump(k)}><small>{c.title}</small>{c.big && c.big !== '—' ? <b>{c.big}</b> : null}<span>{c.headline}</span></button>)}</div>
      <div className="wr2-actions">
        <button className="wr2-btn" onClick={share}>{copied ? 'Link copied' : 'Share link'}</button>
        <button className="wr2-btn ghost" onClick={() => jump(-1)}>Watch again</button>
        <Link className="wr2-btn ghost" to={`/team/${season}/${me}`}>Team page</Link>
      </div>
      <div className="wr2-cmp">
        <div className="wr2-eyebrow">Compare</div>
        <div className="wr2-cmp-ctl">
          <select aria-label="Compare with" value={cmp === '' ? '' : String(cmp)} onChange={(e) => setCmp(e.target.value === '' ? '' : e.target.value === 'all' ? 'all' : Number(e.target.value))}>
            <option value="">Pick a team or the whole league…</option>
            <option value="all">Every team, one card</option>
            {S.sd?.teams.filter((t) => t.rosterId !== me).map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}
          </select>
          {cmp === 'all' && <select aria-label="Card" value={cardKey} onChange={(e) => setCardKey(e.target.value)}>{cards.map((c) => <option key={c.key} value={c.key}>{c.title}</option>)}</select>}
        </div>
        {typeof cmp === 'number' && other && (
          <table className="wr2-vs">
            <thead><tr><th /><th>{nm(me)}</th><th>{nm(cmp)}</th></tr></thead>
            <tbody>{cards.map((c, k) => <tr key={c.key}><th>{c.title}</th><td><b>{c.big}</b></td><td><b>{other[k]?.big ?? '—'}</b></td></tr>)}</tbody>
          </table>
        )}
        {cmp === 'all' && cardKey && S.ctx && S.hasLineups && <div className="wr2-light"><CompareAll S={S} cardKey={cardKey} me={me} /></div>}
      </div>
      <p className="wr2-fine">Nothing is posted anywhere. Sharing only copies or sends a link.</p>
    </div>
  );
}
