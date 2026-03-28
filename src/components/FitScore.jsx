import React, { useEffect, useState } from 'react';

export default function FitScore({ score }) {
  const [displayScore, setDisplayScore] = useState(0);

  useEffect(() => {
    // Simple count up animation
    let start = 0;
    const end = parseInt(score, 10);
    if (start === end) return;

    let totalDuration = 1000;
    let incrementTime = (totalDuration / end);

    const timer = setInterval(() => {
      start += 1;
      setDisplayScore(start);
      if (start === end) clearInterval(timer);
    }, incrementTime);

    return () => clearInterval(timer);
  }, [score]);

  let colorClass = 'text-red-500';
  let ringClass = 'border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.3)]';
  
  if (score >= 65) {
    colorClass = 'text-green-500';
    ringClass = 'border-green-500 shadow-[0_0_20px_rgba(34,197,94,0.3)]';
  } else if (score >= 50) {
    colorClass = 'text-yellow-500';
    ringClass = 'border-yellow-500 shadow-[0_0_20px_rgba(234,179,8,0.3)]';
  }

  return (
    <div className="flex flex-col items-center justify-center p-8">
      <div className={`w-48 h-48 rounded-full border-[6px] flex flex-col items-center justify-center ${ringClass} bg-surface p-2`}>
        <div className="flex items-baseline gap-1">
          <span className={`text-6xl font-bold ${colorClass}`}>
            {displayScore}
          </span>
        </div>
        <span className="text-gray-400 text-sm mt-1 uppercase tracking-wider font-semibold">/ 100 Fit Score</span>
      </div>
    </div>
  );
}
