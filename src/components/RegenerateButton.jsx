import React from 'react';
import { RefreshCw } from 'lucide-react';

export default function RegenerateButton({ onClick, isLoading }) {
  const handleClick = () => {
    if (window.confirm("Are you sure you want to regenerate this? Your current results will be overwritten.")) {
      onClick();
    }
  };

  return (
    <button 
      onClick={handleClick}
      disabled={isLoading}
      className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors disabled:opacity-50 mt-8"
    >
      <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
      Regenerate Results
    </button>
  );
}
