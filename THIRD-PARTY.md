# 使っている部品と素材

このリポジトリのコードは [MIT License](LICENSE) です。次のものには、それぞれの利用条件があります。

## リポジトリに入っているもの

| 名前 | 場所 | 利用条件 |
|---|---|---|
| Keshin2D の母音推定（移植・改変） | `src/avatar/vowels.js` | MIT（[全文](LICENSES/Keshin2D-MIT.txt)） |
| MediaPipe Face Landmarker / Pose Landmarker Lite の認識モデル（Google、無改変） | `motion/models/` | Apache 2.0（[全文](LICENSES/Apache-2.0.txt)） |
| Poly Haven「Kloofendal 48d Partly Cloudy (Pure Sky)」を縮小・変換した空の画像 | `assets/winter-sky.webp` | CC0 |

## npm で入るもの

| 名前 | 用途 | 利用条件 |
|---|---|---|
| Three.js | 3D 表示 | MIT（[全文](LICENSES/THREE-LICENSE.txt)） |
| @pixiv/three-vrm | VRM の読み込み | MIT（[全文](LICENSES/VRM-LICENSE.txt)） |
| Kalidokit | 体の点を関節の角度に変換 | MIT |
| mp4-muxer | MP4 の組み立て | MIT |
| @mediapipe/tasks-vision | カメラ映像の認識 | Apache 2.0 |
| esbuild、ws、koffi | ビルド、ローカル通信、Leap 接続と Spout2 送信 | MIT |

ビルドした `MorningStudio.html` には、中に入る部品のライセンス文も含まれます。

## 別に用意するもの（リポジトリには入っていません）

- **VRM・GLB**：配布元の利用条件を確認してください。
- **効果音**：`src/audio/se-catalog.js` で `file` が付いている音は [効果音ラボ](https://soundeffect-lab.info/) の素材です。再配布できないため、名前だけを載せています。
- **字幕の自動生成**：`tools/setup-srt.ps1` が sherpa-onnx、ReazonSpeech、Silero VAD などを配布元から取得します。
- **Leap Motion**：Ultraleap のソフトを別に入れると、その中の LeapC.dll を読みます。Ultraleap の利用規約が適用されます。
- **Spout2**：送信は Windows の機能だけで Spout の共有方式に合わせて実装しています。[Spout](https://spout.zeal.co/) のコードや DLL は入っていません。
- **フォント**：PC に入っているものを名前で呼び出します。フォントの利用条件を確認してください。
