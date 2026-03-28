import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import NavBar from './components/NavBar';
import Home from './pages/Home';
import Setup from './pages/Setup';
import Dashboard from './pages/Dashboard';
import Analyze from './pages/Analyze';
import JobDetail from './pages/JobDetail';
import CoverLetter from './pages/CoverLetter';
import ResumeTips from './pages/ResumeTips';
import Recommendations from './pages/Recommendations';
import Applications from './pages/Applications';
import InterviewPrep from './pages/InterviewPrep';
import ResumeVersions from './pages/ResumeVersions';
import Pricing from './pages/Pricing';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background text-white flex flex-col font-sans">
        <NavBar />
        <main className="flex-grow">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/setup" element={<Setup />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/analyze" element={<Analyze />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/resumes" element={<ResumeVersions />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/job/:id" element={<JobDetail />} />
            <Route path="/job/:id/cover-letter" element={<CoverLetter />} />
            <Route path="/job/:id/resume-tips" element={<ResumeTips />} />
            <Route path="/job/:id/recommendations" element={<Recommendations />} />
            <Route path="/job/:id/interview-prep" element={<InterviewPrep />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
