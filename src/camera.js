export const regions = [
  [0.415, 0.227, 0.17, 0.09],
  [0.325, 0.5, 0.115, 0.126],
  [0.56, 0.5, 0.115, 0.126],
]
export async function openCamera(mode, id) {
  if (!window.isSecureContext)
    throw Error('Open via HTTPS or localhost to use the camera.')
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error('Camera API unavailable. Try Chrome or Safari.')
  const select =
    mode === 'finger'
      ? { facingMode: { exact: 'environment' } }
      : id === 'rear'
        ? { facingMode: { exact: 'environment' } }
        : id
          ? { deviceId: { exact: id } }
          : { facingMode: { ideal: 'user' } }
  return navigator.mediaDevices.getUserMedia({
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
export function sampler(video, mode) {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  let last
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
      96,
      96,
    )
    const pixels = ctx.getImageData(0, 0, 96, 96).data
    const boxes = mode === 'face' ? regions : [[0.2, 0.2, 0.6, 0.6]]
    const clipped = [0, 0, 0]
    let motion = 0,
      total = 0
    const rgb = boxes.flatMap(([x, y, width, height]) => {
      const sum = [0, 0, 0]
      let count = 0
      for (let j = Math.round(y * 96); j < (y + height) * 96; j++)
        for (let i = Math.round(x * 96); i < (x + width) * 96; i++) {
          const k = 4 * (j * 96 + i)
          for (let c = 0; c < 3; c++) {
            const value = pixels[k + c]
            sum[c] += value
            if (value <= 2 || value >= 253) clipped[c]++
          }
          if (last) motion += Math.abs(pixels[k + 1] - last[k + 1])
          count++
        }
      total += count
      return sum.map((v) => v / count)
    })
    last = pixels
    return {
      rgb,
      motion: motion / total,
      clipped: clipped.map((n) => n / total),
    }
  }
}
