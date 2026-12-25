import { describe, expect, it } from 'vitest'
import {
  buildServiceStatusNotification, compareServiceStatus, readServiceStatus
} from '@/functions/src/serviceStatus/changes'

const ferryApi = (ferryState: string, rainbowState = '定期運航', fields: Record<string, unknown> = {}) =>
  readServiceStatus([null, null, { ferry_state: ferryState, fast_ferry_state: rainbowState, ...fields }])

describe('運航状況の通知判定', () => {
  it('最初の通常運航を記録し、通常運航の継続と情報の更新だけでは通知しない', () => {
    const first = compareServiceStatus('oki-kisen', {}, ferryApi('全便通常運航'))
    expect(first.changes).toEqual({})
    const next = ferryApi('定期運航', '定期運航', { today_wave: '4m', updated_at: '2026-12-25' })
    expect(compareServiceStatus('oki-kisen', first.snapshot, next).changes).toEqual({})
  })

  it('欠航・休航と復帰を通知し、同じ欠航状態を繰り返し通知しない', () => {
    const base = ferryApi('定期運航')
    const suspended = ferryApi('欠航', '休航')
    const changed = compareServiceStatus('oki-kisen', base, suspended)
    expect(changed.changes).toEqual({ ferry: 'cancelled', rainbowJet: 'suspended' })
    expect(compareServiceStatus('oki-kisen', changed.snapshot, suspended).changes).toEqual({})

    const restored = compareServiceStatus('oki-kisen', changed.snapshot, base)
    expect(restored.changes).toEqual({ ferry: 'resumed', rainbowJet: 'resumed' })
    expect(compareServiceStatus('oki-kisen', restored.snapshot, base).changes).toEqual({})
  })

  it('島前内航船を個別に判定し、欠損している船の状態を保持する', () => {
    const base = readServiceStatus([{ status: 0 }, { status: 0 }, null])
    const changed = compareServiceStatus('dozen', base, readServiceStatus([{ status: 1 }, { status: '3' }, null]))
    expect(changed.changes).toEqual({ isokaze: 'cancelled', ferryDozen: 'kuriCancelled' })
    const partial = compareServiceStatus('dozen', changed.snapshot, readServiceStatus([null, { status: 4 }, null]))
    expect(partial.changes).toEqual({ ferryDozen: 'resumed' })
    expect(partial.snapshot.isokaze?.state).toBe('cancelled')
    expect(compareServiceStatus('oki-kisen', {}, changed.snapshot).changes).toEqual({})
  })

  it('最初の欠航や不明なステータスを誤って新しい欠航や復帰として扱わない', () => {
    const before = compareServiceStatus('dozen', {}, readServiceStatus([{ status: 1 }, null, null]))
    expect(before.changes).toEqual({})
    const after = compareServiceStatus('dozen', before.snapshot, readServiceStatus([{ status: null }, null, null]))
    expect(after.changes).toEqual({})
    expect(after.snapshot).toEqual(before.snapshot)
    expect(() => readServiceStatus({ error: 'unavailable' })).toThrow()
  })

  it('同じ一部欠航でも対象便が変われば通知し、休航と復帰を言語ごとに表示する', () => {
    const changed = compareServiceStatus('oki-kisen', ferryApi('1便目欠航'), ferryApi('2便目欠航', '休航'))
    expect(changed.changes).toEqual({ ferry: 'partial', rainbowJet: 'suspended' })
    expect(buildServiceStatusNotification('oki-kisen', 'ja', changed.changes).body)
      .toBe('フェリー：一部欠航／レインボージェット：休航')
    expect(buildServiceStatusNotification('dozen', 'en', { isokaze: 'resumed' }).body)
      .toBe('Isokaze: Normal service restored')
  })
})
