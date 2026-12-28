import React from 'react'
import { regions } from './camera.js'

// A fixed alignment illustration. The live preview replaces it on camera start.
function portrait() {
  const paths = ['', '', '']
  const bell = (v, w) => Math.exp(-((v / w) ** 2))
  for (let j = 1; j < 93; j++) {
    const t = j / 93,
      y = 10 + t * 76
    const width =
      25 *
      Math.sin(Math.PI * t) ** 0.39 *
      (1 - 0.21 * Math.max(0, (t - 0.5) * 2))
    for (let i = -43; i <= 43; i++) {
      const u = (i * Math.PI) / 88,
        x = width * Math.sin(u),
        a = Math.abs(x)
      const nose = bell(x, 3.7) * bell(y - 52, 10)
      const eye = bell(a - 10, 6) * bell(y - 43, 4)
      const lip = bell(x, 8) * bell(y - 67, 2)
      const z =
        Math.cos(u) * 12 +
        6 * nose -
        4 * eye +
        1.5 * lip +
        2 * bell(a - 12, 8) * bell(y - 53, 7)
      const tone =
        Math.cos(u) - eye * 0.85 + nose * 0.6 + lip * 0.4 - 0.2 * Math.sin(u)
      paths[tone < 0.32 ? 0 : tone < 0.8 ? 1 : 2] +=
        'M' +
        (50 + x).toFixed(2) +
        ' ' +
        (y + (z - 10) * (0.38 - t * 0.8) - nose * 2 + eye * 0.8).toFixed(2) +
        'h.01'
    }
  }
  return paths
}
const dots = portrait()
const Face = React.memo(() => (
  <g strokeLinecap="round">
    {dots.map((p, i) => (
      <path
        key={i}
        d={p}
        stroke="#9af6d4"
        strokeWidth={[0.28, 0.36, 0.42][i]}
        opacity={[0.3, 0.55, 0.82][i]}
      />
    ))}
    <g stroke="#9af6d4" strokeWidth=".48" opacity=".75">
      <path d="M34 40q5-4 12-1M54 39q7-3 12 1M35 44q5 2 10 0M55 44q5 2 10 0M46 57q4 2 8 0M43 66q7 1 14 0" />
    </g>
  </g>
))
function Finger() {
  return (
    <g stroke="#8ddfc0" strokeWidth=".7" strokeLinecap="round">
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          transform={'translate(50 49) scale(' + (1 - i * 0.072) + ')'}
          d="M-24 14 C-20 4 -28 -26 -4 -29 C20 -33 28 -10 23 10 Q21 21 17 26 M-23 21 Q-21 18 -20 16"
        />
      ))}
      <path d="M28 77 Q37 68 37 54 M33 80 Q42 70 42 52 M39 82 Q47 74 47 52 M45 83 Q52 73 52 50 M51 83 Q58 74 57 54 M57 81 Q63 74 62 57" />
    </g>
  )
}
export function Guide({ m }) {
  const face = m.mode === 'face',
    live = m.status === 'Recording'
  const { offsetX = 0, offsetY = 0 } = live ? m.data : {}
  return (
    <div className="view">
      <video
        ref={m.video}
        muted
        playsInline
        autoPlay
        style={{ transform: face ? 'scaleX(-1)' : 'none' }}
      />
      <svg
        className="overlay"
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden="true"
      >
        {!live && (face ? <Face /> : <Finger />)}
        {face && (
          <>
            <ellipse
              cx="50"
              cy="48"
              rx="27.6"
              ry="39.5"
              stroke="#adfbdc"
              opacity=".65"
              strokeWidth=".35"
              strokeDasharray="1 1.35"
            />
            {regions.map(([x, y, w, h]) => (
              <rect
                key={x}
                x={(1 - x - w - offsetX) * 100}
                y={(y + offsetY) * 100}
                width={w * 100}
                height={h * 100}
                rx="1"
                fill="#ff875935"
                stroke="#ff9663"
                strokeWidth=".55"
              />
            ))}
          </>
        )}
      </svg>
      <div className="brackets">
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="viewtop">
        <span>
          <em className={live ? 'on' : ''} />
          {live ? 'Live' : 'Camera off'}
        </span>
        <span>
          {live && m.data.fps
            ? m.data.fps.toFixed(0) + ' FPS'
            : face
              ? 'FACE'
              : 'TOUCH'}
        </span>
      </div>
      <div className="viewbottom">
        {live && !face
          ? 'Flashlight ' + m.torch
          : face
            ? 'Forehead + cheeks'
            : 'Rear lens + flash'}
      </div>
    </div>
  )
}
