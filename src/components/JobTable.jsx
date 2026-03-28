import React from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';

export default function JobTable({ jobs, onDelete }) {
  if (!jobs || jobs.length === 0) {
    return (
      <div className="text-center py-16 bg-surface rounded-lg border border-white/10">
        <h3 className="text-lg font-medium text-white mb-2">No comparisons yet.</h3>
        <p className="text-gray-400 mb-6">Analyze your first job posting to get started and see how you rank.</p>
        <Link to="/analyze" className="bg-electricBlue hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg font-medium transition-colors">
          Analyze a Job
        </Link>
      </div>
    );
  }

  const getScoreColor = (score) => {
    if (score >= 65) return 'bg-green-500/20 text-green-400 border border-green-500/30';
    if (score >= 50) return 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30';
    return 'bg-red-500/20 text-red-400 border border-red-500/30';
  };

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-white/10 bg-surface">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-white/5 border-b border-white/10 text-xs uppercase text-gray-400 font-semibold tracking-wider">
            <th className="px-6 py-4">Job Title & Company</th>
            <th className="px-6 py-4">Fit Score</th>
            <th className="px-6 py-4">Top Strengths</th>
            <th className="px-6 py-4">Top Gaps</th>
            <th className="px-6 py-4">Date Analyzed</th>
            <th className="px-6 py-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {jobs.map(job => (
            <tr key={job.id} className="hover:bg-white/[0.02] transition-colors">
              <td className="px-6 py-4">
                <div className="font-medium text-white">{job.title}</div>
                <div className="text-sm text-gray-400">{job.company}</div>
              </td>
              <td className="px-6 py-4">
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${getScoreColor(job.fitScore)}`}>
                  {job.fitScore}
                </span>
              </td>
              <td className="px-6 py-4 max-w-[200px]">
                <div className="flex flex-wrap gap-1.5">
                  {(job.topStrengths || []).map((s, idx) => (
                    <span key={idx} className="bg-electricBlue/10 text-electricBlue border border-electricBlue/20 text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap">
                      {s}
                    </span>
                  ))}
                </div>
              </td>
              <td className="px-6 py-4 max-w-[180px]">
                <div className="flex flex-wrap gap-1.5">
                  {(job.topGaps || []).map((g, idx) => (
                    <span key={idx} className="bg-red-500/10 text-red-400 border border-red-500/20 text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap">
                      {g}
                    </span>
                  ))}
                </div>
              </td>
              <td className="px-6 py-4 text-sm text-gray-400">
                {new Date(job.analyzedAt).toLocaleDateString()}
              </td>
              <td className="px-6 py-4 text-right">
                <div className="flex items-center justify-end gap-3">
                  <Link to={`/job/${job.id}`} className="text-sm text-electricBlue hover:text-blue-400 font-medium transition-colors">
                    View
                  </Link>
                  <button 
                    onClick={() => {
                      if(window.confirm('Are you sure you want to delete this job analysis?')) {
                        onDelete(job.id)
                      }
                    }}
                    className="text-gray-500 hover:text-red-400 transition-colors p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
