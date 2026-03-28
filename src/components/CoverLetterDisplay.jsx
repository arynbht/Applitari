import React, { useState } from 'react';
import { Copy, Download, Check } from 'lucide-react';

export default function CoverLetterDisplay({ coverLetter }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(coverLetter);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Failed to copy cover letter", e);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([coverLetter], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Cover_Letter.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full max-w-4xl mx-auto">
      <div className="flex justify-end gap-3 mb-4">
        <button 
          onClick={handleCopy}
          className="flex items-center gap-2 text-sm bg-surface hover:bg-white/10 border border-white/10 px-4 py-2 rounded-lg transition-colors text-white"
        >
          {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied!' : 'Copy to Clipboard'}
        </button>
        <button 
          onClick={handleDownload}
          className="flex items-center gap-2 text-sm bg-surface hover:bg-white/10 border border-white/10 px-4 py-2 rounded-lg transition-colors text-white"
        >
          <Download className="w-4 h-4" /> Download as .txt
        </button>
      </div>

      <div className="bg-[#1C2128] border border-white/10 rounded-xl p-8 md:p-12 shadow-2xl">
        <div className="text-gray-200 text-base md:text-lg leading-relaxed whitespace-pre-wrap font-serif">
          {coverLetter}
        </div>
      </div>
    </div>
  );
}
