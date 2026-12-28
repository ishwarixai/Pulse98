# Pulse98 comparison protocol

This is a pilot comparison of pulse estimates, not a clinical study. No physical measurements have been collected for this repository.

1. Open the HTTPS app in a standalone browser. Use one tab per device and condition. Record browser, device, reference model, averaging setting, lighting, date and algorithm separately without personal identifiers. Check the clock. Keep diagnostic exports private.
2. Sit still and rest until the reference pulse display stabilizes. Put a pulse oximeter on the opposite hand. Use pulse rate in BPM, never oxygen saturation. An assistant or a time-stamped reference log helps avoid moving. Note possible smoothing and display delay.
3. Enable Reference check. Choose Face Camera in steady diffuse light and align the three boxes, or gently cover the rear lens and light in Fingertip mode. Press Start. Timing begins with camera frames. Stay still for 20 seconds. Face capture allows up to 40 seconds for startup and movement resets. Log reference values through the entire capture and use the final matched interval. Stop immediately for discomfort or heat. Allow the phone to cool between trials.
4. Log reference BPM once per second throughout the trial. After automatic stop, check the UTC interval in the newest history entry. Movement can shorten the usable interval. Enter the arithmetic mean of reference samples inside that interval rounded to one decimal. Press Save. If timestamps cannot be aligned or the reference lost signal, leave it blank and record why separately. A single instantaneous value is not an interval mean.
5. Preselect the number and order of trials. For an initial pilot try ten separate attempts per method and algorithm across several sessions, alternating algorithm order. Keep all failures. Avoid rerunning only poor comparisons. Compare pipelines under similar conditions. Separate trials do not provide identical inputs.
6. Export Validation CSV before closing the tab. Reset leaves history intact. Clear history after saving on a shared device. Raw images are never exported. Use a fresh history for a new device or condition.

## Interpretation

The dashboard groups by selected camera method and algorithm. Each completed capture contributes one attempt. A rejected trial has no final app estimate. Its reference can be saved but it contributes only to rejection statistics. Rejection rate divides rejected by completed attempts. Interrupted captures after the first frame are listed separately. Permission failures before capture are outside the denominator. Record these separately.

Only accepted trials with references contribute paired errors. Signed error is app minus reference, absolute percentage error is 100 times absolute error divided by reference. The plot uses the pair mean horizontally and signed error vertically. Navy marks bias and red marks bias ± 1.96 sample standard deviations. See [Bland and Altman](https://pubmed.ncbi.nlm.nih.gov/10501650/).

Two pairs allow sample variance to be calculated. They cannot establish reliability. Inspect outliers, trends, missing references and rejection rates alongside MAE and RMSE. Repeated observations of the same person are correlated. These descriptive limits assume roughly normal differences with stable spread. Population claims would require independent participants, a justified sample size, a suitable reference and repeated-measures analysis. Do not infer medical accuracy from a single phone or a small pilot.
