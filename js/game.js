import { SONGS } from './songs.js';
import { RhythmAudioEngine } from './audio.js';

const LANE_COUNT = 4;
const LANE_COLORS = ['#ef4444', '#10b981', '#fbbf24', '#38bdf8'];
const LANE_KEYS = ['d', 'f', 'j', 'k'];

const PERFECT_WINDOW = 0.08; // ±80ms
const GOOD_WINDOW = 0.15;    // ±150ms
const MISS_THRESHOLD = 0.17; // 超過判定線 170ms 視為 Miss

class RhythmGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new RhythmAudioEngine();

    // UI 元素
    this.hud = document.getElementById('hud');
    this.hudStage = document.getElementById('hud-stage');
    this.hudSpeed = document.getElementById('hud-speed');
    this.hudScore = document.getElementById('hud-score');
    this.hudTarget = document.getElementById('hud-target');
    this.scoreProgress = document.getElementById('score-progress');
    this.songProgress = document.getElementById('song-progress');

    this.screenMenu = document.getElementById('screen-menu');
    this.screenResult = document.getElementById('screen-result');
    this.screenPause = document.getElementById('screen-pause');

    this.songListEl = document.getElementById('song-list');
    this.offsetSlider = document.getElementById('offset-slider');
    this.offsetValueEl = document.getElementById('offset-value');

    // 遊戲狀態
    this.state = 'MENU'; // MENU | PLAYING | PAUSED | RESULT
    this.currentSong = null;
    this.stage = 1;
    this.speed = 1.0;
    this.offsetSec = 0;

    this.tiles = [];
    this.score = 0;
    this.targetScore = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;

    // 視覺回饋特效
    this.laneFlash = [0, 0, 0, 0];
    this.activePointers = new Map();
    this.floatingTexts = [];
    this.particles = [];
    this.snowflakes = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.4,
      v: 0.04 + Math.random() * 0.07,
    }));

    this.width = 0;
    this.height = 0;
    this.rafId = null;

    this._initUI();
    this._bindEvents();
    this._resize();
    this._renderLoop();
  }

  _initUI() {
    this.songListEl.innerHTML = '';
    for (const song of SONGS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'song-card';
      card.innerHTML = `
        <div class="song-info">
          <h3>${song.title}</h3>
          <p>${song.subtitle} · ${song.bpm} BPM · ${song.tiles.length} 個節奏方塊</p>
        </div>
        <span class="song-play-pill">開始挑戰</span>
      `;
      card.addEventListener('click', () => this.startNewRun(song));
      this.songListEl.appendChild(card);
    }

    const savedOffset = Number(localStorage.getItem('rhythm_offset_ms') || 0);
    this.offsetSlider.value = String(savedOffset);
    this.offsetSec = savedOffset / 1000;
    this.offsetValueEl.textContent = `${savedOffset} ms`;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    this.offsetSlider.addEventListener('input', (e) => {
      const ms = Number(e.target.value);
      this.offsetSec = ms / 1000;
      this.offsetValueEl.textContent = `${ms} ms`;
      localStorage.setItem('rhythm_offset_ms', String(ms));
    });

    // 多點觸控與滑鼠統一使用 Pointer Events
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'PLAYING') return;
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const lane = Math.min(LANE_COUNT - 1, Math.max(0, Math.floor((x / rect.width) * LANE_COUNT)));
      this.activePointers.set(e.pointerId, lane);
      this._triggerLaneHit(lane);
    });

    const releasePointer = (e) => {
      this.activePointers.delete(e.pointerId);
    };
    this.canvas.addEventListener('pointerup', releasePointer);
    this.canvas.addEventListener('pointercancel', releasePointer);

    // 電腦鍵盤測試支援 (D / F / J / K)
    window.addEventListener('keydown', (e) => {
      if (this.state !== 'PLAYING' || e.repeat) return;
      const idx = LANE_KEYS.indexOf(e.key.toLowerCase());
      if (idx !== -1) {
        this._triggerLaneHit(idx);
      }
    });

    // 按鈕事件
    document.getElementById('btn-pause').addEventListener('click', () => this.pauseGame());
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
    document.getElementById('btn-pause-retry').addEventListener('click', () => this.startStage());
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.showMenu());

    document.getElementById('btn-next-stage').addEventListener('click', () => {
      this.stage += 1;
      this.startStage();
    });
    document.getElementById('btn-retry-stage').addEventListener('click', () => this.startStage());
    document.getElementById('btn-back-menu').addEventListener('click', () => this.showMenu());
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  async startNewRun(song) {
    await this.audio.unlock();
    this.currentSong = song;
    this.stage = 1;
    this.startStage();
  }

  async startStage() {
    await this.audio.unlock();
    this.speed = Number((1 + (this.stage - 1) * 0.2).toFixed(2));
    const song = this.currentSong;

    this.score = 0;
    this.targetScore = Math.round(song.tiles.length * 100 * song.passRatio);
    this.combo = 0;
    this.maxCombo = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.floatingTexts = [];
    this.particles = [];
    this.laneFlash = [0, 0, 0, 0];

    const beatDur = 60 / (song.bpm * this.speed);
    this.tiles = song.tiles.map((t) => ({
      ...t,
      timeSec: t.beat * beatDur,
      hit: false,
      missed: false,
    }));

    this.state = 'PLAYING';
    this.screenMenu.classList.add('hidden');
    this.screenResult.classList.add('hidden');
    this.screenPause.classList.add('hidden');
    this.hud.classList.remove('hidden');

    this._updateHUD(0);
    this.audio.start(song, this.speed);
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.audio.pause();
    this.screenPause.classList.remove('hidden');
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.screenPause.classList.add('hidden');
    this.audio.resume();
  }

  showMenu() {
    this.audio.stop();
    this.state = 'MENU';
    this.hud.classList.add('hidden');
    this.screenPause.classList.add('hidden');
    this.screenResult.classList.add('hidden');
    this.screenMenu.classList.remove('hidden');
  }

  _triggerLaneHit(lane) {
    this.laneFlash[lane] = 1.0;
    const songTime = this.audio.getCurrentSongTime() - this.offsetSec;

    // 尋找該軌道尚未處理且最接近判定線的方塊
    let targetTile = null;
    let minAbsDiff = Infinity;

    for (const tile of this.tiles) {
      if (tile.lane !== lane || tile.hit || tile.missed) continue;
      const diff = Math.abs(tile.timeSec - songTime);
      if (diff <= GOOD_WINDOW && diff < minAbsDiff) {
        minAbsDiff = diff;
        targetTile = tile;
      }
    }

    if (!targetTile) return;

    targetTile.hit = true;
    const isPerfect = minAbsDiff <= PERFECT_WINDOW;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const comboBonus = Math.min(50, Math.floor(this.combo / 5) * 10);
    if (isPerfect) {
      this.perfectCount += 1;
      this.score += 100 + comboBonus;
      this._spawnJudgment('PERFECT!', lane, '#fde047');
    } else {
      this.goodCount += 1;
      this.score += 60 + Math.floor(comboBonus * 0.5);
      this._spawnJudgment('GOOD', lane, '#34d399');
    }

    this._spawnHitParticles(lane);
    this.audio.playHitFeedback(isPerfect);
    if (navigator.vibrate) {
      navigator.vibrate(12);
    }
  }

  _spawnJudgment(text, lane, color) {
    const laneW = this.width / LANE_COUNT;
    const hitY = this.height * 0.82;
    this.floatingTexts.push({
      text,
      x: lane * laneW + laneW / 2,
      y: hitY - 40,
      color,
      life: 1.0,
    });
  }

  _spawnHitParticles(lane) {
    const laneW = this.width / LANE_COUNT;
    const cx = lane * laneW + laneW / 2;
    const cy = this.height * 0.82;
    const color = LANE_COLORS[lane];

    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 40,
        r: 2.5 + Math.random() * 3,
        color,
        life: 1.0,
      });
    }
  }

  _finishStage() {
    this.audio.stop();
    this.state = 'RESULT';
    this.hud.classList.add('hidden');

    const passed = this.score >= this.targetScore;
    const totalJudged = this.perfectCount + this.goodCount + this.missCount;
    const acc = totalJudged > 0
      ? Math.round(((this.perfectCount + this.goodCount * 0.6) / totalJudged) * 100)
      : 0;

    const badge = document.getElementById('result-badge');
    const title = document.getElementById('result-title');
    const desc = document.getElementById('result-desc');
    const nextBtn = document.getElementById('btn-next-stage');

    if (passed) {
      badge.textContent = `✨ 第 ${this.stage} 關通過`;
      badge.className = 'festive-tag success';
      title.textContent = '恭喜過關！';
      const nextSpeed = (1 + this.stage * 0.2).toFixed(2);
      desc.textContent = `準備好挑戰第 ${this.stage + 1} 關了嗎？同一首歌將以 ${nextSpeed}x 速度（維持原音調）加速登場！`;
      nextBtn.textContent = `挑戰下一關 (${nextSpeed}x 加速)`;
      nextBtn.classList.remove('hidden');
    } else {
      badge.textContent = `❄️ 第 ${this.stage} 關未達標`;
      badge.className = 'festive-tag';
      title.textContent = '差一點就過關了！';
      desc.textContent = `積分需達到 ${this.targetScore} 分才能解鎖加速關卡，再試一次吧！`;
      nextBtn.classList.add('hidden');
    }

    document.getElementById('stat-score').textContent = String(this.score);
    document.getElementById('stat-target').textContent = String(this.targetScore);
    document.getElementById('stat-combo').textContent = String(this.maxCombo);
    document.getElementById('stat-acc').textContent = `${acc}%`;

    this.screenResult.classList.remove('hidden');
  }

  _updateHUD(songProgressRatio) {
    this.hudStage.textContent = `第 ${this.stage} 關`;
    this.hudSpeed.textContent = `${this.speed.toFixed(2)}x`;
    this.hudScore.textContent = String(this.score);
    this.hudTarget.textContent = String(this.targetScore);

    const scoreRatio = Math.min(100, (this.score / Math.max(1, this.targetScore)) * 100);
    this.scoreProgress.style.width = `${scoreRatio}%`;
    this.songProgress.style.width = `${Math.max(0, Math.min(100, songProgressRatio * 100))}%`;
  }

  _renderLoop() {
    this._updateAndDraw();
    this.rafId = requestAnimationFrame(() => this._renderLoop());
  }

  _updateAndDraw() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1. 背景雪花飄落
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (const s of this.snowflakes) {
      s.y += s.v * 0.016;
      if (s.y > 1) {
        s.y = -0.02;
        s.x = Math.random();
      }
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const laneW = w / LANE_COUNT;
    const hitY = h * 0.82;

    // 2. 四條軌道底色與點擊閃光
    for (let i = 0; i < LANE_COUNT; i++) {
      if (this.laneFlash[i] > 0.01) {
        ctx.fillStyle = `${LANE_COLORS[i]}33`;
        ctx.fillRect(i * laneW, 0, laneW, h);
        this.laneFlash[i] *= 0.86;
      }

      if (i > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(i * laneW, 0);
        ctx.lineTo(i * laneW, h);
        ctx.stroke();
      }
    }

    // 3. 判定線
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, hitY);
    ctx.lineTo(w, hitY);
    ctx.stroke();

    // 軌道底部圓形觸控區提示
    for (let i = 0; i < LANE_COUNT; i++) {
      const cx = i * laneW + laneW / 2;
      ctx.strokeStyle = `${LANE_COLORS[i]}aa`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, hitY, Math.min(26, laneW * 0.28), 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.state !== 'PLAYING') return;

    const song = this.currentSong;
    const beatDur = 60 / (song.bpm * this.speed);
    const totalSongSec = song.totalBeats * beatDur;
    const songTime = this.audio.getCurrentSongTime() - this.offsetSec;

    // 檢查歌曲是否播放完畢
    if (songTime >= totalSongSec + 0.9) {
      this._finishStage();
      return;
    }

    this._updateHUD(songTime / totalSongSec);

    // 視覺下落時間：1.0x 時從頂部掉到判定線約 1.45 秒，加速時略微加快但保持可讀性
    const travelTime = 1.45 / Math.pow(this.speed, 0.55);
    const tileH = Math.max(48, Math.min(72, h * 0.085));
    const tilePad = 6;

    // 4. 更新與繪製節奏方塊
    for (const tile of this.tiles) {
      if (tile.hit) continue;
      const timeUntilHit = tile.timeSec - songTime;

      if (!tile.missed && timeUntilHit < -MISS_THRESHOLD) {
        tile.missed = true;
        this.missCount += 1;
        this.combo = 0;
        this._spawnJudgment('MISS', tile.lane, '#f87171');
      }

      if (tile.missed && timeUntilHit < -0.5) continue;
      if (timeUntilHit > travelTime + 0.2) continue;

      const progress = 1 - timeUntilHit / travelTime;
      const y = progress * hitY - tileH / 2;
      const x = tile.lane * laneW + tilePad;
      const tw = laneW - tilePad * 2;

      ctx.save();
      ctx.globalAlpha = tile.missed ? 0.35 : 1.0;
      ctx.fillStyle = LANE_COLORS[tile.lane];
      ctx.beginPath();
      ctx.roundRect(x, y, tw, tileH, 12);
      ctx.fill();

      // 方塊高光飾條
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 4, tw - 8, 10, 6);
      ctx.fill();
      ctx.restore();
    }

    // 5. 繪製連擊數 (Combo)
    if (this.combo >= 2) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = '800 38px sans-serif';
      ctx.fillText(`${this.combo}`, w / 2, h * 0.3);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('COMBO', w / 2, h * 0.3 + 20);
      ctx.restore();
    }

    // 6. 擊中粒子特效
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      p.vy += 260 * 0.016;
      p.life -= 0.04;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. 浮動判定文字
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.9;
      ft.life -= 0.035;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = ft.life;
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.font = '800 18px sans-serif';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RhythmGame();
});
