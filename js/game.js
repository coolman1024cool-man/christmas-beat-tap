import { SONGS } from './songs.js';
import { RhythmAudioEngine } from './audio.js';

const LANE_COLORS = ['#ef4444', '#10b981', '#fbbf24', '#38bdf8'];
const LANE_KEYS_BY_COUNT = {
  2: ['f', 'j'],
  3: ['d', 'f', 'j'],
  4: ['d', 'f', 'j', 'k'],
};

const DIFFICULTY_PRESETS = {
  kids_3_5: {
    id: 'kids_3_5',
    label: '3–5 歲初級',
    defaultLanes: 2,
    baseSpeed: 0.88,
    speedStep: 0.08,
    baseTravelTime: 1.75,
    hitYRatio: 0.65,
    tileHeightRatio: 0.13,
    tileMinH: 84,
    tileMaxH: 118,
    perfectWindow: 0.2,
    goodWindow: 0.36,
    missThreshold: 0.42,
    allowDirectTileTap: true,
    directTapMaxLeadSec: 0.55,
    mergeFastBeats: true,
    passRatioOverride: 0,
    hideMissText: true,
    showTileIcon: true,
    perfectLabel: '⭐ 太棒了!',
    goodLabel: '👍 很棒!',
  },
  kids_5_8: {
    id: 'kids_5_8',
    label: '5–8 歲中級',
    defaultLanes: 3,
    baseSpeed: 0.92,
    speedStep: 0.12,
    baseTravelTime: 1.65,
    hitYRatio: 0.7,
    tileHeightRatio: 0.105,
    tileMinH: 68,
    tileMaxH: 96,
    perfectWindow: 0.14,
    goodWindow: 0.28,
    missThreshold: 0.32,
    allowDirectTileTap: true,
    directTapMaxLeadSec: 0.45,
    mergeFastBeats: true,
    passRatioOverride: 0.5,
    hideMissText: false,
    showTileIcon: true,
    perfectLabel: '⭐ 太讚了!',
    goodLabel: '✨ 很好!',
  },
  adult: {
    id: 'adult',
    label: '成人進階',
    defaultLanes: 4,
    baseSpeed: 1.0,
    speedStep: 0.2,
    baseTravelTime: 1.45,
    hitYRatio: 0.82,
    tileHeightRatio: 0.085,
    tileMinH: 48,
    tileMaxH: 72,
    perfectWindow: 0.08,
    goodWindow: 0.15,
    missThreshold: 0.17,
    allowDirectTileTap: false,
    directTapMaxLeadSec: 0,
    mergeFastBeats: false,
    passRatioOverride: null,
    hideMissText: false,
    showTileIcon: false,
    perfectLabel: 'PERFECT!',
    goodLabel: 'GOOD',
  },
};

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
    this.difficultyBtns = Array.from(document.querySelectorAll('#difficulty-selector .seg-btn'));
    this.laneBtns = Array.from(document.querySelectorAll('#lane-selector .seg-btn'));
    this.hintKeysEl = document.getElementById('hint-keys');

    // 遊戲狀態與難度設定
    this.state = 'MENU'; // MENU | PLAYING | PAUSED | RESULT
    this.difficultyKey = localStorage.getItem('rhythm_difficulty') || 'adult';
    if (!DIFFICULTY_PRESETS[this.difficultyKey]) this.difficultyKey = 'adult';
    const savedLanes = Number(localStorage.getItem('rhythm_lanes') || DIFFICULTY_PRESETS[this.difficultyKey].defaultLanes);
    this.laneCount = [2, 3, 4].includes(savedLanes) ? savedLanes : 4;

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
    this.heldKeys = new Set();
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

  _getPreset() {
    return DIFFICULTY_PRESETS[this.difficultyKey] || DIFFICULTY_PRESETS.adult;
  }

  _getTravelTime() {
    const preset = this._getPreset();
    return preset.baseTravelTime / Math.pow(this.speed, 0.55);
  }

  _getTileHeight() {
    const preset = this._getPreset();
    return Math.max(preset.tileMinH, Math.min(preset.tileMaxH, this.height * preset.tileHeightRatio));
  }

  /**
   * 依目前難度與軌道數動態生成本關方塊（合併快節奏連音為「按住連擊」長條 + 智慧重排 2/3/4 軌道）
   */
  _buildStageTiles(song, beatDur = 1) {
    const preset = this._getPreset();
    const laneCount = this.laneCount;

    // 1. 若啟用 mergeFastBeats，將間隔 <= 0.55 拍的快速音符群組為一個「按住連擊」長條
    const groups = [];
    for (const t of song.tiles) {
      const lastGroup = groups[groups.length - 1];
      if (
        preset.mergeFastBeats &&
        lastGroup &&
        t.beat - lastGroup[lastGroup.length - 1].beat <= 0.55
      ) {
        lastGroup.push(t);
      } else {
        groups.push([t]);
      }
    }

    let prevMappedLane = -1;
    let prevOrigLane = -1;

    return groups.map((group, idx) => {
      const first = group[0];
      const last = group[group.length - 1];

      let mappedLane = first.lane;
      if (laneCount === 2) {
        mappedLane = first.lane < 2 ? 0 : 1;
        if (first.lane !== prevOrigLane && mappedLane === prevMappedLane) {
          mappedLane = 1 - mappedLane;
        }
      } else if (laneCount === 3) {
        mappedLane = first.lane === 0 ? 0 : first.lane === 3 ? 2 : 1;
        if (first.lane !== prevOrigLane && mappedLane === prevMappedLane) {
          mappedLane = (mappedLane + 1) % 3;
        }
      }

      prevOrigLane = first.lane;
      prevMappedLane = mappedLane;

      const isHold = group.length > 1;
      const subBeats = group.map((g) => ({
        beat: g.beat,
        timeSec: g.beat * beatDur,
        triggered: false,
      }));

      return {
        id: idx,
        lane: mappedLane,
        beat: first.beat,
        endBeat: last.beat,
        timeSec: first.beat * beatDur,
        endTimeSec: last.beat * beatDur,
        isHold,
        subBeats,
        holding: false,
        hit: false,
        missed: false,
      };
    });
  }

  _syncMenuSelectors() {
    for (const btn of this.difficultyBtns) {
      btn.classList.toggle('active', btn.dataset.difficulty === this.difficultyKey);
    }
    for (const btn of this.laneBtns) {
      btn.classList.toggle('active', Number(btn.dataset.lanes) === this.laneCount);
    }
    const keys = (LANE_KEYS_BY_COUNT[this.laneCount] || LANE_KEYS_BY_COUNT[4]).map((k) => k.toUpperCase());
    this.hintKeysEl.textContent = `支援手機多指觸控（電腦鍵盤：${keys.join(' / ')}）`;
  }

  _renderSongList() {
    const preset = this._getPreset();
    this.songListEl.innerHTML = '';
    for (const song of SONGS) {
      const stageTiles = this._buildStageTiles(song);
      const effectiveBpm = Math.round(song.bpm * preset.baseSpeed);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'song-card';
      card.innerHTML = `
        <div class="song-info">
          <h3>${song.title}</h3>
          <p>${song.subtitle} · ${effectiveBpm} BPM (${preset.baseSpeed.toFixed(2)}x) · ${stageTiles.length} 個方塊</p>
        </div>
        <span class="song-play-pill">開始挑戰</span>
      `;
      card.addEventListener('click', () => this.startNewRun(song));
      this.songListEl.appendChild(card);
    }
  }

  _initUI() {
    this._syncMenuSelectors();
    this._renderSongList();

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

    // 難度與軌道數切換
    for (const btn of this.difficultyBtns) {
      btn.addEventListener('click', () => {
        const nextDiff = btn.dataset.difficulty;
        if (!DIFFICULTY_PRESETS[nextDiff]) return;
        this.difficultyKey = nextDiff;
        this.laneCount = DIFFICULTY_PRESETS[nextDiff].defaultLanes;
        localStorage.setItem('rhythm_difficulty', this.difficultyKey);
        localStorage.setItem('rhythm_lanes', String(this.laneCount));
        this._syncMenuSelectors();
        this._renderSongList();
      });
    }

    for (const btn of this.laneBtns) {
      btn.addEventListener('click', () => {
        const nextLanes = Number(btn.dataset.lanes);
        if (![2, 3, 4].includes(nextLanes)) return;
        this.laneCount = nextLanes;
        localStorage.setItem('rhythm_lanes', String(this.laneCount));
        this._syncMenuSelectors();
      });
    }

    // 多點觸控與滑鼠統一使用 Pointer Events
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'PLAYING') return;
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const lane = Math.min(this.laneCount - 1, Math.max(0, Math.floor((x / rect.width) * this.laneCount)));
      this.activePointers.set(e.pointerId, lane);
      this._triggerLaneHit(lane, y);
    });

    const releasePointer = (e) => {
      this.activePointers.delete(e.pointerId);
    };
    this.canvas.addEventListener('pointerup', releasePointer);
    this.canvas.addEventListener('pointercancel', releasePointer);

    // 電腦鍵盤測試支援（依軌道數對應按鍵）
    window.addEventListener('keydown', (e) => {
      if (this.state !== 'PLAYING' || e.repeat) return;
      const laneKeys = LANE_KEYS_BY_COUNT[this.laneCount] || LANE_KEYS_BY_COUNT[4];
      const idx = laneKeys.indexOf(e.key.toLowerCase());
      if (idx !== -1) {
        this.heldKeys.add(idx);
        this._triggerLaneHit(idx, null);
      }
    });

    window.addEventListener('keyup', (e) => {
      const laneKeys = LANE_KEYS_BY_COUNT[this.laneCount] || LANE_KEYS_BY_COUNT[4];
      const idx = laneKeys.indexOf(e.key.toLowerCase());
      if (idx !== -1) {
        this.heldKeys.delete(idx);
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
    const preset = this._getPreset();
    this.speed = Number((preset.baseSpeed + (this.stage - 1) * preset.speedStep).toFixed(2));
    const song = this.currentSong;

    const beatDur = 60 / (song.bpm * this.speed);
    this.tiles = this._buildStageTiles(song, beatDur);

    const passRatio = preset.passRatioOverride !== null ? preset.passRatioOverride : song.passRatio;
    this.score = 0;
    this.targetScore = Math.round(this.tiles.length * 100 * passRatio);
    this.combo = 0;
    this.maxCombo = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.floatingTexts = [];
    this.particles = [];
    this.laneFlash = Array(this.laneCount).fill(0);
    this.activePointers.clear();
    this.heldKeys.clear();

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

  _isLaneHeld(lane) {
    if (this.heldKeys.has(lane)) return true;
    for (const activeLane of this.activePointers.values()) {
      if (activeLane === lane) return true;
    }
    return false;
  }

  _awardHit(lane, isPerfect, hitYPos) {
    const preset = this._getPreset();
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const comboBonus = Math.min(50, Math.floor(this.combo / 5) * 10);
    if (isPerfect) {
      this.perfectCount += 1;
      this.score += 100 + comboBonus;
      this._spawnJudgment(preset.perfectLabel, lane, '#fde047', hitYPos);
    } else {
      this.goodCount += 1;
      this.score += 60 + Math.floor(comboBonus * 0.5);
      this._spawnJudgment(preset.goodLabel, lane, '#34d399', hitYPos);
    }

    this._spawnHitParticles(lane, hitYPos);
    this.audio.playHitFeedback(isPerfect);
    if (navigator.vibrate) {
      navigator.vibrate(12);
    }
  }

  _triggerLaneHit(lane, pointerY = null) {
    this.laneFlash[lane] = 1.0;
    const preset = this._getPreset();
    const songTime = this.audio.getCurrentSongTime() - this.offsetSec;
    const hitY = this.height * preset.hitYRatio;
    const travelTime = this._getTravelTime();
    const tileH = this._getTileHeight();

    // 若該軌道已有正在按住連擊的 Hold 方塊，快速連點也能觸發下一個未觸發的子音符
    for (const tile of this.tiles) {
      if (tile.lane !== lane || tile.hit || tile.missed || !tile.isHold) continue;
      if (songTime >= tile.timeSec - preset.goodWindow && songTime <= tile.endTimeSec + preset.goodWindow) {
        tile.holding = true;
        const nextSub = tile.subBeats.find((s) => !s.triggered);
        if (nextSub && songTime >= nextSub.timeSec - preset.goodWindow) {
          nextSub.triggered = true;
          this._awardHit(lane, true, hitY);
          if (tile.subBeats.every((s) => s.triggered)) {
            tile.hit = true;
          }
          return;
        }
      }
    }

    // 1. 優先尋找該軌道在時間判定窗內且最接近判定線的方塊
    let targetTile = null;
    let minAbsDiff = Infinity;
    let hitYPos = hitY;

    for (const tile of this.tiles) {
      if (tile.lane !== lane || tile.hit || tile.missed) continue;
      const diff = Math.abs(tile.timeSec - songTime);
      if (diff <= preset.goodWindow && diff < minAbsDiff) {
        minAbsDiff = diff;
        targetTile = tile;
      }
    }

    // 2. 幼兒／兒童模式：若方塊已接近下方（directTapMaxLeadSec 內）且直接點中方塊本體，也立刻命中
    let directTapHit = false;
    if (!targetTile && preset.allowDirectTileTap && pointerY !== null) {
      let bestDist = Infinity;
      for (const tile of this.tiles) {
        if (tile.lane !== lane || tile.hit || tile.missed) continue;
        const timeUntilHit = tile.timeSec - songTime;
        if (timeUntilHit > preset.directTapMaxLeadSec || timeUntilHit < -preset.missThreshold) continue;

        const progress = 1 - timeUntilHit / travelTime;
        const tileY = progress * hitY - tileH / 2;
        const pad = 26;
        if (pointerY >= tileY - pad && pointerY <= tileY + tileH + pad) {
          const centerDist = Math.abs(pointerY - (tileY + tileH / 2));
          if (centerDist < bestDist) {
            bestDist = centerDist;
            targetTile = tile;
            hitYPos = tileY + tileH / 2;
            directTapHit = true;
          }
        }
      }
    }

    if (!targetTile) return;

    if (targetTile.isHold) {
      targetTile.holding = true;
      targetTile.subBeats[0].triggered = true;
      this._awardHit(lane, true, hitYPos);
      if (targetTile.subBeats.every((s) => s.triggered)) {
        targetTile.hit = true;
      }
      return;
    }

    targetTile.hit = true;
    const isPerfect = directTapHit
      ? this.difficultyKey === 'kids_3_5'
      : minAbsDiff <= preset.perfectWindow;

    this._awardHit(lane, isPerfect, hitYPos);
  }

  _spawnJudgment(text, lane, color, customY = null) {
    const laneW = this.width / this.laneCount;
    const hitY = customY !== null ? customY : this.height * this._getPreset().hitYRatio;
    this.floatingTexts.push({
      text,
      x: lane * laneW + laneW / 2,
      y: Math.max(70, hitY - 40),
      color,
      life: 1.0,
    });
  }

  _spawnHitParticles(lane, customY = null) {
    const laneW = this.width / this.laneCount;
    const cx = lane * laneW + laneW / 2;
    const cy = customY !== null ? customY : this.height * this._getPreset().hitYRatio;
    const color = LANE_COLORS[lane % LANE_COLORS.length];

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

    const preset = this._getPreset();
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
      badge.textContent = `✨ 第 ${this.stage} 關通過（${preset.label}）`;
      badge.className = 'festive-tag success';
      title.textContent = this.difficultyKey === 'kids_3_5' ? '好棒！過關囉！' : '恭喜過關！';
      const nextSpeed = (preset.baseSpeed + this.stage * preset.speedStep).toFixed(2);
      desc.textContent = `準備好挑戰第 ${this.stage + 1} 關了嗎？同一首歌將以 ${nextSpeed}x 速度（維持原音調）登場！`;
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

    const preset = this._getPreset();
    const laneCount = this.laneCount;
    const laneW = w / laneCount;
    const hitY = h * preset.hitYRatio;

    // 2. 軌道底色與點擊閃光
    for (let i = 0; i < laneCount; i++) {
      const laneColor = LANE_COLORS[i % LANE_COLORS.length];
      if (this.laneFlash[i] > 0.01) {
        ctx.fillStyle = `${laneColor}33`;
        ctx.fillRect(i * laneW, 0, laneW, h);
        this.laneFlash[i] *= 0.86;
      }

      if (i > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(i * laneW, 0);
        ctx.lineTo(i * laneW, h);
        ctx.stroke();
      }
    }

    // 3. 判定線與各軌道觸控提示區
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, hitY);
    ctx.lineTo(w, hitY);
    ctx.stroke();

    for (let i = 0; i < laneCount; i++) {
      const cx = i * laneW + laneW / 2;
      const laneColor = LANE_COLORS[i % LANE_COLORS.length];
      const radius = Math.min(34, laneW * 0.28);
      ctx.fillStyle = `${laneColor}1a`;
      ctx.beginPath();
      ctx.arc(cx, hitY, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `${laneColor}bb`;
      ctx.lineWidth = 2.5;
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

    const travelTime = this._getTravelTime();
    const tileH = this._getTileHeight();
    const tilePad = laneCount === 2 ? 12 : 7;

    // 4. 更新與繪製節奏方塊（含 Hold 按住連擊長條）
    for (const tile of this.tiles) {
      if (tile.hit) continue;
      const timeUntilHit = tile.timeSec - songTime;
      const endTimeUntilHit = tile.endTimeSec - songTime;

      // 若是 Hold 長條且玩家正在按住該軌道，自動依節拍觸發所有子音符
      if (tile.isHold && tile.holding) {
        if (this._isLaneHeld(tile.lane)) {
          this.laneFlash[tile.lane] = 0.55;
          for (const sub of tile.subBeats) {
            if (!sub.triggered && songTime >= sub.timeSec - 0.04) {
              sub.triggered = true;
              this._awardHit(tile.lane, true, hitY);
            }
          }
          if (tile.subBeats.every((s) => s.triggered)) {
            tile.hit = true;
            continue;
          }
        } else {
          tile.holding = false;
        }
      }

      if (!tile.missed && endTimeUntilHit < -preset.missThreshold) {
        tile.missed = true;
        this.missCount += 1;
        this.combo = 0;
        if (!preset.hideMissText) {
          this._spawnJudgment('MISS', tile.lane, '#f87171', hitY);
        }
      }

      if (tile.missed && endTimeUntilHit < -0.5) continue;
      if (timeUntilHit > travelTime + 0.2) continue;

      const headProgress = 1 - timeUntilHit / travelTime;
      const headY = headProgress * hitY - tileH / 2;
      const x = tile.lane * laneW + tilePad;
      const tw = laneW - tilePad * 2;
      const laneColor = LANE_COLORS[tile.lane % LANE_COLORS.length];

      ctx.save();
      ctx.globalAlpha = tile.missed ? 0.28 : 1.0;

      if (tile.isHold) {
        const tailProgress = 1 - endTimeUntilHit / travelTime;
        const tailY = tailProgress * hitY - tileH / 2;
        const topY = Math.min(tailY, headY);
        const totalH = Math.max(tileH, headY + tileH - topY);

        // 長條主體
        ctx.fillStyle = tile.holding ? '#fde047' : laneColor;
        ctx.beginPath();
        ctx.roundRect(x, topY, tw, totalH, 14);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 每個子音符節拍亮點
        for (const sub of tile.subBeats) {
          const subProgress = 1 - (sub.timeSec - songTime) / travelTime;
          const subCy = subProgress * hitY;
          ctx.fillStyle = sub.triggered ? 'rgba(255, 255, 255, 0.35)' : '#ffffff';
          ctx.beginPath();
          ctx.arc(x + tw / 2, subCy, 7, 0, Math.PI * 2);
          ctx.fill();
        }

        // 按住連擊提示文字
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 13px sans-serif';
        ctx.fillText('按住連擊', x + tw / 2, headY + tileH / 2);
      } else {
        ctx.fillStyle = laneColor;
        ctx.beginPath();
        ctx.roundRect(x, headY, tw, tileH, 14);
        ctx.fill();

        // 方塊高光飾條
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.roundRect(x + 5, headY + 5, tw - 10, 12, 6);
        ctx.fill();

        if (preset.showTileIcon) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `700 ${Math.round(tileH * 0.36)}px sans-serif`;
          ctx.fillText('★', x + tw / 2, headY + tileH / 2 + 2);
        }
      }
      ctx.restore();
    }

    // 4.5 前奏倒數視覺提示（Lead-in 期間）
    if (songTime < 0) {
      const beatsLeft = Math.ceil(-songTime / beatDur);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.36, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = '900 44px sans-serif';
      ctx.fillText(String(beatsLeft), w / 2, h * 0.36 - 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('聽前奏準備', w / 2, h * 0.36 + 32);
      ctx.restore();
    } else if (songTime < 0.55) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - songTime / 0.55);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#34d399';
      ctx.font = '900 34px sans-serif';
      ctx.fillText('GO! 🎵', w / 2, h * 0.36);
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
