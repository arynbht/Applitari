import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

// Use flash-lite as primary — separate daily quota from gemini-2.5-flash
const primaryModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

const stripFences = (text) =>
  text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

async function callGemini(prompt) {
  if (!apiKey) {
    throw new Error("Missing VITE_GEMINI_API_KEY. Please ensure your .env file is set up correctly.");
  }

  const result = await primaryModel.generateContent(prompt);
  return stripFences(result.response.text());
}

export async function extractSkillProfile(resumeText, transcriptText = null) {
  const prompt = `
You are a career scoring engine. You do not make holistic judgments. You follow a strict 
two-step process for every dimension: (1) count the specific signals listed below, 
(2) map the count to a score using the provided table. There is no step 3.

CANDIDATE CONTEXT: This is a student or recent graduate. Calibrate signal detection to 
that peer group — a production internship outcome counts as a strong signal.

---

STEP 1: SIGNAL DETECTION

For each dimension, go through the resume and count how many of the listed signals are 
present. A signal must be explicitly stated — do not infer.

TECHNICAL PROFICIENCY signals — count how many apply:
  [ ] 3 or more distinct programming languages used (not just listed)
  [ ] 2 or more distinct frameworks or libraries used in a project or role
  [ ] Used a cloud platform (AWS, GCP, Azure) in a real project or role
  [ ] Used containerization or CI/CD tooling (Docker, GitHub Actions, etc.)
  [ ] Built or contributed to a production or near-production system
  [ ] Quantified a technical outcome (latency reduction, accuracy %, speed improvement)
  [ ] Used a database (SQL or NoSQL) in a real project or role
  [ ] Used ML/AI tooling (PyTorch, TensorFlow, scikit-learn, etc.) in a project

Score table:
  0–1 signals → 2
  2–3 signals → 4
  4–5 signals → 6
  6–7 signals → 8
  8   signals → 9

DOMAIN KNOWLEDGE signals — count how many apply:
  [ ] Worked in or built for a specific industry (healthcare, finance, real estate, etc.)
  [ ] Used domain-specific standards or protocols (FHIR, HL7, HIPAA, FIX, etc.)
  [ ] Built a domain-specific model or system (medical imaging, fraud detection, etc.)
  [ ] Multiple distinct projects or roles in the same domain
  [ ] Demonstrated understanding of domain constraints in project descriptions
  [ ] Published, cited, or formally recognized domain knowledge

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3–4 signals → 8
  5–6 signals → 9

PROJECT EXPERIENCE signals — count how many apply:
  [ ] 2 or more distinct projects listed (not counting job roles)
  [ ] At least one project has a quantified outcome (%, ms, users, $, etc.)
  [ ] At least one project uses 3 or more technologies together
  [ ] At least one project has a described architectural decision (not just a feature list)
  [ ] At least one project was built for or used by real people outside the team
  [ ] At least one project shows end-to-end ownership (design → build → deploy/result)

Score table:
  0–1 signals → 2
  2   signals → 4
  3   signals → 6
  4–5 signals → 8
  6   signals → 9

PROFESSIONAL EXPOSURE signals — count how many apply:
  [ ] At least one internship or job directly relevant to CS/tech/engineering
  [ ] Internship or role lasted 3 months or more
  [ ] More than one distinct relevant role (internship, job, or founding role)
  [ ] At least one role at a named company, institution, or incubator
  [ ] At least one quantified professional outcome (users, performance, revenue, etc.)
  [ ] Co-founder or early employee at a startup or incubated venture
  [ ] Client-facing or externally-deployed work in a professional context

Score table:
  0–1 signals → 2
  2   signals → 4
  3   signals → 6
  4–5 signals → 8
  6–7 signals → 9

LEADERSHIP & MANAGEMENT signals — count how many apply:
  [ ] Held a formal leadership title (lead, manager, co-founder, president, head, officer)
  [ ] Led or managed other people (not just a project solo)
  [ ] Responsible for a team of 3 or more people
  [ ] Organized or ran an event, initiative, or program with external participants
  [ ] Made hiring, grading, or resource allocation decisions
  [ ] Led a cross-functional or multi-role team

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3–4 signals → 8
  5–6 signals → 9

COMMUNICATION signals — count how many apply:
  [ ] Taught, tutored, or ran office hours for others
  [ ] Created documentation, rubrics, or instructional materials
  [ ] Held a client-facing or stakeholder-facing role
  [ ] Presented work to an audience outside immediate team
  [ ] Managed external communication (outreach, sponsorships, marketing)
  [ ] Wrote or produced content consumed by people outside the organization

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3–4 signals → 8
  5–6 signals → 9

ACADEMIC RIGOR signals — count how many apply:
  [ ] GPA listed at 3.0 or above
  [ ] GPA listed at 3.5 or above
  [ ] GPA listed at 3.8 or above
  [ ] Attending or attended a selectively ranked institution
  [ ] Honors, dean's list, or academic award mentioned
  [ ] Relevant advanced or specialized coursework listed
  [ ] Academic research, thesis, or publication mentioned
  [ ] Dual enrollment or transfer from another institution with strong record

Score table:
  0   signals → 2
  1   signal  → 3
  2   signals → 5
  3–4 signals → 7
  5–6 signals → 8
  7–8 signals → 9

SOFT SKILLS signals — must be explicitly described, never inferred from job titles alone:
  [ ] Worked across 3 or more meaningfully different domains or industries
  [ ] Described adapting to a new environment or context with an outcome
  [ ] Explicitly described cross-functional collaboration with a result
  [ ] Took initiative on something not required by the role (described, not implied)
  [ ] Managed competing responsibilities across multiple simultaneous roles
  [ ] Described an ambiguous problem and how they navigated it

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 5
  3   signals → 6
  4   signals → 7
  5–6 signals → 8

---

STEP 2: MAP SIGNALS TO SCORES

Use only the score tables above. Do not adjust scores based on overall impressions.
Do not add or subtract points for factors not in the signal lists.
A strong overall resume does not justify inflating a dimension with few signals.
A weak overall resume does not justify deflating a dimension with many signals.

---

Return this exact JSON and nothing else:
{
  "Technical Proficiency": <integer>,
  "Domain Knowledge": <integer>,
  "Project Experience": <integer>,
  "Professional Exposure": <integer>,
  "Leadership & Management": <integer>,
  "Communication": <integer>,
  "Academic Rigor": <integer>,
  "Soft Skills": <integer>
}

RESUME:
${resumeText}
${transcriptText ? `\nTRANSCRIPT:\n${transcriptText}` : ""}
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (error) {
    console.error("Gemini Response parsing failed", error);
    throw new Error("Analysis failed — please try again.");
  }
}

export async function analyzeJob(jobDescription, userSkills) {
  const prompt = `
You are a job requirements extractor. You do not make holistic judgments. 
You follow a strict two-step process: (1) count the specific signals in the job 
description for each dimension, (2) map the count to a required score using the 
provided tables. There is no step 3.

CRITICAL RULE: You are scoring what the JOB REQUIRES, not what the candidate has. 
These are the minimum thresholds a candidate must meet to be considered qualified. 
Do not inflate requirements — a job that mentions Python once does not require a 10 
in Technical Proficiency. Score what is genuinely necessary to do this job.

---

STEP 1: SIGNAL DETECTION FOR JOB REQUIREMENTS

For each dimension, count how many signals are present in the job description.

TECHNICAL PROFICIENCY — count how many apply:
  [ ] Job requires 3 or more specific languages, frameworks, or tools by name
  [ ] Job requires experience with cloud platforms (AWS, GCP, Azure)
  [ ] Job requires CI/CD, containerization, or DevOps tooling
  [ ] Job requires building or maintaining production systems
  [ ] Job specifies a minimum years of experience with a technical skill
  [ ] Job requires ML/AI tooling or experience
  [ ] Job requires database design or management experience

Score table:
  0–1 signals → 3
  2–3 signals → 5
  4–5 signals → 7
  6–7 signals → 9

DOMAIN KNOWLEDGE — count how many apply:
  [ ] Job is in a specific industry with domain-specific terminology
  [ ] Job requires knowledge of industry standards, regulations, or protocols
  [ ] Job requires prior experience in this specific domain
  [ ] Job description uses specialized vocabulary that implies deep domain background
  [ ] Job requires certifications or formal domain training

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3–4 signals → 8
  5   signals → 9

PROJECT EXPERIENCE — count how many apply:
  [ ] Job requires a portfolio or examples of past work
  [ ] Job requires experience shipping or deploying something to production
  [ ] Job requires end-to-end ownership of a feature or system
  [ ] Job requires demonstrated experience with complex or large-scale systems
  [ ] Job mentions specific project types (e.g. microservices, data pipelines, APIs)

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 5
  3   signals → 7
  4–5 signals → 8

PROFESSIONAL EXPOSURE — count how many apply:
  [ ] Job requires a minimum number of years of experience (any amount)
  [ ] Job requires prior internship or full-time work experience explicitly
  [ ] Job is explicitly NOT entry-level (senior, lead, staff, principal in title or description)
  [ ] Job requires experience at a specific type of company (startup, enterprise, etc.)
  [ ] Job requires managing or having worked with external clients or stakeholders

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3   signals → 7
  4–5 signals → 9

LEADERSHIP & MANAGEMENT — count how many apply:
  [ ] Job title includes lead, manager, head, director, or principal
  [ ] Job requires managing or mentoring other people
  [ ] Job requires owning a team's roadmap, planning, or delivery
  [ ] Job requires cross-functional coordination or stakeholder management
  [ ] Job requires hiring or performance responsibilities

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3–4 signals → 8
  5   signals → 9

COMMUNICATION — count how many apply:
  [ ] Job explicitly requires written or verbal communication skills
  [ ] Job requires presenting to stakeholders, leadership, or clients
  [ ] Job requires writing documentation, specs, or reports
  [ ] Job is client-facing or customer-facing
  [ ] Job requires cross-team collaboration with described communication expectations

Score table:
  0   signals → 3
  1   signal  → 5
  2   signals → 6
  3–4 signals → 7
  5   signals → 8

ACADEMIC RIGOR — count how many apply:
  [ ] Job requires a specific degree (BS, MS, PhD)
  [ ] Job requires a degree in a specific field (CS, Engineering, Statistics, etc.)
  [ ] Job requires or strongly prefers a graduate degree
  [ ] Job mentions GPA requirement or academic distinction
  [ ] Job is at a research institution or explicitly research-oriented

Score table:
  0   signals → 2
  1   signal  → 4
  2   signals → 6
  3   signals → 7
  4–5 signals → 8

SOFT SKILLS — count how many apply:
  [ ] Job explicitly lists soft skills as requirements (not just nice-to-haves)
  [ ] Job requires working in ambiguous or fast-changing environments
  [ ] Job requires collaboration across multiple teams or disciplines
  [ ] Job requires self-direction or working independently
  [ ] Job mentions culture fit, values alignment, or interpersonal qualities

Score table:
  0   signals → 3
  1   signal  → 4
  2   signals → 5
  3   signals → 6
  4–5 signals → 7

---

STEP 2: COMPUTE topStrengths AND topGaps

Using the user profile provided and the requirements you just scored:
- topStrengths: the 3 dimensions where (userScore - requiredScore) is highest (user most exceeds or meets the requirement)
- topGaps: the 2 dimensions where (userScore - requiredScore) is lowest (user falls furthest short)
- If the user meets or exceeds all requirements, topGaps should still be the 2 relatively weakest dimensions

User profile: ${JSON.stringify(userSkills)}

---

STEP 3: EXTRACT METADATA

From the job description, extract:
- "title": the job title as written. If not found, write "Unknown Role"
- "company": the company name as written. If not found, write "Unknown Company"

---

Return this exact JSON and nothing else:
{
  "title": "<string>",
  "company": "<string>",
  "requirements": {
    "Technical Proficiency": <integer>,
    "Domain Knowledge": <integer>,
    "Project Experience": <integer>,
    "Professional Exposure": <integer>,
    "Leadership & Management": <integer>,
    "Communication": <integer>,
    "Academic Rigor": <integer>,
    "Soft Skills": <integer>
  },
  "topStrengths": ["<dimension>", "<dimension>", "<dimension>"],
  "topGaps": ["<dimension>", "<dimension>"]
}

JOB DESCRIPTION:
${jobDescription}
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (error) {
    console.error("Gemini Response parsing failed", error);
    throw new Error("Analysis failed — please try again.");
  }
}

