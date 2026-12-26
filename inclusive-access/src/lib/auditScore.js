// One scoring formula for the Barrier Radar audit, used by the server (saved scans, PDF) and mirrored in the browser.
//
//   score = 100 x passed / (passed + failedWeight)
//
// "passed" is the number of checks that ran and found no problem. Each failed check adds a weight by severity
// (critical 10, serious 6, moderate 3, minor 1). Checks that were not run, or that need a person to review, add
// nothing to either side: untested work earns no points and costs none. If nothing was tested there is no score.
const WEIGHT = { critical: 10, serious: 6, moderate: 3, minor: 1 };
const SEVERITIES = ['critical', 'serious', 'moderate', 'minor'];

function scoreOf(issues, passedCount) {
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  const failed = {};
  let failedWeight = 0;
  for (const i of issues || []) {
    const sev = SEVERITIES.includes(i.severity) ? i.severity : 'minor';
    counts[sev]++; failedWeight += WEIGHT[sev];
  }
  SEVERITIES.forEach((s) => { failed[s] = { rules: counts[s], weight: counts[s] * WEIGHT[s] }; });
  const passed = Math.max(0, Math.min(100000, parseInt(passedCount, 10) || 0));
  const tested = passed + (issues || []).length;
  const breakdown = { passed, tested, failedWeight, failed };
  if (!tested) return { score: null, grade: 'Not scored', counts, breakdown };
  let score = Math.round((100 * passed) / (passed + failedWeight));
  if (failedWeight > 0) score = Math.min(score, 99); // a page with failures never shows a perfect score
  const grade = score >= 90 ? 'Good' : score >= 70 ? 'Fair' : score >= 40 ? 'Needs work' : 'Poor';
  return { score, grade, counts, breakdown };
}
module.exports = { scoreOf, WEIGHT, SEVERITIES };
