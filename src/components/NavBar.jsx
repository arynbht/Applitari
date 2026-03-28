import { Link, useLocation } from 'react-router-dom';

const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/applications', label: 'Applications' },
  { to: '/resumes', label: 'Resumes' },
  { to: '/pricing', label: 'Pricing' },
];

export default function NavBar() {
  const location = useLocation();

  if (location.pathname === '/setup') {
    return null;
  }

  return (
    <nav className="border-b border-white/[0.06] bg-surface/80 backdrop-blur-sm px-6 py-3.5 flex items-center justify-between sticky top-0 z-40">
      <Link to="/" className="flex items-center gap-2.5 group shrink-0">
        <div className="w-7 h-7 rounded-lg bg-electricBlue flex items-center justify-center shadow-glow">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="2.5" fill="white" />
            <circle cx="7" cy="7" r="5.5" stroke="white" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="2.5 2" />
          </svg>
        </div>
        <span className="text-lg font-bold tracking-tight text-white group-hover:opacity-80 transition-opacity">
          sensi
        </span>
      </Link>

      <div className="flex items-center gap-1 text-sm font-medium">
        {NAV_LINKS.map(({ to, label }) => {
          const active = location.pathname === to || location.pathname.startsWith(to + '/');
          return (
            <Link
              key={to}
              to={to}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                active
                  ? 'bg-electricBlue/10 text-electricBlue font-semibold'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>

      <Link
        to="/analyze"
        className="bg-electricBlue hover:bg-indigo-500 text-white px-4 py-2 rounded-lg transition-colors font-semibold shadow-glow text-sm shrink-0"
      >
        Analyze Job
      </Link>
    </nav>
  );
}

