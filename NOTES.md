# 專案筆記 (NOTES.md)

## ✅ 已完成事項（2026-12-19）
- 建立專案原型並完成模組化拆分（`index.html`, `css/style.css`, `js/songs.js`, `js/audio.js`, `js/game.js`）。
- 實作公共領域聖誕歌曲（*Jingle Bells*、*We Wish You a Merry Christmas*）精準 BPM 譜面與 Web Audio 合成器。
- 實作「同首歌過關後加速不變調」機制（每關 +0.20x）與多指觸控判定系統。
- 通過 `node --check` 語法檢查，並以 Cloudflare Quick Tunnel 完成手機外網連線實測架構。
- 正式遷移專案至 `D:\Projects\christmas-beat-tap` 並建立 Git / GitHub 專案。
- 新增年齡難度分級（3–5 歲初級 / 5–8 歲中級 / 成人進階）與 2 / 3 / 4 軌道切換，支援幼兒直接點擊方塊與「按住連擊（Hold）」長條。
- 補齊前奏倒數預備拍音效與畫面倒數（4→3→2→1→GO!），修正音畫同步體驗。
- 升級為 PWA（含專屬 App 圖示、`manifest.webmanifest`、`sw.js` Network-First 自動更新快取）並啟用 GitHub Pages。

## 🔜 下一步建議
1. 依實際親子試玩手感微調各年齡層速度與判定窗口參數。
2. 擴充更多無版權兒歌／節慶曲目，或實作「玩家自行選取手機本機 MP3」的進階功能。

## 🪨 踩坑與注意事項
- 校園／辦公網路可能封鎖對外 Port 22（`localhost.run` / `serveo.net` 無法連），測試外網通道時應優先使用走 Port 443 的 `cloudflared`。
- Windows PowerShell 下直接執行 `npx` 會受 `ExecutionPolicy` 阻擋，需改用 `npx.cmd` 或 `npm.cmd`。
