// @vitest-environment node
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import type { Duplex } from 'node:stream'
import { describe, expect, it } from 'vitest'

type Driver = {
  io: Duplex
  on: {
    (event: 'connect' | 'open', listener: () => void): Driver
    (event: 'message', listener: (message: { data: string }) => void): Driver
  }
  start: () => void
  text: (message: string) => void
  close: () => void
}

describe('WebSocket依存関係の互換性', () => {
  it('faye-websocketが使うドライバーで接続・送受信できる', async () => {
    const require = createRequire(import.meta.url)
    const fayeDir = dirname(require.resolve('faye-websocket/package.json'))
    const driver = require(require.resolve('websocket-driver', { paths: [fayeDir] })) as {
      server: () => Driver
      client: (url: string) => Driver
    }
    const server = driver.server()
    const client = driver.client('ws://example.test/socket')
    client.io.pipe(server.io).pipe(client.io)
    server.on('connect', () => server.start())
    server.on('message', message => server.text(`echo:${message.data}`))
    const received = new Promise<string>(resolve => {
      client.on('message', message => resolve(message.data))
    })
    client.on('open', () => client.text('ping'))

    client.start()
    expect(await received).toBe('echo:ping')
    client.close()
  })
})