export async function generateCoverLetter(resumeText, jobDescription, jobTitle, company, tone) {
  const prompt = `
You are an expert career coach and professional writer. Write a compelling, personalized cover letter for the following job application.

Tone instructions from the applicant: "${tone}"

The cover letter must:
- Be addressed to the hiring team at ${company} for the role of ${jobTitle}
- Reference specific skills and experiences from the resume that are relevant to the job
- Feel genuine and human, not templated
- Be 3–4 paragraphs long
- Not include a subject line or date — start directly with the salutation
- End with a confident, non-desperate closing

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}

Return only the cover letter text. No explanation, no extra commentary.
  `.trim();

  try {
    return await callGemini(prompt);
  } catch (err) {
    console.error("Gemini failed to generate cover letter", err);
    throw new Error("Failed to generate cover letter.");
  }
}

export async function generateResumeTips(resumeText, jobDescription, userSkills, jobRequirements) {
  const prompt = `
You are an expert resume coach. Analyze the resume against the job description and return a JSON object with exactly these keys:
{
  "keywords": ["string", "string", "string"],
  "additions": [
    { "section": "string", "suggestion": "string", "example": "string" }
  ],
  "rewrites": [
    { "original": "string", "improved": "string", "reason": "string" }
  ]
}

Rules:
- "keywords": 5–10 terms from the job description missing from the resume
- "additions": 3–5 new bullet points or sections to add, with a concrete example for each
- "rewrites": 3–5 existing resume lines that could be improved, with before/after and a brief reason
- All suggestions must be specific to this resume and this job — no generic advice
- Return only valid JSON. No explanation, no markdown, no extra text.

USER SKILL PROFILE: ${JSON.stringify(userSkills)}
JOB REQUIREMENTS: ${JSON.stringify(jobRequirements)}

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (err) {
    console.error("Gemini failed to generate tips", err);
    throw new Error("Failed to generate resume tips.");
  }
}

export async function generateJobRecommendations(userSkills, jobTitle, jobDescription) {
  const prompt = `
You are a career advisor. Based on the user's skill profile and the job they've been looking at, suggest 6 other job roles they would be a strong fit for.

Return a JSON object with exactly this structure:
{
  "roles": [
    {
      "title": "string",
      "industry": "string",
      "whyItFits": "string (2–3 sentences explaining the fit based on their specific skills)",
      "searchTerms": ["string", "string"]
    }
  ]
}

Rules:
- Suggest roles that are genuinely different from "${jobTitle}" — don't just rephrase the same role
- Base the fit explanation on the actual skill scores provided
- Search terms should be realistic job board queries (e.g. "junior data analyst", "UX researcher fintech")
- Return only valid JSON. No explanation, no markdown, no extra text.

USER SKILL PROFILE: ${JSON.stringify(userSkills)}

CONTEXT — job they analyzed:
${jobDescription}
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (err) {
    console.error("Gemini failed to generate recommendations", err);
    throw new Error("Failed to generate job recommendations.");
  }
}

