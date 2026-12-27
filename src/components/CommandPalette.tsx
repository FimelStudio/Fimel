import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Flame, Moon, Sun, Terminal, Trophy, Volume2, VolumeX, Compass, Layers, Shuffle, Activity } from 'lucide-react';
import { useProjectCatalogue } from '../hooks/useProjectCatalogue';
import { useModalScrollLock } from '../hooks/useModalScrollLock';
import { projectCopy, projectTagSearchText } from '../content/projects';
import {
  dispatchSceneCommand,
  playUiTone,
  setAchievementsOpen,
  setCommandPaletteOpen,
  setHudOpen,
  toggleF3Open,
  toggleSoundEnabled,
  unlockAchievement,
  useExperience,
} from '../lib/fimel-experience';

function pickRandomItem<T>(items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(Math.random() * items.length)];
}

interface CommandItem {
  id: string;
  group: 'command' | 'work';
  commandText: string;
  label: string;
  description: string;
  keywords: string;
  icon: 'terminal' | 'tnt' | 'dark' | 'light' | 'hud' | 'trophy' | 'sound' | 'work' | 'nav' | 'random' | 'debug';
  run: () => void;
}

interface CommandPaletteProps {
  allowHud: boolean;
  isDark: boolean;
  onSetTheme: (dark: boolean) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isDark, onSetTheme, allowHud }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'zh';
  const locale = language.split('-')[0] as 'zh' | 'en' | 'ja';
  const { projects } = useProjectCatalogue();
  const { commandOpen, soundEnabled, hudOpen, f3Open } = useExperience();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useModalScrollLock(commandOpen, overlayRef, listRef);

  const isDocs = location.pathname === '/docs' || location.pathname.startsWith('/docs/');

  // Global keyboard triggers: `/` anywhere outside form inputs; Ctrl/Cmd+K outside /docs.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inEditable = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable),
      );

      if (commandOpen && event.key === 'Escape') {
        event.preventDefault();
        setCommandPaletteOpen(false);
        return;
      }

      if (!inEditable && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setQuery('/');
        setSelectedIndex(0);
        setCommandPaletteOpen(true);
        return;
      }

      if (!isDocs && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuery('');
        setSelectedIndex(0);
        setCommandPaletteOpen(!commandOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, isDocs]);

  useEffect(() => {
    if (!commandOpen) return;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      const len = inputRef.current?.value.length ?? 0;
      inputRef.current?.setSelectionRange(len, len);
    });
    return () => cancelAnimationFrame(frame);
  }, [commandOpen]);

  const builtinCommands = useMemo<CommandItem[]>(() => {
    const copy = {
      zh: {
        tpHome: ['传送至主页', '回到重生点与 3D 方块沙盒'],
        tpWorks: ['传送至作品库', '浏览全部地图、数据包、模组与工具'],
        tpDocs: ['传送至文档中心', '查看游戏规则、安装指南与创作参考'],
        tpStudio: ['传送至关于我们', '探索 3D 世界核心与工作室团队'],
        tpContact: ['联络合作', '前往联系信息、QQ 群与 Discord'],
        summonTnt: ['召唤巨型 TNT', '在主页 3D 沙盒正前方空投一颗可引爆 TNT'],
        dark: ['切换至暗夜模式', '触发昼夜光晕，点亮虚空星空'],
        light: ['切换至白昼模式', '触发昼夜光晕，切换明亮日光'],
        hud: [hudOpen ? '收起 M-HUD 热键栏' : '展开 M-HUD 热键栏', '切换底部像素快捷栏与经验条'],
        achievements: ['打开世界探索进度', '查看已解锁的成就与隐藏彩蛋提示'],
        sound: [soundEnabled ? '静音交互音效' : '开启交互音效', '控制 TNT、挖掘与界面微音效'],
        respawn: ['重播进服区块加载', '重新播放进入 Fimel 世界存档的区块生成动画'],
        tpRandom: ['随机传送至一份作品', '从全部作品中随机挑选并进入详情页'],
        f3: [f3Open ? '关闭 F3 调试界面' : '打开 F3 调试界面', '显示实时 FPS、视口坐标与探索状态（快捷键 F3）'],
      },
      en: {
        tpHome: ['Teleport to Home', 'Return to respawn and the 3D voxel sandbox'],
        tpWorks: ['Teleport to Works', 'Browse maps, data packs, mods and tools'],
        tpDocs: ['Teleport to Docs', 'Read game rules, setup guides and references'],
        tpStudio: ['Teleport to Studio', 'Inspect the 3D World Core and team roster'],
        tpContact: ['Contact Fimel', 'Jump to email, QQ group and Discord'],
        summonTnt: ['Summon Giant TNT', 'Drop a clickable TNT right in front of the Home camera'],
        dark: ['Switch to Dark Mode', 'Trigger the nightfall illumination wave'],
        light: ['Switch to Light Mode', 'Trigger the daylight illumination wave'],
        hud: [hudOpen ? 'Hide M-HUD Hotbar' : 'Show M-HUD Hotbar', 'Toggle the pixel Minecraft navigation hotbar'],
        achievements: ['Open World Advancements', 'View unlocked progress and hidden easter egg hints'],
        sound: [soundEnabled ? 'Mute Sound Effects' : 'Enable Sound Effects', 'Control TNT, mining and subtle UI audio'],
        respawn: ['Replay World Load', 'Replay the Minecraft Spawn Chunk loading animation'],
        tpRandom: ['Teleport to Random Work', 'Pick a random project from the archive and jump in'],
        f3: [f3Open ? 'Hide F3 Debug HUD' : 'Show F3 Debug HUD', 'Display live FPS, scroll XYZ and site stats (shortcut F3)'],
      },
      ja: {
        tpHome: ['ホームへテレポート', 'リスポーン地点と 3D サンドボックスへ戻る'],
        tpWorks: ['作品一覧へテレポート', 'マップ・データパック・MOD・ツールを見る'],
        tpDocs: ['ドキュメントへテレポート', 'ゲームルールや導入ガイドを読む'],
        tpStudio: ['私たちについてへテレポート', '3D ワールドコアとチームを見る'],
        tpContact: ['お問い合わせ', '連絡先・Discord・QQ グループへ'],
        summonTnt: ['巨大 TNT を召喚', 'ホームの 3D 空間に起爆できる TNT を投下'],
        dark: ['ダークモードに切替', '夜の光波トランジションを起動'],
        light: ['ライトモードに切替', '昼の光波トランジションを起動'],
        hud: [hudOpen ? 'M-HUD を隠す' : 'M-HUD を表示', '画面下のピクセルホットバーを切替'],
        achievements: ['ワールド進捗を開く', '達成した進捗と隠し要素のヒントを確認'],
        sound: [soundEnabled ? 'サウンドをミュート' : 'サウンドをオン', 'TNT や採掘のサウンド設定を切替'],
        respawn: ['ワールド読込を再生', 'スポーンチャンク生成ロード演出をもう一度再生'],
        tpRandom: ['ランダムな作品へ移動', '作品アーカイブからランダムに 1 件選んで開く'],
        f3: [f3Open ? 'F3 デバッグ画面を閉じる' : 'F3 デバッグ画面を開く', 'リアルタイム FPS や座標・進捗を表示（F3 キー）'],
      },
    }[locale] ?? {
      tpHome: ['Teleport to Home', 'Return to respawn'],
      tpWorks: ['Teleport to Works', 'Browse all works'],
      tpDocs: ['Teleport to Docs', 'Read documentation'],
      tpStudio: ['Teleport to Studio', 'Inspect World Core'],
      tpContact: ['Contact', 'Reach out to Fimel'],
      summonTnt: ['Summon TNT', 'Drop a TNT block on Home'],
      dark: ['Dark mode', 'Switch to dark'],
      light: ['Light mode', 'Switch to light'],
      hud: ['Toggle M-HUD', 'Show or hide hotbar'],
      achievements: ['Advancements', 'View site progress'],
      sound: ['Toggle Sound', 'Mute or unmute'],
      respawn: ['Replay World Load', 'Replay chunk loading animation'],
      tpRandom: ['Random Work', 'Jump to a random project'],
      f3: ['Toggle F3 Debug HUD', 'Show live FPS and coordinates'],
    };

    const runAndClose = (fn: () => void) => () => {
      setCommandPaletteOpen(false);
      playUiTone('command');
      unlockAchievement('command_master');
      fn();
    };

    const commands: CommandItem[] = [
      {
        id: 'cmd-summon-tnt',
        group: 'command',
        commandText: '/summon tnt',
        label: copy.summonTnt[0],
        description: copy.summonTnt[1],
        keywords: 'summon tnt explode 爆炸 召唤 彩蛋 爆破',
        icon: 'tnt',
        run: runAndClose(() => {
          if (location.pathname !== '/') {
            navigate('/');
            window.setTimeout(() => dispatchSceneCommand('summon-tnt'), 1600);
          } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            dispatchSceneCommand('summon-tnt');
          }
        }),
      },
      {
        id: 'cmd-gamemode-toggle',
        group: 'command',
        commandText: isDark ? '/gamemode light' : '/gamemode dark',
        label: isDark ? copy.light[0] : copy.dark[0],
        description: isDark ? copy.light[1] : copy.dark[1],
        keywords: 'gamemode time set day night theme dark light 昼夜 暗色 亮色 主题 切换 白天 黑夜',
        icon: isDark ? 'light' : 'dark',
        run: runAndClose(() => onSetTheme(!isDark)),
      },
      {
        id: 'cmd-tp-random',
        group: 'command',
        commandText: '/tp @r',
        label: copy.tpRandom[0],
        description: copy.tpRandom[1],
        keywords: 'tp random lucky @r 随机 传送 作品 抽签',
        icon: 'random',
        run: runAndClose(() => {
          const pick = pickRandomItem(projects);
          if (!pick) {
            navigate('/works');
            return;
          }
          navigate(`/works/${pick.slug}`);
        }),
      },
      {
        id: 'cmd-f3',
        group: 'command',
        commandText: '/f3',
        label: copy.f3[0],
        description: copy.f3[1],
        keywords: 'f3 debug fps xyz coords stats 调试 帧率 坐标 性能',
        icon: 'debug',
        run: runAndClose(() => toggleF3Open()),
      },
      {
        id: 'cmd-tp-works',
        group: 'command',
        commandText: '/tp works',
        label: copy.tpWorks[0],
        description: copy.tpWorks[1],
        keywords: 'tp works maps mods tools datapacks 作品 地图 模组 工具',
        icon: 'nav',
        run: runAndClose(() => navigate('/works')),
      },
      {
        id: 'cmd-tp-studio',
        group: 'command',
        commandText: '/tp studio',
        label: copy.tpStudio[0],
        description: copy.tpStudio[1],
        keywords: 'tp studio about team core 关于 工作室 团队 核心',
        icon: 'nav',
        run: runAndClose(() => navigate('/studio')),
      },
      {
        id: 'cmd-tp-docs',
        group: 'command',
        commandText: '/tp docs',
        label: copy.tpDocs[0],
        description: copy.tpDocs[1],
        keywords: 'tp docs guide rules 文档 规则 指南',
        icon: 'nav',
        run: runAndClose(() => navigate('/docs')),
      },
      {
        id: 'cmd-tp-home',
        group: 'command',
        commandText: '/tp home',
        label: copy.tpHome[0],
        description: copy.tpHome[1],
        keywords: 'tp home respawn spawn 主页 首页 重生点',
        icon: 'nav',
        run: runAndClose(() => navigate('/', { state: { scrollTo: '#hero' } })),
      },
      {
        id: 'cmd-tp-contact',
        group: 'command',
        commandText: '/tp contact',
        label: copy.tpContact[0],
        description: copy.tpContact[1],
        keywords: 'tp contact email discord qq 联系 合作',
        icon: 'nav',
        run: runAndClose(() => navigate('/studio', { state: { scrollTo: '#contact' } })),
      },
      {
        id: 'cmd-achievements',
        group: 'command',
        commandText: '/advancements',
        label: copy.achievements[0],
        description: copy.achievements[1],
        keywords: 'advancements achievements progress 成就 进度 彩蛋',
        icon: 'trophy',
        run: runAndClose(() => setAchievementsOpen(true)),
      },
      {
        id: 'cmd-hud',
        group: 'command',
        commandText: '/hud',
        label: copy.hud[0],
        description: copy.hud[1],
        keywords: 'hud hotbar m-hud 快捷栏 热键栏',
        icon: 'hud',
        run: runAndClose(() => setHudOpen(!hudOpen)),
      },
      {
        id: 'cmd-sound',
        group: 'command',
        commandText: soundEnabled ? '/sound off' : '/sound on',
        label: copy.sound[0],
        description: copy.sound[1],
        keywords: 'sound audio mute 静音 音效 声音',
        icon: 'sound',
        run: runAndClose(() => toggleSoundEnabled()),
      },
      {
        id: 'cmd-respawn',
        group: 'command',
        commandText: '/respawn',
        label: copy.respawn[0],
        description: copy.respawn[1],
        keywords: 'respawn reload intro loading chunk 区块 加载 进服 存档 重生',
        icon: 'hud',
        run: runAndClose(() => dispatchSceneCommand('replay-intro')),
      },
    ];
    return allowHud ? commands : commands.filter(item => item.id !== 'cmd-hud');
  }, [allowHud, f3Open, hudOpen, isDark, locale, location.pathname, navigate, onSetTheme, projects, soundEnabled]);

  const workItems = useMemo<CommandItem[]>(() => projects.map((project) => {
    const { title, summary, tags } = projectCopy(project, t, language);
    return {
      id: `work-${project.slug}`,
      group: 'work',
      commandText: `/tp ${project.slug}`,
      label: title,
      description: `${t(`catalogue.types.${project.type}`)}${summary ? ` · ${summary}` : ''}`,
      keywords: `${project.slug} ${title} ${summary} ${tags.join(' ')} ${projectTagSearchText(project)} ${project.platform.join(' ')} ${project.creators.map(c => c.name).join(' ')}`,
      icon: 'work',
      run: () => {
        setCommandPaletteOpen(false);
        playUiTone('command');
        unlockAchievement('command_master');
        navigate(`/works/${project.slug}`);
      },
    };
  }), [language, navigate, projects, t]);

  const filtered = useMemo(() => {
    const raw = query.trim().toLocaleLowerCase();
    const cleaned = raw.replace(/^\/+/, '');
    const isCommandMode = raw.startsWith('/');
    if (!cleaned) {
      return isCommandMode
        ? builtinCommands
        : [...builtinCommands.slice(0, 6), ...workItems.slice(0, 5)];
    }
    const matches = (item: CommandItem) =>
      `${item.commandText} ${item.label} ${item.description} ${item.keywords}`.toLocaleLowerCase().includes(cleaned);
    const cmds = builtinCommands.filter(matches);
    const works = workItems.filter(matches).slice(0, 8);
    return [...cmds, ...works];
  }, [builtinCommands, query, workItems]);

  const safeSelected = filtered.length === 0 ? 0 : Math.min(selectedIndex, filtered.length - 1);

  if (!commandOpen) return null;

  const renderIcon = (kind: CommandItem['icon']) => {
    switch (kind) {
      case 'tnt': return <Flame size={15} className="text-red-400 shrink-0" />;
      case 'dark': return <Moon size={15} className="text-amethyst shrink-0" />;
      case 'light': return <Sun size={15} className="text-amber-300 shrink-0" />;
      case 'trophy': return <Trophy size={15} className="text-yellow-300 shrink-0" />;
      case 'hud': return <Layers size={15} className="text-diamond shrink-0" />;
      case 'sound': return soundEnabled ? <VolumeX size={15} className="text-content-muted shrink-0" /> : <Volume2 size={15} className="text-diamond shrink-0" />;
      case 'work': return <ArrowRight size={15} className="text-diamond shrink-0" />;
      case 'nav': return <Compass size={15} className="text-diamond shrink-0" />;
      case 'random': return <Shuffle size={15} className="text-diamond shrink-0" />;
      case 'debug': return <Activity size={15} className="text-[#55FF55] shrink-0" />;
      default: return <Terminal size={15} className="text-diamond shrink-0" />;
    }
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[4px] p-3 sm:p-6 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={t('experience.hud_command')}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setCommandPaletteOpen(false);
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-sm border border-diamond/35 bg-[#0f141c] text-[#f0f6fc] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        {/* Minecraft-style command bar header */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <span className="font-pixel text-base text-diamond select-none" aria-hidden="true">&gt;_</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setSelectedIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
              } else if (event.key === 'Tab' && filtered[safeSelected]) {
                event.preventDefault();
                setQuery(filtered[safeSelected].commandText);
              } else if (event.key === 'Enter' && filtered[safeSelected]) {
                event.preventDefault();
                filtered[safeSelected].run();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                setCommandPaletteOpen(false);
              }
            }}
            placeholder={t('experience.command_placeholder')}
            aria-label={t('experience.command_placeholder')}
            className="w-full bg-transparent font-mono text-sm text-white placeholder:text-white/45 outline-none"
          />
          <kbd className="hidden sm:inline-block shrink-0 border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60">ESC</kbd>
        </div>

        {/* Results list */}
        <div ref={listRef} data-lenis-prevent className="max-h-[55dvh] overflow-y-auto overscroll-contain py-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center font-mono text-xs text-white/55">{t('experience.command_empty')}</p>
          ) : (
            <ul role="listbox">
              {filtered.map((item, idx) => {
                const active = idx === safeSelected;
                const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
                const showHeading = prevGroup !== item.group;
                return (
                  <li key={item.id}>
                    {showHeading && (
                      <div className="px-4 pt-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/45">
                        {item.group === 'command' ? t('experience.command_section_commands') : t('experience.command_section_works')}
                      </div>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => item.run()}
                      className={`flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left transition-colors ${active ? 'bg-diamond/15 text-white' : 'text-white/80 hover:bg-white/5'}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {renderIcon(item.icon)}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold">{item.label}</div>
                          <div className="truncate text-xs text-white/55">{item.description}</div>
                        </div>
                      </div>
                      <code className={`shrink-0 font-pixel text-[11px] ${active ? 'text-diamond' : 'text-white/40'}`}>
                        {item.commandText}
                      </code>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-black/30 px-4 py-2 font-mono text-[10px] text-white/45">
          <span>{t('experience.command_hint')}</span>
          <span className="font-pixel text-diamond/80">FIMEL // CMD</span>
        </div>
      </div>
    </div>
  );
};
