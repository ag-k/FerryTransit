// @vitest-environment node
import { execFile } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { gzipSync } from 'node:zlib'
import nock from 'nock'
import { afterEach, describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const capacitorDir = dirname(require.resolve('@capacitor/cli/package.json'))
const preGypDir = dirname(require.resolve('@mapbox/node-pre-gyp/package.json'))
const template = join(capacitorDir, 'assets/android-template.tar.gz')
const tempDirs: string[] = []
const execFileAsync = promisify(execFile)

const createTempDir = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ferry-archive-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  nock.cleanAll()
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

const makeConfig = (host: string, modulePath: string) => ({
  package_json: {
    name: 'ferry-archive-test',
    version: '1.0.0',
    main: 'index.js',
    binary: {
      module_name: 'fixture',
      module_path: modulePath,
      host,
      package_name: 'fixture.tar.gz'
    }
  },
  opts: {}
})

const installArchive = async (config: ReturnType<typeof makeConfig>) => {
  const install = require(join(preGypDir, 'lib/install.js')) as (
    config: object, args: string[], callback: (error?: Error | null) => void
  ) => void
  await new Promise<void>((resolve, reject) => {
    install(config, [], error => error ? reject(error) : resolve())
  })
}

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
    const output = await createTempDir()
    await copyFile(template, join(output, 'fixture.tar.gz'))
    await installArchive(makeConfig(`file://${output}/`, output))

    expect(await readFile(join(output, 'build.gradle'), 'utf8')).toContain('com.android.application')
  })

  it('node-pre-gypでダウンロードしたアーカイブの展開完了を待つ', async () => {
    const output = await createTempDir()
    const scope = nock('https://ferry-archive.invalid')
      .get('/fixture.tar.gz')
      .reply(200, () => createReadStream(template))

    await installArchive(makeConfig('https://ferry-archive.invalid/', output))

    expect(scope.isDone()).toBe(true)
    expect(await readFile(join(output, 'build.gradle'), 'utf8')).toContain('com.android.application')
  })

  it('node-pre-gypでダウンロードに失敗した場合はエラーを返す', async () => {
    const output = await createTempDir()
    const scope = nock('https://ferry-archive.invalid')
      .get('/fixture.tar.gz')
      .reply(404, 'Not found')

    await expect(installArchive(makeConfig('https://ferry-archive.invalid/', output))).rejects.toThrow(/404/)
    expect(scope.isDone()).toBe(true)
  })

  it.skipIf(process.platform === 'win32' || /\s/.test(tmpdir()))('アーカイブのパスが展開先の外に書き込まれない', async () => {
    const root = await createTempDir()
    const output = join(root, 'output')
    const tar = require('tar') as typeof import('tar')
    const content = Buffer.from('unexpected file')
    const header = new tar.Header({ path: 'package/../escaped.txt', type: 'File', mode: 0o644, size: content.length })
    header.encode()
    const archive = Buffer.concat([
      Buffer.from(header.block!), content, Buffer.alloc(512 - content.length), Buffer.alloc(1024)
    ])
    await writeFile(join(root, 'fixture.tar.gz'), gzipSync(archive))

    await installArchive(makeConfig(`file://${root}/`, output))
    await expect(access(join(root, 'escaped.txt'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(access(join(output, 'escaped.txt'))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it.skipIf(process.platform === 'win32' || /\s/.test(tmpdir()))('連鎖したシンボリックリンクから展開先の外にアクセスできない', async () => {
    const root = await createTempDir()
    const output = join(root, 'output')
    const tar = require('tar') as typeof import('tar')
    const content = Buffer.from('valid file')
    const entries = [
      { path: 'package/sub/', type: 'Directory' as const },
      { path: 'package/sub/up', type: 'SymbolicLink' as const, linkpath: '..' },
      { path: 'package/esc', type: 'SymbolicLink' as const, linkpath: 'sub/up/..' },
      { path: 'package/valid.txt', type: 'File' as const, size: content.length }
    ].map((entry) => {
      const header = new tar.Header({ ...entry, mode: 0o755 })
      header.encode()
      return Buffer.from(header.block!)
    })
    const archive = Buffer.concat([...entries, content, Buffer.alloc(512 - content.length), Buffer.alloc(1024)])
    await writeFile(join(root, 'fixture.tar.gz'), gzipSync(archive))
    await writeFile(join(root, 'outside.txt'), 'must stay outside')

    await installArchive(makeConfig(`file://${root}/`, output))

    expect(await readFile(join(output, 'valid.txt'), 'utf8')).toBe('valid file')
    await expect(readFile(join(output, 'esc/outside.txt'))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('node-pre-gypで作成したバイナリアーカイブを展開できる', async () => {
    const root = await createTempDir()
    const binaryDir = join(root, 'lib/binding')
    await mkdir(binaryDir, { recursive: true })
    await writeFile(join(binaryDir, 'fixture.node'), 'fixture binary')
    const config = makeConfig('https://ferry-archive.invalid/', './lib/binding').package_json
    const script = [
      'const run = require(process.argv[1]);',
      'const pkg = JSON.parse(process.argv[2]);',
      'run({ package_json: pkg, opts: { module_root: process.cwd() } }, [],',
      'error => { if (error) { console.error(error); process.exitCode = 1 } });'
    ].join(' ')
    await execFileAsync(process.execPath, ['-e', script, join(preGypDir, 'lib/package.js'), JSON.stringify(config)], { cwd: root })

    const output = join(root, 'unpacked')
    await mkdir(output)
    const tar = require('tar') as typeof import('tar')
    await tar.extract({ file: join(root, 'build/stage/fixture.tar.gz'), cwd: output })
    expect(await readFile(join(output, 'binding/fixture.node'), 'utf8')).toBe('fixture binary')
  })

  it('NFTのネイティブバイナリ検出がnode-pre-gypと一致する', async () => {
    const root = await createTempDir()
    const packageFile = join(root, 'package.json')
    const config = makeConfig('https://ferry-archive.invalid/', './lib/binding').package_json
    await writeFile(packageFile, JSON.stringify(config))
    const { pregyp } = require('@vercel/nft/out/utils/binary-locators.js') as { pregyp: { find: (file: string) => string } }
    const preGyp = require('@mapbox/node-pre-gyp') as { find: (file: string) => string }

    expect(pregyp.find(packageFile)).toBe(preGyp.find(packageFile))
    expect(pregyp.find(packageFile)).toBe(join(root, 'lib/binding/fixture.node'))
  })
})
