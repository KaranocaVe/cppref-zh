const cache = new Map<string, Intl.NumberFormat>()

function formatter(locale: string, options: Intl.NumberFormatOptions) {
  const safe: Intl.NumberFormatOptions = { ...options }
  if (safe.minimumFractionDigits !== undefined) {
    safe.minimumFractionDigits = Math.max(0, Math.min(20, Math.floor(safe.minimumFractionDigits)))
  }
  if (safe.maximumFractionDigits !== undefined) {
    safe.maximumFractionDigits = Math.max(
      safe.minimumFractionDigits ?? 0,
      Math.min(20, Math.floor(safe.maximumFractionDigits)),
    )
  }
  const key = `${locale}|${JSON.stringify(safe)}`
  let format = cache.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, safe)
    cache.set(key, format)
  }
  return format
}

const CUSTOM_UNITS: Record<string, { zh: string; en: string; decimals: number }> = {
  FEAT: { zh: " 项", en: "", decimals: 0 },
  PAGES: { zh: " 页", en: "", decimals: 0 },
  PCT: { zh: "%", en: "%", decimals: 1 },
  COUNT: { zh: "", en: "", decimals: 0 },
  MIG: { zh: " 例", en: "", decimals: 0 },
}

function unitSuffix(unit: { zh: string; en: string }, locale: string) {
  return locale.toLowerCase().startsWith("en") ? unit.en : unit.zh
}

export type CurrencyFormatOptions = {
  locale?: string
  currency?: string
  signDisplay?: "auto" | "always" | "exceptZero"
  maximumFractionDigits?: number
  useGrouping?: boolean
}

export function formatCurrency(
  value: number,
  { locale = "zh-CN", currency = "USD", signDisplay = "auto", maximumFractionDigits, useGrouping }: CurrencyFormatOptions = {},
) {
  const unit = CUSTOM_UNITS[currency]
  if (unit) {
    const maxDigits = Math.max(0, Math.min(20, maximumFractionDigits ?? unit.decimals))
    const minDigits = unit.decimals > 0 ? Math.min(unit.decimals, maxDigits) : 0
    const num = formatter(locale, {
      signDisplay,
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
      ...(useGrouping === false ? { useGrouping: false } : {}),
    }).format(value)
    return `${num}${unitSuffix(unit, locale)}`
  }

  return formatter(locale, {
    style: "currency",
    currency,
    signDisplay,
    ...(maximumFractionDigits !== undefined
      ? { maximumFractionDigits, minimumFractionDigits: Math.min(maximumFractionDigits, 2) }
      : {}),
    ...(useGrouping === false ? { useGrouping: false } : {}),
  }).format(value)
}

export type PercentFormatOptions = Omit<CurrencyFormatOptions, "currency" | "useGrouping"> & {
  minimumFractionDigits?: number
}

export function formatPercent(
  value: number,
  { locale = "zh-CN", signDisplay = "auto", maximumFractionDigits = 2, minimumFractionDigits }: PercentFormatOptions = {},
) {
  return formatter(locale, {
    style: "percent",
    signDisplay,
    maximumFractionDigits: Math.max(maximumFractionDigits, minimumFractionDigits ?? 0),
    ...(minimumFractionDigits !== undefined ? { minimumFractionDigits } : {}),
  }).format(value / 100)
}

export type NumberFormatOptions = {
  locale?: string
  signDisplay?: "auto" | "always" | "exceptZero"
  notation?: "standard" | "compact"
  maximumFractionDigits?: number
  minimumFractionDigits?: number
}

export function formatNumber(
  value: number,
  {
    locale = "zh-CN",
    signDisplay = "auto",
    notation = "standard",
    maximumFractionDigits = notation === "compact" ? 1 : 0,
    minimumFractionDigits,
  }: NumberFormatOptions = {},
) {
  return formatter(locale, {
    signDisplay,
    notation,
    maximumFractionDigits: Math.max(maximumFractionDigits, minimumFractionDigits ?? 0),
    ...(minimumFractionDigits !== undefined ? { minimumFractionDigits } : {}),
  }).format(value)
}

