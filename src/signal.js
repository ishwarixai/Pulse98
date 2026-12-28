// Times in seconds. Resample before filtering so frame jitter doesn't shift frequencies.
export const rate = 24
export const minimumSeconds = (mode, algorithm) =>
  mode === 'finger' && algorithm === 'periodicity' ? 10 : 15
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
const sd = (a) => {
  const m = mean(a)
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)))
}
const median = (a) => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)]
function bandpass(low, high) {
  return Array.from({ length: 73 }, (_, i) => {
    const k = i - 36
    const lp = (f) =>
      k
        ? Math.sin((2 * Math.PI * f * k) / rate) / (Math.PI * k)
        : (2 * f) / rate
    return (lp(high) - lp(low)) * (0.5 + 0.5 * Math.cos((Math.PI * k) / 36))
  })
}
const taps = bandpass(0.52, 3.85)
const faceBands = [
  bandpass(0.65, 1.95),
  bandpass(1.35, 2.85),
  bandpass(2.15, 3.8),
]
function uniform(frames) {
  let j = 1
  return Array.from(
    { length: 1 + Math.floor((frames.at(-1).t - frames[0].t) * rate) },
    (_, i) => {
      const t = frames[0].t + i / rate
      while (j < frames.length - 1 && frames[j].t < t) j++
      const a = frames[j - 1],
        b = frames[j],
        w = (t - a.t) / (b.t - a.t)
      return a.rgb.map((x, k) => x + w * (b.rgb[k] - x))
    },
  )
}

function project(rows, face, channel) {
  const out = rows.map(() => 0),
    weights = [...out]
  // Overlap-add local POS projections or relative fingertip intensity.
  for (let start = 0; start < rows.length; start += 6) {
    const part = rows.slice(start, start + 39)
    if (part.length < 12) break
    const base = [0, 1, 2].map((k) => Math.max(1, mean(part.map((p) => p[k]))))
    const norm = part.map((p) => p.map((x, k) => x / base[k] - 1))
    const a = norm.map(([r, g, b]) => g - b),
      b = norm.map(([r, g, b]) => g + b - 2 * r)
    const alpha = sd(a) / Math.max(sd(b), 1e-8)
    norm.forEach((p, i) => {
      const w = Math.sin((Math.PI * (i + 1)) / (part.length + 1)) ** 2
      out[start + i] += w * (face ? a[i] + alpha * b[i] : -p[channel])
      weights[start + i] += w
    })
    if (start + 39 >= rows.length) break
  }
  const x = out.map((v, i) => v / (weights[i] || 1))
  return x.map((_, i) =>
    taps.reduce((s, h, k) => s + h * (x[i + k - 36] || 0), 0),
  )
}

// Estimate a local linear exposure baseline instead of dividing by a
// block mean. The asymmetric end windows still remove linear drift.
function fingerSignal(rows, channel) {
  const x = rows.map((p) => p[channel])
  const relative = x.map((v, i) => {
    let n = 0,
      s = 0,
      ss = 0,
      y = 0,
      sy = 0
    for (
      let j = Math.max(0, i - 18);
      j <= Math.min(x.length - 1, i + 18);
      j++
    ) {
      const d = j - i
      n++
      s += d
      ss += d * d
      y += x[j]
      sy += d * x[j]
    }
    const baseline = (ss * y - s * sy) / (n * ss - s * s)
    return (baseline - v) / Math.max(1, baseline)
  })
  // Reflect the boundaries to avoid introducing a step to zero.
  return relative.map((_, i) =>
    taps.reduce((sum, h, k) => {
      const j = Math.abs(i + k - 36) % (2 * x.length - 2)
      return sum + h * relative[j < x.length ? j : 2 * x.length - 2 - j]
    }, 0),
  )
}

// Test support for the spectral period separately in each half.
// A strong transient in one half can dominate the full-window spectrum.
export function periodicity(x, bpm) {
  const lag = Math.round((60 * rate) / bpm)
  const mid = Math.floor(x.length / 2)
  function correlation(start, end) {
    let ab = 0,
      aa = 0,
      bb = 0
    for (let i = start + lag; i < end; i++) {
      const a = x[i],
        b = x[i - lag]
      ab += a * b
      aa += a * a
      bb += b * b
    }
    return aa && bb ? ab / Math.sqrt(aa * bb) : 0
  }
  return Math.min(correlation(0, mid), correlation(mid, x.length))
}

