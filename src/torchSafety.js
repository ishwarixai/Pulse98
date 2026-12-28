export function release(stream) {
  for (const track of stream?.getTracks() || []) {
    if (track.getSettings?.().torch) {
      try {
        track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {})
      } catch {}
    }
    track.stop()
  }
}

export function guard(stream, onCutoff, clock = globalThis) {
  let active = true,
    timer
  function stop() {
    if (!active) return
    active = false
    clock.clearTimeout(timer)
    release(stream)
  }
  async function illuminate() {
    const track = stream.getVideoTracks()[0]
    if (
      !active ||
      !track.getCapabilities?.().torch ||
      track.getSettings().facingMode === 'user'
    ) {
      stop()
      throw Error('Rear flashlight unavailable. Use Face Camera.')
    }
    timer = clock.setTimeout(() => {
      stop()
      onCutoff()
    }, 25000)
    try {
      await track.applyConstraints({ advanced: [{ torch: true }] })
      if (!active || track.getSettings().torch !== true) throw Error()
    } catch {
      stop()
      throw Error('Cannot confirm flashlight activation. Use Face Camera.')
    }
  }
  return { stop, illuminate }
}
