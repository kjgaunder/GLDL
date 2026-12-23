import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authInUrl, backendReady, db, type Member, type Session } from './backend';

interface AuthCtx { ready: boolean; session: Session | null; member: Member | null; official: boolean; signOut: () => void; reload: () => void; memberReady: boolean; error?: string; /** a returning owner shown in at once while the sign-in is re-checked */ provisional: boolean }
const C = createContext<AuthCtx>({ ready: false, session: null, member: null, official: false, signOut: () => {}, reload: () => {}, memberReady: false, provisional: false });

// A returning owner shouldn't wait on the network to see the site (Dec 2026): when this device has a saved sign-in
// and the member record it belonged to, the site opens at once and checks both in the background; if either is gone,
// it falls back to the sign-in screen. Owner-only actions are always checked by the database itself.
const MEMBER_KEY = 'gldl.member';
const hasSavedToken = () => { try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch { return true; } };
const savedUser = (): string | null => {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!/^sb-.+-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) ?? 'null') as { user?: { id?: string }; refresh_token?: string } | null;
      if (v?.user?.id && v.refresh_token) return v.user.id;
    }
  } catch { /* storage blocked */ }
  return null;
};
const savedMember = (): Member | null => { try { return JSON.parse(localStorage.getItem(MEMBER_KEY) ?? 'null') as Member | null; } catch { return null; } };
const keepMember = (m: Member | null) => { try { if (m) localStorage.setItem(MEMBER_KEY, JSON.stringify(m)); else localStorage.removeItem(MEMBER_KEY); } catch { /* storage blocked */ } };
function quickMember(): Member | null {
  if (!backendReady) return null;
  const uid = savedUser(), m = savedMember();
  return uid && m && m.user_id === uid ? m : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [quick] = useState(quickMember);
  // nobody has signed in on this device: the sign-in screen (or guest mode) can show without waiting for the library
  const [fresh] = useState(() => backendReady && !quick && !hasSavedToken() && !authInUrl());
  const [session, setSession] = useState<Session | null>(null);
  const [member, setMember] = useState<Member | null>(quick);
  const [provisional, setProvisional] = useState(!!quick);
  const [ready, setReady] = useState(!backendReady || !!quick || fresh);
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);
  const [memberReady, setMemberReady] = useState(!backendReady || !!quick);
  useEffect(() => {
    if (!backendReady) return;
    let dead = false, off = () => {};
    db().then((sb) => {
      if (dead) return;
      sb.auth.getSession().then(({ data }) => {
        if (dead) return;
        setSession(data.session); setReady(true);
        if (!data.session) { setProvisional(false); setMember(null); keepMember(null); }
      });
      const { data } = sb.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) { setProvisional(false); keepMember(null); } });
      off = () => data.subscription.unsubscribe();
    }).catch((e: Error) => { if (dead) return; setError(e.message); setReady(true); setMemberReady(true); });
    return () => { dead = true; off(); };
  }, []);
  useEffect(() => {
    if (!backendReady || !session) { if (!provisional) { setMember(null); setMemberReady(true); } return; }
    if (!provisional) setMemberReady(false);
    let dead = false;
    db().then((sb) => sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle()).then(({ data, error }) => {
      if (dead) return;
      if (error) setError(error.message);
      const m = (data as Member) ?? null;
      // a read that failed keeps the saved member for now; a read that found nobody signs this device out of the site
      if (!error) { setMember(m); keepMember(m); }
      setProvisional(false);
      setMemberReady(true);
    }, (e: Error) => { if (!dead) { setError(e.message); setProvisional(false); setMemberReady(true); } });
    return () => { dead = true; };
  }, [session, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const signOut = () => { keepMember(null); setProvisional(false); setMember(null); void db().then((sb) => sb.auth.signOut()).catch(() => {}); };
  return <C.Provider value={{ ready, session, member, official: !!member?.official_rank, signOut, reload: () => setTick((t) => t + 1), memberReady, error, provisional }}>{children}</C.Provider>;
}
export const useAuth = () => useContext(C);
export const OFFICE = { 1: 'Commissioner', 2: 'Co-Commissioner', 3: 'Assistant to the Commissioner' } as const;
