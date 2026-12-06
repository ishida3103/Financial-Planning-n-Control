import { describe, expect, it } from 'vitest'
import { niceRange, niceTicks } from './ProjectionChart'

describe('niceTicks', () => {
  it('rounds the axis up to clean steps from zero', () => {
    expect(niceTicks(3_604_000)).toEqual([0, 1_000_000, 2_000_000, 3_000_000, 4_000_000])
    expect(niceTicks(180_000)).toEqual([0, 50_000, 100_000, 150_000, 200_000])
  })
  it('never collapses to a single tick', () => {
    expect(niceTicks(0)).toEqual([0, 100_000])
    expect(niceTicks(-5)).toEqual([0, 100_000])
  })
})

describe('niceRange', () => {
  it('goes below zero for a negative balance and keeps zero as a tick', () => {
    const t = niceRange(-120_000, 380_000)
    expect(t[0]).toBeLessThanOrEqual(-120_000)
    expect(t.at(-1)).toBeGreaterThanOrEqual(380_000)
    expect(t).toContain(0)
  })
})
