import { Link, useLocation } from 'react-router-dom';
import { getProfile } from '../utils/db';

const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/applications', label: 'Applications' },
  { to: '/resumes', label: 'Resumes' },
  { to: '/pricing', label: 'Pricing' },
];

export default function NavBar() {
  const location = useLocation();
  const profile = getProfile();
  const isHomePage = location.pathname === '/';

  if (location.pathname === '/setup') {
    return null;
  }

  return (
    <nav className="border-b border-white/[0.06] bg-background/80 backdrop-blur-md px-6 py-3.5 flex items-center justify-between sticky top-0 z-40">
      <Link to="/" className="flex items-center gap-2.5 group shrink-0">
        <div className="w-7 h-7 rounded-lg bg-electricBlue flex items-center justify-center shadow-glow group-hover:scale-110 transition-transform">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="2.5" fill="white" />
            <circle cx="7" cy="7" r="5.5" stroke="white" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="2.5 2" />
          </svg>
        </div>
        <span className="text-lg font-bold tracking-tight text-white group-hover:text-electricBlue transition-colors font-sans">
          sensi
        </span>
      </Link>

      <div className="hidden md:flex items-center gap-1 text-sm font-medium">
        {NAV_LINKS.map(({ to, label }) => {
          // Hide dashboard-related links on home page if no profile
          if (isHomePage && !profile && (to === '/dashboard' || to === '/applications' || to === '/resumes')) {
            return null;
          }
          
          const active = location.pathname === to || location.pathname.startsWith(to + '/');
          return (
            <Link
              key={to}
              to={to}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                active
                  ? 'bg-electricBlue/10 text-electricBlue font-semibold'
                  : 'text-textMuted hover:text-white hover:bg-white/5'
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        {isHomePage && !profile ? (
          <Link
            to="/setup"
            className="bg-white text-background hover:bg-gray-100 px-5 py-2 rounded-lg transition-all font-bold text-sm shrink-0 shadow-lg hover:scale-105"
          >
            Start for Free
          </Link>
        ) : (
          <Link
            to="/analyze"
            className="bg-electricBlue hover:bg-indigo-500 text-white px-5 py-2 rounded-lg transition-all font-bold shadow-glow text-sm shrink-0 hover:scale-105 active:scale-95"
          >
            Analyze Job
          </Link>
        )}
      </div>
    </nav>
  );
}

