import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getJobs, getProfile, saveJob } from '../utils/db';
import { generateJobRecommendations } from '../utils/aiApi';
import LoadingOverlay from '../components/LoadingOverlay';
import JobRecommendationCard from '../components/JobRecommendationCard';
import RegenerateButton from '../components/RegenerateButton';
import { ArrowLeft } from 'lucide-react';

export default function Recommendations() {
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
      const result = await generateJobRecommendations(
        profile.skills,
        job.title,
        job.description
      );
      
      const updatedJob = {
        ...job,
        recommendations: {
          roles: result.roles,
          generatedAt: new Date().toISOString()
        }
      };
      
      saveJob(updatedJob);
      setJob(updatedJob);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to generate job recommendations.");
    } finally {
      setIsLoading(false);
    }
  };

  const recs = job.recommendations;
  const hasResult = !!recs;

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 pb-20">
      {isLoading && <LoadingOverlay message="Finding roles that match your profile..." />}

      <div className="mb-10 flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6">
        <div>
          <button 
            onClick={() => navigate(`/job/${job.id}`)}
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Job
          </button>
          <h1 className="text-3xl font-bold text-white tracking-tight mb-2">You Might Also Fit</h1>
          <div className="text-xl text-gray-400 font-medium">Based on your skill profile, here are other roles worth exploring.</div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-8 text-red-400 text-sm">
          {error}
        </div>
      )}

      {!hasResult ? (
        <div className="bg-surface border border-white/10 rounded-xl p-8 md:p-12 text-center max-w-2xl mx-auto mt-12 shadow-2xl">
          <h2 className="text-2xl font-bold text-white mb-4">Discover similar paths</h2>
          <p className="text-gray-400 mb-8 max-w-lg mx-auto leading-relaxed">
            We'll use your current skills and this job context to recommend 5–8 alternative career titles tailored specifically to you.
          </p>
          <button 
            onClick={handleGenerate}
            disabled={isLoading}
            className="w-full sm:w-auto bg-electricBlue hover:bg-blue-500 text-white font-semibold py-3.5 px-8 rounded-lg disabled:opacity-50 transition-colors"
          >
            Find Matching Roles
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-10">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(recs.roles || []).map((role, i) => (
              <JobRecommendationCard key={i} role={role} />
            ))}
          </div>

          <div className="flex justify-center mt-8 pt-8 border-t border-white/5">
            <RegenerateButton onClick={handleGenerate} isLoading={isLoading} />
          </div>

        </div>
      )}
    </div>
  );
}
