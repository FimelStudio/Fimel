import { useSyncExternalStore } from 'react';

export type AchievementId =
  | 'first_steps'
  | 'demolition_expert'
  | 'day_night_cycle'
  | 'command_master'
  | 'loot_collector'
  | 'world_architect';

export interface AchievementDefinition {
  id: AchievementId;
  xp: number;
  textureTop: string;
  textureSide: string;
  accent: string;
  copy: {
    zh: { title: string; desc: string; hint: string };
    en: { title: string; desc: string; hint: string };
    ja: { title: string; desc: string; hint: string };
  };
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: 'first_steps',
    xp: 20,
    textureTop: 'block_top.png',
    textureSide: 'block_side.png',
    accent: '#7cb342',
    copy: {
      zh: { title: '迈出第一步', desc: '开始探索 Fimel 的方块世界', hint: '向下浏览主页或任意页面' },
      en: { title: 'First Steps', desc: 'Begin exploring the world of Fimel', hint: 'Scroll through the site' },
      ja: { title: '最初の一歩', desc: 'Fimel のブロック世界の探索を始める', hint: 'ページを下にスクロール' },
    },
  },
  {
    id: 'demolition_expert',
    xp: 45,
    textureTop: 'TNT_top.png',
    textureSide: 'TNT_side.png',
    accent: '#ff5555',
    copy: {
      zh: { title: '爆破专家', desc: '点燃并引爆了一颗 3D TNT', hint: '点击主页背景 TNT 引爆，或输入 /summon tnt 召唤后点击' },
      en: { title: 'Demolition Expert', desc: 'Ignited and detonated a 3D TNT block', hint: 'Click a TNT on Home, or run /summon tnt and click it' },
      ja: { title: '爆破の達人', desc: '3D の TNT に着火して爆破した', hint: 'トップの TNT をクリック、または /summon tnt 後にクリック' },
    },
  },
  {
    id: 'day_night_cycle',
    xp: 25,
    textureTop: 'gold_block.png',
    textureSide: 'gold_block.png',
    accent: '#facc15',
    copy: {
      zh: { title: '昼夜更替', desc: '拨动了方块世界的日夜光影', hint: '点击顶栏昼夜按钮或输入 /gamemode' },
      en: { title: 'Day & Night Cycle', desc: 'Shifted the light across the voxel world', hint: 'Toggle light/dark theme or run /gamemode' },
      ja: { title: '昼夜の移ろい', desc: 'ブロック世界の昼と夜を切り替えた', hint: 'テーマ切替ボタンか /gamemode を使用' },
    },
  },
  {
    id: 'command_master',
    xp: 35,
    textureTop: 'redstone_block.png',
    textureSide: 'redstone_block.png',
    accent: '#f87171',
    copy: {
      zh: { title: '指令大师', desc: '使用 / 指令栏完成一次传送或命令', hint: '按键盘 / 键打开指令栏并执行任意指令' },
      en: { title: 'Command Master', desc: 'Navigated or ran a command via /', hint: 'Press / anywhere to open the command bar' },
      ja: { title: 'コマンド使い', desc: '/ コマンドバーで移動またはコマンドを実行', hint: 'キーボードの / を押してコマンドを実行' },
    },
  },
  {
    id: 'loot_collector',
    xp: 35,
    textureTop: 'diamond_block.png',
    textureSide: 'diamond_block.png',
    accent: '#00d2d3',
    copy: {
      zh: { title: '满载而归', desc: '获取了一项 Fimel 作品或检视发行版本', hint: '在作品详情页点击下载或前往平台' },
      en: { title: 'Loot Collector', desc: 'Downloaded a Fimel work or opened a release', hint: 'Trigger a download on any project page' },
      ja: { title: 'お宝回収', desc: 'Fimel の作品をダウンロード・入手した', hint: '作品詳細ページでダウンロードを実行' },
    },
  },
  {
    id: 'world_architect',
    xp: 40,
    textureTop: 'crafting_table_top.png',
    textureSide: 'crafting_table_side.png',
    accent: '#c084fc',
    copy: {
      zh: { title: '解构世界', desc: '在关于我们页交互拆解了 3D 世界核心', hint: '前往关于我们页，拖拽或点击 3D 核心模型' },
      en: { title: 'World Architect', desc: 'Inspected and exploded the 3D World Core', hint: 'Drag or click the 3D World Core on Studio' },
      ja: { title: '世界の設計者', desc: 'Studio ページで 3D ワールドコアを分解した', hint: '私たちについてページで 3D コアをクリック' },
    },
  },
] as const;

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDefinition> = Object.fromEntries(
  ACHIEVEMENTS.map((item) => [item.id, item]),
) as Record<AchievementId, AchievementDefinition>;

