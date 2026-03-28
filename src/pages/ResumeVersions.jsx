import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getProfile, getResumeVersions, saveResumeVersion,
  deleteResumeVersion, activateResumeVersion, saveProfile
} from '../utils/db';
import { extractTextFromFile } from '../utils/extractText';
import { extractSkillProfile } from '../utils/aiApi';
import { ArrowLeft, Layers, Plus, Trash2, CheckCircle2, Loader2, X } from 'lucide-react';

function VersionCard({ version, isActive, isBase, onActivate, onDelete }) {
  const topSkills = Object.entries(version.skills)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);

  return (
    <div className={`bg-surface border rounded-2xl p-6 transition-all ${isActive ? 'border-electricBlue/40 shadow-glow' : 'border-white/[0.07]'}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-white font-bold">{version.name}</h3>
            {isActive && (
              <span className="text-xs bg-electricBlue/20 text-electricBlue border border-electricBlue/30 px-2 py-0.5 rounded-full font-semibold">
                Active
              </span>
            )}
            {isBase && !isActive && (
              <span className="text-xs bg-white/5 text-gray-500 border border-white/10 px-2 py-0.5 rounded-full">
                Base
              </span>
            )}
          </div>
          <p className="text-xs text-gray-600">
            Created {new Date(version.createdAt).toLocaleDateString()}
          </p>
        </div>
        {!isBase && (
          <button
            onClick={() => onDelete(version.id)}
            className="p-1.5 text-gray-600 hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {topSkills.map(([skill, score]) => (
          <span key={skill} className="text-xs bg-white/5 border border-white/[0.08] text-gray-400 px-2.5 py-1 rounded-lg">
            {skill.split(' ')[0]} · <span className="text-white font-semibold">{score}</span>
          </span>
        ))}
      </div>

      <button
        onClick={() => onActivate(isActive ? null : version.id)}
        className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-all ${
          isActive
            ? 'bg-white/[0.04] border border-white/[0.08] text-gray-400 hover:text-white'
            : 'bg-electricBlue hover:bg-indigo-500 text-white shadow-glow'
        }`}
      >
        {isActive ? 'Switch to Base Profile' : 'Activate This Version'}
      </button>
    </div>
  );
}

export default function ResumeVersions() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [versions, setVersions] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [versionName, setVersionName] = useState('');
  const [file, setFile] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef();

  const load = () => {
    const p = getProfile();
    if (!p) { navigate('/setup', { replace: true }); return; }
    setProfile(p);
    setVersions(getResumeVersions());
  };

  useEffect(() => { load(); }, [navigate]);

  const handleActivate = (versionId) => {
    activateResumeVersion(versionId);
    load();
  };

  const handleDelete = (id) => {
    if (!window.confirm('Delete this resume version?')) return;
    deleteResumeVersion(id);
    load();
  };

  const handleCreateVersion = async (e) => {
    e.preventDefault();
    if (!versionName.trim()) { setError('Please enter a name for this version.'); return; }
    if (!file) { setError('Please select a PDF file.'); return; }

    setIsAnalyzing(true);
    setError('');
    try {
      const resumeText = await extractTextFromFile(file);
      const skills = await extractSkillProfile(resumeText);
      const version = {
        id: `v_${Date.now()}`,
        name: versionName.trim(),
        resumeText,
        skills,
        createdAt: new Date().toISOString(),
      };
      saveResumeVersion(version);
      setShowForm(false);
      setVersionName('');
      setFile(null);
      load();
    } catch (err) {
      setError(err.message || 'Analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (!profile) return null;

  // Base "version" is the original profile
  const baseVersion = {
    id: '__base__',
    name: profile.name ? `${profile.name}'s Base Profile` : 'Base Profile',
    skills: profile.baseSkills || profile.skills,
    createdAt: profile.createdAt,
  };

  const isBaseActive = !profile.activeVersionId;

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <button
        onClick={() => navigate('/dashboard')}
        className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </button>

      <div className="mb-8 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Layers className="w-5 h-5 text-electricBlue" />
            <h1 className="text-2xl font-bold text-white tracking-tight">Resume Versions</h1>
          </div>
          <p className="text-gray-500 text-sm ml-8">Switch between resume versions to see how your radar changes by focus area.</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 bg-electricBlue hover:bg-indigo-500 text-white font-semibold px-4 py-2.5 rounded-xl transition-all shadow-glow text-sm"
        >
          <Plus className="w-4 h-4" /> Add Version
        </button>
      </div>

      {/* Add Version Form */}
      {showForm && (
        <div className="bg-surface border border-electricBlue/30 rounded-2xl p-6 mb-6 shadow-glow">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-white">New Resume Version</h3>
            <button onClick={() => { setShowForm(false); setError(''); }} className="text-gray-500 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleCreateVersion} className="flex flex-col gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Version Name</label>
              <input
                type="text"
                placeholder="e.g. ML-Focused, Full-Stack, Research Track"
                value={versionName}
                onChange={e => setVersionName(e.target.value)}
                className="w-full bg-background border border-white/[0.08] rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-electricBlue/60 focus:ring-1 focus:ring-electricBlue/40 transition-all text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Resume PDF</label>
              <div
                onClick={() => fileRef.current?.click()}
                className={`border border-dashed rounded-xl px-4 py-5 text-center cursor-pointer transition-all ${file ? 'border-electricBlue/40 bg-electricBlue/5' : 'border-white/[0.08] hover:border-white/20'}`}
              >
                <p className={`text-sm ${file ? 'text-electricBlue font-medium' : 'text-gray-500'}`}>
                  {file ? file.name : 'Click to select PDF'}
                </p>
              </div>
              <input ref={fileRef} type="file" accept=".pdf,.docx" hidden onChange={e => setFile(e.target.files[0])} />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={isAnalyzing}
              className="w-full bg-electricBlue hover:bg-indigo-500 text-white font-semibold py-3 rounded-xl transition-all disabled:opacity-40 flex items-center justify-center gap-2 shadow-glow"
            >
              {isAnalyzing ? <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing...</> : 'Analyze & Save Version'}
            </button>
          </form>
        </div>
      )}

      {/* Version Cards */}
      <div className="flex flex-col gap-4">
        <VersionCard
          version={baseVersion}
          isActive={isBaseActive}
          isBase={true}
          onActivate={handleActivate}
          onDelete={() => {}}
        />
        {versions.map(v => (
          <VersionCard
            key={v.id}
            version={v}
            isActive={profile.activeVersionId === v.id}
            isBase={false}
            onActivate={handleActivate}
            onDelete={handleDelete}
          />
        ))}
        {versions.length === 0 && (
          <div className="text-center py-8 text-gray-600 text-sm">
            No additional versions yet. Click "Add Version" to create one.
          </div>
        )}
      </div>
    </div>
  );
}
