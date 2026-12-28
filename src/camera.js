export const regions = [
  [0.415, 0.227, 0.17, 0.09],
  [0.325, 0.5, 0.115, 0.126],
  [0.56, 0.5, 0.115, 0.126],
]
export async function openCamera(mode, id, browser = window) {
  if (!browser.isSecureContext)
    throw Error('Open via HTTPS or localhost to use the camera.')
  if (!browser.navigator.mediaDevices?.getUserMedia)
    throw Error('Camera API unavailable. Try Chrome or Safari.')
  const select =
    mode === 'finger'
      ? { facingMode: { exact: 'environment' } }
      : id === 'rear'
        ? { facingMode: { exact: 'environment' } }
        : id
          ? { deviceId: { exact: id } }
          : { facingMode: { ideal: 'user' } }
  return browser.navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      ...select,
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30, max: 60 },
    },
  })
}
export function cameraError(e) {
  return (
    {
      NotAllowedError: 'Camera denied. Allow camera access in site settings.',
      NotFoundError: 'Camera unavailable. Try another webcam or Face Camera.',
      OverconstrainedError:
        'Requested camera unavailable. Try Face Camera or default input.',
      NotReadableError:
        'Camera busy or interrupted. Close other camera apps and retry.',
      AbortError: 'Camera interrupted. Start again.',
    }[e.name] || e.message
  )
}
// Follow small translations relative to the initial eye/brow band. A fixed
// reference avoids cumulative drift. Low contrast falls back to the guide.
export function makeTracker(size) {
  const offsets = []
  for (let y = 0.35; y < 0.48; y += 0.016)
    for (let x = 0.32; x < 0.68; x += 0.018)
      offsets.push(4 * (Math.round(y * size) * size + Math.round(x * size)) + 1)
  let template,
    dx = 0,
    dy = 0,
    frames = 0,
    misses = 0
  return (pixels) => {
    if (++frames < 30 || frames % 3) return [dx, dy]
    if (!template) {
      const values = offsets.map((i) => pixels[i])
      const avg = values.reduce((s, v) => s + v, 0) / values.length
      const norm = Math.sqrt(values.reduce((s, v) => s + (v - avg) ** 2, 0))
      if (norm < 6 * Math.sqrt(values.length)) return [0, 0]
      template = values.map((v) => (v - avg) / norm)
      return [0, 0]
    }
    let best = -1,
      bx = dx,
      by = dy
    const limit = Math.floor(0.06 * size)
    for (let y = dy - 3; y <= dy + 3; y++)
      for (let x = dx - 3; x <= dx + 3; x++) {
        if (Math.abs(x) > limit || Math.abs(y) > limit) continue
        const shift = 4 * (y * size + x)
        let dot = 0,
          sum = 0,
          sq = 0
        for (let k = 0; k < offsets.length; k++) {
          const v = pixels[offsets[k] + shift]
          dot += v * template[k]
          sum += v
          sq += v * v
        }
        const score =
          dot / Math.sqrt(Math.max(1, sq - (sum * sum) / offsets.length)) -
          0.005 * (Math.abs(x - dx) + Math.abs(y - dy))
        if (score > best) {
          best = score
          bx = x
          by = y
        }
      }
    if (best > 0.65) {
      dx = bx
      dy = by
      misses = 0
    } else if (++misses >= 8) {
      template = null
      dx = dy = misses = 0
    }
    return [dx, dy]
  }
}

export function sampler(video, mode) {
  const canvas = document.createElement('canvas')
  const side = mode === 'face' ? 288 : 96
  const track = mode === 'face' ? makeTracker(side) : null
  canvas.width = canvas.height = side
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  let last,
    oldX = 0,
    oldY = 0
  return () => {
    const w = video.videoWidth,
      h = video.videoHeight
    // Guide spans a centered square in the original video.
    const size = Math.min(w, h)
    ctx.drawImage(
      video,
      (w - size) / 2,
      (h - size) / 2,
      size,
      size,
      0,
      0,
      side,
      side,
    )
    const pixels = ctx.getImageData(0, 0, side, side).data
    const [dx, dy] = track ? track(pixels) : [0, 0]
    const boxes = mode === 'face' ? regions : [[0.2, 0.2, 0.6, 0.6]]
    const clipped = [0, 0, 0]
    let motion = 0,
      total = 0
    const rgb = boxes.flatMap(([x, y, width, height]) => {
      const sum = [0, 0, 0]
      let count = 0
      for (let j = Math.round(y * side); j < (y + height) * side; j++)
        for (let i = Math.round(x * side); i < (x + width) * side; i++) {
          const k = 4 * ((j + dy) * side + i + dx)
          for (let c = 0; c < 3; c++) {
            const value = pixels[k + c]
            sum[c] += value
            if (value <= 2 || value >= 253) clipped[c]++
          }
          if (last)
            motion += Math.abs(
              pixels[k + 1] - last[4 * ((j + oldY) * side + i + oldX) + 1],
            )
          count++
        }
      total += count
      return sum.map((v) => v / count)
    })
    oldX = dx
    oldY = dy
    last = pixels
    return {
      rgb,
      offsetX: dx / side,
      offsetY: dy / side,
      motion: motion / total,
      clipped: clipped.map((n) => n / total),
    }
  }
}
