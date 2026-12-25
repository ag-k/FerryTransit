import { deleteApp, getApp } from 'firebase-admin/app'
import { expect, it } from 'vitest'
import { createFareClients } from '../../../../scripts/fare/lib/firebase-fare-clients.mjs'

it('binds the fare clients to the requested Firebase project and bucket', async () => {
  const projectId = 'demo-ferry-fares'
  const bucketName = `${projectId}.appspot.com`
  const { bucket, db } = await createFareClients({ projectId, bucketName })
  try {
    expect(getApp().options.projectId).toBe(projectId)
    expect(bucket.name).toBe(bucketName)
    expect(db.collection('fares').path).toBe('fares')
  } finally {
    await deleteApp(getApp())
  }
})
