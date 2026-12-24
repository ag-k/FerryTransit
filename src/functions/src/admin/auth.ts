/* eslint-disable no-console */
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { isDeepStrictEqual } from 'node:util'
import { adminServiceAccountJson } from '../secrets'
import { ensureAdminApp } from '../utils/adminApp'

/**
 * 管理者権限の設定（スーパー管理者のみ実行可能）
 */
export const setAdminClaim = onCall(
  { region: 'asia-northeast1', secrets: [adminServiceAccountJson] },
  async (request) => {
  ensureAdminApp()
  // 呼び出し元の認証確認
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required')
  }

  // スーパー管理者権限の確認
  const callerToken = await getAuth().getUser(request.auth.uid)
  if (callerToken.customClaims?.superAdmin !== true) {
    throw new HttpsError('permission-denied', 'Super admin access required')
  }

  const data = request.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpsError('invalid-argument', 'User ID and both permission flags are required')
  }
  const { uid, admin: isAdmin, superAdmin: isSuperAdmin } = data
  if (typeof uid !== 'string' || !uid.trim() || uid.length > 128 ||
      uid.includes('/') || uid === '.' || uid === '..' || /^__.*__$/.test(uid) ||
      typeof isAdmin !== 'boolean' || typeof isSuperAdmin !== 'boolean') {
    throw new HttpsError('invalid-argument', 'A valid user ID and both boolean permission flags are required')
  }

  try {
    const auth = getAuth()
    const previousClaims = (await auth.getUser(uid)).customClaims ?? null
    const nextClaims = { ...previousClaims, admin: isAdmin, superAdmin: isSuperAdmin }
    const db = getFirestore()
    const batch = db.batch()

    batch.set(db.collection('users').doc(uid), {
      admin: isAdmin,
      superAdmin: isSuperAdmin,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: request.auth.uid
    }, { merge: true })
    batch.set(db.collection('adminLogs').doc(), {
      action: 'setAdminClaim',
      target: 'users',
      targetId: uid,
      adminId: request.auth.uid,
      adminEmail: callerToken.email ?? null,
      timestamp: FieldValue.serverTimestamp(),
      details: { admin: isAdmin, superAdmin: isSuperAdmin }
    })

    await auth.setCustomUserClaims(uid, nextClaims)
    try {
      await batch.commit()
    } catch (error) {
      // Check for a later permission change before attempting best-effort compensation.
      try {
        const currentClaims = (await auth.getUser(uid)).customClaims ?? null
        if (isDeepStrictEqual(currentClaims, nextClaims)) {
          await auth.setCustomUserClaims(uid, previousClaims)
        } else {
          console.error('Permission rollback skipped because claims changed:', uid)
        }
      } catch (rollbackError) {
        console.error('Failed to roll back admin claim:', uid, rollbackError)
      }
      throw error
    }

    return { success: true, uid }
  } catch (error) {
    console.error('Failed to set admin claim:', error)
    throw new HttpsError('internal', 'Failed to set admin claim')
  }
})

/**
 * ユーザーの無効化/有効化（管理者のみ実行可能）
 */
export const setUserDisabled = onCall(
  { region: 'asia-northeast1', secrets: [adminServiceAccountJson] },
  async (request) => {
  ensureAdminApp()
  // 呼び出し元の認証確認
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required')
  }

  // 管理者権限の確認
  const callerToken = await getAuth().getUser(request.auth.uid)
  if (!callerToken.customClaims?.admin && !callerToken.customClaims?.superAdmin) {
    throw new HttpsError('permission-denied', 'Admin access required')
  }

  const { uid, disabled } = request.data

  if (!uid || typeof disabled !== 'boolean') {
    throw new HttpsError('invalid-argument', 'User ID and disabled status are required')
  }

  try {
    // ユーザーの無効化/有効化
    await getAuth().updateUser(uid, { disabled })

    // Firestoreにも記録
    await getFirestore().collection('users').doc(uid).set({
      disabled,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: request.auth.uid
    }, { merge: true })

    // 管理操作ログの記録
    await getFirestore().collection('adminLogs').add({
      action: disabled ? 'disableUser' : 'enableUser',
      target: 'users',
      targetId: uid,
      adminId: request.auth.uid,
      adminEmail: callerToken.email,
      timestamp: FieldValue.serverTimestamp(),
      details: { disabled }
    })

    return { success: true, uid, disabled }
  } catch (error) {
    console.error('Failed to update user status:', error)
    throw new HttpsError('internal', 'Failed to update user status')
  }
})

/**
 * ユーザーの完全削除（スーパー管理者のみ実行可能）
 */
export const deleteUser = onCall(
  { region: 'asia-northeast1', secrets: [adminServiceAccountJson] },
  async (request) => {
  ensureAdminApp()
  // 呼び出し元の認証確認
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required')
  }

  // スーパー管理者権限の確認
  const callerToken = await getAuth().getUser(request.auth.uid)
  if (!callerToken.customClaims?.superAdmin) {
    throw new HttpsError('permission-denied', 'Super admin access required')
  }

  const { uid } = request.data

  if (!uid) {
    throw new HttpsError('invalid-argument', 'User ID is required')
  }

  try {
    // ユーザー情報を取得（ログ用）
    const userRecord = await getAuth().getUser(uid)

    // Firebase Authenticationからユーザーを削除
    await getAuth().deleteUser(uid)

    // Firestoreからユーザードキュメントを削除
    await getFirestore().collection('users').doc(uid).delete()

    // 管理操作ログの記録
    await getFirestore().collection('adminLogs').add({
      action: 'deleteUser',
      target: 'users',
      targetId: uid,
      adminId: request.auth.uid,
      adminEmail: callerToken.email,
      timestamp: FieldValue.serverTimestamp(),
      details: {
        deletedEmail: userRecord.email,
        deletedDisplayName: userRecord.displayName
      }
    })

    return { success: true, uid }
  } catch (error) {
    console.error('Failed to delete user:', error)
    throw new HttpsError('internal', 'Failed to delete user')
  }
})
