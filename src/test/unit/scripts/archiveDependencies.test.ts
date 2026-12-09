// @vitest-environment node
import { createReadStream } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { afterEach, describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const capacitorDir = dirname(require.resolve('@capacitor/cli/package.json'))
const preGypDir = dirname(require.resolve('@mapbox/node-pre-gyp/package.json'))
const template = join(capacitorDir, 'assets/android-template.tar.gz')
const tempDirs: string[] = []

const createTempDir = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ferry-archive-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('アーカイブ依存関係の互換性', () => {
  it('Capacitor CLIで同梱のAndroidテンプレートを展開できる', async () => {
    const { extractTemplate } = require(join(capacitorDir, 'dist/util/template.js')) as {
      extractTemplate: (source: string, destination: string) => Promise<void>
    }
    const output = await createTempDir()

    await extractTemplate(template, output)

    expect(await readFile(join(output, 'app/build.gradle'), 'utf8')).toContain('com.android.application')
  })

  it('node-pre-gypが使うtar展開先はNode.jsストリームを受け付ける', async () => {
    const tar = require(require.resolve('tar', { paths: [preGypDir] })) as typeof import('tar')
    const output = await createTempDir()

    await pipeline(createReadStream(template), tar.extract({ cwd: output }))

    expect(await readFile(join(output, 'app/build.gradle'), 'utf8')).toContain('com.android.application')
  })
})
