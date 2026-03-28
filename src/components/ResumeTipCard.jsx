import React from 'react';

export default function ResumeTipCard({ data, isRewrite }) {
  if (isRewrite) {
    return (
      <div className="bg-surface border border-white/10 rounded-xl p-6 flex flex-col gap-4 shadow-sm hover:border-white/20 transition-colors">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
            <h4 className="text-xs font-bold text-red-400 uppercase tracking-wider mb-2">Before</h4>
            <div className="text-sm text-gray-300 font-mono whitespace-pre-wrap leading-relaxed">{data.original}</div>
          </div>
          <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4">
            <h4 className="text-xs font-bold text-green-400 uppercase tracking-wider mb-2">After</h4>
            <div className="text-sm text-gray-200 font-mono whitespace-pre-wrap leading-relaxed">{data.improved}</div>
          </div>
        </div>
        <div className="text-sm text-gray-400 pt-2 border-t border-white/5">
          <span className="font-semibold text-gray-300">Why this works: </span> {data.reason}
        </div>
      </div>
    );
  }

  // Additions card
  return (
    <div className="bg-surface border border-white/10 rounded-xl p-6 shadow-sm hover:border-white/20 transition-colors">
      <div className="flex items-center gap-2 mb-3">
        <span className="bg-white/10 text-gray-300 px-2.5 py-1 rounded-md text-xs font-semibold tracking-wide">
          Section: {data.section}
        </span>
      </div>
      <p className="text-white text-base font-medium mb-4 leading-snug">{data.suggestion}</p>
      
      <div className="bg-background border border-white/5 rounded-lg p-4">
        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Example:</h4>
        <div className="text-sm text-electricBlue font-mono whitespace-pre-wrap">{data.example}</div>
      </div>
    </div>
  );
}
