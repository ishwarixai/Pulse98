# Internet Heart Rate Monitor

A Windows 98-style React and Vite experiment that estimates pulse rate from camera color changes. It runs entirely in the browser. It requests video only, never uploads frames, and keeps measurement rows in memory until reset, restart or page close. Downloaded CSV files may contain sensitive information.

**Experimental only.** This prototype has no clinical validation. Never use it for diagnosis, treatment, monitoring a medical condition or emergency decisions. A plausible value can be wrong. Stop immediately if your device feels uncomfortable. The app cannot measure phone temperature.

## Run locally

Use Node.js 22.12+ and npm. From the project directory run

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. Camera capture needs a secure context. Use HTTPS on phones. A plain HTTP LAN address on another device will not work.

## Measure

- **Face Camera** targets Chrome on macOS including MacBook Air M4, Chrome on Android and Safari on iPhone. Select the default front camera or choose a webcam. More labels may appear after permission is granted. Press Start, allow access and align your face with the oval in steady diffuse light. Keep your forehead and cheeks inside the three boxes. Stay still and avoid speaking. The guide is fixed and does not track a moving face.
- **Fingertip** requires a rear camera with browser-exposed, controllable torch support. Cover the lens and flash lightly before pressing Start. Keep still without squeezing. If the browser cannot confirm activation, capture stops. Switch to Face Camera, especially on laptops or iPhones without torch controls. Stop & flash off ends capture immediately. A 25-second timer starts before requesting illumination. Browser scheduling can delay timers. Keep the page visible and close it if controls stop responding.
- Allow at least 15 seconds of uninterrupted samples. The display shows `---` while collecting or when checks fail. Quality is a signal score, not an accuracy probability. Window peaks count detected maxima in the analyzed waveform, including possible noise. The graphs scale independently. Stop freezes the last analysis. Export before starting again, changing input or pressing Reset.

## Processing

Photoplethysmography (PPG) uses variations in reflected light associated with changing blood volume. Fingertip mode samples mean RGB in a central patch, checks for red dominance, divides each channel by a local baseline and selects the best usable channel. A clipped red channel alone does not disqualify usable green or blue.

Remote PPG uses a [plane-orthogonal-to-skin projection](https://pure.tue.nl/ws/files/78340965/20171023_Wang.pdf#page=55) on each region. In overlapping blocks of about 1.6 seconds the code normalizes RGB by channel means, then combines G−B and G+B−2R using their standard deviation ratio. This attenuates common lighting changes. At least two usable regions must agree within 5 BPM.

Video frame callbacks supply media timestamps, with video playback time as fallback. The most recent 20 seconds are interpolated onto a 24 Hz grid. A windowed-sinc bandpass suppresses drift and high frequency noise. Every half second the app compares regular peak intervals against a Hann-windowed frequency scan from 42 to 210 BPM. Weak spectral concentration, unstable timing, clipping, irregular peaks or estimate disagreement suppress the reading. Sudden movement or brightness changes restart collection. Thresholds are experimental. Flicker, repeated movement, skin appearance, camera processing, poor contact and pulse harmonics may fool the checks. There is no face or liveness verification.

## Exports

Session CSV includes each analysis timestamp (UTC), mode, accepted BPM, quality, FPS and status. Diagnostic CSV adds per-frame elapsed time and interval in seconds, RGB means (first triplet is forehead or finger), movement, filtered samples, peaks and estimator details. Region indices 0–2 represent forehead and the two cheeks. Channel indices 0–2 represent red, green and blue for fingertip mode. Face signals combine all channels. Filtered values and peak flags are revised as the window advances. Missing estimates or unanalyzed samples have blank fields. All session rows remain in memory, so prefer short sessions.

## Test and deploy

```sh
npm test
npm run build
npm run preview
```

Node tests use generated inputs exclusively in tests. They check known rates, timing jitter and gaps, region agreement, noise, clipping, motion, CSV, restart and mocked torch behavior. A browser smoke test with a fake camera can check controls but cannot establish accuracy.

For physical validation, check camera selection, permission denial, preview alignment, background interruption and restart on each target. On a compatible phone verify actual light shutdown on Stop, Reset, backgrounding and timeout. Compare repeated stationary readings with an independent reference under different lighting conditions. Physical validation is pending.

Import the Git repository into Vercel, select **Vite**, use `npm run build` and publish `dist`. No server or environment variables are needed. Open the resulting HTTPS URL directly and test permission prompts on each device.

## Troubleshooting

- For denied access, allow the camera in browser and OS privacy settings, then reload. Close competing camera apps. Use a standalone browser tab.
- For unstable timing, close busy tabs and keep the browser foregrounded. If interrupted, press Start again.
- For weak or conflicting signals, improve diffuse lighting, avoid glare, realign the guide and remain still. If fingertip capture fails, try Face Camera.
