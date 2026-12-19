import { NOTE_FREQ } from './songs.js';

/**
 * Web Audio API 多聲部合成器與高精度排程引擎
 * 特點：透過調整拍長來加速（Playback Speed），音符頻率（Hz）維持不變，達成「加速不變調」。
 */
export class RhythmAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;

    this.song = null;
    this.speed = 1.0;
    this.isPlaying = false;
    this.isPaused = false;

    this.songStartAudioTime = 0; // Beat 0 對應的 AudioContext 時間
    this.pausedSongTime = 0;

    this.melodyIdx = 0;
    this.bassIdx = 0;
    this.drumIdx = 0;
    this.scheduleTimer = null;
  }

  /**
   * 必須在使用者點擊互動時呼叫，以解鎖手機瀏覽器（iOS/Android）音訊限制
   */
  async unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.7;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  _createNoiseBuffer() {
    const bufferSize = this.ctx.sampleRate * 0.25;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  getBeatDuration() {
    return 60 / (this.song.bpm * this.speed);
  }

  /**
   * 取得目前歌曲播放進度（秒，相對於 Beat 0；Lead-in 期間為負值）
   */
  getCurrentSongTime() {
    if (!this.ctx) return 0;
    if (this.isPaused) return this.pausedSongTime;
    return this.ctx.currentTime - this.songStartAudioTime;
  }

  start(song, speed = 1.0) {
    this.stop();
    this.song = song;
    this.speed = speed;
    this.isPlaying = true;
    this.isPaused = false;

    this.melodyIdx = 0;
    this.bassIdx = 0;
    this.drumIdx = 0;

    const leadInSeconds = song.leadInBeats * this.getBeatDuration();
    this.songStartAudioTime = this.ctx.currentTime + leadInSeconds;

    // 排程前奏預備拍（4、3、2、1 節拍提示音，讓玩家知道何時開始）
    const beatDur = this.getBeatDuration();
    for (let i = 0; i < song.leadInBeats; i++) {
      const clickTime = this.ctx.currentTime + i * beatDur;
      const isLastCountIn = i === song.leadInBeats - 1;
      this._playCountInClick(clickTime, isLastCountIn);
    }

    this.scheduleTimer = setInterval(() => this._scheduler(), 25);
  }

  _playCountInClick(time, isAccent) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 987.77 : 659.25, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(isAccent ? 0.28 : 0.18, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.09);
  }

  pause() {
    if (!this.isPlaying || this.isPaused) return;
    this.pausedSongTime = this.getCurrentSongTime();
    this.isPaused = true;
    clearInterval(this.scheduleTimer);
    this.scheduleTimer = null;
  }

  resume() {
    if (!this.isPlaying || !this.isPaused) return;
    this.songStartAudioTime = this.ctx.currentTime - this.pausedSongTime;
    this.isPaused = false;
    this.scheduleTimer = setInterval(() => this._scheduler(), 25);
  }

  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
  }

  _scheduler() {
    if (!this.isPlaying || this.isPaused || !this.ctx) return;

    const lookAhead = 0.14; // 預先排程 140ms 內的音符，確保零卡頓
    const beatDur = this.getBeatDuration();
    const horizon = this.ctx.currentTime + lookAhead;

    while (this.melodyIdx < this.song.melody.length) {
      const m = this.song.melody[this.melodyIdx];
      const t = this.songStartAudioTime + m.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playBellLead(NOTE_FREQ[m.note], t, m.dur * beatDur);
      }
      this.melodyIdx++;
    }

    while (this.bassIdx < this.song.bass.length) {
      const b = this.song.bass[this.bassIdx];
      const t = this.songStartAudioTime + b.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playBass(NOTE_FREQ[b.note], t, b.dur * beatDur);
      }
      this.bassIdx++;
    }

    while (this.drumIdx < this.song.drums.length) {
      const d = this.song.drums[this.drumIdx];
      const t = this.songStartAudioTime + d.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playDrum(d.type, t);
      }
      this.drumIdx++;
    }
  }

  _playBellLead(freq, time, dur) {
    if (!freq) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time); // 泛音讓音色像聖誕鐘琴

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.22, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.28, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.08, dur));

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  _playBass(freq, time, dur) {
    if (!freq) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.24, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.08, dur));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  _playDrum(type, time) {
    if (type === 'kick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.frequency.setValueAtTime(135, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      gain.gain.setValueAtTime(0.45, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.16);
    } else if (type === 'snare') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.12);
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6500;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.06, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.05);
    }
  }

  /**
   * 玩家擊中或漏接時的即時回饋音效
   */
  playHitFeedback(isPerfect) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isPerfect ? 1046.5 : 880, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}
