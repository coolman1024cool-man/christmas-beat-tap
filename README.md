# Christmas Beat Tap (聖誕節奏方塊)

一款專為手機瀏覽器設計的 HTML5 節奏方塊點擊小遊戲。

## ✨ 目前功能
- **四軌道多指觸控**：支援手機觸控與電腦鍵盤（`D` / `F` / `J` / `K`）操作。
- **加速不變調音訊引擎**：透過 Web Audio API 多聲部合成器，通關後同首歌速度遞增（`1.00x → 1.20x → 1.40x...`），但維持原本音高不變調。
- **公共領域示範曲目**：
  - *Jingle Bells*（128 BPM）
  - *We Wish You a Merry Christmas*（138 BPM）
- **藍牙耳機節奏微調**：支援 `-150ms ~ +150ms` 延遲校正。

## 🚀 本機執行方式
```bash
python -m http.server 8765
```
開啟瀏覽器前往 `http://localhost:8765` 即可遊玩。
