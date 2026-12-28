import { minimumSeconds } from './signal.js'
import { Validation } from './Validation.jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { useMonitor } from './useMonitor.js'
import { Guide } from './Guide.jsx'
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
      {label && <span>{label}</span>}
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
const icons = {
  face: 'M3 8V5q0-2 2-2h3M16 3h3q2 0 2 2v3M21 16v3q0 2-2 2h-3M8 21H5q-2 0-2-2v-3M8 9v2M16 9v2M8 15q4 4 8 0',
  finger:
    'M3 10a9 9 0 0 1 18 0M3 14v-1M6 17q1-2 1-7a5 5 0 0 1 10 0q0 7-2 11M9 20q2-4 2-10a1 1 0 0 1 2 0q0 7-1 8M21 13l-1 5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  guide:
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01',
  settings:
    'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  wave: 'M2 12h5l3-8 4 16 3-8h5',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M6 18L18 6',
  clock: 'M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 13V9M10 2h4',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
}
function Icon({ name }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}
function Tools({ m }) {
  const ref = React.useRef()
  const [help, setHelp] = React.useState(false)
  function open(h) {
    setHelp(h)
    ref.current.showModal()
  }
  return (
    <nav>
      <button onClick={() => open(true)}>
        <Icon name="guide" />
        How to use
      </button>
      <button
        aria-label="Settings"
        title="Settings"
        onClick={() => open(false)}
      >
        <Icon name="settings" />
      </button>
      <dialog ref={ref} aria-label={help ? 'How to use' : 'Settings'}>
        <button
          className="close"
          onClick={() => ref.current.close()}
          aria-label="Close"
        >
          <Icon name="close" />
        </button>
        <h2>{help ? 'How to measure' : 'Settings'}</h2>
        {help ? (
          <>
            <h3>Face camera</h3>
            <p>
              Face a steady light. Rest your phone or laptop on a stable
              surface. Center your face in the oval with all three boxes on bare
              skin. Keep still and avoid talking.
            </p>
            <h3>Fingertip</h3>
            <p>
              Cover the rear lens and flash lightly before starting. The light
              needs browser support and stops automatically after 25 seconds.
              Stop sooner if it feels warm.
            </p>
            <h3>Reference check</h3>
            <p>
              Enable this to compare a timed trial with another device. Save the
              average reference pulse over the displayed interval. Signal
              quality describes the waveform, not accuracy.
            </p>
          </>
        ) : (
          <>
            <label>
              Camera
              <select
                value={m.mode === 'finger' ? '' : m.device}
                disabled={m.running || m.mode === 'finger'}
                onChange={(e) => {
                  m.reset()
                  m.setDevice(e.target.value)
                }}
              >
                <option value="">
                  {m.mode === 'finger'
                    ? 'Rear camera with flash'
                    : 'Default / front camera'}
                </option>
                <option value="rear">Rear camera without flash</option>
                {m.devices
                  .filter((d) => d.deviceId)
                  .map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || 'Camera ' + (i + 1)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Estimator
              <select
                disabled={m.running}
                value={m.algorithm}
                onChange={(e) => {
                  m.reset()
                  m.setAlgorithm(e.target.value)
                }}
              >
                <option value="periodicity">Periodicity check</option>
                <option value="baseline">Original baseline</option>
              </select>
            </label>
            <p>
              {m.running
                ? 'Stop measuring before changing settings.'
                : 'Changing a setting clears the current signal. Download any CSVs you want to keep first.'}
            </p>
          </>
        )}
      </dialog>
    </nav>
  )
}
function guidance(m) {
  const d = m.data,
    face = m.mode === 'face'
  if (m.running && m.status !== 'Recording')
    return ['Opening camera', 'Allow camera access when prompted.']
  if (
    !m.running &&
    !['Ready', 'Stopped'].includes(m.status) &&
    !m.status.startsWith('Trial complete')
  )
    return [m.status, d.bpm ? 'Last accepted reading shown.' : '']
  if (d.bpm)
    return [
      m.running ? 'Pulse detected' : 'Last reading',
      m.running
        ? 'Stay still to keep measuring.'
        : m.status.startsWith('Trial complete')
          ? 'Add your reference reading below.'
          : 'Start again for a new reading.',
    ]
  if (m.running && d.reason === 'Collecting' && face && d.cleanTime < 1)
    return ['Settling the camera', 'Look straight ahead in steady light.']
  if (m.running && d.reason === 'Collecting')
    return [
      'Hold still',
      face
        ? 'Keep your forehead and cheeks inside the boxes.'
        : 'Keep your fingertip still without pressing.',
    ]
  if (d.reason)
    return [
      m.running ? 'Checking the signal' : 'No reliable reading',
      d.reason === 'Collecting'
        ? 'Try again with more time in steady light.'
        : d.reason,
    ]
  return face
    ? [
        'Ready to measure',
        'Center your face in the oval. Face a steady light and hold still for 20 seconds.',
      ]
    : [
        'Cover the rear lens and flash',
        'Rest your fingertip lightly on both. Stop if warm. The flash shuts off after 25 seconds.',
      ]
}
function Dashboard() {
  const [details, toggleDetails] = React.useReducer((x) => !x, false)
  const m = useMonitor(),
    { data: d, mode, running } = m
  const face = mode === 'face',
    time = Math.floor(d.t || 0)
  const fmt = (n) => String(n).padStart(2, '0')
  const [title, hint] = guidance(m)
  const elapsed = face ? d.cleanTime : d.t
  const remaining = Math.max(
    0,
    Math.ceil(Math.min(20 - (elapsed || 0), (face ? 40 : 20) - (d.t || 0))),
  )
  const progress = Math.min(
    100,
    100 *
      (m.validation
        ? (elapsed || 0) / 20
        : (d.seconds || 0) / minimumSeconds(mode, m.algorithm)),
  )
  return (
    <main>
      <header>
        <div className="brand">
          <Heart />
          Pulse<span>98</span>
        </div>
        <Tools m={m} />
      </header>
      <section className="machine">
        <div className="body">
          <Guide m={m} />
          <div className="switch">
            {['face', 'finger'].map((k) => (
              <button
                key={k}
                disabled={running}
                aria-pressed={mode === k}
                onClick={() => {
                  if (k !== mode) {
                    m.reset()
                    m.setMode(k)
                  }
                }}
              >
                <Icon name={k} />
                {k === 'face' ? 'Face camera' : 'Fingertip'}
              </button>
            ))}
          </div>
          <div className="readout">
            <div className="reading">
              <div>
                <small>Heart rate</small>
                <div className="meter">
                  <strong>{d.bpm || '---'}</strong>BPM
                </div>
              </div>
              <div className="quality">
                <small>Signal quality</small>
                <div className="bars">
                  {Array.from({ length: 12 }, (_, i) => (
                    <i
                      key={i}
                      className={
                        i < Math.round((d.quality || 0) * 0.12) ? 'on' : ''
                      }
                    />
                  ))}
                </div>
                <b>
                  {d.quality
                    ? d.quality + '%'
                    : running
                      ? 'Searching'
                      : 'No signal'}
                </b>
              </div>
            </div>
            <div className="trace">
              <div>
                <small>
                  <Icon name="wave" />
                  Pulse wave
                </small>
                <small>
                  <Icon name="clock" />
                  {fmt(Math.floor(time / 60))}:{fmt(time % 60)}
                </small>
              </div>
              <Chart large values={d.signal} color="#087263" />
              <div className="progress">
                <i style={{ width: progress + '%' }} />
              </div>
            </div>
          </div>
          <div className="action">
            <div role="status">
              <h2>
                {title}
                {running && m.validation && (
                  <small className="left">{remaining}s left</small>
                )}
              </h2>
              <p>{hint}</p>
            </div>
            <div className="buttons">
              <button
                className={'start ' + (running ? 'stop' : '')}
                onClick={() => (running ? m.stop() : m.start())}
              >
                <i />
                {running
                  ? face
                    ? 'Stop measurement'
                    : 'Stop & flash off'
                  : 'Start measurement'}
              </button>
              <button aria-label="Reset" title="Reset" onClick={m.reset}>
                <Icon name="reset" />
              </button>
            </div>
          </div>
        </div>
        <div className="utility">
          <button aria-expanded={!!details} onClick={() => toggleDetails()}>
            <Icon name="wave" />
            Signal details
            <Icon name="down" />
          </button>
          <label>
            <input
              type="checkbox"
              disabled={running}
              checked={m.validation}
              onChange={(e) => m.setValidation(e.target.checked)}
            />
            Reference check
          </label>
        </div>
        {details && (
          <section className="details">
            <div className="stats">
              {[
                ['Frame rate', d.fps ? d.fps.toFixed(1) + ' FPS' : '—'],
                ['Window peaks', d.count ?? '—'],
                ['Flashlight', m.torch],
                ['Camera', face ? 'Face' : 'Rear'],
              ].map(([label, v]) => (
                <div key={label}>
                  <small>{label}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <h3>Color channels · {face ? 'forehead' : 'fingertip'}</h3>
            {['#c34230', '#00785a', '#3964c2'].map((color, i) => (
              <Chart
                key={i}
                color={color}
                label={'RGB'[i]}
                values={d.colors?.[i]}
              />
            ))}
            <div className="exports">
              {['Session', 'Diagnostic'].map((label) => (
                <button
                  key={label}
                  disabled={!m.rows?.length}
                  onClick={() => download(m.rows, label === 'Session')}
                >
                  <Icon name="download" />
                  {label} CSV
                </button>
              ))}
            </div>
          </section>
        )}
        {m.validation && <Validation {...m} />}
      </section>
      <footer>
        <span>
          <Icon name="lock" />
          Video stays on this device
        </span>
        <span>Experimental · Not for medical use</span>
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')).render(<Dashboard />)
