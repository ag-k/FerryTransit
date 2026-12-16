# 依存関係の脆弱性監査（2026-12-16）

## tarの追加対応

- `@mapbox/node-pre-gyp` のnpm公開版2.0.3は `tar` 8系と互換性がないため、`@vercel/nft` 配下に限り、上流がマージした [tar 8対応コミット](https://github.com/mapbox/node-pre-gyp/pull/1032) `02818a425caa5360d88b1ede9fee6cc0c32d72ca` を使用する。
- 上流コミットは未公開版のため、コミットを固定したGitHubアーカイブを `package-lock.json` に記録し、インストール時はSHA-512の整合性も検証する。インストールにはGitHubへの接続が必要。
- `tar` はCapacitor CLIと `node-pre-gyp` の両経路で8系を使用する。`src/test/unit/scripts/archiveDependencies.test.ts` でテンプレートとバイナリの作成・展開、HTTPエラー、不正パスとリンク連鎖への対処、NFTとの互換性を確認する。
- `node-pre-gyp` の対応版がnpmで正式公開されたら互換性と監査を再確認し、このGitHubアーカイブの固定指定を通常のnpm版に置き換える。

## 初回対応時の結果

- アプリの `npm audit` は37パッケージから1パッケージ（高重大度1件）に減少。
- Functions の `npm --prefix src/functions audit` は28パッケージから0件に減少。`websocket-driver` と `cross-spawn` の重大な警告を含む。
- `npm audit` の件数は脆弱なパッケージ単位であり、GitHub Dependabot のアドバイザリ件数とは一致しない。
- Nuxt、seroval、Capacitor CLIの `tar`、globなどを更新。依存関係の互換性は単体テストと、本番設定の静的ビルド・E2Eで検証した。

## 初回対応時の残件: node-pre-gypのtar

- 依存経路: `nuxt` → `nitropack` → `@vercel/nft` → `@mapbox/node-pre-gyp@2.0.3` → `tar@7.5.24`。
- [tarのアドバイザリ](https://github.com/advisories/GHSA-7c32-79xj-j3jp)を含む複数の問題は、監査時点では `tar` 8系で修正されている。
- `node-pre-gyp@2.0.3` は `tar.extract()` をNode.jsの書き込みストリームとして利用する。`tar` 8系はこのAPIを変更しているため、一律の上書きはネイティブバイナリの展開を壊す。修正版を提供する上流更新を確認するまで、互換性を保つためこの依存だけ7系を維持する。
- 暫定的に、信頼できないアーカイブを `node-pre-gyp` で展開しない。ビルドや依存関係の取得は信頼できる環境・配布元で行う。この制限は脆弱性の解消ではない。
- 上流更新後、`npm audit` と `src/test/unit/scripts/archiveDependencies.test.ts` を再実行し、Android/iOS関連のビルドも確認する。

初回監査実施時点では、修正はローカルのソース・ロックファイルのみで、プッシュや本番配信は行っていなかった。