export type CursorHint =
  | null
  | { mode: 'crosshair'; label?: string; accent?: string };

export interface ExperienceState {
  unlocked: AchievementId[];
  toastQueue: AchievementId[];
  xp: number;
  level: number;
  soundEnabled: boolean;
  tntDetonated: number;
  blocksMined: number;
  commandOpen: boolean;
  achievementsOpen: boolean;
  hudOpen: boolean;
  f3Open: boolean;
  cursorHint: CursorHint;
}

const STORAGE_KEY = 'fimel_experience_v1';
const SOUND_KEY = 'fimel_sound_enabled';

function calcLevel(xp: number): number {
  return Math.floor(xp / 50) + 1;
}

function loadInitialState(): ExperienceState {
  let unlocked: AchievementId[] = [];
  let xp = 0;
  let tntDetonated = 0;
  let blocksMined = 0;
  let soundEnabled = true;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ExperienceState>;
      if (Array.isArray(parsed.unlocked)) {
        unlocked = parsed.unlocked.filter((id): id is AchievementId => id in ACHIEVEMENT_MAP);
      }
      if (typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) && parsed.xp >= 0) {
        xp = Math.min(9999, Math.floor(parsed.xp));
      }
      if (typeof parsed.tntDetonated === 'number' && parsed.tntDetonated >= 0) {
        tntDetonated = Math.floor(parsed.tntDetonated);
      }
      if (typeof parsed.blocksMined === 'number' && parsed.blocksMined >= 0) {
        blocksMined = Math.floor(parsed.blocksMined);
      }
    }
    const savedSound = window.localStorage.getItem(SOUND_KEY);
    if (savedSound === '0') soundEnabled = false;
  } catch {
    // Storage may be disabled in private contexts.
  }

  return {
    unlocked,
    toastQueue: [],
    xp,
    level: calcLevel(xp),
    soundEnabled,
    tntDetonated,
    blocksMined,
    commandOpen: false,
    achievementsOpen: false,
    hudOpen: false,
    f3Open: false,
    cursorHint: null,
  };
}

let state: ExperienceState = typeof window !== 'undefined' ? loadInitialState() : {
  unlocked: [],
  toastQueue: [],
  xp: 0,
  level: 1,
  soundEnabled: true,
  tntDetonated: 0,
  blocksMined: 0,
  commandOpen: false,
  achievementsOpen: false,
  hudOpen: false,
  f3Open: false,
  cursorHint: null,
};

export type SceneCommand = 'summon-tnt' | 'replay-intro';

const listeners = new Set<() => void>();
const sceneCommandListeners = new Set<(cmd: SceneCommand) => void>();
let toastTimer: number | null = null;

function persist() {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      unlocked: state.unlocked,
      xp: state.xp,
      tntDetonated: state.tntDetonated,
      blocksMined: state.blocksMined,
    }));
    window.localStorage.setItem(SOUND_KEY, state.soundEnabled ? '1' : '0');
  } catch {
    // Ignore storage failures.
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

function scheduleToastDismiss() {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (state.toastQueue.length === 0) return;
  toastTimer = window.setTimeout(() => {
    toastTimer = null;
    if (state.toastQueue.length === 0) return;
    state = { ...state, toastQueue: [] };
    emit();
  }, 3000);
}

// Subtle Web Audio chime synthesized without external audio requests.
let audioCtx: AudioContext | null = null;
export function playUiTone(kind: 'xp' | 'levelup' | 'click' | 'break' | 'command') {
  if (!state.soundEnabled || typeof window === 'undefined') return;
  try {
    const AudioCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const now = audioCtx.currentTime;
    const playNote = (freq: number, start: number, duration: number, type: OscillatorType, volume: number) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };
    if (kind === 'click') {
      playNote(520, now, 0.055, 'triangle', 0.05);
    } else if (kind === 'command') {
      playNote(660, now, 0.06, 'sine', 0.045);
      playNote(880, now + 0.05, 0.09, 'sine', 0.045);
    } else if (kind === 'break') {
      playNote(220, now, 0.07, 'square', 0.035);
      playNote(155, now + 0.04, 0.08, 'triangle', 0.04);
    } else if (kind === 'xp') {
      playNote(740, now, 0.09, 'sine', 0.05);
      playNote(987.77, now + 0.06, 0.14, 'sine', 0.055);
    } else if (kind === 'levelup') {
      playNote(587.33, now, 0.11, 'triangle', 0.06);
      playNote(783.99, now + 0.09, 0.11, 'triangle', 0.06);
      playNote(1046.5, now + 0.18, 0.24, 'sine', 0.07);
    }
  } catch {
    // Web Audio may be blocked before user gesture.
  }
}

