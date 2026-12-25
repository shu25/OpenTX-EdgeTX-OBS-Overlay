# OpenTX / EdgeTX OBS Overlay (Stick Overlay V6)

ゲームパッド／プロポのスティック入力とボタンを画面上にリアルタイムで可視化する
Electron 製オーバーレイアプリケーションです。OBS での配信・録画や、入力確認に使えます。

## 構成

- `main.js` / `preload.js` — Electron メインプロセス
- `renderer/` — オーバーレイ UI（HTML / CSS / JavaScript）
- `MANUAL_JP.md` — 日本語ユーザーマニュアル（操作・設定の詳細はこちら）
- `vr-steamvr-overlay/` — SteamVR / OpenVR 向けの実験版（詳細は同フォルダの README）

## 実行

```powershell
npm install
npm start
```

## ビルド

```powershell
npm run pack   # electron-builder --dir
npm run dist   # インストーラ生成
```

## 基本操作

- **S キー**: 設定画面の表示／非表示
- **C キー**: クリーンビュー（UI 非表示）の切り替え

プリセット（Mode 2 / Mode 1 / Xbox / PS など）、スティックの色・形状、軌跡表示、
レイアウトなどの設定項目は [MANUAL_JP.md](MANUAL_JP.md) を参照してください。

## OBS ブラウザソース版

単一 HTML ファイル `stick-overlay-obs.html`（背景透過、設定 UI 非表示）を
OBS のブラウザソースとしてそのまま使えます。

1. OBS でソース追加 →「ブラウザ」を選択
2. 「ローカルファイル」にチェックし、`stick-overlay-obs.html` を指定
3. 幅・高さを設定（推奨 800×450。スティック間隔は `spacing` で調整）
4. プロポを接続し、スティックを一度動かすと入力が有効になります
   （ブラウザの Gamepad API の仕様）

再生成: `node scripts/build-obs.js [出力先.html]`

### URL パラメータ

ファイル URL の末尾に `?trail=1&curve=exp` のように付けると設定を上書きできます
（保存はされません）。主なもの:

| パラメータ | 意味 | 例 |
|---|---|---|
| `preset` | `default`(Mode2) / `mode1` / `xbox` / `ps` | `preset=mode1` |
| `scale` / `spacing` / `offset` / `vpos` | レイアウト | `scale=1.2&spacing=40` |
| `stickColor` / `frameColor` / `trailColor` 等 | 色（#なし16進） | `trailColor=00ffff` |
| `labels` / `frame` / `deviceLabel` / `modeLabel` | 表示切替 0/1 | `labels=0` |
| `bg` | 背景色（既定は透過） | `bg=101014` |
| `trail` | 軌跡 ON/OFF | `trail=1` |
| `trailLength` / `trailWidth` | 軌跡の長さ・太さ | `trailLength=40` |
| `curve` | 減衰カーブ `linear`/`ease`(x²)/`exp`(x³) | `curve=exp` |
| `lifetime` | フェード時間 ms（0=長さ連動） | `lifetime=800` |
| `smoothness` | 滑らかさ 0〜1（既定 0.5） | `smoothness=0.9` |
| `glow` | グロー強さ 0〜1（既定 0.3） | `glow=0.5` |
| `taper` | 幅テーパー 0〜1（既定 0.65） | `taper=0.8` |
| `lx` `ly` `rx` `ry` | 軸割り当て | `lx=3&ly=2` |
| `invertLy` / `invertRy` / `deadzone` / `smoothing` | 入力調整 | `deadzone=0.02` |
| `debug` | デバッグ UI 表示（セットアップ用） | `debug=1` |

軌跡の減衰カーブ・フェード時間・滑らかさ・グロー・幅テーパーは
Electron 版の設定画面（軌跡タブ）からも変更できます。

## ライセンス

MIT（`package.json` の記載による）
