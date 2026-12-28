import { minimumSeconds } from './signal.js'
import { Validation } from './Validation.jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { useMonitor } from './useMonitor.js'
import { regions } from './camera.js'
import { download } from './diagnostics.js'
import './style.css'

function Heart() {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
    >
      <path
        fill="#700000"
        d="M2 2h5v2h2V2h5v2h2v6h-2v2h-2v2h-2v2H6v-2H4v-2H2v-2H0V4h2z"
      />
      <path
        fill="#ff3434"
        d="M2 2h4v2h4V2h3v2h2v4h-2v2h-2v2H9v2H7v-2H5v-2H3V8H1V4h1z"
      />
      <path fill="white" d="M3 3h2v2H3v2H2V4h1z" />
    </svg>
  )
}
function Chart({ values = [], label, color, large }) {
  const lo = Math.min(...values),
    hi = Math.max(...values)
  const points = values
    .map((v, i) =>
      [
        (1000 * i) / Math.max(1, values.length - 1),
        50 - (84 * (v - (hi + lo) / 2)) / (hi - lo || 1),
      ].join(','),
    )
    .join(' ')
  return (
    <div className={'chart inset ' + (large ? 'big' : '')} style={{ color }}>
      <span>{label}</span>
      {values.length > 1 && (
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <polyline
            points={points}
            vectorEffect="non-scaling-stroke"
            stroke="currentColor"
            strokeWidth={large ? 2 : 1.5}
            fill="none"
          />
        </svg>
      )}
    </div>
  )
}
function Preview({ m }) {
  const face = m.mode === 'face',
    live = m.status === 'Recording'
  return (
    <div className="preview inset">
      <video
        ref={m.video}
        muted
        playsInline
        autoPlay
        style={{ transform: face ? 'scaleX(-1)' : '' }}
      />
      <svg
        className="guide"
        viewBox="0 0 100 100"
        fill="none"
        stroke="#64ffff"
        strokeWidth=".65"
      >
        {face ? (
          <>
            <ellipse cx="50" cy="48" rx="26" ry="38" strokeDasharray="2 2" />
            {regions.map(([x, y, w, h]) => (
              <rect
                key={x}
                x={(1 - x - w - (live ? m.data.offsetX || 0 : 0)) * 100}
                y={(y + (live ? m.data.offsetY || 0 : 0)) * 100}
                width={w * 100}
                height={h * 100}
                fill="#00ffff22"
              />
            ))}
          </>
        ) : (
          <circle cx="50" cy="48" r="28" strokeDasharray="2 2" />
        )}
      </svg>
      <small>{live ? '● LIVE' : 'CAMERA OFF'}</small>
    </div>
  )
}
function Dashboard() {
  const m = useMonitor(),
    { data: d, running, mode, reset } = m
  const minimum = minimumSeconds(mode, m.algorithm)
  const face = mode === 'face',
    time = Math.floor(d.t || 0)
  const fmt = (n) => String(n).padStart(2, '0')
  return (
    <main className="raised">
      <header>
        <Heart /> Pulse98 · Heart Rate Monitor <b>v1.1</b>
      </header>
      <section className="toolbar">
        {['face', 'finger'].map((value) => (
          <button
            key={value}
            disabled={running}
            aria-pressed={mode === value}
            onClick={() => {
              if (mode !== value) {
                reset()
                m.setMode(value)
              }
            }}
          >
            {value === 'face' ? 'Face Camera' : 'Fingertip'}
          </button>
        ))}
        <select
          aria-label="Webcam"
          disabled={running || !face}
          value={face ? m.device : ''}
          onChange={(e) => {
            reset()
            m.setDevice(e.target.value)
          }}
        >
          <option value="">
            {face ? 'Default / front camera' : 'Rear camera'}
          </option>
          {face && <option value="rear">Rear camera (no flash)</option>}
          {face &&
            m.devices
              .filter((x) => x.deviceId)
              .map((x, i) => (
                <option key={x.deviceId} value={x.deviceId}>
                  {x.label || 'Camera ' + (i + 1)}
                </option>
              ))}
        </select>
      </section>
      <div className="options">
        <select
          aria-label="Estimator"
          value={m.algorithm}
          disabled={running}
          onChange={(e) => {
            reset()
            m.setAlgorithm(e.target.value)
          }}
        >
          <option value="periodicity">Periodicity check</option>
          <option value="baseline">Original baseline</option>
        </select>
        <label>
          <input
            type="checkbox"
            checked={m.validation}
            disabled={running}
            onChange={(e) => m.setValidation(e.target.checked)}
          />{' '}
          Validation mode · 20 s trial
        </label>
      </div>
      <div className="columns">
        <div>
          <fieldset>
            <legend>Heart rate</legend>
            <div className="meter inset">
              <Heart />
              <strong>{d.bpm || '---'}</strong> BPM
            </div>
            <div className="quality">
              Quality{' '}
              <div className="bar inset">
                <div style={{ width: (d.quality || 0) + '%' }} />
              </div>
              {d.quality || d.spectralStrength != null ? d.quality + '%' : '—'}
            </div>
          </fieldset>
          <fieldset>
            <legend>Camera preview</legend>
            <Preview m={m} />
            <p>
              {face
                ? 'Face a steady light. Center your face in the oval with boxes on bare forehead and cheeks. Stay still for 20–30 s.'
                : 'Before Start, cover the rear lens and flash lightly. Keep still. Stop if warm. Flash cuts off at 25 s.'}
            </p>
          </fieldset>
        </div>
        <div>
          <fieldset>
            <legend>Pulse waveform</legend>
            <Chart
              values={d.signal}
              large
              color="#53ff70"
              label={d.signal?.length ? 'FILTERED' : 'AWAITING SIGNAL'}
            />
          </fieldset>
          <fieldset>
            <legend>RGB channels · {face ? 'forehead' : 'fingertip'}</legend>
            {['#ff6161', '#5dff83', '#63adff'].map((color, i) => (
              <Chart
                key={color}
                values={d.colors?.[i]}
                color={color}
                label={'RGB'[i]}
              />
            ))}
          </fieldset>
          <div className="stats">
            {[
              ['Camera', d.fps ? d.fps.toFixed(1) + ' fps' : '— fps'],
              ['Session', fmt(Math.floor(time / 60)) + ':' + fmt(time % 60)],
              ['Window peaks', d.count ?? '—'],
              ['Flashlight', m.torch],
            ].map(([label, v]) => (
              <div key={label} className="inset">
                {label}
                <b>{v}</b>
              </div>
            ))}
          </div>
        </div>
      </div>
      <section className="actions">
        <div className="controls">
          <button disabled={running} onClick={m.start}>
            <i className="play" />
            Start
          </button>
          <button
            className={!face && running ? 'urgent' : ''}
            disabled={!running}
            onClick={() => m.stop()}
          >
            <i />
            {face ? 'Stop' : 'Stop & flash off'}
          </button>
          <button onClick={reset}>Reset</button>
          <span />
          <button
            disabled={!m.rows?.length}
            onClick={() => download(m.rows, true)}
          >
            Session CSV
          </button>
          <button
            disabled={!m.rows?.length}
            onClick={() => download(m.rows, false)}
          >
            Diagnostic CSV
          </button>
        </div>
        <footer className="inset" role="status">
          {m.status}
          {d.reason ? ' · ' + d.reason : ''}
          {running && d.reason === 'Collecting'
            ? ' (' + Math.floor(d.seconds) + ' / ' + minimum + ' s minimum)'
            : ''}
          {m.status === 'Ready'
            ? ' · Hold still in steady light for at least ' +
              minimum +
              ' seconds.'
            : ''}
        </footer>
      </section>
      {m.validation && <Validation {...m} />}
      <aside>
        Experimental only. Do not use for medical decisions. Stop if the device
        feels uncomfortable.
      </aside>
    </main>
  )
}
createRoot(document.getElementById('root')).render(<Dashboard />)
