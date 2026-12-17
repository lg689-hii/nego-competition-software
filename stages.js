// Fixed-length ancillary stages for long slots, shorter ones for brief rounds.
export function stagePlan(minutes) {
  const unit = Math.min(5, Math.max(1, Math.floor(minutes / 10)));
  const feedback = Math.min(unit * 2, minutes - 2 * unit - 1);
  return {
    Preparation: unit,
    Negotiation: minutes - 2 * unit - feedback,
    Reflection: unit,
    Feedback: feedback,
  };
}
export function fits(plan, minutes) {
  const parts = Object.keys(stagePlan(minutes)).map((k) => plan?.[k]);
  return (
    parts.every((n) => Number.isInteger(n) && n > 0) &&
    parts.reduce((sum, n) => sum + n, 0) === minutes
  );
}
