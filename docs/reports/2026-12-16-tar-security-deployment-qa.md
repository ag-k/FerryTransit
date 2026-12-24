# tar脆弱性対応 本番Web QA

- 対象: Web Hostingのみ。検証・配信ソースは `master` の `a04045de823bdc1f619f1eff47eed5bcdc7839ed`、対応コミットは `8758a632871e131acb8759bfe6aa9b4291fedfcf`。
- 実施日時・担当: 2026-12-16（Asia/Tokyo）、Codex。利用者の依頼に基づき、下記の確認後にWeb配信を実施した。
- `@mapbox/node-pre-gyp` の上流マージ済みコミット `02818a425caa5360d88b1ede9fee6cc0c32d72ca` を固定し、`tar` を8.1.9に統一した。正式npm版が利用可能になった際に固定の見直しが必要。
- Node.js 22.24.0でクリーンインストール、Lint、単体テスト1,251件成功・1件スキップ、本番ビルド、本番静的成果物のChromium / Firefox / WebKit E2E 141件成功。`npm audit` とGitHub Dependabotの未解決警告はいずれも0件。
- アーカイブの作成・展開、HTTP取得・404、パストラバーサル、シンボリックリンク経由の脱出防止をテストした。Firefox E2E中のフォント要求中断ログは、別途HTTP 200とフォントロード成功を確認した。
- 本番Storageの実時刻表を使い、候補と公開後のPC・モバイル幅で、2027-01-01の菱浦15:30発・別府15:45着とWebバージョン `2.5.3` を確認。公開後はChrome 159.0.8154.107とEdge 159.0.4402.55でも確認し、ページエラー0件、時刻表取得と分析APIはHTTP 200だった。
- 既存の重複型インポート警告は継続。Safari本体と停止中の運航状況APIの正常応答は、以前の利用者指示により今回のWeb公開判定から除外した。iOS / Android、Functions、共有時刻表・運賃データ、Firebaseルールの配信は対象外。
- Web配信判定: Go。旧Hosting version `de4e669ddeb6a177` を復旧先として保持。

## 公開結果

- 2026-12-16 15:26:01 JSTにHosting version `315c7ad056baa083`（release `1797402361882000`）を公開した。
- 公開HTMLとService Workerは検証済み成果物のSHA-256と一致し、HTMLのバージョン `2.5.3`・公開日 `2026-12-14` を確認した。HTMLの `max-age=3600` により、既存キャッシュの更新に時間がかかる場合がある。
- 既存の監視DB変更と前回の未追跡QA記録は保持した。
