# プログラムの置き場所

| フォルダ | 中身 |
|---|---|
| `src/` 直下 | 起動の入口（`main.js`）、撮影画面（`template.html`）、タイムライン画面（`timeline.html`）、画質、設定 |
| `src/stage/` | 背景。海辺、オフィス、冬オフィス、商店街、手持ちGLB、季節の飾り |
| `src/look/` | 光、影、材質、線画、色、仕上げの画面処理 |
| `src/avatar/` | VRMの読み込み、演技収録、表情、口パク、視線、立ち方 |
| `src/camera/` | 撮影カメラ、カメラ効果、手ブレ、テロップ回避、AIからの操作 |
| `src/director/` | おまかせ構図、AI演出、色と構図の確認 |
| `src/timeline/` | タイムライン本体、番組準備、ショート編集 |
| `src/text/` | 番組テロップ、字幕、文字の演出、重ねるFX |
| `src/audio/` | 環境音、効果音、音量 |
| `src/export/` | MP4書き出し、画像コピー、OBSへの送信、投稿 |
| `motion/` | カメラやLeapでの動きの読み取りと、体への反映 |
| `server/` | PC側の処理。素材の登録、AI、字幕生成、Spout、YouTube |
| `tests/`、`tools/` | 試験、光の焼き直しと初期設定 |

起動用の `studio.mjs`、AI連携の `studio-mcp.mjs`、組み立ての `build.mjs` は、外から呼ばれるのでルートに置きます。
