import React, { useState } from 'react'
import { summarize, match } from './validation.js'
import { download } from './diagnostics.js'
const fmt = (x) => (x == null ? '—' : x.toFixed(1))
function Agreement({ s }) {
  const xs = s.points.map((p) => p[0])
  const min = Math.min(...xs) - 3,
    max = Math.max(...xs) + 3
  const scale = Math.max(
    1,
    Math.abs(s.low),
    Math.abs(s.high),
    ...s.points.map((p) => Math.abs(p[1])),
  )
  const y = (v) => 85 - (v * 68) / scale
  return (
    <>
      <p>
        MAE {fmt(s.mae)} · RMSE {fmt(s.rmse)} · Bias {fmt(s.bias)} BPM
        <br />
        Within ±3 BPM {fmt(s.within3)}% · Within ±5 BPM {fmt(s.within5)}%<br />
        Limits of agreement {fmt(s.low)} to {fmt(s.high)} BPM
      </p>
      <svg
        className="agreement"
        viewBox="0 0 360 204"
        role="img"
        aria-label="Bland–Altman plot of app minus reference BPM against pair mean"
      >
        <text x="5" y="11">
          App − reference (BPM)
        </text>
        {[scale, 0, -scale].map((v) => (
          <text key={v} x="40" textAnchor="end" y={y(v) + 4}>
            {fmt(v)}
          </text>
        ))}
        {[0, s.low, s.high, s.bias].map((v, i) => (
          <line
            key={i}
            x1="45"
            x2="344"
            y1={y(v)}
            y2={y(v)}
            stroke={['#777', 'red', 'red', 'navy'][i]}
            strokeDasharray={i === 1 || i === 2 ? '5 3' : ''}
          />
        ))}
        {s.points.map(([x, v], i) => (
          <circle
            key={i}
            cx={45 + (299 * (x - min)) / (max - min)}
            cy={y(v)}
            r="3"
            fill="teal"
          />
        ))}
        <text x="45" y="176">
          {fmt(min)}
        </text>
        <text x="344" textAnchor="end" y="176">
          {fmt(max)}
        </text>
        <text x="180" y="196" textAnchor="middle">
          Pair mean (BPM)
        </text>
      </svg>
    </>
  )
}
function Entry({ r, save }) {
  const [input, setInput] = useState(r.reference ?? '')
  return (
    <div className="entry inset">
      <b>
        {r.mode} · {r.algorithm} · {r.status}
      </b>
      <div>
        {r.start.slice(0, 10)} UTC {r.start.slice(11, 19)} –{' '}
        {r.end.slice(11, 19)} ({fmt(r.seconds)} s)
      </div>
      <div>
        {r.bpm ?? '---'} BPM · Quality {r.quality ?? '—'} · {r.reason}
      </div>
      {r.status !== 'interrupted' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save(match(r, Number(input)))
          }}
        >
          <label>
            Reference BPM{' '}
            <input
              type="number"
              inputMode="decimal"
              min="0.1"
              max="400"
              step="0.1"
              required
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <button>{r.reference ? 'Update' : 'Save'}</button>
        </form>
      )}
      {r.reference && (
        <div>
          Saved {r.reference} BPM · Absolute error {fmt(r.absoluteError)} BPM ·{' '}
          {fmt(r.percentageError)}%
        </div>
      )}
    </div>
  )
}
export function Validation({ history, setHistory, mode, algorithm }) {
  const s = summarize(
    history.filter((r) => r.mode === mode && r.algorithm === algorithm),
  )
  return (
    <fieldset className="validation">
      <legend>
        Reference check · {mode === 'face' ? 'Face camera' : 'Fingertip'}
      </legend>
      <p>
        Record your reference pulse for 20 seconds and enter the average below.{' '}
        {mode === 'face' &&
          'If movement resets the timer, match the final interval shown. Capture stops after 40 seconds at most.'}
      </p>
      <p>
        {s.n} matched · {s.rejected} of {s.completed} completed trials rejected
        {s.completed ? ' (' + fmt(s.rejectionRate) + '%)' : ''} ·{' '}
        {s.interrupted} interrupted
      </p>
      {s.points ? (
        <Agreement s={s} />
      ) : (
        <p>
          Agreement statistics appear after two matched readings. Small samples
          are exploratory.
        </p>
      )}
      <h4>All trials in this tab</h4>
      <button
        disabled={!history.length}
        onClick={() => download(history, false, 'validation')}
      >
        Validation CSV
      </button>
      <button
        disabled={!history.length}
        onClick={() => {
          if (confirm('Clear all trials from this tab?')) setHistory([])
        }}
      >
        Clear history
      </button>
      {history.map((r, i) => (
        <Entry
          key={r.end}
          r={r}
          save={(value) =>
            setHistory((list) =>
              list.map((item) => (item.end === r.end ? value : item)),
            )
          }
        />
      ))}
    </fieldset>
  )
}
