import React, { useState } from 'react';
import { Check } from 'lucide-react';

export default function KeywordPill({ keyword }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(keyword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };

  return (
    <button 
      onClick={handleCopy}
      className="relative group bg-electricBlue/10 hover:bg-electricBlue/20 text-electricBlue border border-electricBlue/20 px-3 py-1.5 rounded-full text-sm font-medium transition-colors flex items-center justify-center min-w-[80px]"
    >
      <span className={copied ? 'opacity-0' : 'opacity-100'}>{keyword}</span>
      {copied && (
        <span className="absolute inset-0 flex items-center justify-center text-green-400">
          <Check className="w-4 h-4 mr-1" /> Copied
        </span>
      )}
    </button>
  );
}
