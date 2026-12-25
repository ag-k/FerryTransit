import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { notifyServiceStatusChanges } from '../src/serviceStatus/notify'

const { send, records, scheduleOptions } = vi.hoisted(() => ({
  send: vi.fn(),
  records: new Map<string, unknown>(),
  scheduleOptions: vi.fn()
}))

vi.mock('firebase-admin/firestore', () => {
  let committed = Promise.resolve()
  return {
    getFirestore: () => ({
      collection: () => ({ doc: (id: string) => id }),
      runTransaction: (update: (tx: unknown) => unknown) => {
        const result = committed.then(() => update({
          get: async (id: string) => ({ data: () => records.get(id) }),
          set: (id: string, value: unknown) => records.set(id, value),
          update: (id: string, value: object) => records.set(id, { ...records.get(id) as object, ...value })
        }))
        committed = result.then(() => undefined, () => undefined)
        return result
      }
    })
  }
})
vi.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ send }) }))
vi.mock('firebase-functions/params', () => ({
  defineString: (name: string) => ({ name, value: () => 'https://status.example/api' })
}))
vi.mock('firebase-functions/v2/scheduler', () => ({
  onSchedule: (options: unknown, run: unknown) => {
    scheduleOptions(options)
    return { run }
  }
}))
vi.mock('firebase-functions/logger', () => ({ error: vi.fn() }))
vi.mock('../src/utils/adminApp', () => ({ ensureAdminApp: vi.fn() }))

const run = () => notifyServiceStatusChanges.run({ scheduleTime: '2026-12-25T06:00:00Z' })

describe('運航状況の配信ジョブ', () => {
  const fetchStatus = vi.fn()
  const respond = (ferry: string, isokaze = 0) => fetchStatus.mockResolvedValue({
    ok: true,
    json: async () => [{ status: isokaze }, null, { ferry_state: ferry, fast_ferry_state: '定期運航' }]
  })

  beforeEach(() => {
    records.clear()
    send.mockReset().mockResolvedValue('message-id')
    fetchStatus.mockReset()
    vi.stubGlobal('fetch', fetchStatus)
    vi.stubEnv('FUNCTIONS_EMULATOR', 'false')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('通知専用サービスアカウントで実行する', () => {
    expect(scheduleOptions).toHaveBeenCalledWith(expect.objectContaining({
      serviceAccount: expect.objectContaining({ name: 'FERRY_STATUS_NOTIFIER_SERVICE_ACCOUNT' }),
      schedule: 'every 5 minutes'
    }))
  })

  it('変化のあったグループだけに日英で送信し、継続する通常運航では送信しない', async () => {
    respond('定期運航')
    await run()
    await run()
    expect(send).not.toHaveBeenCalled()

    respond('定期運航', 1)
    await run()
    expect(send.mock.calls.map(([message]) => message.topic))
      .toEqual(['service-status-dozen-ja', 'service-status-dozen-en'])

    send.mockClear()
    respond('定期運航', 0)
    await run()
    await run()
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      topic: 'service-status-dozen-ja',
      notification: expect.objectContaining({ body: 'いそかぜ：通常運航に復帰' })
    }))
  })

  it('一方の言語で送信に失敗した場合は、失敗した言語だけ再送する', async () => {
    respond('定期運航')
    await run()
    respond('欠航')
    send.mockImplementation(async ({ topic }) => {
      if (topic.endsWith('-en')) throw new Error('temporary send failure')
      return 'message-id'
    })
    await expect(run()).rejects.toThrow('could not all be delivered')
    send.mockReset().mockResolvedValue('retried')

    await run()
    expect(send.mock.calls.map(([message]) => message.topic)).toEqual(['service-status-oki-kisen-en'])
  })
})