export async function refineSkillProfile(resumeText, currentSkills, userArgument) {
  const prompt = `
You are a career intelligence engine evaluating a user's contestation of their skill profile scores.
Based on the text of their resume, their current score profile, and their specific argument, decide if their scores should be updated.

Return a JSON object with exactly these keys:
{
  "updatedSkills": {
    "Technical Proficiency": <number>,
    "Domain Knowledge": <number>,
    "Project Experience": <number>,
    "Professional Exposure": <number>,
    "Leadership & Management": <number>,
    "Communication": <number>,
    "Academic Rigor": <number>,
    "Soft Skills": <number>
  },
  "explanation": "A concise 2-3 sentence response to the user explaining why their score was (or wasn't) changed."
}

Rules for scoring update:
- Maintain the 1–10 scale.
- Score anchors: 1–2 = no evidence, 3–4 = early exposure only, 5–6 = functional and used in a real context, 7–8 = strong with measurable outcomes, 9–10 = exceptional and rare.
- If the argument points to valid, contextual evidence in the resume, raise the appropriate scores.
- If the user's argument does not point to specific new evidence in the resume that was previously missed, do not change the score. Return the exact same scores as provided in CURRENT SKILLS.
- Never return a score higher than 9 for any dimension.
- Never return scores that are all equal or all above 8 — this indicates a scoring error.
- If you are uncertain whether a score should change, do not change it.
- Return only valid JSON.

RESUME:
${resumeText}

CURRENT SKILLS:
${JSON.stringify(currentSkills)}

USER'S ARGUMENT:
"${userArgument}"
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (error) {
    console.error("Gemini Response parsing failed", error);
    throw new Error("Refinement failed — please try again.");
  }
}

export async function generateInterviewPrep(resumeText, jobDescription, jobTitle, company) {
  const prompt = `
You are an expert interview coach. Based on the job description and the candidate's resume, generate exactly 9 targeted interview questions for this role.

For each question, provide:
- The question exactly as a hiring manager would ask it
- 2-3 specific bullet-point talking points the candidate should draw from their actual resume

Cover: technical/skill-based, behavioral (STAR-format), situational, and 1 culture fit question.

Return this exact JSON and nothing else:
{
  "questions": [
    {
      "question": "<string>",
      "category": "technical|behavioral|situational|culture",
      "talkingPoints": ["<string>", "<string>", "<string>"]
    }
  ]
}

JOB TITLE: ${jobTitle} at ${company}

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (err) {
    console.error("Interview prep generation failed", err);
    throw new Error("Failed to generate interview prep — please try again.");
  }
}

