// The scrolling strip of league news on Home, and the pieces the News page shares with it.
import { Link } from 'react-router-dom';
import { useNews, type NewsItem } from '../lib/news';

export const KIND: Record<NewsItem['kind'], string> = { injury: 'Injury', news: 'Update', headline: 'NFL', trending: 'Trending' };

export function ItemLink({ n, children, className }: { n: NewsItem; children: React.ReactNode; className?: string }) {
  if (!n.href) return <span className={className}>{children}</span>;
  return n.external ? <a href={n.href} target="_blank" rel="noreferrer noopener" className={className}>{children}</a> : <Link to={n.href} className={className}>{children}</Link>;
}

/** Scrolling strip on Home. Pauses on hover; static and swipeable with reduced motion. */
export function NewsTicker() {
  const { items } = useNews(48);
  const list = items.filter((n) => n.team || n.kind === 'trending').slice(0, 18);
  const all = list.length >= 4 ? list : items.slice(0, 18);
  if (!all.length) return null;
  const strip = all.map((n) => <ItemLink key={n.id} n={n} className={`tk ${n.kind}`}><span className="tk-k">{KIND[n.kind]}</span>{n.text}{n.team && n.kind === 'headline' ? <span className="tk-t"> · {n.team}</span> : null}</ItemLink>);
  return (
    <div className="newsbar" aria-label="League news">
      <Link to="/players?tab=news" className="newsbar-h">News</Link>
      <div className="newsbar-v"><div className="newsbar-r" style={{ animationDuration: `${Math.max(40, all.length * 7)}s` }}>{strip}<span aria-hidden>{strip}</span></div></div>
    </div>
  );
}
