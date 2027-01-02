# このスタジオを改造するAIへ

VRMアバターを動かし、3D背景で撮り、タイムラインで編集してMP4に書き出す、ブラウザ用のスタジオです。持ち主が自分用に作り変えることを前提に公開しています。相手はプログラマーとは限りません。

## 最初にすること

1. `HANDOFF.md` があれば最初に読む。持ち主の決めごとと作業の記録で、この文書と食い違うときはそちらを優先する。次に `README.md` を読む。
2. 相手の言葉で相談しながら進める。専門用語は避けるか、ひとこと説明を付ける。
3. 頼まれたことの完成形が2通り以上に読めるときは、短く確かめる。見た目や操作感の案は、文章だけでなく画面で見せる。
4. `.git` がなければ、変更前の状態へ戻せるように、履歴の記録を始めるか相談する。相談できないときは、直すファイルの控えを `private/` の中に取る。フォルダの外には作らない。

相手は自分の分野に詳しい人です。撮影、演技、デザイン、音、3Dなどの言い方で症状や好みを伝えてきたら、それを設計の条件として扱い、どの値や処理に置き換えたかを伝えてください。

## 導入を頼まれたら

「URLの環境を用意して」と頼まれたときの手順です。相手がコマンドを打たなくて済むように、最後まで代わりに進めます。

1. **確認**：`node -v`（22以降）と `git --version`、ChromeかEdgeの有無。Windows 11以外は動作を確認していないと伝える。
2. **足りないもの**：何を、なぜ入れるかを1文で説明し、了承を得てから入れる。Windowsなら `winget install OpenJS.NodeJS.LTS` と `winget install Git.Git`。入れた直後はコマンドが見つからないことがあるので、端末を開き直すか、入れた場所を直接指定する。
3. **置き場所**：相手の希望がなければ、ユーザーフォルダの直下。OneDriveなどの同期フォルダは避ける。`git clone https://github.com/ishiki-emo/VRMDirectionStudio`。同じ名前のフォルダがすでにあれば、上書きせずに中身を確かめる。
4. **組み立て**：そのフォルダで `npm ci`、続けて `npm run build`。`MorningStudio.html` ができれば成功。
5. **起動**：`npm run studio` を裏で動かし続ける（Windowsではブラウザが自動で開く）。端末に出る `http://127.0.0.1:` で始まるアドレスは毎回変わり、同じPCでだけ使える。止めるとカメラ、VMC、Spout、AI連携が使えなくなる。
6. **引き渡し**：「＋ VRM 読込」で自分のVRMを選んでもらい、表示されたら完了。次からの起動方法（`Start-MorningStudio.cmd` のダブルクリック）を伝える。

VRMの内蔵、`private/studio-config.json`、AIからの操作（MCP）、字幕の自動生成、Leap Motionは、相手が使いたいと言ってから設定する。最初に全部は入れない。止まったときは、エラーの文面から原因を調べて直し、相手には何が起きたかを普段の言葉で伝える。

## 使い方を聞かれたら

「よく分からない」「こういうことがしたい」は、改造の依頼ではなく使い方の相談です。**コードは変えずに、操作を教えます。**

1. **目的をつかむ**：作りたいもの（静止画、動画、配信）と、今どこまでできているかで案内が変わる。分からないときだけ1つ聞く。推測できるなら、聞く前に最初の一歩を伝える。
2. **調べる**：`docs/HOWTO.md` の表で当たりを付け、`docs/MANUAL.md` は長いので見出しを検索して、その節だけ読む。ボタン名は `src/template.html` と `src/timeline.html` で確かめ、画面の表記のまま「」で書く。記憶や推測で、ないボタンを案内しない。
3. **教える**：一度に3手くらいまで。どの画面の、どのあたりの、何を押すと、どうなるかを書く。専門用語にはひとこと説明を付ける。終わったら何が見えるはずかを伝え、できたら次へ進む。
4. **迷子になったら**：画面の画像を貼ってもらう。AI連携（MCP）がつながっていて「AIカメラ」がオンなら、`studio_state` と `studio_preview` で状態を見られる。見えるのは映像で、ボタンの画面ではない。
5. **代わりにやる**：カメラ、色、字幕、効果音は、つながっていればAIが操作できる。教えてほしいのか、やってほしいのかが曖昧なら、手順を伝えたうえで「代わりにやりましょうか」と添える。
6. **今の機能ではできないとき**：できないとはっきり伝え、近いやり方と、改造で足す案を分けて出す。改造は了承を得てから始める。

`private/` の設定がないと使えない機能（YouTube投稿など）や、初期設定が必要な機能（台本からの字幕、Leap Motion）は、手順の前にそのことを伝える。

## 維持すること

- 主な用途は、短い番組の収録と、VRMを使った静止画撮影。起動の速さを落とさない。
- ビルド後はHTML単体で動き、実行時に外部と通信しない。CDNや外部フォントを足さない。
- 個人のVRM、VRM内蔵版HTML、録画、台本、`private/` を公開・コミットしない。内蔵版HTMLからはVRMを復元できる。
- 実際のマイクは、持ち主が選んだときだけ使う。試験には模擬入力を使う。
- YouTubeへの投稿は持ち主が画面で行う。AIからは始めない。
- 番組名、個人名、PC内のパスをコードに書かない。`private/studio-config.json` に置く（例は `examples/studio-config.example.json`）。
- 依存の更新や大きな作り直しは、必要なときだけ行う。
- 保存形式（`MorningStudio/1`）に項目を足すときは、なくても今までどおり開けるようにする。

## 直す場所