function estimate(signal, t0, algorithm, finger = false) {
  const x = signal.slice(6, -6),
    sigma = sd(x)
  if (!(sigma > 0.00015)) return { reason: 'Weak signal' }
  const enhanced = finger && algorithm === 'periodicity'
  const short = enhanced && signal.length <= 15 * rate
  const y = x.map(
    (v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1))),
  )
  let power = 0,
    freq = 0
  for (let bpm = 42; bpm <= 210; bpm++) {
    const step = (2 * Math.PI * bpm) / (60 * rate)
    let re = 0,
      im = 0
    for (let i = 0; i < y.length; i++) {
      re += y[i] * Math.cos(step * i)
      im += y[i] * Math.sin(step * i)
    }
    if (re * re + im * im > power) {
      power = re * re + im * im
      freq = bpm
    }
  }
  const strength = (2 * power) / (mean(y.map((v) => v * v)) * y.length ** 2)
  const peaks = []
  for (let i = 1; i < x.length - 1; i++) {
    if (x[i] < 0.38 * sigma || x[i] <= x[i - 1] || x[i] < x[i + 1]) continue
    if (enhanced) {
      // Suppress shallow notches and ripples without using the spectral BPM
      // to place peaks. Require a fall on each side of the maximum.
      const left = Math.min(...x.slice(Math.max(0, i - 12), i))
      const right = Math.min(...x.slice(i + 1, i + 13))
      if (x[i] - Math.max(left, right) < 0.55 * sigma) continue
    }
    if (i - peaks.at(-1) < 6) {
      if (x[i] > x[peaks.at(-1)]) peaks.pop()
      else continue
    }
    peaks.push(i)
  }
  const gaps = peaks.slice(1).map((p, i) => p - peaks[i])
  const typical = median(gaps)
  const good = gaps.filter(
    (g) => Math.abs(g - typical) <= Math.max(2, typical * 0.24),
  )
  const interval = (60 * rate) / mean(good)
  const regularity = good.length / gaps.length
  const result = {
    freq,
    interval: Number.isFinite(interval) ? interval : null,
    strength,
    peaks: peaks.map((i) => t0 + (i + 6) / rate),
  }
  if (enhanced) {
    result.correlation = periodicity(x, freq)
    // Signal evidence is useful even when BPM fails a separate gate.
    const support = Math.max(0, result.correlation)
    result.quality = Math.round(
      100 * Math.min(1, strength / 0.66) * (regularity || 0) * support,
    )
  }
  if (strength < (short ? 0.32 : 0.24))
    return { ...result, reason: 'No clear pulse frequency' }
  if (
    good.length < (short ? 5 : 6) ||
    regularity < 0.72 ||
    peaks.at(-1) - peaks[0] < x.length * 0.7 ||
    sd(good) / mean(good) > 0.16
  )
    return { ...result, reason: 'Irregular peaks' }
  if (Math.abs(interval - freq) > Math.max(5, freq * 0.065))
    return { ...result, reason: 'Peak and frequency mismatch' }
  if (algorithm === 'periodicity') {
    result.correlation ??= periodicity(x, freq)
    if (result.correlation < (short ? 0.5 : 0.35))
      return { ...result, reason: 'Unstable pulse periodicity' }
  }
  return {
    ...result,
    bpm: freq,
    quality:
      result.quality ??
      Math.round(100 * Math.min(1, strength / 0.66) * regularity),
  }
}

