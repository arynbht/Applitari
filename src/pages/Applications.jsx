import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getJobs, updateJobStatus, getProfile } from '../utils/db';
import { ArrowLeft, Briefcase, TrendingUp, Award, XCircle } from 'lucide-react';

const STATUSES = [
  { value: '',            label: 'Not tracked',  color: '#474D57' },
  { value: 'saved',       label: 'Saved',         color: '#8B949E' },
  { value: 'applied',     label: 'Applied',       color: '#58A6FF' },
  { value: 'phone_screen',label: 'Phone Screen',  color: '#D29922' },
  { value: 'interview',   label: 'Interview',     color: '#6366F1' },
  { value: 'offer',       label: 'Offer',         color: '#3FB950' },
  { value: 'rejected',    label: 'Rejected',      color: '#F85149' },
];

function statusMeta(val) {
  return STATUSES.find(s => s.value === val) || STATUSES[0];
}

function FitBadge({ score }) {
  const color = score >= 65 ? '#3FB950' : score >= 50 ? '#D29922' : '#F85149';
  return (
    <span className="font-bold tabular-nums text-sm" style={{ color }}>
      {score}%
    </span>
  );
}

function SuccessInsight({ jobs }) {
  const terminal = jobs.filter(j => j.applicationStatus === 'offer' || j.applicationStatus === 'rejected');
  if (terminal.length < 3) return null;

  const conversionStatuses = ['phone_screen', 'interview', 'offer'];
  const highFit  = jobs.filter(j => j.fitScore >= 65);
  const lowFit   = jobs.filter(j => j.fitScore < 65 && j.applicationStatus);

  const rate = (group) => {
    const tracked = group.filter(j => j.applicationStatus && j.applicationStatus !== 'saved');
    if (!tracked.length) return null;
    const converted = tracked.filter(j => conversionStatuses.includes(j.applicationStatus));
    return Math.round((converted.length / tracked.length) * 100);
  };

  const highRate = rate(highFit);
  const lowRate  = rate(lowFit);
  if (highRate === null) return null;

  return (
    <div className="bg-electricBlue/10 border border-electricBlue/20 rounded-2xl p-6 mb-8">
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="w-4 h-4 text-electricBlue" />
        <h3 className="text-sm font-bold text-electricBlue uppercase tracking-wider">Feedback Loop Insight</h3>
      </div>
      <p className="text-white text-base font-medium mb-1">
        Jobs where your fit score was ≥ 65%:{' '}
        <span className="text-sensiGreen font-bold">{highRate}% progressed to a next step.</span>
      </p>
      {lowRate !== null && (
        <p className="text-gray-400 text-sm">
          Jobs where your fit score was &lt; 65%: {lowRate}% progressed.
        </p>
      )}
    </div>
  );
}

export default function Applications() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);

  const load = () => setJobs(getJobs());
  useEffect(() => {
    if (!getProfile()) { navigate('/setup', { replace: true }); return; }
    load();
  }, [navigate]);

  const handleStatusChange = (id, newStatus) => {
    updateJobStatus(id, newStatus);
    load();
  };

  const statCounts = {
    total:     jobs.filter(j => j.applicationStatus && j.applicationStatus !== '').length,
    inPipeline: jobs.filter(j => ['applied','phone_screen','interview'].includes(j.applicationStatus)).length,
    offers:    jobs.filter(j => j.applicationStatus === 'offer').length,
    rejected:  jobs.filter(j => j.applicationStatus === 'rejected').length,
  };

  const STAT_CARDS = [
    { label: 'Tracked',    value: statCounts.total,     icon: Briefcase, color: '#6366F1' },
    { label: 'In Pipeline', value: statCounts.inPipeline, icon: TrendingUp, color: '#D29922' },
    { label: 'Offers',     value: statCounts.offers,    icon: Award,     color: '#3FB950' },
    { label: 'Rejected',   value: statCounts.rejected,  icon: XCircle,   color: '#F85149' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <button
        onClick={() => navigate('/dashboard')}
        className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </button>

      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Application Tracker</h1>
          <p className="text-gray-500 text-sm mt-1">Track your job applications and see how your fit score predicts outcomes.</p>
        </div>
        <Link to="/analyze" className="bg-electricBlue hover:bg-indigo-500 text-white font-semibold px-5 py-2.5 rounded-xl transition-all shadow-glow text-sm">
          + Analyze Job
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {STAT_CARDS.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-surface border border-white/[0.07] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Icon className="w-4 h-4" style={{ color }} />
              <span className="text-xs text-gray-500 font-semibold uppercase tracking-wider">{label}</span>
            </div>
            <div className="text-3xl font-bold text-white">{value}</div>
          </div>
        ))}
      </div>

      <SuccessInsight jobs={jobs} />

      {/* Table */}
      <div className="bg-surface border border-white/[0.07] rounded-2xl overflow-hidden shadow-card">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Briefcase className="w-10 h-10 text-gray-700 mb-4" />
            <p className="text-gray-500 font-medium">No jobs analyzed yet.</p>
            <Link to="/analyze" className="mt-4 text-sm text-electricBlue hover:underline">Analyze your first job →</Link>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="text-left py-4 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wider">Role</th>
                <th className="text-left py-4 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Fit</th>
                <th className="text-left py-4 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="text-left py-4 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider hidden md:table-cell">Analyzed</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job, i) => {
                const meta = statusMeta(job.applicationStatus);
                return (
                  <tr
                    key={job.id}
                    className={`border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors ${i === jobs.length - 1 ? 'border-b-0' : ''}`}
                  >
                    <td className="py-4 px-6">
                      <Link to={`/job/${job.id}`} className="font-semibold text-white hover:text-electricBlue transition-colors">
                        {job.title}
                      </Link>
                      <div className="text-xs text-gray-500 mt-0.5">{job.company}</div>
                    </td>
                    <td className="py-4 px-4">
                      <FitBadge score={job.fitScore} />
                    </td>
                    <td className="py-4 px-4">
                      <select
                        value={job.applicationStatus || ''}
                        onChange={e => handleStatusChange(job.id, e.target.value)}
                        className="bg-background border border-white/10 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-electricBlue/50 transition-colors cursor-pointer"
                        style={{ color: meta.color }}
                      >
                        {STATUSES.map(s => (
                          <option key={s.value} value={s.value} style={{ color: s.color }}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-500 hidden md:table-cell">
                      {new Date(job.analyzedAt).toLocaleDateString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
