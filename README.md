# Pulse98

[Open the live app](https://pulse98.vercel.app/) · [Physical testing protocol](VALIDATION.md) · [Source](https://github.com/ishwarixai/Pulse98)

Pulse98 estimates pulse rate from your camera, entirely in the browser. It can sample a fingertip under a phone's rear light or look for small changes in facial color. The display stays at `---` when the signal fails its checks. A validation mode pairs timed readings with a separate reference instrument.

**Experimental and non-diagnostic.** No physical validation results are available. Do not use Pulse98 for medical decisions. A plausible result can be wrong. Stop immediately if your device feels uncomfortable. The app cannot measure temperature.

![Pulse98 desktop dashboard before capture](docs/dashboard.png)

<details>
<summary>Mobile layout</summary>

<img src="docs/mobile.png" width="390" alt="Pulse98 controls at phone width">

Both screenshots show the deployed app idle in Chrome. The narrow view is a resized desktop viewport.
</details>

## Taking a reading

1. Open the HTTPS link directly. Choose Face Camera or Fingertip and press Start. Allow video access. Pulse98 does not request audio.
2. For **Face Camera**, keep still in steady diffuse light. Align your forehead and cheeks with the three orange boxes. A local eye-band template follows small translations after alignment. It does not detect faces, rotation or changes in distance. For a different camera, stop, choose a device in Settings and restart. More labels may appear after permission is granted.
3. For **Fingertip**, gently cover the rear lens and light with one fingertip. Do not squeeze. The app requires browser-reported torch capability and confirmation after activation. If either is missing, switch to Face Camera.
4. Keep still throughout capture. The default fingertip estimator can evaluate after 10 uninterrupted seconds. Face and baseline modes require 15 seconds. The graphs scale independently. Quality reflects spectral concentration and regularity of peak spacing, with additional autocorrelation weighting for the default fingertip estimator. It is a signal measure, not the probability that a reading is correct. Window peaks count waveform maxima and can include artifacts.
5. Stop freezes the last analysis. Open Signal details and export session or diagnostic data before changing settings, resetting or starting again.

Stop & flash off releases the camera immediately. A 25-second timer starts before requesting the torch. A 15-second pause between torch attempts discourages rapid reuse but cannot guarantee thermal safety. Browser timers can be delayed. Stop for heat or discomfort even if time remains. Visibility changes, page exit, camera mute, track loss and missing frames also trigger shutdown.

## Validation

Enable Reference check and follow [VALIDATION.md](VALIDATION.md). Fingertip trials stop at 20 seconds. Face trials allow up to 40 seconds to capture 20 uninterrupted seconds after camera startup or a movement reset. Compare the saved interval with the mean pulse rate from a time-aligned reference log. Enter that mean in the matching history row. A rejected attempt stays in history even without a reference.

For paired app and reference values A and R, the signed difference is d = A − R. Each row reports |d| and 100 |d| / R. After at least two matched readings per method and estimator, the app displays

- MAE = mean(|d|), RMSE = √mean(d²) and bias = mean(d), in BPM
- proportions with |d| ≤ 3 and |d| ≤ 5 BPM
- a Bland–Altman plot of d against (A + R)/2, with limits at bias ± 1.96 sample standard deviations of d

Two pairs are the computational minimum. The statistics are descriptive. Small samples and repeated trials on one person cannot establish population accuracy. The rejection denominator includes completed trials only. Interruptions are counted separately.

**Results to date** — No independent reference pairs have been supplied. Automated tests exercise code paths only. There is no demonstrated accuracy advantage for either estimator.

## How the signal is extracted

Photoplethysmography (PPG) observes changes in reflected light associated with pulsatile blood volume. Contact PPG uses a central fingertip patch. The default fingertip pipeline subtracts a local linear brightness trend, normalizes by that trend and inverts the waveform. It records per-channel pixel clipping and excludes extensively clipped channels. The estimator compares usable channels so a saturated red channel need not discard green.

Remote PPG (rPPG) samples three facial regions independently. Overlapping 39-sample blocks use normalized color channels r, g, b. The plane-orthogonal-to-skin (POS) projection computes x = g − b and y = g + b − 2r, then combines x + σ(x)/σ(y) · y with a small denominator floor. This suppresses shared illumination changes. At least two usable regions must agree within 5 BPM.

The shared pipeline runs about twice per second.

1. Use video frame media timestamps, falling back to playback time. Reset the collection window on abrupt motion or brightness changes. Reject poorly timed or clipped windows.
2. Linearly interpolate up to 20 seconds at 24 Hz. Blend the local projections with overlapping weights and filter with a 73-tap windowed-sinc bandpass (0.52–3.85 Hz).
3. Scan a Hann-windowed discrete Fourier transform from 42 to 210 BPM at 1 BPM steps. The grid spacing is not a precision guarantee. Separately estimate BPM from peak spacing and check regularity and agreement with the spectral maximum.
4. **Original baseline** retains the original estimator. **Periodicity check**, the default, also computes normalized autocorrelation at lag round(24 × 60 / BPM) in each half of the filtered window. Both values must reach 0.35. For fingertip windows shorter than 15 seconds, both must reach 0.50 and spectral concentration must reach 0.32 instead of 0.24. Conflicting accepted fingertip channels suppress the result. This experimental threshold can reject a rhythm concentrated in just one part of the recording. It may also reject genuine variable rhythms.

The short windows make a targeted Fourier scan practical. The added correlation check scales linearly with sample count. Narrowing a filter around an early estimate risks reinforcing an artifact. The default face estimator first checks broad-band POS peaks for agreement across at least two regions. It scales each agreeing signal by its median absolute amplitude, limits transient spikes and averages the signals. One of three overlapping bands removes out-of-band noise before the usual spectral, peak-spacing and split-window checks. The final frequency must also agree with the contributing regions. If POS fails, a second pass analyzes changes in log green minus half log red. It limits transient changes, requires agreement across regions and checks for stronger green than red modulation at the estimated frequency to reduce exposure artifacts. Other priorities include characterizing motion, exposure changes, different skin tones, hardware differences and rejection rates across lighting conditions.

## Architecture and data handling

React 19, Vite 7 and JavaScript use browser media APIs, Canvas and SVG. There is no measurement backend.

| Module | Role |
| --- | --- |
| camera.js, torchSafety.js | Device selection, pixel sampling, torch constraints and release |
| useMonitor.js, session.js | Frame callbacks, lifecycle, rolling analysis and trial completion |
| signal.js | Normalization, POS, filtering, spectral and time-domain checks |
| main.jsx, style.css | Dashboard, preview guide and live graphs |
| validation.js, Validation.jsx | Reference pairing, tab history, statistics and plot |
| diagnostics.js | Local CSV generation |

Frames are processed locally. The sampler retains a small previous pixel buffer for motion detection and a sparse in-memory eye-band template for face tracking and does not record or upload footage. Session summaries and per-frame diagnostics stay in memory. Prefer short sessions. Validation records, including reference values, use this tab's session storage when available. They can survive reloads. Export and clear history on shared devices. Downloaded files remain on your device.

- **Session CSV** records analysis timestamps, method, algorithm, BPM, quality, FPS and reason.
- **Diagnostic CSV** adds elapsed and inter-frame seconds, region RGB means, motion, filtered values, peak flags, spectral and interval estimates and correlation when computed. The first RGB triplet is forehead or fingertip. Regions 0–2 are forehead and the two cheek boxes. Fingertip channel indices 0–2 are red, green and blue. Face POS uses all colors. Joined indices identify fused regions. The offset columns report tracking displacement relative to the camera crop. Rolling analysis revises filtered values. The peak column marks only the latest displayed window. Its sum matches the latest windowPeaks count. Historical counts and window boundaries in session seconds are recorded at each analysis. Unavailable fields are blank.
- **Validation CSV** exports all methods and algorithms with UTC intervals, outcomes, reference entry times and errors. Keep these files private.

## Browser checks

| Target | Evidence |
| --- | --- |
| macOS Chrome | Live HTTPS app tested in headless Chrome with simulated camera input, trial rejection, manual reference entry, reload, CSV download, restart and interruption. Layout checks at 320, 390 and 1280 pixels. |
| macOS Safari | Live HTTPS page and dashboard controls loaded. Camera untested. |
| Android Chrome | Physical rear camera, torch, interruptions and front camera untested. |
| iPhone Safari | Physical capture, torch API availability, background behavior and downloads untested. |
| Other desktop browsers | Untested. Requires secure camera access and modern browser APIs. |

If permission is denied, allow the camera in site and OS settings, close other camera apps and reload. Open the site outside embedded browsers. If readings are weak, check alignment, reduce glare and avoid flickering lights. Periodic movement can still pass signal checks. There is no face detection or liveness check.

## Local development and deployment

Use Node.js 22.12+ with npm.

```sh
git clone https://github.com/ishwarixai/Pulse98.git
cd Pulse98
npm ci
npm run dev
```

Open the localhost address printed by Vite. Use HTTPS on phones. Plain HTTP on a LAN address is insufficient for camera access.

```sh
npm test
npm run build
npm run preview
```

Node tests cover generated pulses, jitter, clipping, low signal, motion, region agreement, periodicity, mocked torch operation, session restart, CSV and validation calculations. Test signals are confined to tests.

The Vercel Hobby project is connected to GitHub. Push tested changes to main to trigger a [production deployment](https://vercel.com/docs/git). Vercel builds with npm run build and serves dist. No API keys or paid services are required. Check deployment status and the live URL after pushing. Stay within Hobby usage limits.

## Scientific background

- [Smartphone-based photoplethysmographic imaging for heart rate monitoring](https://pubmed.ncbi.nlm.nih.gov/28300460/) describes reflected-light fingertip imaging.
- [Wang et al., Algorithmic Principles of Remote PPG](https://pubmed.ncbi.nlm.nih.gov/28113245/) develops the optical model behind POS.
- [Bland and Altman, Measuring agreement in method comparison studies](https://pubmed.ncbi.nlm.nih.gov/10501650/) discusses agreement limits, assumptions and repeated observations.

These sources describe the methods. They do not validate Pulse98.
