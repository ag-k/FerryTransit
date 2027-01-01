# GTFS データ管理

このディレクトリは、公共交通 GTFS データの原本、採用中データ、検証結果を分けて管理します。

GTFS、公開時刻表、交通情報ダッシュボード、JAL取得、定期実行の責務と統合方針は [交通データ管理・合成・配信パイプライン](../docs/operations/transport-data-pipeline.md) を参照してください。

## ディレクトリ構成

```text
gtfs/
  sources/                  # 取得元、ライセンス、更新方針などのメタ情報
  raw/                      # 取得・展開した原本の履歴
  current/                  # アプリで採用中の GTFS
  generated/                # コード管理する生成済み時刻表・公開JSON
  reports/                  # 検証結果や差分レポート
```

アプリ配信用の JSON は `gtfs/public-data/data/` に生成し、Firebase Storage の同じオブジェクトパス（例: `data/gtfs/bus/ama/routes.json`, `data/bus-search/ama.json`）へアップロードします。`raw/` と `current/` は GTFS 原本、`gtfs/public-data/` は外部公開用の派生データとして扱います。

公開時刻表 `data/timetable.json` は管理画面の Firestore データをマスターにせず、コード管理された次のソースを合成して生成します。

- `timetable.json`: 船の基礎時刻表
- `gtfs/raw/air/jal_oki_timetable.json`: JAL 隠岐発着便（公式サイトから自動取得）
- `gtfs/generated/bus/oki_airport_bus_timetable.json`: 隠岐空港連絡バス

合成結果は `gtfs/generated/public/timetable.json` に出力し、Firebase Storage の `data/timetable.json` へ直接公開します。

## 更新手順

1. 最新 GTFS を取得して `gtfs/raw/{mode}/{id}/{YYYY-MM-DD}/` に展開する
2. 内容を確認し、問題なければ `gtfs/current/{mode}/{id}/` を更新する
3. `npm run gtfs:validate -- bus ama` で GTFS の基本整合性を確認する
4. `npm run gtfs:build -- bus ama` で `gtfs/public-data/data/` を更新する
5. `npm run transport:publish -- --source ama-town --target dev` で dev Firebase Storage の `data/...` へアップロードする
6. アプリ側の表示・検索に関係するテストを実行する

## 公開時刻表の生成・公開

管理画面を通さず、コード管理ソースから公開時刻表を生成します。

```bash
npm run timetable:build
```

このコマンドは `gtfs:generate:oki-airport-bus` を実行してから、船・航空便・空港連絡バスを合成し、`gtfs/generated/public/timetable.json` を更新します。公開前の確認は次を使います。

```bash
npm run timetable:publish:dry-run -- --target dev
```

問題なければ、生成済みJSONを再ビルドせずFirebase Storageの `data/timetable.json` へ反映します。公開先の指定は必須です。

```bash
npm run timetable:publish -- --target dev
```

公開時は既存データとSHA-256が同じなら更新を省略します。変更がある場合は `data/timetable.json` を `backups/timetable/{YYYYMMDD-HHmmss}.json` に退避してから上書きし、アップロード後のSHA-256を検証します。

本番へは直接publishしません。QA・Go承認済みのリリースコミットSHAとdevのmanifestを指定し、検証済みのdev公開物を昇格します。

```bash
npm run transport:promote -- --from dev --target prod \
  --manifest data/manifests/public-timetable.json \
  --git-sha <release-commit-sha> --approve-prod
```

## 現在の採用データ

- 種別: `bus`
  - ID: `ama`
  - 事業者: 海士町
  - 元データ日付: `2026-12-21`（2026年分は従来の `2025-12-22` / `2026-06-11` 版、2027年1月2日の豊田線は臨時運休）
  - GTFS フィード期間: `2026-01-02` から `2027-12-31`
- 種別: `bus`
  - ID: `nishinoshima`
  - 事業者: 西ノ島町
  - 元データ日付: `2026-01-01`
  - GTFS フィード期間: `2026-03-01` から `2026-12-31`
