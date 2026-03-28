import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getJobs, getProfile, saveJob } from '../utils/db';
import { generateResumeTips } from '../utils/aiApi';
import LoadingOverlay from '../components/LoadingOverlay';
import KeywordPill from '../components/KeywordPill';
import ResumeTipCard from '../components/ResumeTipCard';
import RegenerateButton from '../components/RegenerateButton';
import { ArrowLeft } from 'lucide-react';

export default function ResumeTips() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [profile, setProfile] = useState(null);
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const jobs = getJobs();
    const found = jobs.find(j => j.id === id);
    const prof = getProfile();
    
    if (!found || !prof) {
      navigate('/dashboard', { replace: true });
      return;
    }
    setJob(found);
    setProfile(prof);
  }, [id, navigate]);

  if (!job || !profile) return null;

  const handleGenerate = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await generateResumeTips(
        profile.resumeText, 
        job.description, 
        profile.skills,
        job.requirements
      );
      
      const updatedJob = {
        ...job,
        resumeTips: {
          ...result,
          generatedAt: new Date().toISOString()
        }
      };
      
      saveJob(updatedJob);
      setJob(updatedJob);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to generate resume tips.");
    } finally {
      setIsLoading(false);
    }
  };

  const tips = job.resumeTips;
  const hasResult = !!tips;

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 pb-20">
      {isLoading && <LoadingOverlay message="Analyzing your resume against the job..." />}

      <div className="mb-10 flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-white/10">
        <div>
          <button 
            onClick={() => navigate(`/job/${job.id}`)}
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Job
          </button>
          <h1 className="text-3xl font-bold text-white tracking-tight mb-2">Resume Tips</h1>
          <div className="text-xl text-electricBlue font-medium">{job.title} at {job.company}</div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-8 text-red-400 text-sm">
          {error}
        </div>
      )}

      {!hasResult ? (
        <div className="bg-surface border border-white/10 rounded-xl p-8 md:p-12 text-center max-w-2xl mx-auto mt-12 shadow-2xl">
          <h2 className="text-2xl font-bold text-white mb-4">Optimize your resume</h2>
          <p className="text-gray-400 mb-8 max-w-lg mx-auto leading-relaxed">
            We'll analyze your resume against this job description and suggest specific edits to improve your match.
          </p>
          <button 
            onClick={handleGenerate}
            disabled={isLoading}
            className="w-full sm:w-auto bg-electricBlue hover:bg-blue-500 text-white font-semibold py-3.5 px-8 rounded-lg disabled:opacity-50 transition-colors"
          >
            Generate Resume Tips
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-12">
          
          {/* Section 1: Keywords */}
          {tips.keywords?.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-white mb-2">Missing Keywords</h2>
              <p className="text-gray-400 text-sm mb-6">
                These terms appear in the job description but are absent from your resume. Add them where truthful and relevant.
              </p>
              <div className="flex flex-wrap gap-3">
                {tips.keywords.map((kw, i) => <KeywordPill key={i} keyword={kw} />)}
              </div>
            </section>
          )}

          {/* Section 2: Additions */}
          {tips.additions?.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-white mb-6">Suggested Additions</h2>
              <div className="flex flex-col gap-6">
                {tips.additions.map((add, i) => (
                  <ResumeTipCard key={i} data={add} isRewrite={false} />
                ))}
              </div>
            </section>
          )}

          {/* Section 3: Rewrites */}
          {tips.rewrites?.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-white mb-6">Rewrite Suggestions</h2>
              <div className="flex flex-col gap-6">
                {tips.rewrites.map((rw, i) => (
                  <ResumeTipCard key={i} data={rw} isRewrite={true} />
                ))}
              </div>
            </section>
          )}

          <div className="flex justify-center mt-12 pt-8 border-t border-white/5">
            <RegenerateButton onClick={handleGenerate} isLoading={isLoading} />
          </div>

        </div>
      )}
    </div>
  );
}
