import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const auth = { getUser: vi.fn(), setCustomUserClaims: vi.fn() }
  const users = { doc: vi.fn((uid: string) => ({ path: `users/${uid}` })) }
  const logs = { doc: vi.fn(() => ({ path: 'adminLogs/generated' })) }
  const batch = { set: vi.fn(), commit: vi.fn() }
  const db = {
    batch: vi.fn(() => batch),
    collection: vi.fn((name: string) => name === 'users' ? users : logs)
  }
  return { auth, users, logs, batch, db, ensureAdminApp: vi.fn() }
})

vi.mock('firebase-admin/auth', () => ({ getAuth: () => mocks.auth }))
vi.mock('firebase-admin/firestore', () => ({
  getFirestore: () => mocks.db,
  FieldValue: { serverTimestamp: () => 'server-timestamp' }
}))
vi.mock('../src/utils/adminApp', () => ({ ensureAdminApp: mocks.ensureAdminApp }))

import { setAdminClaim } from '../src/admin/auth'

const call = (data: unknown, uid: string | null = 'caller') => setAdminClaim.run({
  data,
  auth: uid ? { uid, token: {} } : undefined
} as never)

describe('setAdminClaim', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.db.batch.mockReturnValue(mocks.batch)
    mocks.db.collection.mockImplementation(name => name === 'users' ? mocks.users : mocks.logs)
    mocks.users.doc.mockImplementation(uid => ({ path: `users/${uid}` }))
    mocks.logs.doc.mockReturnValue({ path: 'adminLogs/generated' })
    mocks.auth.getUser.mockImplementation(async uid => uid === 'caller'
      ? { email: 'admin@example.test', customClaims: { superAdmin: true } }
      : { customClaims: { admin: true, superAdmin: false, unrelated: 'keep' } })
    mocks.auth.setCustomUserClaims.mockResolvedValue(undefined)
    mocks.batch.commit.mockResolvedValue(undefined)
  })

  it('rejects unauthenticated callers without reading or writing permissions', async () => {
    await expect(call({ uid: 'target', admin: false, superAdmin: false }, null))
      .rejects.toMatchObject({ code: 'unauthenticated' })
    expect(mocks.auth.getUser).not.toHaveBeenCalled()
    expect(mocks.auth.setCustomUserClaims).not.toHaveBeenCalled()
    expect(mocks.db.batch).not.toHaveBeenCalled()
  })

  it.each([false, 'true', undefined])('rejects a non-boolean or absent super-admin claim: %s', async (claim) => {
    mocks.auth.getUser.mockResolvedValue({ customClaims: { superAdmin: claim } })
    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .rejects.toMatchObject({ code: 'permission-denied' })
    expect(mocks.auth.setCustomUserClaims).not.toHaveBeenCalled()
    expect(mocks.db.batch).not.toHaveBeenCalled()
  })

  it.each([
    null,
    [],
    'invalid',
    {},
    { uid: 'target' },
    { uid: 'target', admin: false },
    { uid: 'target', superAdmin: false },
    { uid: 'target', admin: 'false', superAdmin: false },
    { uid: 'target', admin: false, superAdmin: 0 },
    { uid: '', admin: false, superAdmin: false },
    { uid: ' ', admin: false, superAdmin: false },
    { uid: 'a/b', admin: false, superAdmin: false },
    { uid: '..', admin: false, superAdmin: false },
    { uid: '__reserved__', admin: false, superAdmin: false },
    { uid: 'x'.repeat(129), admin: false, superAdmin: false }
  ])('rejects malformed input without any permission or audit writes: %j', async (data) => {
    await expect(call(data)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(mocks.auth.getUser).toHaveBeenCalledTimes(1)
    expect(mocks.auth.setCustomUserClaims).not.toHaveBeenCalled()
    expect(mocks.db.batch).not.toHaveBeenCalled()
    expect(mocks.batch.commit).not.toHaveBeenCalled()
  })

  it('updates both permission flags and atomically records the user and audit log', async () => {
    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .resolves.toEqual({ success: true, uid: 'target' })

    expect(mocks.auth.setCustomUserClaims).toHaveBeenCalledWith('target', {
      admin: false, superAdmin: false, unrelated: 'keep'
    })
    expect(mocks.batch.set).toHaveBeenCalledWith({ path: 'users/target' }, {
      admin: false, superAdmin: false, updatedAt: 'server-timestamp', updatedBy: 'caller'
    }, { merge: true })
    expect(mocks.batch.set).toHaveBeenCalledWith({ path: 'adminLogs/generated' }, {
      action: 'setAdminClaim', target: 'users', targetId: 'target', adminId: 'caller',
      adminEmail: 'admin@example.test', timestamp: 'server-timestamp',
      details: { admin: false, superAdmin: false }
    })
    expect(mocks.batch.commit).toHaveBeenCalledOnce()
  })

  it('accepts callers without an email and users without existing claims', async () => {
    mocks.auth.getUser.mockImplementation(async uid => uid === 'caller'
      ? { customClaims: { superAdmin: true } }
      : {})
    await expect(call({ uid: 'target', admin: true, superAdmin: true }))
      .resolves.toEqual({ success: true, uid: 'target' })
    expect(mocks.auth.setCustomUserClaims).toHaveBeenCalledWith('target', { admin: true, superAdmin: true })
    expect(mocks.batch.set).toHaveBeenCalledWith(
      { path: 'adminLogs/generated' }, expect.objectContaining({ adminEmail: null })
    )
  })

  it('does not change permissions when preparing the audit write fails', async () => {
    mocks.logs.doc.mockImplementation(() => { throw new Error('audit unavailable') })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .rejects.toMatchObject({ code: 'internal' })
    expect(mocks.auth.setCustomUserClaims).not.toHaveBeenCalled()
    expect(mocks.batch.commit).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('does not commit Firestore records when updating authentication fails', async () => {
    mocks.auth.setCustomUserClaims.mockRejectedValue(new Error('Authentication unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .rejects.toMatchObject({ code: 'internal' })
    expect(mocks.batch.commit).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('restores the previous claims if the Firestore batch fails', async () => {
    const previous = { admin: true, superAdmin: false, unrelated: 'keep' }
    const next = { ...previous, admin: false }
    mocks.auth.getUser.mockImplementation(async uid => uid === 'caller'
      ? { email: 'admin@example.test', customClaims: { superAdmin: true } }
      : { customClaims: mocks.auth.setCustomUserClaims.mock.calls.length ? next : previous })
    mocks.batch.commit.mockRejectedValue(new Error('Firestore unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .rejects.toMatchObject({ code: 'internal' })
    expect(mocks.auth.setCustomUserClaims.mock.calls).toEqual([
      ['target', next], ['target', previous]
    ])
    log.mockRestore()
  })

  it('clears newly created claims on rollback if no claims existed before', async () => {
    let targetReads = 0
    mocks.auth.getUser.mockImplementation(async uid => uid === 'caller'
      ? { customClaims: { superAdmin: true } }
      : ++targetReads === 1 ? {} : { customClaims: { admin: true, superAdmin: false } })
    mocks.batch.commit.mockRejectedValue(new Error('Firestore unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(call({ uid: 'target', admin: true, superAdmin: false }))
      .rejects.toMatchObject({ code: 'internal' })
    expect(mocks.auth.setCustomUserClaims.mock.calls).toEqual([
      ['target', { admin: true, superAdmin: false }], ['target', null]
    ])
    log.mockRestore()
  })

  it('does not overwrite a different subsequent claim during rollback', async () => {
    let targetReads = 0
    mocks.auth.getUser.mockImplementation(async uid => uid === 'caller'
      ? { customClaims: { superAdmin: true } }
      : { customClaims: ++targetReads === 1 ? { admin: true } : { admin: true, unrelated: 'changed' } })
    mocks.batch.commit.mockRejectedValue(new Error('Firestore unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .rejects.toMatchObject({ code: 'internal' })
    expect(mocks.auth.setCustomUserClaims).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledWith('Permission rollback skipped because claims changed:', 'target')
    log.mockRestore()
  })

  it('reports a rollback failure without treating the update as successful', async () => {
    const previous = { admin: true, superAdmin: false, unrelated: 'keep' }
    const next = { ...previous, admin: false }
    mocks.auth.getUser.mockImplementation(async uid => uid === 'caller'
      ? { customClaims: { superAdmin: true } }
      : { customClaims: mocks.auth.setCustomUserClaims.mock.calls.length ? next : previous })
    const rollbackError = new Error('Authentication unavailable')
    mocks.auth.setCustomUserClaims.mockResolvedValueOnce(undefined).mockRejectedValueOnce(rollbackError)
    mocks.batch.commit.mockRejectedValue(new Error('Firestore unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(call({ uid: 'target', admin: false, superAdmin: false }))
      .rejects.toMatchObject({ code: 'internal' })
    expect(log).toHaveBeenCalledWith('Failed to roll back admin claim:', 'target', rollbackError)
    log.mockRestore()
  })
})
