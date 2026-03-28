const DB_KEY = 'skillradar_db';

export function getDB() {
  const data = localStorage.getItem(DB_KEY);
  if (!data) {
    return { profile: null, jobs: [], scoreHistory: [], resumeVersions: [] };
  }
  try {
    const parsed = JSON.parse(data);
    return {
      scoreHistory: [],
      resumeVersions: [],
      ...parsed,
      jobs: parsed.jobs || [],
    };
  } catch (e) {
    console.error("Failed to parse DB, resetting", e);
    return { profile: null, jobs: [], scoreHistory: [], resumeVersions: [] };
  }
}

export function saveDB(data) {
  localStorage.setItem(DB_KEY, JSON.stringify(data));
}

export function getProfile() {
  return getDB().profile || null;
}

export function saveProfile(profile) {
  const db = getDB();
  const existingProfile = db.profile;

  // Track score history only when a new resume is uploaded (resumeText changes)
  const isNewUpload =
    profile.resumeText &&
    (!existingProfile || existingProfile.resumeText !== profile.resumeText);

  if (isNewUpload && profile.skills) {
    const vals = Object.values(profile.skills);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    db.scoreHistory = [
      ...(db.scoreHistory || []),
      {
        timestamp: new Date().toISOString(),
        averageScore: parseFloat(avg.toFixed(2)),
        skills: { ...profile.skills },
      },
    ];
  }

  db.profile = {
    ...existingProfile,
    ...profile,
    updatedAt: new Date().toISOString(),
    createdAt: existingProfile?.createdAt || new Date().toISOString(),
  };
  saveDB(db);
}

export function getJobs() {
  const db = getDB();
  return (db.jobs || []).sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt));
}

export function saveJob(job) {
  const db = getDB();
  const existingIndex = db.jobs.findIndex(j => j.id === job.id);
  if (existingIndex >= 0) {
    db.jobs[existingIndex] = { ...db.jobs[existingIndex], ...job };
  } else {
    db.jobs.push(job);
  }
  saveDB(db);
}

export function updateJobStatus(id, status) {
  const db = getDB();
  const idx = db.jobs.findIndex(j => j.id === id);
  if (idx >= 0) {
    db.jobs[idx] = {
      ...db.jobs[idx],
      applicationStatus: status,
      appliedAt: db.jobs[idx].appliedAt || new Date().toISOString(),
    };
    saveDB(db);
  }
}

export function deleteJob(id) {
  const db = getDB();
  db.jobs = db.jobs.filter(j => j.id !== id);
  saveDB(db);
}

// Score history for trend chart
export function getScoreHistory() {
  return getDB().scoreHistory || [];
}

// Blind spot detection: requires ≥5 analyzed jobs
export function getBlindSpots(profileSkills) {
  const jobs = getJobs().filter(j => j.requirements);
  if (jobs.length < 5) return null;

  const dimensions = Object.keys(profileSkills);
  const gaps = {};

  dimensions.forEach(dim => {
    const gapValues = jobs.map(job => {
      const req = job.requirements[dim] ?? 0;
      const user = profileSkills[dim] ?? 0;
      return req - user; // positive = user falls short
    });
    gaps[dim] = gapValues.reduce((a, b) => a + b, 0) / gapValues.length;
  });

  return Object.entries(gaps)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([dimension, avgGap]) => ({
      dimension,
      avgGap: parseFloat(avgGap.toFixed(1)),
    }));
}

// Resume version management
export function getResumeVersions() {
  return getDB().resumeVersions || [];
}

export function saveResumeVersion(version) {
  const db = getDB();
  db.resumeVersions = db.resumeVersions || [];
  const idx = db.resumeVersions.findIndex(v => v.id === version.id);
  if (idx >= 0) {
    db.resumeVersions[idx] = version;
  } else {
    db.resumeVersions.push(version);
  }
  saveDB(db);
}

export function deleteResumeVersion(id) {
  const db = getDB();
  db.resumeVersions = (db.resumeVersions || []).filter(v => v.id !== id);
  // If deleted version was active, revert to base
  if (db.profile?.activeVersionId === id) {
    db.profile = {
      ...db.profile,
      skills: db.profile.baseSkills || db.profile.skills,
      activeVersionId: null,
    };
  }
  saveDB(db);
}

export function activateResumeVersion(versionId) {
  const db = getDB();
  if (!db.profile) return;

  if (versionId === null) {
    // Revert to base profile
    db.profile = {
      ...db.profile,
      skills: db.profile.baseSkills || db.profile.skills,
      activeVersionId: null,
    };
  } else {
    const version = (db.resumeVersions || []).find(v => v.id === versionId);
    if (!version) return;
    // Save base skills before first activation
    if (!db.profile.baseSkills) {
      db.profile.baseSkills = { ...db.profile.skills };
    }
    db.profile = {
      ...db.profile,
      skills: { ...version.skills },
      activeVersionId: versionId,
    };
  }
  saveDB(db);
}

export function clearDB() {
  localStorage.removeItem(DB_KEY);
}
