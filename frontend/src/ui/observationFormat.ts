const threshold = new Intl.NumberFormat("en-US", {style: "percent", maximumSignificantDigits: 15})

export const sunLimit = (v: number) => threshold.format(v)

/** Rounding must never turn a sliver into 0%, or a partial disc into 100%. */
export function discPercent(v: number) {
  if (v > 0 && v < .001) return "<0.1%"
  if (v < 1 && v > .999) return ">99.9%"
  return (v * 100).toFixed(1) + "%"
}

export function duration(hours: number, boundary: boolean) {
  const minutes = Math.round(hours * 60)
  const rest = minutes % 60
  const value = minutes > 0 && minutes < 60
    ? minutes + " min"
    : Math.floor(minutes / 60) + " h" + (rest ? " " + rest + " m" : "")
  return value + (boundary ? "*" : "")
}
