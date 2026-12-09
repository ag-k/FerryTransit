// @vitest-environment node
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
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

  // node-pre-gyp's file URL handling does not support these paths.
  it.skipIf(process.platform === 'win32' || /\s/.test(tmpdir()))('node-pre-gypでローカルアーカイブを展開できる', async () => {
    const install = require(join(preGypDir, 'lib/install.js')) as (
      config: object, args: string[], callback: (error?: Error | null) => void
    ) => void
    const output = await createTempDir()
    await copyFile(template, join(output, 'fixture.tar.gz'))
    const config = {
      package_json: {
        name: 'ferry-archive-test',
        version: '1.0.0',
        main: 'index.js',
        binary: {
          module_name: 'fixture',
          module_path: output,
          host: `file://${output}/`,
          package_name: 'fixture.tar.gz'
        }
      },
      opts: {}
    }

    await new Promise<void>((resolve, reject) => {
      install(config, [], error => error ? reject(error) : resolve())
    })

    expect(await readFile(join(output, 'build.gradle'), 'utf8')).toContain('com.android.application')
  })
})
