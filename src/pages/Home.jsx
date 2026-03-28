import { useNavigate, Link } from 'react-router-dom';
import { getProfile } from '../utils/db';
import { 
  Rocket, 
  Target, 
  Briefcase, 
  Cpu, 
  TrendingUp, 
  Users, 
  Search,
  CheckCircle2
} from 'lucide-react';

export default function Home() {
  const navigate = useNavigate();
  const profile = getProfile();

  const handleGetStarted = () => {
    if (profile) {
      navigate('/dashboard');
    } else {
      navigate('/setup');
    }
  };

  const features = [
    {
      icon: <Cpu className="w-6 h-6 text-electricBlue" />,
      title: "AI-Powered Analysis",
      description: "Instantly score your resume against any job description with Gemini Pro."
    },
    {
      icon: <TrendingUp className="w-6 h-6 text-sensiGreen" />,
      title: "Score Tracking",
      description: "Visualize your growth over time with interactive skill progression charts."
    },
    {
      icon: <Briefcase className="w-6 h-6 text-sensiAmber" />,
      title: "Application Pipeline",
      description: "Manage every stage of your job search in one centralized dashboard."
    },
    {
      icon: <Target className="w-6 h-6 text-sensiRed" />,
      title: "Interview Readiness",
      description: "Generate personalized interview prep guides based on specific job requirements."
    }
  ];

  return (
    <div className="min-h-screen bg-background text-white selection:bg-electricBlue/30 overflow-x-hidden">
      {/* Background decoration */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-electricBlue/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-sensiGreen/5 blur-[120px] rounded-full" />
      </div>

      <div className="relative z-10">
        {/* Hero Section */}
        <section className="pt-24 pb-20 px-6 max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surfaceHigh/50 border border-border text-xs font-semibold text-electricBlue mb-8 animate-fade-in">
            <Rocket className="w-3.5 h-3.5" />
            <span>Next-gen Career Intelligence v0.1.0</span>
          </div>
          
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
            Your Career, <br className="hidden md:block" />
            <span className="text-electricBlue">Quantified.</span>
          </h1>
          
          <p className="max-w-2xl mx-auto text-lg md:text-xl text-textMuted mb-10 leading-relaxed">
            Sensi uses Gemini AI to analyze your fit for every role, track your professional growth, and help you land your dream job with data-driven precision.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={handleGetStarted}
              className="px-8 py-4 rounded-xl bg-electricBlue hover:bg-indigo-500 text-white font-bold text-lg shadow-glow transition-all hover:scale-[1.02] active:scale-95 w-full sm:w-auto"
            >
              Get Started for Free
            </button>
            <Link
              to="/pricing"
              className="px-8 py-4 rounded-xl bg-surfaceHigh/50 border border-border text-white font-bold text-lg hover:bg-surfaceHigh transition-all w-full sm:w-auto"
            >
              View Pricing
            </Link>
          </div>

          <div className="mt-16 relative mx-auto max-w-4xl">
            <div className="absolute inset-0 bg-electricBlue/20 blur-[100px] -z-10 rounded-full" />
            <div className="rounded-2xl border border-border bg-surface p-2 shadow-card">
              <div className="rounded-xl overflow-hidden border border-border bg-background aspect-[16/9] flex items-center justify-center group overflow-hidden">
                <div className="text-center group-hover:scale-105 transition-transform duration-700">
                  <div className="w-16 h-16 rounded-2xl bg-surfaceHigh flex items-center justify-center mx-auto mb-4 border border-border shadow-glow">
                    <Search className="w-8 h-8 text-electricBlue" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">Visualizing Future...</h3>
                  <p className="text-textMuted text-sm">Experience the power of automated career coaching</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section className="py-24 px-6 max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Everything you need to <span className="text-electricBlue">Win.</span></h2>
            <p className="text-textMuted max-w-xl mx-auto">Built for modern professionals who demand clarity in their career journey.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, idx) => (
              <div 
                key={idx}
                className="p-8 rounded-3xl bg-surface border border-border hover:border-electricBlue/30 transition-all hover:translate-y-[-4px] group"
              >
                <div className="w-12 h-12 rounded-2xl bg-surfaceHigh border border-border flex items-center justify-center mb-6 group-hover:shadow-glow transition-all">
                  {feature.icon}
                </div>
                <h3 className="text-xl font-bold mb-3">{feature.title}</h3>
                <p className="text-textMuted text-sm leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-24 px-6">
          <div className="max-w-5xl mx-auto rounded-[3rem] bg-gradient-to-br from-electricBlue to-indigo-900 p-10 md:p-20 text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 blur-[80px] rounded-full -mr-32 -mt-32" />
            <div className="relative z-10">
              <h2 className="text-3xl md:text-5xl font-extrabold mb-6">Ready to upgrade your search?</h2>
              <p className="text-white/80 text-lg mb-10 max-w-2xl mx-auto">
                Join thousands of candidates who are using Sensi to land high-paying roles with confidence.
              </p>
              <button
                onClick={handleGetStarted}
                className="px-10 py-4 rounded-xl bg-white text-electricBlue font-black text-xl hover:bg-gray-100 transition-all shadow-xl hover:scale-105 active:scale-95"
              >
                Start Your Journey
              </button>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="py-12 px-6 border-t border-border mt-20">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-electricBlue flex items-center justify-center shadow-glow">
                <svg width="16" height="16" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="2.5" fill="white" />
                  <circle cx="7" cy="7" r="5.5" stroke="white" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="2.5 2" />
                </svg>
              </div>
              <span className="text-xl font-bold tracking-tight">sensi</span>
            </div>
            
            <div className="flex gap-8 text-sm text-textMuted font-medium">
              <Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link>
              <a href="#" className="hover:text-white transition-colors">Features</a>
              <a href="#" className="hover:text-white transition-colors">Status</a>
              <a href="#" className="hover:text-white transition-colors">Documentation</a>
            </div>

            <div className="text-xs text-textSubtle">
              © 2026 Sensi Career Intelligence. Developed by Antigravity.
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
