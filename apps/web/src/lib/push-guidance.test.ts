import { describe, expect, it } from 'vitest'
import { pushGuidance } from './push-guidance'
import type { PushDiagnostics } from './push'

function diagnostics(overrides: Partial<PushDiagnostics> = {}): PushDiagnostics {
  return {
    supported: true,
    blocker: null,
    permission: 'default',
    platform: 'desktop',
    standalone: false,
    dev: false,
    ...overrides,
  }
}

describe('pushGuidance', () => {
  it('points at the built app when push APIs exist but only in dev', () => {
    const guidance = pushGuidance(diagnostics({ dev: true }))
    expect(guidance.headline).toMatch(/built app/i)
    expect(guidance.steps.join(' ')).toMatch(/preview/i)
  })

  it('explains the iOS Add to Home Screen requirement', () => {
    const guidance = pushGuidance(diagnostics({ platform: 'ios', standalone: false }))
    expect(guidance.headline).toMatch(/Home Screen/i)
    expect(guidance.steps.join(' ')).toMatch(/Add to Home Screen/i)
  })

  it('does not blame the browser when only a capability is missing', () => {
    const guidance = pushGuidance(diagnostics({ supported: false, blocker: 'no-push-manager' }))
    expect(guidance.headline).not.toMatch(/doesn’t support|cannot|can’t support/i)
    expect(guidance.steps.join(' ')).toMatch(/supported browser/i)
    expect(guidance.browsers).toMatch(/Chrome/)
  })

  it('tells the user how to unblock an already-denied permission', () => {
    const guidance = pushGuidance(diagnostics({ permission: 'denied' }))
    expect(guidance.headline).toMatch(/blocked/i)
    expect(guidance.steps.join(' ')).toMatch(/Allow/i)
    expect(guidance.browsers).toMatch(/Safari 16\.4\+/)
  })

  it('covers priming the prompt when nothing is blocked yet', () => {
    const guidance = pushGuidance(diagnostics())
    expect(guidance.headline).toMatch(/Turn on notifications/i)
    expect(guidance.steps.join(' ')).toMatch(/Enable notifications/i)
  })
})
