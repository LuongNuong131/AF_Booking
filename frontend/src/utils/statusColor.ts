const namedColors: Record<string, StatusColor> = {
  DONE: 'success',
  REJECTION: 'danger',
  PARKING: 'warning',
  BUNDLE: 'primary',
  HRS_PREVIEW: 'purple',
}

export type StatusColor = 'success' | 'danger' | 'warning' | 'primary' | 'purple' | 'teal' | 'cyan' | 'violet'

const fallbackColors: StatusColor[] = ['teal', 'cyan', 'violet', 'purple', 'warning']

export function statusColor(code?: string | null): StatusColor {
  const normalized = code?.trim().toUpperCase() ?? ''
  if (namedColors[normalized]) return namedColors[normalized]
  if (!normalized) return 'primary'

  let hash = 0
  for (const character of normalized) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return fallbackColors[hash % fallbackColors.length]!
}
