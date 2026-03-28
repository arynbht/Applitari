import React from 'react';

export default function SkillBreakdown({ userSkills, jobRequirements }) {
  const dimensions = Object.keys(jobRequirements || {});
  
  if (dimensions.length === 0) return null;

  return (
    <div className="w-full bg-surface border border-white/10 rounded-lg overflow-hidden mt-8">
      <div className="p-4 border-b border-white/10 bg-white/5">
        <h3 className="font-semibold text-white">Dimension Breakdown</h3>
      </div>
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-white/10 text-gray-400 text-xs uppercase tracking-wider bg-black/20">
            <th className="px-4 py-3 font-medium">Dimension</th>
            <th className="px-4 py-3 font-medium text-center">Your Score</th>
            <th className="px-4 py-3 font-medium text-center">Required</th>
            <th className="px-4 py-3 font-medium text-right">Delta</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {dimensions.map(dim => {
            const user = userSkills[dim] || 0;
            const req = jobRequirements[dim] || 0;
            const delta = user - req;
            let deltaEl = <span className="text-gray-500">0</span>;
            
            if (delta > 0) {
              deltaEl = <span className="text-green-400 font-medium">▲ +{delta}</span>;
            } else if (delta < 0) {
              deltaEl = <span className="text-red-400 font-medium">▼ {delta}</span>;
            }

            return (
              <tr key={dim} className="hover:bg-white/[0.02] transition-colors">
                <td className="px-4 py-3 font-medium text-gray-200">{dim}</td>
                <td className="px-4 py-3 text-center">{user}</td>
                <td className="px-4 py-3 text-center text-gray-400">{req}</td>
                <td className="px-4 py-3 text-right">{deltaEl}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