// Combine only regions whose independently estimated spectral peaks agree.
// Normalizing before averaging prevents a noisy, high-amplitude ROI dominating.
function faceConsensus(candidates, t0, fps) {
  const usable = candidates.filter((c) => c.freq && c.strength >= 0.05)
  const groups = usable.map((a) =>
    usable.filter((b) => b.freq >= a.freq && b.freq - a.freq <= 5),
  )
  const group = groups.sort(
    (a, b) =>
      b.length - a.length ||
      mean(b.map((c) => c.strength)) - mean(a.map((c) => c.strength)),
  )[0]
  const fail = (reason) => ({
    ...candidates[0],
    fps,
    t0,
    bpm: null,
    quality: 0,
    reason,
  })
  if (!usable.length)
    return fail('Weak color signal. Improve front lighting and keep still.')
  if (!group || group.length < 2)
    return fail('Regions disagree. Center your face and hold still.')
  // Bound isolated excursions using a robust scale. Require spatial
  // agreement before the second filter can remove noise outside the selected band.
  const normalized = group.map((c) => {
    const scale = Math.max(0.00015, 1.4826 * median(c.signal.map(Math.abs)))
    return c.signal.map((v) => Math.max(-3, Math.min(3, v / scale)))
  })
  const combined = normalized[0].map((_, i) =>
    mean(normalized.map((x) => x[i])),
  )
  const center = median(group.map((c) => c.freq))
  const kernel = faceBands[center <= 100 ? 0 : center <= 150 ? 1 : 2]
  const signal = combined.map((_, i) =>
    kernel.reduce((s, h, k) => s + h * (combined[i + k - 36] || 0), 0),
  )
  const result = estimate(signal, t0, 'periodicity')
  if (result.bpm && group.some((c) => Math.abs(c.freq - result.bpm) > 5))
    return fail('Regions disagree. Keep the boxes on bare skin.')
  const correlation =
    result.correlation ?? periodicity(signal.slice(6, -6), center)
  const quality = result.bpm
    ? Math.round(result.quality * Math.sqrt(Math.max(0, correlation)))
    : 0
  const reason = result.bpm
    ? 'Accepted'
    : result.reason + '. Hold still in steady front light.'
  return {
    ...result,
    t0,
    fps,
    signal,
    quality,
    correlation,
    region: group
      .map((c) => c.region)
      .sort()
      .join('+'),
    channel: 'POS',
    reason,
  }
}

// A blue-channel exposure shift can overwhelm POS. Use short log-color
// differences, with soft clipping based on each region's typical variation.
function robustDelta(x) {
  const d = x.map(
    (_, i) => x[Math.min(x.length - 1, i + 3)] - x[Math.max(0, i - 3)],
  )
  const scale = Math.max(1e-7, 1.4826 * median(d.map(Math.abs)))
  return d.map((v) => scale * Math.tanh(v / scale))
}

function amplitude(delta, bpm) {
  const step = (2 * Math.PI * bpm) / (60 * rate)
  let a = 0,
    b = 0
  for (let i = 0; i < delta.length; i++) {
    a += delta[i] * Math.cos(i * step)
    b += delta[i] * Math.sin(i * step)
  }
  return Math.hypot(a, b) / delta.length
}

function faceEstimate(candidates, rows, t0, fps) {
  const pos = faceConsensus(candidates, t0, fps)
  if (pos.bpm || candidates.length < 2) return pos
  const alternatives = []
  for (const { region } of candidates) {
    const red = rows.map((p) => Math.log(Math.max(1, p[region * 3])))
    const green = rows.map((p) => Math.log(Math.max(1, p[region * 3 + 1])))
    const delta = robustDelta(green.map((g, i) => g - 0.5 * red[i]))
    const signal = delta.map((_, i) =>
      taps.reduce((s, h, k) => s + h * (delta[i + k - 36] || 0), 0),
    )
    const r = estimate(signal, t0, 'periodicity')
    if (r.strength >= 0.08)
      alternatives.push({ region, signal, red, green, ...r })
  }
  if (alternatives.length < 2) return pos
  const combined = faceConsensus(alternatives, t0, fps)
  if (!combined.bpm) return pos
  // Shared exposure flicker alone is not evidence of a pulse.
  const used = combined.region.split('+').map(Number)
  for (const { region, red, green } of alternatives) {
    if (!used.includes(region)) continue
    const g = amplitude(robustDelta(green), combined.bpm)
    const r = amplitude(robustDelta(red), combined.bpm)
    if (g < 0.0001 || g < 1.15 * r) return pos
  }
  return { ...combined, channel: 'Green-red' }
}

