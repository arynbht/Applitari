export function calculateFitScore(userSkills, jobRequirements) {
  const dimensions = Object.keys(jobRequirements);

  const scores = dimensions.map(dim => {
    const required = jobRequirements[dim];
    const actual = userSkills[dim] ?? 0;

    // If job requires nothing in this dimension, it doesn't count
    if (required === 0) return null;

    // Cap at 1.0 — exceeding the requirement doesn't inflate the score
    const raw = Math.min(actual / required, 1.0);

    // Apply a mild penalty for dimensions where user falls short
    // This prevents "close enough" from reading as 100%
    if (actual < required) {
      const gap = required - actual;
      return raw * (1 - (gap * 0.04));
    }

    return raw;
  }).filter(s => s !== null);

  if (scores.length === 0) return 0;

  const average = scores.reduce((a, b) => a + b, 0) / scores.length;

  // Scale to 0-100 and apply a ceiling of 96 —
  // a perfect score should require genuinely exceeding every requirement
  return Math.min(Math.round(average * 100), 96);
}
