import {expect, it} from 'vitest'
import {assumptionsText, SUN_RULES, sunRuleOf, sunRuleText} from './assumptions'
import {hasComm, isSunlit, type Series} from './windows'

it('labels each visibility preset with the actual threshold used by the screening code', () => {
  expect(SUN_RULES.map(rule => rule.label)).toEqual(['0.1%', '50%', '99.9%'])
  for (const rule of SUN_RULES) {
    const criteria = {minSunFrac: rule.minSunFrac, earthMaskDeg: 0}
    expect(sunRuleText(criteria)).toEqual(rule.text)
    expect(rule.text).toContain(rule.label)
    expect(sunRuleOf(criteria)).toBe(rule.id)
    const samples = {
      sunFrac: Float32Array.of(rule.minSunFrac - .0001, rule.minSunFrac + .0001),
      earthClear: Float32Array.of(-.01, 0),
    } as Series
    expect(isSunlit(samples, 0, criteria)).toBe(false)
    expect(isSunlit(samples, 1, criteria)).toBe(true)
    expect(hasComm(samples, 0, criteria)).toBe(false)
    expect(hasComm(samples, 1, criteria)).toBe(true)
  }
})

it('describes custom thresholds directly, including the terrain and eclipse model', () => {
  const text = assumptionsText({criteria: {minSunFrac: .7345, earthMaskDeg: 2}, observerM: 12})
  expect(text).toContain('73.45%')
  expect(text).toContain('terrain and eclipse')
  expect(text).toContain('at least 2°')
  expect(text).toContain('12 m')
})
