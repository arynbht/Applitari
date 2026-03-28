import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { getJobs, getProfile, saveJob } from '../utils/db';
import { generateInterviewPrep } from '../utils/aiApi';
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, CheckCircle2, Brain } from 'lucide-react';

const CATEGORY_STYLES = {
  technical:   { label: 'Technical',   bg: 'bg-electricBlue/10',   text: 'text-electricBlue',   border: 'border-electricBlue/20' },
  behavioral:  { label: 'Behavioral',  bg: 'bg-purple-500/10',     text: 'text-purple-400',      border: 'border-purple-500/20' },
  situational: { label: 'Situational', bg: 'bg-sensiAmber/10',     text: 'text-sensiAmber',      border: 'border-sensiAmber/20' },
  culture:     { label: 'Culture',     bg: 'bg-sensiGreen/10',     text: 'text-sensiGreen',      border: 'border-sensiGreen/20' },
};

function QuestionCard({ q, index }) {
  const [open, setOpen] = useState(index === 0);
  const style = CATEGORY_STYLES[q.category] || CATEGORY_STYLES.behavioral;

  return (
    <div className="bg-surface border border-white/[0.07] rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-start justify-between gap-4 p-5 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-start gap-4 flex-1">
          <span className="text-gray-600 font-bold text-sm tabular-nums mt-0.5 w-5 shrink-0">{index + 1}</span>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1.5">
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${style.bg} ${style.text} ${style.border}`}>
                {style.label}
              </span>
            </div>
            <p className="text-white font-medium leading-snug">{q.question}</p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-gray-500 shrink-0 mt-0.5" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500 shrink-0 mt-0.5" />
        )}
      </button>

      {open && q.talkingPoints?.length > 0 && (
        <div className="px-5 pb-5 pl-14 border-t border-white/[0.04]">
          <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mt-4 mb-3">Talking Points from Your Resume</p>
          <ul className="flex flex-col gap-2">
            {q.talkingPoints.map((pt, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-gray-300 leading-relaxed">
                <span className="text-electricBlue mt-1 shrink-0">→</span>
                {pt}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function InterviewPrep() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [profile, setProfile] = useState(null);
  const [prep, setPrep] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const jobs = getJobs();
    const found = jobs.find(j => j.id === id);
    if (!found) { navigate('/dashboard', { replace: true }); return; }
    setJob(found);
    setProfile(getProfile());
    if (found.interviewPrep) setPrep(found.interviewPrep);
  }, [id, navigate]);

  const handleGenerate = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await generateInterviewPrep(
        profile.resumeText,
        job.jobDescription,
        job.title,
        job.company
      );
      setPrep(result);
      saveJob({ ...job, interviewPrep: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (!job || !profile) return null;

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <button
        onClick={() => navigate(`/job/${id}`)}
        className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Job Analysis
      </button>

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-xl bg-electricBlue/15 border border-electricBlue/20 flex items-center justify-center">
            <Brain className="w-5 h-5 text-electricBlue" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Interview Prep</h1>
        </div>
        <p className="text-gray-500 text-sm ml-12">
          {job.title} @ {job.company}
        </p>
      </div>

      {!prep && !isLoading && (
        <div className="bg-surface border border-white/[0.07] rounded-2xl p-10 text-center shadow-card">
          <Brain className="w-12 h-12 text-electricBlue/40 mx-auto mb-4" />
          <h2 className="text-white font-bold text-lg mb-2">Ready to prep?</h2>
          <p className="text-gray-500 text-sm mb-6 max-w-sm mx-auto">
            Gemini will generate 9 interview questions tailored to this specific role and your resume, with talking points drawn from your actual experience.
          </p>
          <button
            onClick={handleGenerate}
            className="bg-electricBlue hover:bg-indigo-500 text-white font-semibold px-8 py-3 rounded-xl transition-all shadow-glow"
          >
            Generate Interview Questions
          </button>
        </div>
      )}

      {isLoading && (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <Loader2 className="w-8 h-8 text-electricBlue animate-spin" />
          <p className="text-gray-400 text-sm">Crafting your personalised questions...</p>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400 text-sm mb-6">
          {error}
        </div>
      )}

      {prep && (
        <>
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm text-gray-500">{prep.questions?.length} questions generated</p>
            <div className="flex items-center gap-2 text-sensiGreen text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>Prepared</span>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            {prep.questions?.map((q, i) => (
              <QuestionCard key={i} q={q} index={i} />
            ))}
          </div>
          <button
            onClick={handleGenerate}
            className="mt-6 w-full bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] text-gray-400 hover:text-white font-medium py-3 rounded-xl text-sm transition-all"
          >
            Regenerate Questions
          </button>
        </>
      )}
    </div>
  );
}
