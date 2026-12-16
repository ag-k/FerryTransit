# 依存関係の脆弱性監査（2026-12-16）

## 対応結果

- アプリの `npm audit` は37パッケージから1パッケージ（高重大度1件）に減少。
- Functions の `npm --prefix src/functions audit` は28パッケージから0件に減少。`websocket-driver` と `cross-spawn` の重大な警告を含む。
- `npm audit` の件数は脆弱なパッケージ単位であり、GitHub Dependabot のアドバイザリ件数とは一致しない。
- Nuxt、seroval、Capacitor CLIの `tar`、globなどを更新。依存関係の互換性は単体テストと、本番設定の静的ビルド・E2Eで検証した。

## 残件: node-pre-gypのtar

- 依存経路: `nuxt` → `nitropack` → `@vercel/nft` → `@mapbox/node-pre-gyp@2.0.3` → `tar@7.5.24`。
- [tarのアドバイザリ](https://github.com/advisories/GHSA-7c32-79xj-j3jp)を含む複数の問題は、監査時点では `tar` 8系で修正されている。
- `node-pre-gyp@2.0.3` は `tar.extract()` をNode.jsの書き込みストリームとして利用する。`tar` 8系はこのAPIを変更しているため、一律の上書きはネイティブバイナリの展開を壊す。修正版を提供する上流更新を確認するまで、互換性を保つためこの依存だけ7系を維持する。
- 暫定的に、信頼できないアーカイブを `node-pre-gyp` で展開しない。ビルドや依存関係の取得は信頼できる環境・配布元で行う。この制限は脆弱性の解消ではない。
- 上流更新後、`npm audit` と `src/test/unit/scripts/archiveDependencies.test.ts` を再実行し、Android/iOS関連のビルドも確認する。

監査実施時点では、修正はローカルのソース・ロックファイルのみで、プッシュや本番配信は行っていない。
