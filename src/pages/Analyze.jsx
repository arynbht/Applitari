import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingOverlay from '../components/LoadingOverlay';
import { analyzeJob } from '../utils/aiApi';
import { calculateFitScore } from '../utils/scoring';
import { getProfile, saveJob } from '../utils/db';

export default function Analyze() {
  const navigate = useNavigate();
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim()) {
      setError("Please paste a job description.");
      return;
    }

    const profile = getProfile();
    if (!profile) {
      navigate('/setup');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const jobData = await analyzeJob(description, profile.skills);
      const fitScore = calculateFitScore(profile.skills, jobData.requirements);
      
      const newJob = {
        ...jobData,
        description,
        fitScore,
        id: crypto.randomUUID(),
        analyzedAt: new Date().toISOString()
      };
      
      saveJob(newJob);
      navigate(`/job/${newJob.id}`);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Analysis failed — please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-12 px-6">
      {isLoading && <LoadingOverlay message="Analyzing job requirements..." />}
      
      <div className="mb-10 text-left">
        <h1 className="text-3xl font-bold mb-4 text-white tracking-tight">Analyze a Job Posting</h1>
        <p className="text-gray-400">Paste the job description below and our AI will extract the required skills to calculate your fit score.</p>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-8 text-red-400 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-surface border border-white/10 rounded-xl p-6 shadow-2xl">
        <div className="mb-6">
          <textarea 
            rows="12"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Paste the full job description here..."
            className="w-full bg-background border border-white/10 rounded-lg p-4 text-white focus:outline-none focus:border-electricBlue focus:ring-1 focus:ring-electricBlue transition-colors resize-y text-sm font-mono"
          ></textarea>
        </div>

        <div className="mb-8">
          <label className="block text-sm font-semibold text-gray-300 mb-2">Or enter a job posting URL</label>
          <input 
            type="url" 
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            disabled
            className="w-full bg-background border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none opacity-50 cursor-not-allowed"
          />
          <p className="text-xs text-gray-500 mt-2">URL parsing coming in a future update — paste the description above for now</p>
        </div>

        <button 
          type="submit" 
          disabled={isLoading || !description.trim()}
          className="w-full bg-electricBlue hover:bg-blue-500 text-white font-semibold py-3.5 px-4 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Analyze Fit
        </button>
      </form>
    </div>
  );
}
