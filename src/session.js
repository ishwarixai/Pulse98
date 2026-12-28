import { analyze, disturbance } from './signal.js'

export function newSession(mode, algorithm = 'baseline') {
  let window = [],
    previous,
    last = -Infinity,
    result = {},
    count = 0,
    until = -1,
    warning = ''
  const rows = []
  function frame(sample, force = false) {
    const { t, rgb } = sample
    const issue = disturbance(previous, sample, mode)
    if (issue) {
      window = []
      warning = issue
      until = t + 1.2
      result = {}
    }
    const row = {
      timestamp: new Date().toISOString(),
      mode,
      algorithm,
      t,
      dt: previous ? t - previous.t : null,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      leftR: rgb[3],
      leftG: rgb[4],
      leftB: rgb[5],
      rightR: rgb[6],
      rightG: rgb[7],
      rightB: rgb[8],
      motion: sample.motion,
      filtered: null,
      peak: 0,
      region: null,
      channel: null,
      frequencyBpm: null,
      intervalBpm: null,
      analysis: 0,
      bpm: null,
      quality: 0,
      fps: null,
      reason: '',
    }
    rows.push(row)
    previous = sample
    if (!issue) window.push({ ...sample, row })
    while (window.length && t - window[0].t > 20) window.shift()
    const update =
      force === true || t - last >= 0.5 || (issue && issue !== result.reason)
    if (update) {
      last = t
      result = window.length > 1 ? analyze(window, mode, algorithm) : {}
      if (t < until) result.reason = warning
      row.analysis = 1
      if (result.signal) {
        const peaks = new Set(
          (result.peaks || []).map((p) => Math.round((p - result.t0) * 24)),
        )
        let prevIndex = -1
        count = 0
        for (const f of window) {
          const i = Math.min(
            result.signal.length - 1,
            Math.round((f.t - result.t0) * 24),
          )
          const peak = Number(
            i !== prevIndex && [...peaks].some((k) => k > prevIndex && k <= i),
          )
          count += peak
          Object.assign(f.row, {
            filtered: result.signal[i],
            peak,
            region: result.region,
            channel: result.channel,
          })
          prevIndex = i
        }
      } else count = 0
    }
    Object.assign(row, {
      bpm: result.bpm ?? null,
      quality: result.quality || 0,
      fps: result.fps,
      frequencyBpm: result.freq,
      intervalBpm: result.interval,
      correlation: result.correlation,
      reason: result.reason || 'Collecting',
    })
    if (update)
      return {
        ...row,
        count,
        seconds: t - (window[0]?.t ?? t),
        signal: result.signal || [],
        colors: [0, 1, 2].map((i) => window.map((f) => f.rgb[i])),
      }
  }
  return { rows, frame }
}
