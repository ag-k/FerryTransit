import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

describe('2027年冬のバス時刻表', () => {
  it('西ノ島町営バスと隠岐汽船連絡バスの運行期間と年始ダイヤを保持する', () => {
    const output = execFileSync('python3', ['scripts/gtfs/check-winter-2027-bus.py'], {
      cwd: process.cwd(),
      encoding: 'utf8'
    })
    expect(output).toContain('Winter boundary checks passed')
  })
})
