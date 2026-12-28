import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, disturbance } from './src/signal.js'
import { newSession } from './src/session.js'
import { guard } from './src/torchSafety.js'
import { csv } from './src/diagnostics.js'

function frames(rates, jitter = false) {
  const rows = []
  for (
    let t = 0;
    t < 18;
    t += (1 + (jitter ? 0.3 * Math.sin(rows.length) : 0)) / 30
  ) {
    const rgb = rates.flatMap((rate) => {
      const light = 1 + 0.04 * Math.sin(t)
      const s = Math.sin((t * rate * Math.PI) / 30)
      return [170, 105 + 1.3 * s, 80 + 0.2 * s].map((x) => x * light)
    })
    rows.push({ t, rgb })
  }
  return rows
}
for (const bpm of [42, 74, 123, 180, 210])
  test('finger with jitter ' + bpm, () => {
    const r = analyze(frames([bpm], true), 'finger')
    assert.ok(
      Math.abs(r.bpm - bpm) <= 2,
      JSON.stringify([r.reason, r.freq, r.interval]),
    )
  })
test('POS needs two matching regions', () => {
  assert.equal(analyze(frames([90, 90, 120]), 'face').bpm, 90)
  assert.match(analyze(frames([90, 65, 120]), 'face').reason, /disagree/)
})
test('reject noise, flat, clipping, short and dropped frames', () => {
  let seed = 123
  const noisy = frames([0]).map(({ t }) => ({
    t,
    rgb: [
      155,
      90 + 20 * ((seed = (seed * 16807) % 2147483647) / 2147483647),
      80,
    ],
  }))
  for (const input of [
    noisy,
    frames([0]),
    frames([90]).map((f) => ({ ...f, rgb: [255, 255, 255] })),
    frames([80]).slice(0, 420),
    frames([80]).filter((f) => f.t < 4 || f.t > 5),
  ])
    assert.ok(!analyze(input, 'finger').bpm)
})
test('changes and motion', () => {
  const a = { rgb: [150, 90, 70] }
  assert.match(disturbance(a, { rgb: [200, 125, 98] }, 'face'), /Brightness/)
  assert.match(disturbance(a, { ...a, motion: 30 }, 'face'), /Movement/)
})
test('session restart and export', () => {
  const first = newSession('finger')
  frames([82]).forEach(first.frame)
  assert.equal(first.rows.at(-1).bpm, 82)
  assert.ok(first.rows.some((r) => r.peak && r.filtered))
  assert.match(csv(first.rows), /intervalBpm/)
  assert.equal(csv([{ a: 'one,"two"', b: null }]), 'a,b\r\n"one,""two""",')
  const second = newSession('face')
  assert.equal(second.rows.length, 0)
  assert.equal(second.frame(frames([90, 90, 90])[0]).bpm, null)
})
for (const action of ['cutoff', 'manual', 'unsupported', 'unconfirmed'])
  test('torch ' + action, async () => {
    let on = false,
      stops = 0,
      timer,
      expired = false
    const track = {
      getCapabilities: () => ({ torch: action !== 'unsupported' }),
      getSettings: () => ({ torch: on }),
      applyConstraints: async (c) => {
        on = action !== 'unconfirmed' && c.advanced[0].torch
      },
      stop: () => stops++,
    }
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] }
    const g = guard(stream, () => (expired = true), {
      setTimeout(fn, ms) {
        assert.equal(ms, 25000)
        timer = fn
      },
      clearTimeout() {
        timer = null
      },
    })
    if (['unsupported', 'unconfirmed'].includes(action))
      await assert.rejects(g.illuminate())
    else {
      await g.illuminate()
      assert.ok(on)
      if (action === 'cutoff') timer()
      else g.stop()
    }
    g.stop()
    assert.equal(on, false)
    assert.equal(stops, 1)
    assert.equal(expired, action === 'cutoff')
    assert.ok(!timer)
  })