- 種別: `bus`
  - ID: `chibu`
  - 事業者: 知夫村
  - 元データ日付: `2023-02-01`
  - GTFS フィード期間: `2026-01-01` から `2028-03-31`（2027年以降は現行時刻表の暫定延長）
- 種別: `bus`
  - ID: `okinoshima`
  - 事業者: 隠岐一畑交通 / 隠岐の島町
  - 元データ日付: `2026-03-02`
  - GTFS フィード期間: `2026-01-01` から `2026-12-31`
- 種別: `bus`
  - ID: `ichibata_bus_connection`
  - 事業者: 一畑バス株式会社
  - 元データ日付: `2026-04-01`
  - GTFS フィード期間: `2026-04-01` から `2026-12-31`
- 種別: `bus`
  - ID: `hatsumi_bus_connection`
  - 事業者: はつみ交通株式会社
  - 元データ適用開始日: `2026-06-08`、`2027-01-01`
  - GTFS フィード期間: `2026-06-08` から `2027-12-31`

## 海士町バス PDF からの変換

`gtfs/pdf/bus/ama/r9/` の令和9年PDFと、保存済みR8原本 `gtfs/raw/bus/ama/2026-06-11` から、2026–2027年のGTFSを生成します。R9は1月2日から12月31日まで。海士交通の[2026年12月31日付告知](https://plus.sugumail.com/usr/shimane-ama/doc/1428462)に基づき、豊田線は2027年1月1日・2日が運休、1月3日から運行です。1月2日の豊田線のみGTFSの運休例外を追加し、海士島線は変更しません。1月1日は両線ともPDFの掲載期間外です。

```bash
npm run gtfs:acquire:ama:r9 -- --check
npm run gtfs:convert:ama:r9 -- --current
npm run gtfs:validate -- bus ama
npm run gtfs:build -- bus ama
```

公式資料のハッシュと紙面の停留所列を確認し、`scripts/gtfs/convert-ama-r9-pdf.py` の行パターン・明示した適用期間と `gtfs/sources/ama.bus.json` の臨時運休情報から生成します。R8の冬季4便（P4）の停留所割当・終点を補正し、過去原本は変更しません。告知を反映したrawは `gtfs/raw/bus/ama/2026-12-31` に保存します。Python 3 と pypdf が必要です（`GTFS_PYTHON`で指定）。R8の再現は `npm run gtfs:convert:ama:r8 -- --output <別ディレクトリ> --no-report` で行い、R9採用済みcurrentへの上書きは拒否します。

## 西ノ島町営バス PDF からの変換

`gtfs/pdf/bus/nishinoshima/20260220140915710489010da.pdf` の時刻表 PDF から GTFS を生成します。

```bash
npm run gtfs:convert:nishinoshima:2026 -- --current
npm run gtfs:validate -- bus nishinoshima
npm run gtfs:build -- bus nishinoshima
```

変換処理は PDF の主要時刻表欄を `trips.txt` / `stop_times.txt` に転記し、PDF 注記の `★`、`※`、`◎`、`●`、期間便を `calendar.txt` / `calendar_dates.txt` に反映します。

## 知夫村営バス時刻表画像からの変換

```bash
npm run gtfs:convert:chibu:2023 -- --current
npm run gtfs:validate -- bus chibu
npm run gtfs:build -- bus chibu
```

2027年1月から2028年3月までは、2023年2月1日からの時刻表を暫定的に延長しており、公式の令和9年度ダイヤではありません。土日・祝日に加え、お盆の8月13日から16日と年末年始の12月29日から1月3日を暫定運休とし、2028年の春分日は国立天文台の予測に基づく3月20日を暫定運休とします。正式な運休日・改定時刻表が公表されたら見直してください。

## 隠岐の島町内バス PDF からの変換

`gtfs/pdf/bus/okinoshima/` の総合時刻表、路線バス、町営バス PDF から GTFS を生成します。

```bash
npm run gtfs:convert:okinoshima:2026 -- --current
npm run gtfs:validate -- bus okinoshima
npm run gtfs:build -- bus okinoshima
```

変換処理は隠岐一畑交通の固定時刻路線と隠岐の島町営バスを `trips.txt` / `stop_times.txt` に転記します。航空便連動の隠岐空港線と予約型のデマンドタクシーは固定時刻のバス GTFS から除外します。

## 一畑バス・隠岐汽船接続バス PDF からの変換

`gtfs/pdf/bus/ichibata_bus_connection/oki_2026_dia.pdf` の時刻表 PDF から GTFS を生成します。

```bash
npm run gtfs:convert:ichibata:2026 -- --current
npm run gtfs:validate -- bus ichibata_bus_connection
npm run gtfs:build -- bus ichibata_bus_connection
```

変換処理は松江駅-七類港、松江駅-境港の接続バス固定時刻を `trips.txt` / `stop_times.txt` に転記します。隠岐汽船欠航時は接続バスも運休する注記がありますが、静的 GTFS ではリアルタイム運休として表現せず、接続船情報を `jp_trip_desc` に保持します。

## はつみ交通・隠岐汽船連絡バス PDF からの変換

隠岐広域連合が公開する2026年6月8日版と2027年版「隠岐汽船連絡バス（七類・境港線）」時刻表からGTFSを生成します。

```bash
npm run gtfs:convert:hatsumi:2027 -- --current
npm run gtfs:validate -- bus hatsumi_bus_connection
npm run gtfs:build -- bus hatsumi_bus_connection
```

2026年分の原本を保持し、2027年の通常期・大型連休・高速船整備・お盆など14期間の固定時刻を追加します。大人片道運賃500円を保持し、接続するフェリー・高速船は `jp_trip_desc` に記録します。隠岐汽船欠航時の運休は静的GTFSではリアルタイム反映しません。旧版のみを再生成するコマンドは `gtfs:convert:hatsumi:2026` です。

## 隠岐空港連絡バスの生成

隠岐一畑交通の隠岐空港連絡バスは固定ダイヤではなく航空便の発着に連動して運行されるため、GTFS バスフィードではなく公開時刻表へ合成する JSON として生成します。

```bash
npm run gtfs:generate:oki-airport-bus
```

入力は `gtfs/raw/air/jal_oki_timetable.json`、出力は `gtfs/generated/bus/oki_airport_bus_timetable.json` です。航空便データを更新した場合は、このコマンドを再実行して生成物も更新してください。

JAL公式時刻表の取得と連絡バス・公開時刻表の再生成は次のコマンドでまとめて実行できます。

```bash
npm run timetable:refresh:jal
```

生成規則は次の通りです。

- 航空便が `AIRPORT_OKI` を出発する場合は、2 Trip を `next_id` で連結する
  - 第1区間: `BUS_OKINOSHIMA_eigyosho`（隠岐一畑交通営業所）発を航空便出発55分前、`SAIGO` 着を51分前にする
  - 第2区間: `SAIGO` 発を航空便出発50分前、`AIRPORT_OKI` 着を40分前にする
- 航空便が `AIRPORT_OKI` に到着する場合は、2 Trip を `next_id` で連結する
  - 第1区間: `AIRPORT_OKI` 発を航空便到着15分後、`SAIGO` 着を25分後にする
  - 第2区間: `SAIGO` 発を航空便到着26分後、`BUS_OKINOSHIMA_eigyosho`（隠岐一畑交通営業所）着を30分後にする
- `SAIGO` では乗換検索の時刻判定に合わせて1分停車し、連結区間は同一 `name` と `next_id` により直行便として扱う
- 運行期間と曜日は元の航空便の `start_date` / `end_date` / `active_days` を継承する

生成した JSON は `npm run timetable:build` で `gtfs/generated/public/timetable.json` に合成し、`npm run transport:publish -- --source jal-oki-flights --target dev` で dev Firebase Storage の `data/timetable.json` に反映します。公開コマンドは生成済み成果物だけを検証・配信し、再ビルドしません。本番はQA・Go承認後にdev manifestから `transport:promote` で昇格します。
