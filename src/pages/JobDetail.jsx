import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getJobs, getProfile, saveJob, updateJobStatus } from '../utils/db';
import RadarChart from '../components/RadarChart';
import FitScore from '../components/FitScore';
import SkillBreakdown from '../components/SkillBreakdown';
import { generateGapRecommendations } from '../utils/aiApi';
import { ArrowLeft, CheckCircle2, BookOpen, Loader2, Brain, Briefcase, ChevronDown, ChevronUp } from 'lucide-react';


export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [profile, setProfile] = useState(null);
  const [gapRecs, setGapRecs] = useState(null);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [recError, setRecError] = useState(null);
  const [showGapRecs, setShowGapRecs] = useState(false);

  useEffect(() => {
    const jobs = getJobs();
    const found = jobs.find(j => j.id === id);
    if (!found) {
      navigate('/dashboard', { replace: true });
      return;
    }
    setJob(found);
    setProfile(getProfile());
    if (found.gapRecommendations) setGapRecs(found.gapRecommendations);
  }, [id, navigate]);

  const handleLoadGapRecs = async () => {
    if (!job?.topGaps?.length) return;
    setIsLoadingRecs(true);
    setRecError(null);
    try {
      const result = await generateGapRecommendations(job.topGaps, job.jobDescription, job.title);
      setGapRecs(result);
      saveJob({ ...job, gapRecommendations: result });
    } catch (err) {
      setRecError(err.message);
    } finally {
      setIsLoadingRecs(false);
    }
  };

  if (!job || !profile) return null;

  const isQualified = job.fitScore >= 65;

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 pb-20">
      {/* Header */}
      <div className="mb-10 flex flex-col md:flex-row md:items-start justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </button>
          <h1 className="text-3xl font-bold text-white tracking-tight mb-2">{job.title}</h1>
          <div className="text-xl text-electricBlue font-medium">{job.company}</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-sm text-gray-500 font-medium bg-surface px-4 py-2 rounded-lg border border-white/5">
            Analyzed on {new Date(job.analyzedAt).toLocaleDateString()}
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        
        {/* Left Column: Radar Chart */}
        <div className="bg-surface border border-white/10 rounded-xl p-6 shadow-2xl flex flex-col items-center justify-center min-h-[500px]">
          <RadarChart userSkills={profile.skills} jobRequirements={job.requirements} />
        </div>

        {/* Right Column: Score & Breakdown */}
        <div className="flex flex-col gap-6">
          <div className="bg-surface border border-white/10 rounded-xl flex items-center justify-center pt-8 pb-4">
            <FitScore score={job.fitScore} />
          </div>

          {(job.topStrengths?.length > 0 || job.topGaps?.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-surface border border-white/10 rounded-xl p-6">
              
              {job.topStrengths?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4 border-b border-white/10 pb-2">Top Strengths</h3>
                  <div className="flex flex-col gap-2">
                    {job.topStrengths.map((str, i) => (
                      <div key={i} className="bg-electricBlue/10 text-electricBlue border border-electricBlue/20 px-3 py-2 rounded-md text-sm font-medium">
                        ✦ {str}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {job.topGaps?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4 border-b border-white/10 pb-2">Top Gaps</h3>
                  <div className="flex flex-col gap-2">
                    {job.topGaps.map((gap, i) => (
                      <div key={i} className="bg-red-500/10 text-red-400 border border-red-500/20 px-3 py-2 rounded-md text-sm font-medium">
                        ⚠️ {gap}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}

          <SkillBreakdown userSkills={profile.skills} jobRequirements={job.requirements} />
        </div>
      </div>

      {/* Gap Learning Recommendations */}
      {job.topGaps?.length > 0 && (
        <div className="mt-8 bg-surface border border-white/[0.07] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sensiAmber" />
              <h3 className="text-white font-bold">Close Your Gaps</h3>
            </div>
            {!gapRecs && (
              <button
                onClick={handleLoadGapRecs}
                disabled={isLoadingRecs}
                className="flex items-center gap-2 bg-sensiAmber/10 hover:bg-sensiAmber/20 border border-sensiAmber/20 text-sensiAmber text-sm font-semibold px-4 py-1.5 rounded-lg transition-all disabled:opacity-50"
              >
                {isLoadingRecs ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
                {isLoadingRecs ? 'Generating...' : 'Get Recommendations'}
              </button>
            )}
          </div>
          <p className="text-gray-500 text-sm mb-4">
            Learning resources to close your gaps in: <span className="text-sensiAmber">{job.topGaps?.join(', ')}</span>
          </p>

          {recError && <p className="text-red-400 text-sm mb-4">{recError}</p>}

          {gapRecs?.recommendations?.map(({ dimension, resources }) => (
            <div key={dimension} className="mb-5 last:mb-0">
              <h4 className="text-sm font-semibold text-gray-300 mb-2 border-b border-white/[0.05] pb-2">{dimension}</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {resources.map((r, i) => {
                  const icons = { course: '📚', project: '🛠️', certification: '🏅' };
                  return (
                    <div key={i} className="bg-background border border-white/[0.06] rounded-xl p-4">
                      <div className="text-lg mb-1">{icons[r.type] || '📌'}</div>
                      <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1.5">{r.type}</div>
                      <p className="text-sm text-white font-medium mb-1">{r.title}</p>
                      <p className="text-xs text-gray-500 leading-relaxed">{r.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

    {/* Threshold Banner (Phase 2 features) */}
      {isQualified && (
        <div className="mt-12">
          <div className="bg-green-500/10 border-2 border-green-500/30 rounded-xl p-6 text-center shadow-lg">
            <h2 className="text-2xl font-bold text-green-400 mb-2 mt-2">You qualify for this role!</h2>
            <p className="text-gray-400 mb-8 max-w-xl mx-auto">Your profile qualifies for this role. Use the tools below to strengthen your application.</p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6">

              <div className="flex flex-col items-center">
                <button
                  onClick={() => navigate(`/job/${job.id}/cover-letter`)}
                  className="bg-electricBlue hover:bg-indigo-500 text-white font-medium py-3 px-6 rounded-lg transition-colors w-full sm:w-auto flex items-center gap-2 justify-center"
                >
                  {!!job.coverLetter && <CheckCircle2 className="w-5 h-5 text-green-300" />}
                  {!!job.coverLetter ? "View Cover Letter" : "Generate Cover Letter"}
                </button>
              </div>

              <div className="flex flex-col items-center">
                <button
                  onClick={() => navigate(`/job/${job.id}/resume-tips`)}
                  className="bg-surface hover:bg-white/10 border border-white/10 text-white font-medium py-3 px-6 rounded-lg transition-colors w-full sm:w-auto flex items-center gap-2 justify-center"
                >
                  {!!job.resumeTips && <CheckCircle2 className="w-5 h-5 text-green-400" />}
                  {!!job.resumeTips ? "View Resume Tips" : "Resume Tips"}
                </button>
              </div>

              <div className="flex flex-col items-center">
                <button
                  onClick={() => navigate(`/job/${job.id}/recommendations`)}
                  className="bg-surface hover:bg-white/10 border border-white/10 text-white font-medium py-3 px-6 rounded-lg transition-colors w-full sm:w-auto flex items-center gap-2 justify-center"
                >
                  {!!job.recommendations && <CheckCircle2 className="w-5 h-5 text-green-400" />}
                  {!!job.recommendations ? "View Recommendations" : "Job Recommendations"}
                </button>
              </div>

              <div className="flex flex-col items-center">
                <button
                  onClick={() => navigate(`/job/${job.id}/interview-prep`)}
                  className="bg-surface hover:bg-white/10 border border-white/10 text-white font-medium py-3 px-6 rounded-lg transition-colors w-full sm:w-auto flex items-center gap-2 justify-center"
                >
                  {!!job.interviewPrep && <CheckCircle2 className="w-5 h-5 text-green-400" />}
                  <Brain className="w-5 h-5" />
                  {!!job.interviewPrep ? "View Interview Prep" : "Prep for Interview"}
                </button>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