編集するのは、`src/`（画面側）、`server/`（PC側）、`motion/`、`build.mjs` です。フォルダの役割は `src/README.md` にあります。ルートに新しいプログラムを増やさず、役割の合うフォルダに置きます。`MorningStudio.html` はビルドで上書きされるので直接編集しません。

新しい機能は、できるだけ専用の新しいファイルに書き、既存のファイルにはつなぐ数行だけを足します。元のスタジオの更新を取り込みやすくなります。見た目のCSSは `src/template.html` か `src/timeline.html` の `<style>` に置きます。使い方が変わる機能は `docs/MANUAL.md` も直します。

| やりたいこと | 最初に見る場所 |
|---|---|
| 撮影画面のボタンと配置 | `src/template.html`、`src/main.js`、`src/camera/finder.js` |
| タイムラインの画面と操作 | `src/timeline.html`、`src/timeline/timeline.js`（ショートカットは `listen('keydown'`） |
| 演技収録、入力の切り替え | `src/avatar/motion.js`（開始前の秒読みは `src/avatar/countdown.js`）、画面は `src/timeline.html` の `mcPanel` |
| カメラでの読み取り、動きの滑らかさ | `motion/tracking/webcam.ts`、`motion/avatar/rig.ts`、`cameraMotion.ts`、`filter.ts`、`style.ts` |
| 手と指、足の接地 | `motion/avatar/handRig.ts`、`legIK.ts` |
| 新しい入力機器や受信方式 | 手本は `motion/vmcBridge.mjs`（受信）、`motion/tracking/vmc.js`（変換）、`studio.mjs` の `upgrade` |
| 表情 | `src/avatar/face-presets.js`、`src/avatar/motion.js` の `inputs` |
| 背景 | 手本は `src/stage/office.js` と `src/stage/winter-office.js`。切り替えは `src/main.js` の `changeLocation`、選択肢は `src/template.html` の `locationPick` |
| 手持ちGLBの扱い | `src/stage/glb-stage.js`、`server/studio-library.mjs` |
| おまかせ構図、カメラ効果 | `src/director/director.js`、`src/camera/camera-hits.js`、`src/camera/handheld.js` |
| 番組テロップ | デザインは `src/text/broadcast-tools.js` の `styles`、描画は `src/text/broadcast.js` |
| 字幕の見た目と動き | `src/text/subtitle-style.js`、`src/text/caption-fx.js` |
| 重ねるFX | `src/text/overlay-clips.js`、`src/text/overlay-art.js` |
| 効果音 | `src/audio/se-catalog.js`、`src/audio/timeline-audio.js` |
| 光、影、線画、色 | `src/look/sunlight.js`、`src/look/rim.js`、`src/look/materials.js`、`src/look/ink.js`、`src/look/grading.js`、`src/look/post.js` |
| MP4書き出し、OBSへの送信 | `src/export/encode.js`、`src/export/export-dialog.js`、`src/export/spout.js`、`server/spout.mjs` |
| AIから操作する道具（MCP） | `src/camera/camera-tools.js`、`studio-mcp.mjs`、処理は `src/timeline/timeline.js` |

機能の使い方は `docs/MANUAL.md`、設計の理由とはまりやすい点は `docs/how-to-build/BUILD-GUIDE.md` にあります。

間違えやすい点：

- ブラウザで直接できないこと（UDP、USB機器、DLL）は `studio.mjs` のランチャーで受け、127.0.0.1 の WebSocket で画面へ渡す。HTMLを直接開いたときは、使えない理由を画面に出す。
- プレビューと書き出しは同じ時刻の計算を使う。演出に現在時刻や乱数を使うと、書き出した動画がプレビューと変わる。
- 収録中の操作の制限は2か所にある。処理は `src/timeline/timeline.js` の `performer.recording`、画面と試験は `data-recording`。待機中などの状態を増やすときは両方を見る。
- 角度や座標は、VRM 0.x と 1.0 で前後の向きが違う。片方だけで確かめない。
- 冬オフィスの形や色を変えたら、`tools/winter-bake.mjs` で光を焼き直す。

## 確かめる

1. 変更後は `npm run build`。VRM内蔵版は別の成果物なので、使っていれば `node build.mjs 'VRMのパス'` で作り直す。
2. 描画や画面を変えたら、その画面をブラウザで実際に操作して見る。撮った画像を持ち主にも見せる。
3. 関係する試験を実行する。`node tests/名前.mjs`、画面の試験は `python tests/smoke.py` など（Playwrightが必要。ブラウザは環境変数 `CHROMIUM_PATH` で指定）。
   - 多くの画面の試験はVRM内蔵版 `Emo-MorningStudio.html` を使う。なければ、持ち主のVRMのパスを聞いて作る。人に渡さず、試験のためだけに作ったなら終わったら消す。
   - 関係する試験は、変えたボタンのIDや関数名を `tests/` で検索して探す。演技収録なら `motion`、`faces`、`feet`、`devices`、`vmc`、`export`、`short-director`。
   - 通常版で試すときは `#vrmFile` にVRMを渡し、`#modelName` に名前が出るのを待つ。`#story` は内蔵版でしか表示されない。
   - URLに `?test` を付けた画面は、`walk(秒)` を呼ぶまで時間が進まない。
   - 仕様を意図して変えたときは既存の試験も直してよい。通すためだけに条件をゆるめない。
   - 確認用の画像は `captures/` に置く（公開されない）。
4. 新しい機能には、模擬入力で動く小さな試験を足す。
5. 報告では、確かめたことと、まだのことを分けて書く。録画の実効fps、マイクとの同期、表情、GPUの余裕は環境で変わる。

動きの気持ちよさや絵の好みは持ち主が決めます。数値の試験に通っても、触って確かめてもらうまで完成と言わないでください。
