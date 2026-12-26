import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(resolve(process.cwd(), 'src/pages/privacy.vue'), 'utf8')

describe('mobile app privacy policy', () => {
  it('states that Firebase Analytics is not used in the mobile app in both languages', () => {
    expect(source).toContain('モバイルアプリではFirebase Analyticsを使用しません')
    expect(source).toContain('Firebase Analytics is not used in the mobile app')
  })

  it('records the privacy policy revision date', () => {
    expect(source).toContain('最終改定日: 2026年12月26日')
    expect(source).toContain('Last Updated: December 26, 2026')
  })

  it('discloses the use of Firebase Cloud Messaging for opt-in alerts in both languages', () => {
    expect(source.match(/Firebase Cloud Messaging/g)).toHaveLength(2)
    expect(source).toContain('インストールID、通知の登録トークン、購読先')
    expect(source).toContain('app installation ID, a registration token, and your subscriptions')
    expect(source.match(/Apple Push Notification service/g)).toHaveLength(2)
    expect(source).toContain('端末の設定で本アプリの通知を停止できます')
    expect(source).toContain('notifications in your device settings')
  })
})
