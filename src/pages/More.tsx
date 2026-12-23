// The old League office page (/more) folded into the office card page (/s/office) in Dec 2026: one office page with
// the rules, dates, account links and display settings. Old links land there.
import { Navigate } from 'react-router-dom';

export default function More() {
  return <Navigate to="/s/office" replace />;
}
