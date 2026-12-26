// One scoring formula for the Barrier Radar audit, used by the server (saved scans, PDF) and mirrored in the browser.
// Each rule that fails costs points by severity, with diminishing cost for repeated elements of the same rule.
const WEIGHT = { critical: 10, serious: 6, moderate: 3, minor: 1 };
const SEVERITIES = ['critical', 'serious', 'moderate', 'minor'];

function scoreOf(issues) {
  let penalty = 0;
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const i of issues || []) {
    const sev = SEVERITIES.includes(i.severity) ? i.severity : 'minor';
    const n = Math.max(1, Math.min(100000, parseInt(i.count, 10) || 1));
    penalty += WEIGHT[sev] * (1 + Math.log2(n));
    counts[sev]++;
  }
  const score = Math.max(0, Math.min(100, Math.round(100 - penalty * 2)));
  const grade = score >= 90 ? 'Good' : score >= 70 ? 'Fair' : score >= 40 ? 'Needs work' : 'Poor';
  return { score, grade, counts };
}
module.exports = { scoreOf, WEIGHT, SEVERITIES };