export function analyze(frames, mode, algorithm = 'baseline') {
  const t0 = frames[0].t,
    duration = frames.at(-1).t - t0
  const fps = (frames.length - 1) / duration,
    face = mode === 'face'
  const reject = (reason) => ({ reason, fps, t0 })
  if (duration < 1) return reject('Collecting')
  const gaps = frames.slice(1).map((p, i) => p.t - frames[i].t)
  if (
    fps < 12 ||
    gaps.some((g) => g <= 0 || g > 0.35) ||
    sd(gaps) > mean(gaps) * 0.65
  )
    return reject('Unstable frame timing')
  const rows = uniform(frames)
  const candidates = []
  for (let region = 0; region < (face ? 3 : 1); region++) {
    const rgb = rows.map((row) => row.slice(region * 3, region * 3 + 3))
    for (const channel of face ? [1] : [1, 0, 2]) {
      const valid = rgb.filter((p) =>
        face
          ? p.every((x) => x > 12 && x < 249)
          : p[channel] > 8 && p[channel] < 249,
      )
      if (valid.length < 0.94 * rgb.length) continue
      const enhanced = !face && algorithm === 'periodicity'
      if (
        enhanced &&
        frames.filter((f) => f.clipped?.[channel] > 0.5).length >
          0.06 * frames.length
      )
        continue
      const signal = enhanced
        ? fingerSignal(rgb, channel)
        : project(rgb, face, channel)
      candidates.push({
        region,
        channel,
        signal,
        ...(duration >= minimumSeconds(mode, algorithm)
          ? estimate(signal, t0, algorithm, !face)
          : { reason: 'Collecting' }),
      })
    }
  }
  if (!candidates.length) return reject('Too dark or clipped')
  candidates.sort(
    (a, b) =>
      Number(!!b.bpm) - Number(!!a.bpm) ||
      (b.quality || 0) - (a.quality || 0) ||
      (b.strength || 0) - (a.strength || 0),
  )
  if (face && algorithm === 'periodicity' && duration >= 15)
    return faceEstimate(candidates, rows, t0, fps)
  const best = candidates[0]
  const result = { ...best, fps, t0 }
  if (
    !face &&
    algorithm === 'periodicity' &&
    best.bpm &&
    candidates.some(
      (c) => c.bpm && Math.abs(c.bpm - best.bpm) > Math.max(6, best.bpm * 0.08),
    )
  ) {
    return { ...result, bpm: null, reason: 'RGB pulse estimates disagree' }
  }
  if (face && best.bpm) {
    const pair = candidates.find(
      (a) =>
        a.bpm &&
        candidates.some((b) => a !== b && Math.abs(a.bpm - b.bpm) <= 5),
    )
    if (!pair)
      return {
        ...result,
        bpm: null,
        quality: 0,
        reason: 'Facial regions disagree or weak',
      }
    Object.assign(result, pair)
  }
  if (result.bpm) result.reason = 'Accepted'
  return result
}

export function disturbance(previous, current, mode) {
  const rgb = current.rgb
  if (mode === 'finger' && (rgb[0] < 60 || rgb[0] < 1.12 * rgb[1]))
    return 'Cover rear lens with fingertip'
  if (mode === 'face') {
    const greens = [rgb[1], rgb[4], rgb[7]]
    if (greens.filter((v) => v < 25).length >= 2)
      return 'Too dark. Face a steady light.'
    if (greens.filter((v) => v > 240).length >= 2)
      return 'Too bright. Avoid glare.'
    if (previous && current.t - previous.t > 0.35)
      return 'Frame gap. Keep this tab active.'
  }
  if (!previous) return ''
  const changes = rgb.map(
    (v, i) => (v - previous.rgb[i]) / Math.max(40, previous.rgb[i]),
  )
  if (Math.abs(mean(changes)) > 0.105) return 'Brightness changed'
  if (sd(changes) > 0.075 || current.motion > 18) return 'Movement detected'
  return ''
}
