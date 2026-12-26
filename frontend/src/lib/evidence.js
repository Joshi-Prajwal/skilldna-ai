/* Turning the report's numbers into what the screens show. No scoring happens here. */
const two = (n) => Number(n).toFixed(2);

/** "1 − (1 − 0.65) × (1 − 0.55)", with the user's own confidences. */
export function formula(evidence) {
  return `1 − ${evidence.map((e) => `(1 − ${two(e.confidence)})`).join(" × ")}`;
}

/** Which sources back a skill, strongest first. Uses the confidences when they have arrived. */
export function backingFor(skill, evidence) {
  if (evidence?.length) {
    const miss = {};
    for (const e of evidence) miss[e.source] = (miss[e.source] ?? 1) * (1 - e.confidence);
    return Object.entries(miss).map(([source, m]) => ({ source, weight: 1 - m })).sort((a, b) => b.weight - a.weight);
  }
  return (skill.sources || []).map((source) => ({ source, weight: 1 }));
}

/** Average skill score per category, highest first. */
export function categoryScores(scores) {
  const groups = new Map();
  for (const s of scores) {
    const key = s.category || "Other";
    groups.set(key, [...(groups.get(key) || []), s.score]);
  }
  return [...groups].map(([category, list]) => ({
    category,
    score: Math.round(list.reduce((a, b) => a + b, 0) / list.length),
    count: list.length,
  })).sort((a, b) => b.score - a.score);
}

/** One point per day from the plan's snapshots, oldest first. */
export function historyPoints(rows) {
  const byDay = new Map();
  for (const row of rows || []) if (!byDay.has(row.day)) byDay.set(row.day, row.overall_score);
  return [...byDay].map(([day, score]) => ({ day, score })).sort((a, b) => a.day.localeCompare(b.day));
}