export function subscribeExperience(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getExperienceSnapshot(): ExperienceState {
  return state;
}

export function useExperience(): ExperienceState {
  return useSyncExternalStore(subscribeExperience, getExperienceSnapshot, getExperienceSnapshot);
}

export function addXp(amount: number, silent = false) {
  if (amount <= 0) return;
  const prevLevel = state.level;
  const xp = Math.min(9999, state.xp + Math.floor(amount));
  const level = calcLevel(xp);
  state = { ...state, xp, level };
  persist();
  emit();
  if (!silent) playUiTone(level > prevLevel ? 'levelup' : 'xp');
}

export function unlockAchievement(id: AchievementId, options?: { silent?: boolean }) {
  if (state.unlocked.includes(id)) return false;
  const def = ACHIEVEMENT_MAP[id];
  const prevLevel = state.level;
  const xp = Math.min(9999, state.xp + def.xp);
  const level = calcLevel(xp);
  state = {
    ...state,
    unlocked: [...state.unlocked, id],
    toastQueue: [id],
    xp,
    level,
  };
  persist();
  emit();
  scheduleToastDismiss();
  if (!options?.silent) playUiTone(level > prevLevel ? 'levelup' : 'xp');
  return true;
}

export function dismissCurrentToast() {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (state.toastQueue.length === 0) return;
  state = { ...state, toastQueue: [] };
  emit();
}

export function recordTntExplosion() {
  state = { ...state, tntDetonated: state.tntDetonated + 1 };
  const newlyUnlocked = unlockAchievement('demolition_expert');
  if (!newlyUnlocked) addXp(15, true);
  else persist();
  emit();
}

export function recordBlockMined() {
  state = { ...state, blocksMined: state.blocksMined + 1 };
  addXp(15);
}

export function setSoundEnabled(enabled: boolean) {
  if (state.soundEnabled === enabled) return;
  state = { ...state, soundEnabled: enabled };
  persist();
  emit();
  if (enabled) playUiTone('click');
}

export function toggleSoundEnabled() {
  setSoundEnabled(!state.soundEnabled);
}

export function setCommandPaletteOpen(open: boolean) {
  if (state.commandOpen === open) return;
  state = { ...state, commandOpen: open, ...(open ? { achievementsOpen: false } : {}) };
  emit();
}

export function setAchievementsOpen(open: boolean) {
  if (state.achievementsOpen === open) return;
  state = { ...state, achievementsOpen: open, ...(open ? { commandOpen: false } : {}) };
  emit();
}

export function setHudOpen(open: boolean) {
  if (state.hudOpen === open) return;
  state = { ...state, hudOpen: open };
  emit();
}

export function setF3Open(open: boolean) {
  if (state.f3Open === open) return;
  state = { ...state, f3Open: open };
  emit();
}

export function toggleF3Open() {
  setF3Open(!state.f3Open);
}

export function setCursorHint(hint: CursorHint) {
  const same = state.cursorHint?.mode === hint?.mode
    && state.cursorHint?.label === hint?.label
    && state.cursorHint?.accent === hint?.accent;
  if (same) return;
  state = { ...state, cursorHint: hint };
  emit();
}

export function subscribeSceneCommands(listener: (cmd: SceneCommand) => void) {
  sceneCommandListeners.add(listener);
  return () => { sceneCommandListeners.delete(listener); };
}

export function dispatchSceneCommand(cmd: SceneCommand) {
  sceneCommandListeners.forEach((listener) => listener(cmd));
}
