import { useRef, useState, useEffect } from 'react'
import { openCamera, sampler, cameraError } from './camera.js'
import { guard, release } from './torchSafety.js'
import { newSession } from './session.js'

export function useMonitor() {
  const video = useRef(),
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
    run?.guard?.stop()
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
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    refresh()
    return () => {
      leave()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
    }
  }, [])
  async function start() {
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
        await run.guard.illuminate()
        if (!current()) return
        setTorch('On')
      }
      const sample = sampler(el, mode)
      const capture = (session.current = newSession(mode))
      setStatus('Recording')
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
          const stamp = meta?.mediaTime ?? el.currentTime
          if (stamp > previous && el.readyState >= 2) {
            watchdog(2300)
            origin ??= stamp
            previous = stamp
            const view = capture.frame({ ...sample(), t: stamp - origin })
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
