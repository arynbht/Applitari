import React from 'react';

export default function JobRecommendationCard({ role }) {
  const handleSearchTermClick = (e, term) => {
    e.preventDefault();
    const query = encodeURIComponent(term + " jobs");
    window.open(`https://www.google.com/search?q=${query}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="bg-surface border border-white/10 rounded-xl p-6 shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-white/20 transition-all flex flex-col">
      <div className="mb-4">
        <h3 className="text-xl font-bold text-white mb-1 group-hover:text-electricBlue transition-colors">{role.title}</h3>
        <span className="text-xs font-medium text-gray-400 uppercase tracking-wider bg-white/5 px-2 py-1 rounded-md">{role.industry}</span>
      </div>
      
      <p className="text-sm text-gray-300 leading-relaxed flex-grow mb-6">
        {role.whyItFits}
      </p>

      <div className="pt-4 border-t border-white/5 mt-auto">
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Suggested Searches</h4>
        <div className="flex flex-wrap gap-2">
          {role.searchTerms.map((term, i) => (
            <button
              key={i}
              onClick={(e) => handleSearchTermClick(e, term)}
              className="bg-electricBlue/10 hover:bg-electricBlue text-electricBlue hover:text-white border border-electricBlue/20 text-xs px-3 py-1.5 rounded-full transition-colors cursor-pointer text-left"
            >
              {term}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
