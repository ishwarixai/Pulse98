import { trial } from './validation.js'
import { useRef, useState, useEffect } from 'react'
import { openCamera, sampler, cameraError } from './camera.js'
import { guard, release } from './torchSafety.js'
import { newSession } from './session.js'

export function useMonitor() {
  const [algorithm, setAlgorithm] = useState('periodicity')
  const [validation, setValidation] = useState(false)
  const [history, setHistory] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('pulse98') || '[]')
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      sessionStorage.setItem('pulse98', JSON.stringify(history))
    } catch {}
  }, [history])
  const cooldown = useRef(0),
    video = useRef(),
    active = useRef(),
    session = useRef()
  const [mode, setMode] = useState('face'),
    [device, setDevice] = useState('')
  const [devices, setDevices] = useState([]),
    [data, setData] = useState({})
  const [status, setStatus] = useState('Ready'),
    [torch, setTorch] = useState('Off')
  function refresh() {
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((list) => setDevices(list.filter((d) => d.kind === 'videoinput')))
      .catch(() => {})
  }
  function stop(message = 'Stopped') {
    const run = active.current
    active.current = null
    if (run?.lit) cooldown.current = Date.now() + 15000
    run?.guard?.stop()
    if (run?.trialView) {
      const item = trial(run.trialView, run.complete, message)
      setHistory((list) => [item, ...list])
    }
    clearTimeout(run?.timeout)
    run?.cancel?.()
    if (video.current) video.current.srcObject = null
    setTorch('Off')
    setStatus(message)
  }
  function reset() {
    stop('Ready')
    setData({})
    session.current = null
  }
  useEffect(() => {
    const hide = () => {
      if (active.current && document.hidden)
        stop('Paused in background. Start again.')
    }
    const leave = () => {
      if (active.current) stop()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    document.addEventListener('freeze', leave)
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    refresh()
    return () => {
      leave()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('freeze', leave)
      navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
    }
  }, [])
  async function start() {
    if (document.hidden || active.current) return
    if (mode === 'finger' && Date.now() < cooldown.current) {
      setStatus(
        'Let the flash cool. Retry in ' +
          Math.ceil((cooldown.current - Date.now()) / 1000) +
          ' s.',
      )
      return
    }
    reset()
    const run = (active.current = {})
    const current = () => active.current === run
    const fail = (msg) => {
      if (current()) stop(msg)
    }
    const el = video.current
    setStatus('Starting camera…')
    try {
      const stream = await openCamera(mode, device)
      if (!current()) return release(stream)
      run.guard = guard(stream, () => fail('25 s flashlight limit reached'))
      refresh()
      const track = stream.getVideoTracks()[0]
      track.onended = track.onmute = () =>
        fail('Camera interrupted. Start again.')
      const watchdog = (ms) => {
        clearTimeout(run.timeout)
        run.timeout = setTimeout(
          () => fail('No camera frames. Start again.'),
          ms,
        )
      }
      watchdog(10000)
      el.srcObject = stream
      await el.play()
      if (!current()) return
      if (mode === 'finger') {
        run.lit = true
        await run.guard.illuminate()
        if (!current()) return
        setTorch('On')
      }
      const sample = sampler(el, mode)
      const capture = (session.current = newSession(mode, algorithm))
      let origin,
        previous = -1
      function next() {
        if (el.requestVideoFrameCallback) {
          const id = el.requestVideoFrameCallback(frame)
          run.cancel = () => el.cancelVideoFrameCallback(id)
        } else {
          const id = requestAnimationFrame(frame)
          run.cancel = () => cancelAnimationFrame(id)
        }
      }
      function frame(now, meta) {
        if (!current()) return
        try {
          if (document.hidden || track.readyState === 'ended')
            return fail('Camera interrupted. Start again.')
          if (mode === 'finger' && !track.getSettings().torch)
            return fail('Flashlight interrupted. Use Face Camera.')
          const stamp = meta?.mediaTime ?? el.currentTime
          if (stamp > previous && el.readyState >= 2) {
            watchdog(2300)
            if (origin === undefined) setStatus('Recording')
            origin ??= stamp
            previous = stamp
            const complete = validation && stamp - origin >= 20
            const view = capture.frame(
              { ...sample(), t: stamp - origin },
              complete,
            )
            if (validation && view) run.trialView = view
            if (complete) {
              run.complete = true
              setData(view)
              return stop('Trial complete. Enter reference below.')
            }
            if (view) setData(view)
          }
          next()
        } catch (e) {
          fail(cameraError(e))
        }
      }
      next()
    } catch (e) {
      fail(cameraError(e))
    }
  }
  return {
    algorithm,
    setAlgorithm,
    validation,
    setValidation,
    history,
    setHistory,
    video,
    data,
    start,
    stop,
    reset,
    mode,
    setMode,
    device,
    setDevice,
    devices,
    status,
    torch,
    running: !!active.current,
    rows: session.current?.rows,
  }
}
