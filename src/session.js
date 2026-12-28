import { analyze, disturbance, rate, minimumSeconds } from './signal.js'

export function newSession(mode, algorithm = 'baseline', timed = false) {
  let window = [],
    previous,
    last = -Infinity,
    result = {},
    count = 0,
    until = -1,
    warning = ''
  const rows = []
  const minimum = minimumSeconds(mode, algorithm)
  let marked = []
  let ready = false,
    cleanStart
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
      offsetX: sample.offsetX,
      offsetY: sample.offsetY,
      clippedR: sample.clipped?.[0],
      clippedG: sample.clipped?.[1],
      clippedB: sample.clipped?.[2],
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
    if (issue) cleanStart = undefined
    else {
      cleanStart ??= t
      window.push({ ...sample, row })
    }
    // The clock depends only on capture conditions, never on the estimated BPM.
    const cleanTime = t - (cleanStart ?? t)
    const complete =
      timed && (mode === 'face' ? cleanTime >= 20 || t >= 40 : t >= 20)
    while (window.length && t - window[0].t > 20) window.shift()
    const enough = window.length > 1 && t - window[0].t >= minimum
    const update =
      complete ||
      enough !== ready ||
      force === true ||
      t - last >= 0.5 ||
      (issue && issue !== result.reason)
    if (update) {
      ready = enough
      last = t
      result = window.length > 1 ? analyze(window, mode, algorithm) : {}
      if (t < until) result.reason = warning
      row.analysis = 1
      // The exported peak flags always describe the displayed window.
      // Discard older marks even when a reset leaves no analyzable signal.
      for (const old of marked) old.peak = 0
      marked = []
      if (result.signal) {
        for (const f of window) {
          const i = Math.min(
            result.signal.length - 1,
            Math.round((f.t - result.t0) * rate),
          )
          Object.assign(f.row, {
            filtered: result.signal[i],
            region: result.region,
            channel: result.channel,
          })
        }
        let index = 0
        for (const peakTime of result.peaks || []) {
          while (
            index + 1 < window.length &&
            Math.abs(window[index + 1].t - peakTime) <
              Math.abs(window[index].t - peakTime)
          )
            index++
          const target = window[index].row
          if (!target.peak) {
            target.peak = 1
            marked.push(target)
          }
        }
      }
      count = marked.length
    }
    Object.assign(row, {
      bpm: result.bpm ?? null,
      quality: result.quality || 0,
      fps: result.fps,
      frequencyBpm: result.freq,
      intervalBpm: result.interval,
      correlation: result.correlation,
      spectralStrength: result.strength,
      windowPeaks: count,
      windowStart: result.t0,
      windowEnd: result.t0 == null ? null : last,
      reason: result.reason || 'Collecting',
    })
    if (update)
      return {
        ...row,
        complete,
        cleanTime,
        count,
        seconds: t - (window[0]?.t ?? t),
        signal: result.signal || [],
        colors: [0, 1, 2].map((i) => window.map((f) => f.rgb[i])),
      }
  }
  return { rows, frame }
}
