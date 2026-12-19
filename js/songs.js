/**
 * 公共領域聖誕歌曲資料庫與精準 BPM 節奏譜面
 * 音符頻率表（標準十二平均律 Hz），確保加速時「只加快節奏、音調完全不變」。
 */

export const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
};

/**
 * 將音高對應至合適的 4 軌道（0~3），並避免連續同軌道造成單指過勞（依需求可微調）
 */
function buildNotes(rawMelody, bassPattern, totalBeats, beatsPerBar) {
  const melody = rawMelody.map(([beat, note, dur, lane]) => ({
    beat,
    note,
    dur,
    lane,
  }));

  const bass = [];
  for (let barStart = 0; barStart < totalBeats; barStart += beatsPerBar) {
    for (const [offset, note, dur] of bassPattern(barStart / beatsPerBar)) {
      if (barStart + offset < totalBeats) {
        bass.push({ beat: barStart + offset, note, dur });
      }
    }
  }

  const drums = [];
  for (let b = 0; b < totalBeats; b += 0.5) {
    const inBar = b % beatsPerBar;
    if (inBar === 0) {
      drums.push({ beat: b, type: 'kick' });
    } else if (beatsPerBar === 4 && inBar === 2) {
      drums.push({ beat: b, type: 'snare' });
    } else if (beatsPerBar === 3 && (inBar === 1 || inBar === 2)) {
      drums.push({ beat: b, type: 'hihat' });
    } else if (inBar % 1 === 0) {
      drums.push({ beat: b, type: 'hihat' });
    }
  }

  // 互動方塊直接對齊主旋律節拍點，讓玩家按下去時真正踩在旋律與鼓點上
  const tiles = melody.map((m, idx) => ({
    id: idx,
    beat: m.beat,
    lane: m.lane,
    note: m.note,
  }));

  return { melody, bass, drums, tiles };
}

// 1. Jingle Bells (鈴兒響叮噹) - 4/4 拍, 128 BPM
const jingleMelody = [
  [0, 'E5', 0.9, 1], [1, 'E5', 0.9, 2], [2, 'E5', 1.8, 1],
  [4, 'E5', 0.9, 2], [5, 'E5', 0.9, 1], [6, 'E5', 1.8, 2],
  [8, 'E5', 0.9, 2], [9, 'G5', 0.9, 3], [10, 'C5', 1.4, 0], [11.5, 'D5', 0.45, 1],
  [12, 'E5', 3.6, 2],

  [16, 'F5', 0.9, 3], [17, 'F5', 0.9, 2], [18, 'F5', 1.4, 3], [19.5, 'F5', 0.45, 2],
  [20, 'F5', 0.9, 3], [21, 'E5', 0.9, 2], [22, 'E5', 0.9, 1], [23, 'E5', 0.45, 2], [23.5, 'E5', 0.45, 1],
  [24, 'E5', 0.9, 2], [25, 'D5', 0.9, 1], [26, 'D5', 0.9, 0], [27, 'E5', 0.9, 2],
  [28, 'D5', 1.8, 1], [30, 'G5', 1.8, 3],

  [32, 'E5', 0.9, 1], [33, 'E5', 0.9, 2], [34, 'E5', 1.8, 1],
  [36, 'E5', 0.9, 2], [37, 'E5', 0.9, 1], [38, 'E5', 1.8, 2],
  [40, 'E5', 0.9, 2], [41, 'G5', 0.9, 3], [42, 'C5', 1.4, 0], [43.5, 'D5', 0.45, 1],
  [44, 'E5', 3.6, 2],

  [48, 'F5', 0.9, 3], [49, 'F5', 0.9, 2], [50, 'F5', 1.4, 3], [51.5, 'F5', 0.45, 2],
  [52, 'F5', 0.9, 3], [53, 'E5', 0.9, 2], [54, 'E5', 0.9, 1], [55, 'E5', 0.45, 2], [55.5, 'E5', 0.45, 1],
  [56, 'G5', 0.9, 3], [57, 'G5', 0.9, 2], [58, 'F5', 0.9, 1], [59, 'D5', 0.9, 0],
  [60, 'C5', 3.8, 0],
];

