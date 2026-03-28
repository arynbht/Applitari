import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import FileUpload from '../components/FileUpload';
import LoadingOverlay from '../components/LoadingOverlay';
import { extractTextFromFile } from '../utils/extractText';
import { extractSkillProfile } from '../utils/aiApi';
import { saveProfile, getProfile } from '../utils/db';

export default function Setup() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [resume, setResume] = useState(null);
  const [transcript, setTranscript] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [existingProfile, setExistingProfile] = useState(false);

  useEffect(() => {
    if (getProfile()) setExistingProfile(true);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!resume) {
      setError("Resume is required.");
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      const resumeText = await extractTextFromFile(resume);
      const transcriptText = transcript ? await extractTextFromFile(transcript) : null;
      const skills = await extractSkillProfile(resumeText, transcriptText);
      saveProfile({ name: name.trim() || undefined, resumeText, transcriptText, skills });
      navigate('/dashboard');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Analysis failed — please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 py-16">
      {isLoading && <LoadingOverlay message="Analyzing your resume..." />}

      {/* Logo lockup */}
      <div className="flex items-center gap-2.5 mb-10">
        <div className="w-8 h-8 rounded-lg bg-electricBlue flex items-center justify-center shadow-glow">
          <svg width="16" height="16" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="2.5" fill="white" />
            <circle cx="7" cy="7" r="5.5" stroke="white" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="2.5 2" />
          </svg>
        </div>
        <span className="text-xl font-bold tracking-tight text-white">sensi</span>
      </div>

      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold mb-3 text-white tracking-tight leading-tight">
            Build your career profile
          </h1>
          <p className="text-gray-400 text-sm leading-relaxed">
            Upload your resume and Sensi's AI will map your skills across 8 dimensions — then match you to roles with precision.
          </p>
        </div>

        {existingProfile && (
          <div className="bg-sensiAmber/10 border border-sensiAmber/20 rounded-xl p-4 mb-6 text-yellow-200 text-sm flex gap-3 items-start">
            <div className="mt-0.5 text-sensiAmber">⚠</div>
            <div>
              <span className="font-semibold block mb-0.5">Existing profile detected</span>
              <span className="text-yellow-200/70">This will overwrite your skill scores. Job history is preserved.</span>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-sensiRed/10 border border-sensiRed/20 rounded-xl p-4 mb-6 text-red-400 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-surface border border-white/[0.07] rounded-2xl p-7 shadow-card">
          <div className="mb-5">
            <label className="block text-sm font-semibold text-gray-300 mb-2">
              Your name <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Jane Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-background border border-white/[0.08] rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-electricBlue/60 focus:ring-1 focus:ring-electricBlue/40 transition-all text-sm"
            />
          </div>

          <FileUpload label="Resume" onFileSelect={setResume} accept=".pdf,.docx" />
          <FileUpload label="Academic Transcript" onFileSelect={setTranscript} optional={true} accept=".pdf" />

          <button
            type="submit"
            disabled={isLoading || !resume}
            className="w-full bg-electricBlue hover:bg-indigo-500 text-white font-semibold py-3.5 px-4 rounded-xl mt-5 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-glow"
          >
            Analyze my resume →
          </button>

          <p className="text-center text-xs text-gray-600 mt-4">
            Your resume is processed locally and never stored on a server.
          </p>
        </form>
      </div>
    </div>
  );
}

