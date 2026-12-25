# 運航状況のプッシュ通知

スマホ版の「設定 → 運航状況の通知」で、隠岐汽船と島前内航船を個別に購読できます。初期状態は両方オフです。通知をタップすると運航状況画面が開きます。

`notifyServiceStatusChanges` は5分ごとに運航状況APIを読み取り、欠航、休航、運航変更などの新しい情報と通常運航への復帰を通知します。最初に取得した状態を比較の基準にし、通常運航が続く間は配信しません。欠損した船の状態は更新せず、波高や更新時刻だけが変わっても配信しません。配信に失敗した言語は次回以降の実行時に再試行し、30分を過ぎた通知は配信しません。

## 初回の配信設定

1. Firebaseに対象のiOS Bundle IDとAndroid Application IDを登録し、`ios/App/App/GoogleService-Info.plist` と `android/app/google-services.json` を各ビルド環境に配置します。アプリのFirebaseプロジェクトとネイティブ構成のプロジェクトが一致すると、通知設定が表示されます。
2. iOSのApp IDでPush Notificationsを有効にし、対象のプロビジョニングプロファイルを更新します。FirebaseのCloud Messaging設定にAPNs認証キーを登録します。秘密鍵はリポジトリに保存しません。[FirebaseのiOS設定](https://firebase.google.com/docs/cloud-messaging/ios/get-started)
3. 対象のFirebaseプロジェクトでCloud SchedulerとFirebase Cloud Messagingを有効にし、プロジェクト内に `ferry-status-notify` サービスアカウントを作成します。Functionsの `FERRY_STATUS_NOTIFIER_SERVICE_ACCOUNT` にサービスアカウントの完全なメールアドレスを設定します。関数の実行とCloud Schedulerからの呼び出しにこのアカウントを使います。Firestoreのトランザクション・読み書きとFCM送信に必要な権限は `datastore.databases.get`、`datastore.entities.get`、`datastore.entities.create`、`datastore.entities.update`、`cloudmessaging.messages.create` です。運航状況APIを差し替える環境ではFunctionsの `FERRY_SHIP_STATUS_API` に `/status` を除いたベースURLを設定します。[スケジュール関数](https://firebase.google.com/docs/functions/schedule-functions)
4. 開発用Firebaseプロジェクトに `notifyServiceStatusChanges` をデプロイし、APNsとGoogle Play開発者サービスが利用できるiOS・Android実機で、2つの購読の独立、通知権限の拒否、アプリ終了時と復帰時の通知、タップ遷移を確認します。テスト用APIで通常運航 → 欠航 → 通常運航を順に返すと、欠航と復帰の2件を確認できます。Firebase Emulatorでは実機に送信しません。
5. ストア公開時はApp Store Connectのプライバシー情報とGoogle Playのデータセーフティ情報を、Firebase Cloud Messagingの利用内容に合わせて確認します。[App Store向けFirebaseのデータ開示](https://firebase.google.com/docs/ios/app-store-data-collection) [Google Play向けFirebaseのデータ開示](https://firebase.google.com/docs/android/play-data-disclosure)
