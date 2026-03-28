import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';

const FAQ_ITEMS = [
  {
    question: "Is the free plan actually free?",
    answer: "Yes, forever. No credit card required to start."
  },
  {
    question: "What counts as a saved job comparison?",
    answer: "Any job description you analyze and save to your history. Free plan keeps your 5 most recent."
  },
  {
    question: "Can I cancel anytime?",
    answer: "Yes. No contracts, no cancellation fees."
  },
  {
    question: "How does the Chrome extension work?",
    answer: "Install it, upload your resume once inside the extension, and Sensi will automatically show your fit score on Handshake job pages. LinkedIn and Indeed support is coming with Pro."
  },
  {
    question: "What AI model powers Sensi?",
    answer: "Sensi uses Google Gemini 2.5 Flash for all analysis. Your resume text is sent to the Gemini API for processing and is not stored on our servers."
  },
  {
    question: "Is my resume data private?",
    answer: "Your resume text is stored locally in your browser only. We never store your resume on our servers."
  }
];

function PlanTier({ name, price, tagline, features, ctaLabel, ctaLink, emphasized = false, accentColor = "#6366F1", popularBadge = false, isAnnual }) {
  const finalPrice = isAnnual && price !== 0 ? Math.round(price * 0.8) : price;

  return (
    <div className={`p-8 rounded-3xl border flex flex-col h-full bg-surface transition-all duration-300 ${emphasized ? 'border-[#58A6FF] shadow-[0_0_20px_rgba(88,166,255,0.15)] ring-1 ring-[#58A6FF]/20 scale-105 z-10' : 'border-white/10'}`}>
      {popularBadge && (
        <div className="self-center -mt-12 mb-6 bg-[#58A6FF]/15 text-[#58A6FF] border border-[#58A6FF]/20 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
          Most Popular
        </div>
      )}
      
      <h3 className="text-xl font-bold text-white mb-2">{name}</h3>
      <div className="flex items-baseline gap-1 mb-2">
        <span className="text-5xl font-extrabold text-white">${finalPrice}</span>
        <span className="text-gray-500 font-medium">/month</span>
      </div>
      <p className="text-sm text-gray-500 mb-8 leading-snug">{tagline}</p>

      {ctaLink.startsWith('mailto:') ? (
        <a 
          href={ctaLink}
          className="w-full py-3 rounded-xl text-center font-bold text-sm bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-all mb-8"
        >
          {ctaLabel}
        </a>
      ) : (
        <Link 
          to={ctaLink}
          className={`w-full py-3 rounded-xl text-center font-bold text-sm transition-all mb-8 ${emphasized ? 'bg-[#58A6FF] hover:bg-[#4a96e8] text-white shadow-lg shadow-blue-500/10' : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'}`}
        >
          {ctaLabel}
        </Link>
      )}

      <hr className="border-white/5 mb-8" />

      <ul className="space-y-4 flex-grow">
        {features.map((feature, i) => (
          <li key={i} className="flex items-start gap-3">
            <div className="mt-0.5 w-5 h-5 rounded-full bg-[#3FB950]/15 flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-[#3FB950]" />
            </div>
            <span className="text-sm text-gray-300 leading-snug">{feature}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FAQAccordion({ question, answer }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-white/5">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between py-6 text-left hover:text-[#58A6FF] transition-colors gap-4"
      >
        <span className="font-semibold text-lg text-white">{question}</span>
        {isOpen ? <ChevronUp className="w-5 h-5 text-gray-500" /> : <ChevronDown className="w-5 h-5 text-gray-500" />}
      </button>
      <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-96 pb-6 opacity-100' : 'max-h-0 opacity-0'}`}>
        <p className="text-gray-400 leading-relaxed text-sm max-w-2xl">{answer}</p>
      </div>
    </div>
  );
}

export default function Pricing() {
  const [isAnnual, setIsAnnual] = useState(false);

  return (
    <div className="bg-background min-h-screen text-white pt-24 pb-32">
      <div className="max-w-7xl mx-auto px-6">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-5xl md:text-6xl font-black mb-6 tracking-tight">Simple, honest pricing.</h1>
          <p className="text-xl text-gray-400 mb-10 max-w-2xl mx-auto">Start for free. Upgrade when you're ready.</p>

          <div className="flex items-center justify-center gap-4">
            <span className={`text-sm font-semibold transition-colors ${!isAnnual ? 'text-white' : 'text-gray-500'}`}>Monthly</span>
            <button 
              onClick={() => setIsAnnual(!isAnnual)}
              className="w-14 h-7 rounded-full bg-white/5 border border-white/10 p-1 flex relative items-center cursor-pointer"
            >
              <div className={`w-5 h-5 rounded-full bg-white transition-all transform ${isAnnual ? 'translate-x-7' : 'translate-x-0'}`} />
            </button>
            <span className={`text-sm font-semibold transition-colors ${isAnnual ? 'text-white' : 'text-gray-500'}`}>Annually</span>
            <span className="bg-[#3FB950]/15 text-[#3FB950] border border-[#3FB950]/20 text-[10px] uppercase font-black px-2 py-0.5 rounded-md ml-1">Save 20%</span>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-32 items-stretch">
          <PlanTier 
            name="Free"
            price={0}
            tagline="Get started. No credit card required."
            features={[
              "Resume upload & AI skill extraction",
              "Radar chart profile (8 dimensions)",
              "Unlimited job description analysis",
              "Fit score per job",
              "Job history — up to 5 saved comparisons",
              "Basic top strengths & gaps breakdown",
              "Sensi Chrome Extension (Handshake only)"
            ]}
            ctaLabel="Get Started Free"
            ctaLink="/setup"
            isAnnual={isAnnual}
          />

          <PlanTier 
            name="Pro"
            price={9}
            tagline="Everything you need to land the role."
            features={[
              "Unlimited saved job comparisons",
              "Cover letter generation (with tone control)",
              "Resume edit recommendations",
              "Related job recommendations",
              "Interview prep question generator",
              "Resume version manager (up to 3 versions)",
              "Skill gap learning recommendations",
              "Shareable radar profile link",
              "Chrome extension on LinkedIn & Indeed (soon)",
              "Priority AI processing"
            ]}
            ctaLabel="Start Free Trial"
            ctaLink="/setup"
            emphasized={true}
            popularBadge={true}
            isAnnual={isAnnual}
          />

          <PlanTier 
            name="Teams"
            price={29}
            tagline="Use Sensi from the other side of the table."
            features={[
              "Recruiter mode — analyze any resume vs JD",
              "Cohort benchmarking dashboard",
              "Blind spot detection across candidate pools",
              "Bulk resume analysis (up to 20 at once)",
              "Exportable fit score reports (PDF)",
              "Dedicated support"
            ]}
            ctaLabel="Contact Us"
            ctaLink="mailto:hello@sensi.app"
            accentColor="#BC8CFF"
            isAnnual={isAnnual}
          />
        </div>

        {/* FAQ Section */}
        <div className="max-w-3xl mx-auto mb-32">
          <h2 className="text-3xl font-bold mb-10 text-center">Frequently Asked Questions</h2>
          <div className="flex flex-col">
            {FAQ_ITEMS.map((item, i) => (
              <FAQAccordion key={i} {...item} />
            ))}
          </div>
        </div>

        {/* Bottom CTA Banner */}
        <div className="bg-gradient-to-br from-[#161B22] to-[#0D1117] border border-white/10 rounded-[2.5rem] p-12 text-center shadow-2xl overflow-hidden relative group">
          <div className="absolute inset-0 bg-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
          <h2 className="text-4xl font-black mb-4 relative z-10">Ready to know your fit before you apply?</h2>
          <p className="text-gray-400 text-lg mb-10 relative z-10">Join students and job seekers who use Sensi to apply smarter.</p>
          <Link 
            to="/setup"
            className="bg-white text-black font-black px-10 py-4 rounded-2xl hover:bg-gray-200 transition-all relative z-10 inline-block shadow-xl"
          >
            Get Started Free
          </Link>
        </div>
      </div>
    </div>
  );
}
