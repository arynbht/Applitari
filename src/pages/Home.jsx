import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getProfile } from '../utils/db';

export default function Home() {
  const navigate = useNavigate();

  useEffect(() => {
    const profile = getProfile();
    if (profile) {
      navigate('/dashboard', { replace: true });
    } else {
      navigate('/setup', { replace: true });
    }
  }, [navigate]);

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-80px)]">
      <div className="w-10 h-10 border-4 border-electricBlue/30 border-t-electricBlue rounded-full animate-spin" />
    </div>
  );
}
