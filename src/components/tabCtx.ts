import { createContext, useContext } from 'react';
/** Sent when something on the page asks for a section by name; the tab that holds it opens. */
export const OPEN = 'gldl:jsec-open';
export interface TabCtx { has: (section: string) => boolean; /** the tab's name says it already, so the section skips its own heading */ bare: (section: string) => boolean }
export const TabContext = createContext<TabCtx | null>(null);
export const useTabCtx = () => useContext(TabContext);
