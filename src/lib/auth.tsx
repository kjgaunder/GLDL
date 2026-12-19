import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { sb, type Member, type Session } from './backend';

interface AuthCtx { ready: boolean; session: Session | null; member: Member | null; official: boolean; signOut: () => void; reload: () => void; memberReady: boolean; error?: string }
const C = createContext<AuthCtx>({ ready: false, session: null, member: null, official: false, signOut: () => {}, reload: () => {}, memberReady: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [ready, setReady] = useState(!sb);
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);
  const [memberReady, setMemberReady] = useState(!sb);
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!sb || !session) { setMember(null); setMemberReady(true); return; }
    setMemberReady(false);
    sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle().then(({ data, error }) => {
      if (error) setError(error.message);
      setMember((data as Member) ?? null);
      setMemberReady(true);
    });
  }, [session, tick]);
  return <C.Provider value={{ ready, session, member, official: !!member?.official_rank, signOut: () => sb?.auth.signOut(), reload: () => setTick((t) => t + 1), memberReady, error }}>{children}</C.Provider>;
}
export const useAuth = () => useContext(C);
export const OFFICE = { 1: 'Commissioner', 2: 'Co-Commissioner', 3: 'Assistant to the Commissioner' } as const;