test('release stops every track even if a camera rejects settings access', async () => {
  const { release } = await import('./src/torchSafety.js')
  let stops = 0
  const track = {
    getSettings() {
      throw Error('disconnected')
    },
    stop() {
      stops++
    },
  }
  release({ getTracks: () => [track, track] })
  assert.equal(stops, 2)
})
import { trial, match, summarize } from './src/validation.js'
test('matched trial intervals, signed bias, agreement limits and rejection denominators', () => {
  const v = {
    timestamp: '2025-01-01T00:00:20.000Z',
    mode: 'face',
    seconds: 16,
    t: 20,
    bpm: 80,
    quality: 50,
  }
  const a = trial(v, true)
  assert.equal(a.start, '2025-01-01T00:00:04.000Z')
  const rejected = trial({ ...v, bpm: null }, true)
  const rows = [
    match(a, 78),
    match(a, 84),
    match(rejected, 80),
    trial(v, false, 'Stopped'),
  ]
  const s = summarize(rows)
  assert.equal(s.n, 2)
  assert.equal(s.interrupted, 1)
  assert.equal(s.rejectionRate, 100 / 3)
  assert.equal(s.bias, -1)
  assert.equal(s.mae, 3)
  assert.equal(s.rmse, Math.sqrt(10))
  assert.equal(s.low, -1 - 1.96 * Math.sqrt(18))
  assert.equal(s.within3, 50)
  assert.equal(s.within5, 100)
  assert.equal(rows[0].percentageError, 200 / 78)
  assert.equal(rows[2].absoluteError, null)
  assert.equal(summarize([rows[0]]).points, undefined)
  assert.throws(() => match(a, 0))
  assert.match(csv(rows), /percentageError/)
})
import { periodicity } from './src/signal.js'
test('periodicity check requires both halves to support the candidate period', () => {
  const x = Array.from({ length: 432 }, (_, i) =>
    Math.sin((2 * Math.PI * i) / 16),
  )
  assert.ok(periodicity(x, 90) > 0.99)
  assert.ok(
    periodicity(
      x.map((a, i) => (i < 216 ? a : Math.sin((2 * Math.PI * i) / 11))),
      90,
    ) < 0.35,
  )
})
test('additional gate keeps known pulses and exports the observed correlation', () => {
  for (const bpm of [42, 73, 127, 210]) {
    const r = analyze(frames([bpm], true), 'finger', 'periodicity')
    assert.equal(r.bpm, bpm)
    assert.ok(r.correlation > 0.35)
  }
  const session = newSession('face', 'periodicity')
  frames([89, 89, 120]).forEach((f) => session.frame(f))
  const row = session.rows.at(-1)
  assert.equal(row.bpm, 89)
  assert.equal(row.algorithm, 'periodicity')
  assert.ok(row.correlation > 0.35)
})

test('stable fingertip after late placement, low green, drift and irregular timing', () => {
  const session = newSession('finger', 'periodicity')
  const data = frames([0], true).map(({ t }) => ({
    t,
    rgb:
      t < 7.6
        ? [100, 130, 130]
        : [
            205 - 0.8 * t + 1.2 * Math.sin(2 * Math.PI * t * 1.4),
            14 + 0.1 * t,
            15,
          ],
    motion: 0,
  }))
  let view
  data.forEach((f, i) => {
    view = session.frame(f, i === data.length - 1) || view
  })
  assert.equal(view.bpm, 84)
  assert.equal(view.channel, 0)
  assert.ok(view.quality > 0)
  assert.ok(view.seconds >= 10 && view.seconds < 11)
  assert.ok(!analyze(data.slice(-230), 'finger', 'periodicity').bpm)
})
test('peak flags correspond to the displayed rolling window and clear on movement', () => {
  const s = newSession('finger', 'periodicity')
  const data = frames([80]).concat(
    frames([80]).map((f) => ({ ...f, t: f.t + 18 })),
  )
  let view
  for (const f of data) view = s.frame(f) || view
  assert.ok(view.count > 20)
  const flags = s.rows.filter((r) => r.peak)
  assert.equal(flags.length, view.count)
  assert.equal(view.windowPeaks, flags.length)
  assert.ok(
    flags.every((r) => r.t >= view.windowStart && r.t <= view.windowEnd),
  )
  const reset = s.frame({ t: 36.1, rgb: [170, 105, 80], motion: 30 })
  assert.equal(reset.count, 0)
  assert.equal(s.rows.filter((r) => r.peak).length, 0)
  assert.equal(reset.bpm, null)
})
test('short PPG rejects noisy, clipped, conflicting and flat channels', () => {
  const clean = frames([90]).slice(0, 320)
  const flat = clean.map((f) => ({ ...f, rgb: [200 - f.t, 13, 15] }))
  const clipped = clean.map((f) => ({ ...f, clipped: [1, 1, 1] }))
  const conflict = clean.map((f) => ({
    ...f,
    rgb: [
      180 + 3 * Math.sin(f.t * 2 * Math.PI),
      105 + 2 * Math.sin(f.t * 3 * Math.PI),
      15,
    ],
  }))
  let seed = 42
  const noisy = clean.map((f) => ({
    ...f,
    rgb: [195, 14 + (seed = (seed * 16807) % 2147483647) / 2147483647, 15],
  }))
  for (const rows of [flat, clipped, conflict, noisy])
    assert.ok(!analyze(rows, 'finger', 'periodicity').bpm)
  assert.match(analyze(conflict, 'finger', 'periodicity').reason, /disagree/)
})
