export function csv(rows, keys = Object.keys(rows[0])) {
  return [keys, ...rows.map((row) => keys.map((k) => row[k]))]
    .map((row) =>
      row
        .map((value) => {
          const s = String(value ?? '')
          return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s
        })
        .join(','),
    )
    .join('\r\n')
}
export function download(rows, summary, name) {
  const data = summary
    ? csv(
        rows.filter((r) => r.analysis),
        [
          'timestamp',
          'mode',
          'algorithm',
          'bpm',
          'quality',
          'fps',
          'windowPeaks',
          'windowStart',
          'windowEnd',
          'reason',
        ],
      )
    : csv(rows)
  const url = URL.createObjectURL(
    new Blob([data], { type: 'text/csv;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download =
    (name || (summary ? 'session' : 'diagnostic')) + '-' + Date.now() + '.csv'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