const jingleBass = (bar) => {
  const roots = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'];
  const root = roots[bar % roots.length];
  return [
    [0, root, 0.8],
    [1, 'G3', 0.5],
    [2, root, 0.8],
    [3, 'G3', 0.5],
  ];
};

// 2. We Wish You a Merry Christmas - 3/4 拍, 138 BPM
const wishMelody = [
  [0, 'G4', 0.9, 0],
  [1, 'C5', 0.9, 1], [2, 'C5', 0.45, 2], [2.5, 'D5', 0.45, 3], [3, 'C5', 0.45, 2], [3.5, 'B4', 0.45, 1],
  [4, 'A4', 0.9, 0], [5, 'A4', 0.9, 1], [6, 'A4', 0.9, 0],
  [7, 'D5', 0.9, 2], [8, 'D5', 0.45, 3], [8.5, 'E5', 0.45, 3], [9, 'D5', 0.45, 2], [9.5, 'C5', 0.45, 1],
  [10, 'B4', 0.9, 1], [11, 'G4', 0.9, 0], [12, 'G4', 0.9, 0],
  [13, 'E5', 0.9, 2], [14, 'E5', 0.45, 3], [14.5, 'F5', 0.45, 3], [15, 'E5', 0.45, 2], [15.5, 'D5', 0.45, 1],
  [16, 'C5', 0.9, 2], [17, 'A4', 0.9, 0], [18, 'G4', 0.45, 0], [18.5, 'G4', 0.45, 1],
  [19, 'A4', 0.9, 1], [20, 'D5', 0.9, 3], [21, 'B4', 0.9, 2],
  [22, 'C5', 1.8, 1], [24, 'G4', 0.9, 0],

  [25, 'C5', 0.9, 1], [26, 'C5', 0.9, 2], [27, 'C5', 0.9, 1],
  [28, 'B4', 1.8, 0], [30, 'B4', 0.9, 1],
  [31, 'C5', 0.9, 2], [32, 'B4', 0.9, 1], [33, 'A4', 0.9, 0],
  [34, 'G4', 1.8, 0], [36, 'D5', 0.9, 2],
  [37, 'E5', 0.9, 3], [38, 'D5', 0.9, 2], [39, 'C5', 0.9, 1],
  [40, 'G5', 0.9, 3], [41, 'G4', 0.9, 0], [42, 'G4', 0.45, 0], [42.5, 'G4', 0.45, 1],
  [43, 'A4', 0.9, 1], [44, 'D5', 0.9, 3], [45, 'B4', 0.9, 2],
  [46, 'C5', 2.8, 1],
];

const wishBass = (bar) => {
  const roots = ['C3', 'F3', 'D3', 'G3', 'E3', 'F3', 'G3', 'C3', 'C3', 'G3', 'A3', 'G3', 'C3', 'G3', 'F3', 'C3'];
  const root = roots[bar % roots.length];
  return [
    [0, root, 0.8],
    [1, 'G3', 0.4],
    [2, 'G3', 0.4],
  ];
};

export const SONGS = [
  {
    id: 'jingle-bells',
    title: 'Jingle Bells (鈴兒響叮噹)',
    subtitle: '輕快電子鈴音・4/4 拍強節奏',
    bpm: 128,
    leadInBeats: 4,
    totalBeats: 64,
    passRatio: 0.6, // 達滿分 60% 即算過關
    ...buildNotes(jingleMelody, jingleBass, 64, 4),
  },
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    subtitle: '歡樂三拍圓舞曲・節慶派對風',
    bpm: 138,
    leadInBeats: 3,
    totalBeats: 49,
    passRatio: 0.6,
    ...buildNotes(wishMelody, wishBass, 49, 3),
  },
];
