import type { Part } from "@/data/start";

/** What each part of the first start is called, and what Today says while it is undone. */
export const PART_WORDS: Record<Part, { name: string; next: string; why: string; go: string }> = {
  you: {
    name: "You",
    next: "Next, say who you are.",
    why: "Your name and email go on every résumé and form.",
    go: "Add your details",
  },
  claude: {
    name: "Claude Code",
    next: "Next, set up Claude Code.",
    why: "It reads postings and words your résumé. Without it, both wait.",
    go: "Set it up",
  },
  proof: {
    name: "What you have done",
    next: "Next, add something you have done.",
    why: "Every job is held up against it, and every résumé line comes from it.",
    go: "Add what you did",
  },
  work: {
    name: "What you want",
    next: "Next, say what work you want.",
    why: "The look each morning keeps only jobs that fit it.",
    go: "Say what you want",
  },
  jobs: {
    name: "A first job",
    next: "Next, find a first job.",
    why: "Look for jobs, follow a company or paste a posting you found.",
    go: "Find a job",
  },
};
