import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getJobs, getProfile, saveJob } from '../utils/db';
import { generateCoverLetter } from '../utils/aiApi';
import LoadingOverlay from '../components/LoadingOverlay';
import CoverLetterDisplay from '../components/CoverLetterDisplay';
import RegenerateButton from '../components/RegenerateButton';
import { ArrowLeft } from 'lucide-react';

export default function CoverLetter() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [profile, setProfile] = useState(null);
  
  const [tone, setTone] = useState('');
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
    if (found.coverLetter) {
      setTone(found.coverLetter.tone || '');
    }
  }, [id, navigate]);

  if (!job || !profile) return null;

  const handleGenerate = async (e) => {
    e?.preventDefault();
    if (!tone.trim()) {
      setError("Please describe a tone for the cover letter.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await generateCoverLetter(
        profile.resumeText, 
        job.description, 
        job.title, 
        job.company, 
        tone
      );
      
      const updatedJob = {
        ...job,
        coverLetter: {
          tone: tone.trim(),
          body: result,
          generatedAt: new Date().toISOString()
        }
      };
      
      saveJob(updatedJob);
      setJob(updatedJob);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to generate cover letter.");
    } finally {
      setIsLoading(false);
    }
  };

  const hasResult = !!job.coverLetter?.body;

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 pb-20">
      {isLoading && <LoadingOverlay message="Drafting your cover letter..." />}

      <div className="mb-10 flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6">
        <div>
          <button 
            onClick={() => navigate(`/job/${job.id}`)}
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Job
          </button>
          <h1 className="text-3xl font-bold text-white tracking-tight mb-2">Cover Letter</h1>
          <div className="text-xl text-electricBlue font-medium">{job.title} at {job.company}</div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-8 text-red-400 text-sm">
          {error}
        </div>
      )}

      {!hasResult ? (
        <form onSubmit={handleGenerate} className="bg-surface border border-white/10 rounded-xl p-6 md:p-8 shadow-2xl max-w-2xl">
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-300 mb-2">Describe your preferred tone</label>
            <textarea 
              rows="4"
              value={tone}
              maxLength={300}
              onChange={(e) => setTone(e.target.value)}
              placeholder="e.g. Professional but warm, avoid corporate jargon. Sound like a real person, not a robot."
              className="w-full bg-background border border-white/10 rounded-lg p-4 text-white focus:outline-none focus:border-electricBlue transition-colors resize-none"
            ></textarea>
            <div className="text-right text-xs text-gray-500 mt-2">{tone.length}/300</div>
          </div>
          
          <button 
            type="submit" 
            disabled={isLoading || !tone.trim()}
            className="w-full sm:w-auto bg-electricBlue hover:bg-blue-500 text-white font-semibold py-3.5 px-8 rounded-lg disabled:opacity-50 transition-colors"
          >
            Generate Cover Letter
          </button>
        </form>
      ) : (
        <div>
          <CoverLetterDisplay coverLetter={job.coverLetter.body} />
          <div className="flex justify-center mt-10">
            <RegenerateButton onClick={() => setJob({ ...job, coverLetter: null })} isLoading={isLoading} />
          </div>
        </div>
      )}
    </div>
  );
}
