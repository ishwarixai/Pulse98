export function trial(view, complete, reason) {
  const end = view.timestamp
  const length = complete && view.bpm ? view.seconds : view.t
  return {
    start: new Date(Date.parse(end) - length * 1000).toISOString(),
    end,
    seconds: length,
    mode: view.mode,
    algorithm: view.algorithm || 'baseline',
    status: complete ? (view.bpm ? 'accepted' : 'rejected') : 'interrupted',
    reason: complete ? view.reason : reason,
    bpm: complete ? view.bpm : null,
    quality: complete ? view.quality : null,
    reference: null,
    enteredAt: null,
    error: null,
    absoluteError: null,
    percentageError: null,
  }
}
export function match(row, reference) {
  if (
    !Number.isFinite(reference) ||
    reference <= 0 ||
    reference > 400 ||
    row.status === 'interrupted'
  )
    throw Error('Invalid reference')
  const error = row.bpm == null ? null : row.bpm - reference
  return {
    ...row,
    reference,
    enteredAt: new Date().toISOString(),
    error,
    absoluteError: error == null ? null : Math.abs(error),
    percentageError: error == null ? null : (100 * Math.abs(error)) / reference,
  }
}
export function summarize(rows) {
  const completed = rows.filter((r) => r.status !== 'interrupted')
  const rejected = completed.filter((r) => r.status === 'rejected').length
  const pairs = completed.filter(
    (r) => r.status === 'accepted' && Number.isFinite(r.error),
  )
  const n = pairs.length
  const base = {
    n,
    rejected,
    completed: completed.length,
    interrupted: rows.length - completed.length,
    rejectionRate: completed.length
      ? (100 * rejected) / completed.length
      : null,
  }
  if (n < 2) return base
  const avg = (f) => pairs.reduce((s, r) => s + f(r.error), 0) / n
  const bias = avg((x) => x)
  const span = 1.96 * Math.sqrt((avg((x) => (x - bias) ** 2) * n) / (n - 1))
  return {
    ...base,
    bias,
    low: bias - span,
    high: bias + span,
    mae: avg(Math.abs),
    rmse: Math.sqrt(avg((x) => x * x)),
    within3: 100 * avg((x) => Number(Math.abs(x) <= 3)),
    within5: 100 * avg((x) => Number(Math.abs(x) <= 5)),
    points: pairs.map((r) => [(r.bpm + r.reference) / 2, r.error]),
  }
}
