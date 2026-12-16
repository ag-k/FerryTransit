# セキュリティ依存更新 Web・Functions QA

- 対象: 本番Web Hostingと、リポジトリで管理しているFunctions 9関数。時刻表・運賃データ、Storage・Firestoreルール、アプリのストア配布は対象外。
- 固定ソース: `23207ddfdb4c99e4fe3d2776ec22ecf3cb0b22bb`。`origin/dev` へプッシュ済み。
- 本番承認: 2026-12-16、利用者が脆弱性対応のプッシュと本番デプロイを指示。残存する `tar` と運航状況APIの障害、Safari本体の確認については、利用者が以前に指示したWeb公開上の例外を適用する。問題自体は未解消。
- 更新後の監査: Functionsは0件、アプリは `@mapbox/node-pre-gyp` 配下の `tar@7.5.24` について高重大度1パッケージが残る。修正済みの `tar` 8系と同依存のストリームAPIは互換性がなく、一律更新は行わない。詳細は [`dependency-audit-2026-12-16.md`](../security/dependency-audit-2026-12-16.md) を参照。
- `tar` と `node-pre-gyp` はWebの静的成果物に含まれず、残存リスクはビルド時のアーカイブ展開に関するもの。信頼できないアーカイブを展開しない。

## 配信前検証

- Node.js 22で両ロックファイルから `npm ci`、Lint、アプリ単体1,245件成功・1件スキップ、Functions依存関係テスト3件、本番設定ビルド、Functions TypeScriptビルドが成功。
- 本番静的成果物に対し、外部APIを固定応答としたChromium・Firefox・WebKitのE2E 141件が成功。Firefoxで画面遷移時のフォント要求中断ログが出たため、別途同じフォントのHTTP 200とブラウザ内ロード成功を確認した。
- Firebase Functions・Firestore Emulatorで未指定引数の拒否と空データ時の検索成功を確認。検証時のSecret Manager認証は期限切れで、実シークレットによる動作は未確認。
- 本番StorageのCORSはローカルIPを許可しないため、候補の静的ファイルだけを本番オリジンで提供し、本番Storageの実データ取得をChrome・Edge・Firefox・モバイル幅Chromeで確認。2027-01-01の菱浦15:30発→別府15:45着を表示し、時刻表の取得はHTTP 200だった。運航状況APIは到達不能で、警告表示を確認。
- Firebaseへの再認証と本番プロジェクトへのアクセス、Hostingと対象9関数を明示したdry-runが成功。
- 配信前のHosting復旧先: `e215245fcc3d121b`（release `1797252476732000`）。
- 配信前のFunctionsリビジョン: `gettimetabledata-00016-fad`、`deleteuser-00016-ber`、`trackanalytics-00003-com`、`setuserdisabled-00015-cay`、`rollbackdata-00016-xar`、`cleanupoldbackups-00016-san`、`setadminclaim-00016-gum`、`createbackup-00016-hep`、`publishdata-00016-fiq`。
- 本番にのみ残る `testFunction` はNode.js 18・`FAILED` 状態で、リポジトリに定義がない。今回の指定対象から除外し、削除・更新しない。

## 配信結果

- Functions 9件を `--only` で指定して更新し、すべて成功・ACTIVE。新しいリビジョンは `gettimetabledata-00017-tel`、`deleteuser-00017-fik`、`trackanalytics-00004-qok`、`setuserdisabled-00016-poq`、`rollbackdata-00017-tuq`、`cleanupoldbackups-00017-fit`、`setadminclaim-00017-nej`、`createbackup-00017-wok`、`publishdata-00017-qey`。`testFunction` は触れていない。
- 本番関数の呼び出しはCloud Run IAM設定を変更せずに確認した。ユーザーのGoogle IDトークンで `getTimetableData` の不正入力は400、時刻表読み取りは200・空配列、Firebase認証なしの `setAdminClaim` は401。トークンなしの時刻表・管理関数はCloud Runで403。一般公開されている `trackAnalytics` は不正入力を400で拒否し、公開画面からの通常呼び出しは200。
- Hosting version `4112c7d8c7da9dc4`、release `1797388642192000` を2026-12-16 11:37:22 JSTに公開。前バージョン `e215245fcc3d121b` を復旧先として保持。
- 公開HTML・Service Workerはビルド成果物とSHA-256一致。Service Workerは `no-cache, no-store, must-revalidate`、HTMLは `max-age=3600` のため既存キャッシュでは即時反映されない場合がある。
- 公開URLのChrome・Edge・Firefox・モバイル幅Chromeで、本番Storageの時刻表取得、2027-01-01の菱浦15:30→別府15:45、分析関数HTTP 200、英語直リンクの再読み込み、未処理ページエラー0件を確認。Chromeでは未認証の `/admin` がログインへ遷移することも確認した。管理者としてログインしたCRUDは未確認。
- Functionsの公開直後のエラーログは0件。運航状況APIは引き続き到達不能で正常応答は未確認。Safari本体とiOS / Androidのストア配布は対象外。
- `origin/dev` は固定ソースを含む。`master` は今回更新していないため、既定ブランチ基準のDependabot通知はこのデプロイだけでは更新されない。
