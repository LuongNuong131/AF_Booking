import { describe, expect, it } from 'vitest'
import { statusColor } from './statusColor'

describe('statusColor', () => {
  it('uses semantic colors for built-in booking statuses', () => {
    expect(statusColor('DONE')).toBe('success')
    expect(statusColor('REJECTION')).toBe('danger')
    expect(statusColor('PARKING')).toBe('warning')
    expect(statusColor('BUNDLE')).toBe('primary')
    expect(statusColor('HRS_PREVIEW')).toBe('purple')
  })

  it('assigns a stable palette color to custom statuses', () => {
    expect(statusColor('awaiting supplier')).toBe(statusColor('AWAITING SUPPLIER'))
    expect(statusColor('awaiting supplier')).not.toBe(statusColor('another status'))
  })

  it('falls back to the primary color when no status exists', () => {
    expect(statusColor(null)).toBe('primary')
    expect(statusColor('')).toBe('primary')
  })
})
