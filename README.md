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

## ライセンス

MIT（`package.json` の記載による）
