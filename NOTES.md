# 專案筆記 (NOTES.md)

## ✅ 已完成事項（2026-12-19）
- 建立專案原型並完成模組化拆分（`index.html`, `css/style.css`, `js/songs.js`, `js/audio.js`, `js/game.js`）。
- 實作公共領域聖誕歌曲（*Jingle Bells*、*We Wish You a Merry Christmas*）精準 BPM 譜面與 Web Audio 合成器。
- 實作「同首歌過關後加速不變調」機制（每關 +0.20x）與多指觸控判定系統。
- 通過 `node --check` 語法檢查，並以 Cloudflare Quick Tunnel 完成手機外網連線實測架構。
- 正式遷移專案至 `D:\Projects\christmas-beat-tap` 並建立 Git / GitHub 私有專案。

## 🔜 下一步建議
1. 若要啟用免費 GitHub Pages 讓手機隨時免開電腦試玩，可將 GitHub Repo 轉為 Public（或升級 GitHub 方案），再於 Settings → Pages 啟用 `main` 分支部署。
2. 根據手機實測手感微調判定窗口（`PERFECT_WINDOW` / `GOOD_WINDOW`）與方塊下落速度。
3. 擴充更多曲風（例如 Synth-Pop / EDM 節奏曲），或實作「玩家自行選取手機本機 MP3」的進階功能。

## 🪨 踩坑與注意事項
- 校園／辦公網路可能封鎖對外 Port 22（`localhost.run` / `serveo.net` 無法連），測試外網通道時應優先使用走 Port 443 的 `cloudflared`。
- Windows PowerShell 下直接執行 `npx` 會受 `ExecutionPolicy` 阻擋，需改用 `npx.cmd` 或 `npm.cmd`。
