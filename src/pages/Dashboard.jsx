import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import RadarChart from '../components/RadarChart';
import JobTable from '../components/JobTable';
import TrendChart from '../components/TrendChart';
import { getProfile, getJobs, deleteJob, saveProfile, getScoreHistory, getBlindSpots } from '../utils/db';
import { refineSkillProfile } from '../utils/aiApi';
import { Send, Loader2, TrendingUp, AlertTriangle, Layers } from 'lucide-react';

export default function Dashboard() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [radarSkills, setRadarSkills] = useState(null);
  const [jobs, setJobs] = useState([]);

  // Refinement States
  const [chatInput, setChatInput] = useState('');
  const [explanation, setExplanation] = useState(null);
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState(null);

  const [scoreHistory, setScoreHistory] = useState([]);
  const [blindSpots, setBlindSpots] = useState(null);

  const loadData = () => {
    const prof = getProfile();
    if (!prof) {
      navigate('/setup', { replace: true });
      return;
    }
    setProfile(prof);
    setRadarSkills(getProfile().skills);
    setJobs(getJobs());

    // Seed score history if empty but profile exists
    const history = getScoreHistory();
    if (history.length === 0 && prof.skills) {
      const avg = Object.values(prof.skills).reduce((a, b) => a + b, 0) / 8;
      setScoreHistory([{ timestamp: prof.createdAt || new Date().toISOString(), averageScore: parseFloat(avg.toFixed(2)), skills: prof.skills }]);
    } else {
      setScoreHistory(history);
    }

    setBlindSpots(getBlindSpots(prof.skills));
  };

  useEffect(() => {
    loadData();
  }, [navigate]);

  if (!profile) return null;

  const handleDeleteJob = (id) => {
    deleteJob(id);
    loadData(); // Re-fetch
  };

  const handleRefineSubmit = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    setIsRefining(true);
    setError(null);
    setExplanation(null);

    try {
      const result = await refineSkillProfile(profile.resumeText, profile.skills, chatInput);

      const updatedSkills = result.updatedSkills;

      // Fix 1: Write to localStorage FIRST, then update state
      const updatedProfile = {
        ...profile,
        skills: updatedSkills,
        updatedAt: new Date().toISOString()
      };
      saveProfile(updatedProfile);

      // Fix 4: Re-read radar source directly from localStorage after write
      const freshSkills = getProfile().skills;
      setRadarSkills(freshSkills);
      setProfile(updatedProfile);
      setExplanation(result.explanation);
      setChatInput('');
    } catch (err) {
      setError(err.message || "Failed to refine profile.");
    } finally {
      setIsRefining(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      
      {/* Top Half: Profile details */}
      <div className="flex flex-col lg:flex-row gap-8 items-start mb-16">
        
        {/* Left Column */}
        <div className="w-full lg:w-1/3 flex flex-col gap-6">
          <div className="bg-surface border border-white/[0.07] rounded-2xl p-8 sticky top-6 shadow-card">
            <h1 className="text-2xl font-bold text-white mb-2 tracking-tight">
              {profile.name ? `Hey, ${profile.name}` : "Your Skill Profile"}
            </h1>
            <p className="text-gray-500 text-sm mb-8 leading-relaxed">
              Sensi mapped your skills across 8 dimensions using AI signal detection. Use the refinement tool below to challenge any score.
            </p>
            
            <div className="flex flex-col gap-3">
              <Link to="/analyze" className="w-full bg-electricBlue hover:bg-indigo-500 text-white font-semibold py-3 px-4 rounded-xl text-center transition-all shadow-glow">
                Analyze a Job
              </Link>
              <Link to="/setup" className="w-full bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] text-gray-300 font-medium py-3 px-4 rounded-xl text-center transition-all">
                Update Resume
              </Link>
            </div>
          </div>
        </div>
        
        {/* Right Column (Chart + Chat) */}
        <div className="w-full lg:w-2/3 flex flex-col gap-6">
          
          <div className="bg-surface border border-white/[0.07] rounded-2xl p-2 md:p-6 shadow-card flex items-center justify-center">
            <RadarChart userSkills={radarSkills} />
          </div>

          {/* Skill Growth Trend */}
          <div className="bg-surface border border-white/[0.07] rounded-2xl p-6 shadow-card">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-electricBlue" />
              <h3 className="text-white font-bold">Skill Growth</h3>
            </div>
            <div className="h-36">
              <TrendChart scoreHistory={scoreHistory} />
            </div>
          </div>

          {/* Blind Spots */}
          {blindSpots && (
            <div className="bg-sensiAmber/5 border border-sensiAmber/20 rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="w-4 h-4 text-sensiAmber" />
                <h3 className="text-white font-bold">Recurring Blind Spots</h3>
              </div>
              <p className="text-gray-500 text-xs mb-4">Dimensions that consistently gap across your job analyses.</p>
              <div className="flex flex-col gap-3">
                {blindSpots.map(({ dimension, avgGap }) => (
                  <div key={dimension}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm text-gray-300">{dimension}</span>
                      <span className="text-xs text-sensiAmber font-semibold">avg {avgGap > 0 ? `−${avgGap}` : `+${Math.abs(avgGap)}`} pts</span>
                    </div>
                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-sensiAmber/60 rounded-full" style={{ width: `${Math.min(100, (avgGap / 10) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/resumes" className="flex items-center gap-1.5 mt-4 text-xs text-sensiAmber hover:underline">
                <Layers className="w-3 h-3" /> Try a focused resume version to address these gaps
              </Link>
            </div>
          )}

          {/* Numeric Score Breakdown */}
          {radarSkills && (
            <div className="bg-surface border border-white/10 rounded-xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-white font-bold">Score Breakdown</h3>
                <div className="flex items-center gap-2 bg-background border border-white/10 px-3 py-1.5 rounded-full">
                  <span className="text-xs text-gray-400">Average</span>
                  <span className="text-sm font-bold text-electricBlue">
                    {(Object.values(radarSkills).reduce((a, b) => a + b, 0) / Object.values(radarSkills).length).toFixed(1)}
                    <span className="text-gray-500 font-normal">/10</span>
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                {Object.entries(radarSkills).map(([dimension, score]) => {
                  const pct = Math.round((score / 10) * 100);
                  const color = score >= 8 ? '#58a6ff'
                    : score >= 6 ? '#3fb950'
                    : score >= 4 ? '#d29922'
                    : '#f85149';
                  return (
                    <div key={dimension}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm text-gray-300">{dimension}</span>
                        <span className="text-sm font-bold tabular-nums" style={{ color }}>
                          {score}<span className="text-gray-600 font-normal text-xs">/10</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-surface border border-white/[0.07] rounded-2xl p-6 shadow-card relative overflow-hidden">
            <h3 className="text-white font-bold mb-1.5">Challenge a score</h3>
            <p className="text-gray-500 text-sm mb-4">
              Think a dimension is underrated? Point to specific evidence in your resume and Sensi will re-evaluate it.
            </p>

            {explanation && (
              <div className="bg-electricBlue/10 border border-electricBlue/20 p-4 rounded-lg mb-6 flex gap-3">
                <div className="text-electricBlue text-sm leading-relaxed">
                  <span className="font-bold mr-2">Gemini:</span>
                  {explanation}
                </div>
              </div>
            )}

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-lg mb-6 text-red-400 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleRefineSubmit} className="relative flex items-center">
              <input 
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="e.g. My leadership score should be higher, I managed 5 people..."
                disabled={isRefining}
                className="w-full bg-background border border-white/10 text-white text-sm rounded-full pl-6 pr-14 py-4 focus:outline-none focus:border-electricBlue/50 transition-colors disabled:opacity-50"
              />
              <button 
                type="submit" 
                disabled={isRefining || !chatInput.trim()}
                className="absolute right-2 p-2 bg-electricBlue hover:bg-indigo-500 disabled:bg-white/5 text-white rounded-full transition-colors flex items-center justify-center"
              >
                {isRefining ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 ml-[-2px]" />}
              </button>
            </form>
          </div>

        </div>

      </div>

      {/* Bottom Half: Job History Table */}
      <div className="mt-12">
        <h2 className="text-2xl font-bold text-white mb-6">Job History</h2>
        <JobTable jobs={jobs} onDelete={handleDeleteJob} />
      </div>
      
    </div>
  );
}
