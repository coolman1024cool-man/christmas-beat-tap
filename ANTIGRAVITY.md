# Christmas Beat Tap 專案規範 (ANTIGRAVITY.md)

## 📌 專案定位
手機瀏覽器即開即玩的 HTML5 節奏方塊點擊小遊戲（四軌道）。
核心特色：
- 使用公共領域／無版權音樂（初期以聖誕歌曲為測試示範）。
- 每首歌曲挑戰完畢並達到過關門檻後，**同一首歌加速但不變調**進入下一關。
- 採用純前端 ES Modules（HTML5 Canvas + Web Audio API），無須複雜建置步驟。

## 🧱 技術架構
- `index.html`：手機優先直式介面與 HUD／結算／暫停覆蓋層
- `css/style.css`：防誤觸捲動縮放（`touch-action: none`）與節慶視覺風格
- `js/songs.js`：歌曲 BPM、音符頻率表與精準節拍譜面
- `js/audio.js`：Web Audio API 多聲部合成器與 `AudioContext.currentTime` 排程（加速不變調）
- `js/game.js`：Canvas 繪製迴圈、多指觸控判定（Perfect / Good / Miss）與通關加速狀態機

## ⚠️ 開發注意事項
1. 時間軸基準必須永遠鎖定 `AudioContext.currentTime`，不可改用純 `setInterval` 或幀數累加。
2. 任何商用流行歌曲 MP3 嚴禁直接放入公開儲存庫，後續若要擴充流行歌，優先考慮「玩家本機匯入 MP3（純前端離線運算）」或無版權授權曲庫。
3. 每次收工請同步更新 `NOTES.md`，確認無敏感資料後再 commit & push。
