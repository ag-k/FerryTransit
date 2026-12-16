'use strict'

const assert = require('node:assert/strict')
const { mkdtemp, mkdir, rm, writeFile } = require('node:fs/promises')
const { createRequire } = require('node:module')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const test = require('node:test')

test('WebSocket driver exchanges a message using the faye-websocket dependency', { timeout: 3000 }, async () => {
  const fayeRequire = createRequire(require.resolve('faye-websocket'))
  const driver = fayeRequire('websocket-driver')
  const server = driver.server()
  const client = driver.client('ws://example.invalid/')

  const response = new Promise((resolve, reject) => {
    server.on('error', reject)
    client.on('error', reject)
    server.on('connect', () => server.start())
    server.on('message', event => server.text(`ack:${event.data}`))
    client.on('open', () => client.text('hello'))
    client.on('message', event => resolve(event.data))
  })

  try {
    client.io.pipe(server.io).pipe(client.io)
    client.start()
    assert.equal(await response, 'ack:hello')
  } finally {
    client.close()
  }
})

test('coverage file discovery honors include and exclude patterns', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ferry-functions-glob-'))
  const TestExclude = require('test-exclude')
  try {
    await mkdir(join(directory, 'ignored'))
    await writeFile(join(directory, 'keep.js'), '')
    await writeFile(join(directory, 'ignored', 'skip.js'), '')
    await writeFile(join(directory, 'notes.txt'), '')
    const exclude = new TestExclude({
      cwd: directory,
      include: ['**/*.js'],
      exclude: ['**/ignored/**'],
      extension: ['.js']
    })
    assert.deepEqual(exclude.globSync(), ['keep.js'])
    assert.deepEqual(await exclude.glob(), ['keep.js'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('cross-spawn preserves arguments containing spaces and quotes', () => {
  const spawn = require('cross-spawn')
  const args = ['one two', 'three "four"']
  const result = spawn.sync(process.execPath, [
    '-e', 'process.stdout.write(JSON.stringify(process.argv.slice(1)))', ...args
  ], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout), args)
})