export function formatCurrencyParts(
  value: number,
  { locale = "zh-CN", currency = "USD", maximumFractionDigits }: Omit<CurrencyFormatOptions, "signDisplay" | "useGrouping"> = {},
) {
  const unit = CUSTOM_UNITS[currency]
  if (unit) {
    const maxDigits = Math.max(0, Math.min(20, maximumFractionDigits ?? unit.decimals))
    const minDigits = unit.decimals > 0 ? Math.min(unit.decimals, maxDigits) : 0
    const number = formatter(locale, {
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
    }).format(value)
    return { symbol: unitSuffix(unit, locale).trim(), number, symbolFirst: false }
  }

  const parts = formatter(locale, {
    style: "currency",
    currency,
    ...(maximumFractionDigits !== undefined
      ? { maximumFractionDigits, minimumFractionDigits: Math.min(maximumFractionDigits, 2) }
      : {}),
  }).formatToParts(value)
  const at = parts.findIndex((part) => part.type === "currency")
  const number = parts
    .filter((part) => part.type !== "currency")
    .map((part) => part.value)
    .join("")
    .trim()
  return {
    symbol: at >= 0 ? parts[at].value : "",
    number,
    symbolFirst: at <= 0 || parts.slice(0, at).every((part) => part.type === "literal" || part.type === "minusSign"),
  }
}

export type CompactCurrencyFormatOptions = Pick<CurrencyFormatOptions, "locale" | "currency" | "signDisplay"> & {
  maximumFractionDigits?: number
  minimumFractionDigits?: number
}

export function formatCompactCurrency(
  value: number,
  {
    locale = "zh-CN",
    currency = "USD",
    signDisplay = "auto",
    maximumFractionDigits = 1,
    minimumFractionDigits,
  }: CompactCurrencyFormatOptions = {},
) {
  const unit = CUSTOM_UNITS[currency]
  if (unit) {
    const minDigits = minimumFractionDigits ?? 0
    const maxDigits = Math.max(unit.decimals, maximumFractionDigits, minDigits)
    const num = formatter(locale, {
      notation: Math.abs(value) >= 10000 ? "compact" : "standard",
      signDisplay,
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
    }).format(value)
    return `${num}${unitSuffix(unit, locale)}`
  }

  return formatter(locale, {
    style: "currency",
    currency,
    notation: "compact",
    signDisplay,
    maximumFractionDigits: Math.max(maximumFractionDigits, minimumFractionDigits ?? 0),
    ...(minimumFractionDigits !== undefined ? { minimumFractionDigits } : {}),
  }).format(value)
}

export function wholePercents(values: number[]) {
  const sum = values.reduce((total, value) => total + value, 0)
  if (!(sum > 0)) return values.map(() => 0)
  const exact = values.map((value) => (value / sum) * 100)
  const whole = exact.map(Math.floor)
  let left = 100 - whole.reduce((total, value) => total + value, 0)
  for (const { i } of exact.map((value, i) => ({ i, rest: value - whole[i] })).sort((a, b) => b.rest - a.rest)) {
    if (left-- <= 0) break
    whole[i]++
  }
  return whole
}

const dateCache = new Map<string, Intl.DateTimeFormat>()

export function formatDay(date: string, options: Intl.DateTimeFormatOptions, locale = "zh-CN") {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = dateCache.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" })
    dateCache.set(key, format)
  }
  const time = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date)
  return Number.isNaN(time) ? date : format.format(time)
}

const timeCache = new Map<string, Intl.DateTimeFormat>()

export function formatTime(time: number, options: Intl.DateTimeFormatOptions, locale = "zh-CN") {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = timeCache.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" })
    timeCache.set(key, format)
  }
  return format.format(time)
}