export async function generateGapRecommendations(topGaps, jobDescription, jobTitle) {
  const prompt = `
You are a career development advisor. A candidate applying for "${jobTitle}" has skill gaps in specific dimensions.
Provide actionable, specific learning recommendations to close each gap.

For each gap dimension, suggest exactly 3 resources:
1. A specific named online course (include the actual course name on Coursera, edX, or LinkedIn Learning)
2. A concrete hands-on project idea they could build to demonstrate this skill
3. A certification, book, or professional resource worth pursuing

Make ALL recommendations specific to both the job type AND the gap dimension. No generic advice.

Return this exact JSON and nothing else:
{
  "recommendations": [
    {
      "dimension": "<string>",
      "resources": [
        { "type": "course", "title": "<string>", "description": "<string (1 sentence)>" },
        { "type": "project", "title": "<string>", "description": "<string (1 sentence)>" },
        { "type": "certification", "title": "<string>", "description": "<string (1 sentence)>" }
      ]
    }
  ]
}

GAP DIMENSIONS TO ADDRESS: ${topGaps.join(', ')}
JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
${jobDescription}
  `.trim();

  try {
    const raw = await callGemini(prompt);
    return JSON.parse(raw);
  } catch (err) {
    console.error("Gap recommendations generation failed", err);
    throw new Error("Failed to generate gap recommendations — please try again.");
  }
}
