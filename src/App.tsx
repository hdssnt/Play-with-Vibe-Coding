import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Volume2, VolumeX, Play, Trophy, Award, X } from 'lucide-react';
import {
  drawCucumber,
  drawCursorToy,
  drawKitten,
  drawPawPrints,
  drawPlayMatBackground,
  drawSparkles,
} from './game/renderer';
import { soundEngine } from './game/sound';
import {
  Cucumber,
  GameState,
  HallOfFameEntry,
  KITTEN_BREEDS,
  Kitten,
  KittenBreed,
  MonthlyWinner,
  PawPrint,
  Point,
  SparkleParticle,
  ToyType,
} from './game/types';
import {
  archivePreviousMonthWinnerIfNeeded,
  fetchPastChampions,
  formatMonthLabel,
  getCurrentMonthKey,
  loadLocalMonthlyTop3,
  qualifiesForTop3,
  submitMonthlyScore,
  subscribeToMonthlyLeaderboard,
} from './services/leaderboard';

const BEST_TIME_STORAGE_KEY = 'kitten_chase_best_time_v1';
const LAST_PLAYER_NAME_STORAGE_KEY = 'kitten_chase_last_player_name_v1';
const SPAWN_INTERVAL_SECONDS = 4.0;

function loadBestTime(): number {
  try {
    const raw = window.localStorage.getItem(BEST_TIME_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestTime(seconds: number): void {
  try {
    window.localStorage.setItem(BEST_TIME_STORAGE_KEY, seconds.toFixed(2));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function loadLastPlayerName(): string {
  try {
    return window.localStorage.getItem(LAST_PLAYER_NAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastPlayerName(name: string): void {
  try {
    window.localStorage.setItem(LAST_PLAYER_NAME_STORAGE_KEY, name);
  } catch {
    // Ignore storage errors
  }
}

function formatTime(seconds: number): string {
  return `${seconds.toFixed(1)}s`;
}

function createSpawnedKitten(
  id: number,
  width: number,
  height: number,
  target: Point,
  kittenIndex: number
): Kitten {
  const margin = 28;
  // Pick a spawn point on one of the 4 edges, favoring edges farther from the cursor
  const candidates: Point[] = [];
  for (let i = 0; i < 8; i++) {
    const edge = i % 4;
    if (edge === 0) {
      candidates.push({ x: Math.random() * width, y: -margin });
    } else if (edge === 1) {
      candidates.push({ x: width + margin, y: Math.random() * height });
    } else if (edge === 2) {
      candidates.push({ x: Math.random() * width, y: height + margin });
    } else {
      candidates.push({ x: -margin, y: Math.random() * height });
    }
  }

  // Sort candidates by distance descending and pick among the farthest 3
  candidates.sort((a, b) => {
    const da = Math.hypot(a.x - target.x, a.y - target.y);
    const db = Math.hypot(b.x - target.x, b.y - target.y);
    return db - da;
  });
  const spawn = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))];

  const breed =
    kittenIndex === 0
      ? KITTEN_BREEDS[0]
      : KITTEN_BREEDS[(kittenIndex + Math.floor(Math.random() * 2)) % KITTEN_BREEDS.length];

  // First kitten is gentle and slower so it's easy to dodge early;
  // subsequent kittens vary in speed and agility
  const baseSpeed =
    kittenIndex === 0
      ? 135
      : Math.min(235, 148 + kittenIndex * 9 + (Math.random() * 28 - 10));

  const scale = kittenIndex === 0 ? 1.0 : 0.92 + Math.random() * 0.18;
  const angle = Math.atan2(target.y - spawn.y, target.x - spawn.x);

  return {
    id,
    x: spawn.x,
    y: spawn.y,
    vx: Math.cos(angle) * baseSpeed,
    vy: Math.sin(angle) * baseSpeed,
    angle,
    speed: baseSpeed,
    turnRate: 3.1 + Math.random() * 1.6,
    radius: 15 * scale,
    scale,
    breed,
    runPhase: Math.random() * Math.PI * 2,
    tailPhase: Math.random() * Math.PI * 2,
    pawDistanceAccum: 0,
    nextPawSide: 1,
    spawnAge: 0,
    meowBubbleTimer: 1.15,
  };
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function createRandomCucumber(width: number, height: number, target: Point): Cucumber {
  const padX = Math.min(115, Math.max(60, width * 0.14));
  const padY = Math.min(100, Math.max(55, height * 0.14));
  const minX = padX;
  const maxX = Math.max(minX + 10, width - padX);
  const minY = padY;
  const maxY = Math.max(minY + 10, height - padY);

  let bestX = width * 0.5;
  let bestY = height * 0.5;
  let bestDist = -1;

  for (let i = 0; i < 12; i++) {
    const cx = minX + Math.random() * (maxX - minX);
    const cy = minY + Math.random() * (maxY - minY);
    const dist = Math.hypot(cx - target.x, cy - target.y);
    if (dist >= 120) {
      bestX = cx;
      bestY = cy;
      break;
    }
    if (dist > bestDist) {
      bestDist = dist;
      bestX = cx;
      bestY = cy;
    }
  }

  return {
    x: bestX,
    y: bestY,
    angle: (Math.random() - 0.5) * Math.PI * 0.9,
    radius: 26,
    avoidRadius: 96,
  };
}

function applyCucumberAvoidance(
  k: Kitten,
  cucumber: Cucumber | null,
  chaseTarget: Point,
  moveX: number,
  moveY: number,
  effectiveSpeed: number,
  dt: number
): { moveX: number; moveY: number } {
  if (!cucumber) return { moveX, moveY };
  if (k.cucumberSpookCooldown && k.cucumberSpookCooldown > 0) {
    k.cucumberSpookCooldown = Math.max(0, k.cucumberSpookCooldown - dt);
  }

  const dx = k.x - cucumber.x;
  const dy = k.y - cucumber.y;
  const dist = Math.hypot(dx, dy);

  if (dist >= cucumber.avoidRadius) {
    return { moveX, moveY };
  }

  const nx = dist > 0.001 ? dx / dist : 1;
  const ny = dist > 0.001 ? dy / dist : 0;
  const tx = -ny;
  const ty = nx;

  // Choose tangent side around cucumber that heads toward the kitten's target
  const toTargetX = chaseTarget.x - k.x;
  const toTargetY = chaseTarget.y - k.y;
  const tangentDot = toTargetX * tx + toTargetY * ty;
  const sideSign = Math.abs(tangentDot) > 1 ? (tangentDot >= 0 ? 1 : -1) : k.id % 2 === 0 ? 1 : -1;

  const proximity = (cucumber.avoidRadius - dist) / cucumber.avoidRadius;
  const radialPush = effectiveSpeed * proximity * 2.25;
  const tangentPush = effectiveSpeed * proximity * 1.55 * sideSign;

  const nextX = moveX + nx * radialPush + tx * tangentPush;
  const nextY = moveY + ny * radialPush + ty * tangentPush;

  // Visually turn kitten away as it swerves past the cucumber
  const steerAngle = Math.atan2(nextY, nextX);
  const diff = normalizeAngle(steerAngle - k.angle);
  k.angle += Math.sign(diff) * Math.min(Math.abs(diff), 8.5 * dt);

  if (dist < 64 && (k.cucumberSpookCooldown ?? 0) <= 0 && k.meowBubbleTimer <= 0) {
    k.bubbleText = 'eep!';
    k.meowBubbleTimer = 0.75;
    k.cucumberSpookCooldown = 3.0;
  }

  return { moveX: nextX, moveY: nextY };
}

function enforceCucumberKeepOut(k: Kitten, cucumber: Cucumber | null) {
  if (!cucumber) return;
  const dx = k.x - cucumber.x;
  const dy = k.y - cucumber.y;
  const dist = Math.hypot(dx, dy);
  const minDist = cucumber.radius + k.radius;
  if (dist < minDist) {
    const nx = dist > 0.001 ? dx / dist : 1;
    const ny = dist > 0.001 ? dy / dist : 0;
    k.x = cucumber.x + nx * minDist;
    k.y = cucumber.y + ny * minDist;
  }
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [toyType, setToyType] = useState<ToyType>('yarn');
  const [muted, setMuted] = useState(false);

  const [currentMonthKey] = useState<string>(() => getCurrentMonthKey());
  const currentMonthLabel = formatMonthLabel(currentMonthKey);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [kittensCount, setKittensCount] = useState(0);
  const [hallOfFame, setHallOfFame] = useState<HallOfFameEntry[]>(() =>
    loadLocalMonthlyTop3(getCurrentMonthKey())
  );
  const [bestTime, setBestTime] = useState<number>(() => {
    const storedBest = loadBestTime();
    const hofTop = loadLocalMonthlyTop3(getCurrentMonthKey())[0]?.time ?? 0;
    return Math.max(storedBest, hofTop);
  });
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [qualifiesForHallOfFame, setQualifiesForHallOfFame] = useState(false);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);
  const [isSubmittingScore, setIsSubmittingScore] = useState(false);
  const [scoreSubmitNotice, setScoreSubmitNotice] = useState<string | null>(null);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [playerName, setPlayerName] = useState<string>(() => loadLastPlayerName());
  const [caughtBy, setCaughtBy] = useState<KittenBreed | null>(null);

  const [showPastChampions, setShowPastChampions] = useState(false);
  const [pastChampions, setPastChampions] = useState<MonthlyWinner[]>([]);
  const [loadingChampions, setLoadingChampions] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const stateRef = useRef<{
    mode: GameState;
    toyType: ToyType;
    width: number;
    height: number;
    target: Point;
    prevTarget: Point;
    trail: Point[];
    toyRotation: number;
    kittens: Kitten[];
    pawPrints: PawPrint[];
    sparkles: SparkleParticle[];
    elapsed: number;
    spawnTimer: number;
    nextKittenId: number;
    bestTime: number;
    hallOfFame: HallOfFameEntry[];
    ambientTime: number;
    thiefKittenId: number | null;
    escapeExit: Point;
    escapeElapsed: number;
    thiefExitedElapsed: number;
    escapeChirpPlayed: boolean;
    cucumber: Cucumber | null;
  }>({
    mode: 'TITLE_MENU',
    toyType: 'yarn',
    width: 960,
    height: 600,
    target: { x: 480, y: 300 },
    prevTarget: { x: 480, y: 300 },
    trail: [],
    toyRotation: 0,
    kittens: [],
    pawPrints: [],
    sparkles: [],
    elapsed: 0,
    spawnTimer: 0,
    nextKittenId: 1,
    bestTime: Math.max(
      loadBestTime(),
      loadLocalMonthlyTop3(getCurrentMonthKey())[0]?.time ?? 0
    ),
    hallOfFame: loadLocalMonthlyTop3(getCurrentMonthKey()),
    ambientTime: 0,
    thiefKittenId: null,
    escapeExit: { x: 1050, y: 300 },
    escapeElapsed: 0,
    thiefExitedElapsed: 0,
    escapeChirpPlayed: false,
    cucumber: null,
  });

  useEffect(() => {
    stateRef.current.toyType = toyType;
  }, [toyType]);

  // Subscribe to active monthly Top 3 in Firestore and archive previous month if needed
  useEffect(() => {
    void archivePreviousMonthWinnerIfNeeded(currentMonthKey);

    const unsubscribe = subscribeToMonthlyLeaderboard(
      currentMonthKey,
      (entries, offline) => {
        stateRef.current.hallOfFame = entries;
        setHallOfFame(entries);
        setIsOfflineFallback(offline);

        const topTime = entries[0]?.time ?? 0;
        if (topTime > stateRef.current.bestTime) {
          stateRef.current.bestTime = topTime;
          saveBestTime(topTime);
          setBestTime(topTime);
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentMonthKey]);

  const openPastChampions = useCallback(async () => {
    setShowPastChampions(true);
    setLoadingChampions(true);
    const { winners, usedLocalFallback } = await fetchPastChampions();
    setPastChampions(winners);
    if (usedLocalFallback) {
      setIsOfflineFallback(true);
    }
    setLoadingChampions(false);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const spawnCatchSparkles = useCallback((x: number, y: number) => {
    const colors = ['#E76F51', '#F4A261', '#F28482', '#52B788', '#F6CF7D'];
    stateRef.current.sparkles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      age: 0,
      maxAge: 0.65,
      size: 28,
      color: '#E76F51',
      kind: 'ring',
    });

    for (let i = 0; i < 14; i++) {
      const angle = (Math.PI * 2 * i) / 14 + (Math.random() * 0.3 - 0.15);
      const speed = 55 + Math.random() * 110;
      stateRef.current.sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        age: 0,
        maxAge: 0.7 + Math.random() * 0.45,
        size: i % 2 === 0 ? 8 : 4.5,
        color: colors[i % colors.length],
        kind: i % 2 === 0 ? 'heart' : 'dot',
      });
    }
  }, []);

  const startGame = useCallback((clientX?: number, clientY?: number) => {
    soundEngine.unlock();
    soundEngine.playStartChime();

    const s = stateRef.current;
    const canvas = canvasRef.current;

    if (canvas && clientX !== undefined && clientY !== undefined) {
      const rect = canvas.getBoundingClientRect();
      const px = Math.max(20, Math.min(s.width - 20, clientX - rect.left));
      const py = Math.max(20, Math.min(s.height - 20, clientY - rect.top));
      s.target = { x: px, y: py };
      s.prevTarget = { x: px, y: py };
    } else {
      s.target = { x: s.width / 2, y: s.height / 2 };
      s.prevTarget = { x: s.width / 2, y: s.height / 2 };
    }

    s.trail = [];
    s.kittens = [];
    s.pawPrints = [];
    s.sparkles = [];
    s.elapsed = 0;
    s.spawnTimer = 0;
    s.nextKittenId = 1;
    s.thiefKittenId = null;
    s.escapeElapsed = 0;
    s.thiefExitedElapsed = 0;
    s.escapeChirpPlayed = false;
    s.cucumber = createRandomCucumber(s.width, s.height, s.target);
    s.mode = 'PLAYING';

    // Spawn the very first kitten at the edge
    const firstKitten = createSpawnedKitten(
      s.nextKittenId++,
      s.width,
      s.height,
      s.target,
      0
    );
    s.kittens.push(firstKitten);
    soundEngine.playMeow(firstKitten.breed.pitchScale, 0.12);

    setElapsedSeconds(0);
    setKittensCount(1);
    setIsNewRecord(false);
    setQualifiesForHallOfFame(false);
    setSavedEntryId(null);
    setIsSubmittingScore(false);
    setScoreSubmitNotice(null);
    setCaughtBy(null);
    setShowPastChampions(false);
    setGameState('PLAYING');
  }, []);

  const handleSaveHallOfFame = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!qualifiesForHallOfFame || savedEntryId || isSubmittingScore) return;

      const trimmedName = (playerName.trim() || 'Anonymous').slice(0, 24);
      saveLastPlayerName(trimmedName);
      setPlayerName(trimmedName);
      setIsSubmittingScore(true);
      setScoreSubmitNotice(null);

      const result = await submitMonthlyScore(
        currentMonthKey,
        trimmedName,
        elapsedSeconds,
        kittensCount
      );

      stateRef.current.hallOfFame = result.entries;
      setHallOfFame(result.entries);
      setIsOfflineFallback(result.usedLocalFallback);
      setIsSubmittingScore(false);

      if (result.saved) {
        setSavedEntryId(result.savedEntryId || 'saved');
        if (result.usedLocalFallback) {
          setScoreSubmitNotice('Saved locally (offline mode).');
        }
      } else {
        setQualifiesForHallOfFame(false);
        setScoreSubmitNotice('Another player just set a higher Top 3 time!');
      }

      const topTime = result.entries[0]?.time ?? 0;
      if (topTime > stateRef.current.bestTime) {
        stateRef.current.bestTime = topTime;
        saveBestTime(topTime);
        setBestTime(topTime);
      }
    },
    [
      currentMonthKey,
      elapsedSeconds,
      isSubmittingScore,
      kittensCount,
      playerName,
      qualifiesForHallOfFame,
      savedEntryId,
    ]
  );

  // Initialize ambient preview kittens for title screen
  useEffect(() => {
    const s = stateRef.current;
    if (s.mode === 'TITLE_MENU' && s.kittens.length === 0) {
      s.kittens = [
        {
          id: 101,
          x: s.width * 0.22,
          y: s.height * 0.3,
          vx: 70,
          vy: 20,
          angle: 0.3,
          speed: 85,
          turnRate: 2.2,
          radius: 15,
          scale: 1,
          breed: KITTEN_BREEDS[0],
          runPhase: 0,
          tailPhase: 0,
          pawDistanceAccum: 0,
          nextPawSide: 1,
          spawnAge: 2,
          meowBubbleTimer: 0,
        },
        {
          id: 102,
          x: s.width * 0.78,
          y: s.height * 0.72,
          vx: -70,
          vy: -20,
          angle: -2.8,
          speed: 92,
          turnRate: 2.2,
          radius: 15,
          scale: 0.96,
          breed: KITTEN_BREEDS[2],
          runPhase: 1.5,
          tailPhase: 1.5,
          pawDistanceAccum: 0,
          nextPawSide: -1,
          spawnAge: 2,
          meowBubbleTimer: 0,
        },
      ];
    }
  }, []);

  // Auto-focus name input when a new Hall of Fame record is achieved
  useEffect(() => {
    if (gameState === 'GAME_OVER' && qualifiesForHallOfFame && !savedEntryId) {
      const timer = window.setTimeout(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [gameState, qualifiesForHallOfFame, savedEntryId]);

  // Keyboard shortcut for quick start / replay / modal escape (disabled while typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showPastChampions) {
        e.preventDefault();
        setShowPastChampions(false);
        return;
      }

      if (showPastChampions) return;

      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl?.tagName === 'INPUT' ||
        targetEl?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'INPUT';
      if (isTyping) return;

      if (e.key === 'Enter' || e.key === ' ') {
        if (
          stateRef.current.mode === 'TITLE_MENU' ||
          (stateRef.current.mode === 'GAME_OVER' &&
            (!qualifiesForHallOfFame || savedEntryId !== null))
        ) {
          e.preventDefault();
          startGame();
        }
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startGame, toggleMute, qualifiesForHallOfFame, savedEntryId, showPastChampions]);

  // Resize observer for crisp HiDPI canvas sizing
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));

      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const s = stateRef.current;
      s.width = w;
      s.height = h;
      s.target.x = Math.max(18, Math.min(w - 18, s.target.x));
      s.target.y = Math.max(18, Math.min(h - 18, s.target.y));
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    window.addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Main 60fps animation & game simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const s = stateRef.current;
      s.ambientTime += dt;

      // Update sparkles across all modes
      for (let i = s.sparkles.length - 1; i >= 0; i--) {
        const sp = s.sparkles[i];
        sp.age += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 90 * dt;
        if (sp.age >= sp.maxAge) {
          s.sparkles.splice(i, 1);
        }
      }

      // Fade paw prints
      for (let i = s.pawPrints.length - 1; i >= 0; i--) {
        const paw = s.pawPrints[i];
        paw.age += dt;
        if (paw.age >= paw.maxAge) {
          s.pawPrints.splice(i, 1);
        }
      }

      if (s.mode === 'TITLE_MENU') {
        // Gentle wandering preview kittens on the sunlit mat
        const centerTarget: Point = {
          x: s.width * 0.5 + Math.cos(s.ambientTime * 0.7) * (s.width * 0.24),
          y: s.height * 0.5 + Math.sin(s.ambientTime * 0.95) * (s.height * 0.2),
        };
        s.target = centerTarget;

        s.kittens.forEach((k, idx) => {
          const orbitOffset = idx * Math.PI;
          const aim: Point = {
            x: s.width * 0.5 + Math.cos(s.ambientTime * 0.8 + orbitOffset) * (s.width * 0.28),
            y: s.height * 0.5 + Math.sin(s.ambientTime * 1.1 + orbitOffset) * (s.height * 0.22),
          };
          const desired = Math.atan2(aim.y - k.y, aim.x - k.x);
          const diff = normalizeAngle(desired - k.angle);
          k.angle += Math.sign(diff) * Math.min(Math.abs(diff), k.turnRate * dt);
          k.x += Math.cos(k.angle) * k.speed * dt;
          k.y += Math.sin(k.angle) * k.speed * dt;
          k.runPhase += dt * 10;
          k.tailPhase += dt * 5;
          k.pawDistanceAccum += k.speed * dt;
          if (k.pawDistanceAccum >= 32) {
            k.pawDistanceAccum = 0;
            const perp = k.angle + Math.PI / 2;
            s.pawPrints.push({
              x: k.x + Math.cos(perp) * 5 * k.nextPawSide,
              y: k.y + Math.sin(perp) * 5 * k.nextPawSide,
              angle: k.angle,
              age: 0,
              maxAge: 2.2,
              scale: 0.9,
              color: 'rgba(158, 128, 106, 1)',
            });
            k.nextPawSide = k.nextPawSide === 1 ? -1 : 1;
          }
        });
      } else if (s.mode === 'PLAYING') {
        s.elapsed += dt;
        s.spawnTimer += dt;

        // Spawn a new kitten every 4 seconds
        if (s.spawnTimer >= SPAWN_INTERVAL_SECONDS) {
          s.spawnTimer -= SPAWN_INTERVAL_SECONDS;
          const newKitten = createSpawnedKitten(
            s.nextKittenId++,
            s.width,
            s.height,
            s.target,
            s.kittens.length
          );
          s.kittens.push(newKitten);
          soundEngine.playMeow(newKitten.breed.pitchScale, 0.13);
          setKittensCount(s.kittens.length);
        }

        // Keep cursor toy rolling smoothly around the cucumber rather than sitting inside it
        if (s.cucumber) {
          const cdx = s.target.x - s.cucumber.x;
          const cdy = s.target.y - s.cucumber.y;
          const cdist = Math.hypot(cdx, cdy);
          const toyMinDist = s.cucumber.radius + 6;
          if (cdist < toyMinDist) {
            const cnx = cdist > 0.001 ? cdx / cdist : 1;
            const cny = cdist > 0.001 ? cdy / cdist : 0;
            s.target = {
              x: s.cucumber.x + cnx * toyMinDist,
              y: s.cucumber.y + cny * toyMinDist,
            };
          }
        }

        // Update cursor yarn rotation and trailing thread
        const moveDist = Math.hypot(
          s.target.x - s.prevTarget.x,
          s.target.y - s.prevTarget.y
        );
        s.toyRotation += moveDist * 0.045;
        if (moveDist > 2) {
          s.trail.push({ x: s.target.x, y: s.target.y });
          if (s.trail.length > 18) {
            s.trail.shift();
          }
        } else if (s.trail.length > 0) {
          // Gently reel in trail slack when stationary
          const first = s.trail[0];
          first.x += (s.target.x - first.x) * Math.min(1, dt * 8);
          first.y += (s.target.y - first.y) * Math.min(1, dt * 8);
          if (Math.hypot(s.target.x - first.x, s.target.y - first.y) < 3) {
            s.trail.shift();
          }
        }
        s.prevTarget = { ...s.target };

        // Update each chasing kitten
        let caughtByKitten: Kitten | null = null;

        for (let i = 0; i < s.kittens.length; i++) {
          const k = s.kittens[i];
          k.spawnAge += dt;
          if (k.meowBubbleTimer > 0) {
            k.meowBubbleTimer = Math.max(0, k.meowBubbleTimer - dt);
          }

          // Smoothly steer toward the player's cursor toy
          const desiredAngle = Math.atan2(s.target.y - k.y, s.target.x - k.x);
          const angleDiff = normalizeAngle(desiredAngle - k.angle);
          const maxTurn = k.turnRate * dt;
          if (Math.abs(angleDiff) <= maxTurn) {
            k.angle = desiredAngle;
          } else {
            k.angle += Math.sign(angleDiff) * maxTurn;
          }

          // Slight natural speed ramp over very long runs so difficulty keeps feeling playful
          const timeBoost = Math.min(35, s.elapsed * 0.65);
          const effectiveSpeed = k.speed + timeBoost;

          let moveX = Math.cos(k.angle) * effectiveSpeed;
          let moveY = Math.sin(k.angle) * effectiveSpeed;

          // Soft kitten-to-kitten separation so the pack doesn't stack identically
          for (let j = 0; j < s.kittens.length; j++) {
            if (i === j) continue;
            const other = s.kittens[j];
            const dx = k.x - other.x;
            const dy = k.y - other.y;
            const dist = Math.hypot(dx, dy);
            const minSep = 34;
            if (dist > 0.01 && dist < minSep) {
              const push = ((minSep - dist) / minSep) * 110;
              moveX += (dx / dist) * push;
              moveY += (dy / dist) * push;
            }
          }

          // Kittens avoid the green cucumber
          const avoided = applyCucumberAvoidance(
            k,
            s.cucumber,
            s.target,
            moveX,
            moveY,
            effectiveSpeed,
            dt
          );
          moveX = avoided.moveX;
          moveY = avoided.moveY;

          const stepX = moveX * dt;
          const stepY = moveY * dt;
          k.x += stepX;
          k.y += stepY;
          enforceCucumberKeepOut(k, s.cucumber);

          const stepDist = Math.hypot(stepX, stepY);
          k.runPhase += dt * (8.5 + effectiveSpeed * 0.025);
          k.tailPhase += dt * 6.5;

          // Drop paw prints behind running kittens (once inside the mat)
          if (k.x > 8 && k.x < s.width - 8 && k.y > 8 && k.y < s.height - 8) {
            k.pawDistanceAccum += stepDist;
            if (k.pawDistanceAccum >= 28) {
              k.pawDistanceAccum = 0;
              const perpAngle = k.angle + Math.PI / 2;
              const sideOffset = 5.5 * k.scale * k.nextPawSide;
              const backOffset = 10 * k.scale;
              s.pawPrints.push({
                x: k.x - Math.cos(k.angle) * backOffset + Math.cos(perpAngle) * sideOffset,
                y: k.y - Math.sin(k.angle) * backOffset + Math.sin(perpAngle) * sideOffset,
                angle: k.angle,
                age: 0,
                maxAge: 2.5,
                scale: k.scale * 0.9,
                color: 'rgba(154, 124, 102, 1)',
              });
              k.nextPawSide = k.nextPawSide === 1 ? -1 : 1;
            }
          }

          // Collision test against cursor target (fair hitbox)
          const distToCursor = Math.hypot(s.target.x - k.x, s.target.y - k.y);
          if (distToCursor <= k.radius + 11) {
            caughtByKitten = k;
            break;
          }
        }

        if (caughtByKitten) {
          soundEngine.playCatchMeow();
          spawnCatchSparkles(s.target.x, s.target.y);

          const finalTime = Number(s.elapsed.toFixed(2));
          setElapsedSeconds(finalTime);
          setCaughtBy(caughtByKitten.breed);

          const hof = s.hallOfFame;
          const madeTopThree = qualifiesForTop3(finalTime, hof);
          setQualifiesForHallOfFame(madeTopThree);
          setSavedEntryId(null);
          setScoreSubmitNotice(null);

          const monthlyTop = hof[0]?.time ?? 0;
          if (finalTime > Math.max(s.bestTime, monthlyTop)) {
            s.bestTime = finalTime;
            saveBestTime(finalTime);
            setBestTime(finalTime);
            setIsNewRecord(true);
          } else {
            setIsNewRecord(false);
          }

          // Pick a dramatic off-screen exit point so the runaway chase is clearly visible
          const margin = 95;
          const clamp = (val: number, min: number, max: number) =>
            Math.max(min, Math.min(max, val));
          const exitCandidates: Point[] = [
            {
              x: -margin,
              y: clamp(caughtByKitten.y + (Math.random() - 0.5) * 180, 60, s.height - 60),
            },
            {
              x: s.width + margin,
              y: clamp(caughtByKitten.y + (Math.random() - 0.5) * 180, 60, s.height - 60),
            },
            {
              x: clamp(caughtByKitten.x + (Math.random() - 0.5) * 240, 70, s.width - 70),
              y: -margin,
            },
            {
              x: clamp(caughtByKitten.x + (Math.random() - 0.5) * 240, 70, s.width - 70),
              y: s.height + margin,
            },
          ];
          const minRunDist = Math.min(s.width, s.height) * 0.45;
          const goodExits = exitCandidates
            .filter(
              (pt) => Math.hypot(pt.x - caughtByKitten.x, pt.y - caughtByKitten.y) >= minRunDist
            )
            .sort(
              (a, b) =>
                Math.hypot(a.x - caughtByKitten.x, a.y - caughtByKitten.y) -
                Math.hypot(b.x - caughtByKitten.x, b.y - caughtByKitten.y)
            );
          const chosenExit =
            goodExits.length > 0
              ? goodExits[Math.floor(Math.random() * Math.min(2, goodExits.length))]
              : exitCandidates[0];

          s.thiefKittenId = caughtByKitten.id;
          s.escapeExit = chosenExit;
          s.escapeElapsed = 0;
          s.thiefExitedElapsed = 0;
          s.escapeChirpPlayed = false;

          // Exclamation bubbles for the thief and frantic followers
          caughtByKitten.bubbleText = 'mine!';
          caughtByKitten.meowBubbleTimer = 1.15;
          const followerBubbleWords = ['wait!', 'mew!', 'hey!'];
          let followerIdx = 0;
          for (const k of s.kittens) {
            if (k.id !== caughtByKitten.id) {
              if (followerIdx < 3) {
                k.bubbleText = followerBubbleWords[followerIdx % followerBubbleWords.length];
                k.meowBubbleTimer = 1.05;
              }
              followerIdx++;
            }
          }

          s.mode = 'ESCAPING';
          setGameState('ESCAPING');
        } else {
          hudSyncAccum += dt;
          if (hudSyncAccum >= 0.05) {
            hudSyncAccum = 0;
            setElapsedSeconds(s.elapsed);
          }
        }
      } else if (s.mode === 'ESCAPING') {
        s.escapeElapsed += dt;

        const thief = s.kittens.find((k) => k.id === s.thiefKittenId) || s.kittens[0];
        if (!s.escapeChirpPlayed && s.escapeElapsed >= 0.35 && s.kittens.length > 1) {
          s.escapeChirpPlayed = true;
          const follower = s.kittens.find((k) => k.id !== thief?.id);
          if (follower) {
            soundEngine.playMeow(follower.breed.pitchScale * 1.12, 0.1);
          }
        }

        if (thief) {
          thief.spawnAge += dt;
          if (thief.meowBubbleTimer > 0) {
            thief.meowBubbleTimer = Math.max(0, thief.meowBubbleTimer - dt);
          }

          // Thief sprints toward the off-screen exit with a playful bob/zig-zag
          const baseExitAngle = Math.atan2(
            s.escapeExit.y - thief.y,
            s.escapeExit.x - thief.x
          );
          const wobble = Math.sin(s.escapeElapsed * 7.5) * 0.16;
          const desiredAngle = baseExitAngle + wobble;
          const diff = normalizeAngle(desiredAngle - thief.angle);
          thief.angle += Math.sign(diff) * Math.min(Math.abs(diff), 7.5 * dt);

          const thiefSpeed = Math.max(310, thief.speed * 1.65);
          const thiefAvoided = applyCucumberAvoidance(
            thief,
            s.cucumber,
            s.escapeExit,
            Math.cos(thief.angle) * thiefSpeed,
            Math.sin(thief.angle) * thiefSpeed,
            thiefSpeed,
            dt
          );
          const stepX = thiefAvoided.moveX * dt;
          const stepY = thiefAvoided.moveY * dt;
          thief.x += stepX;
          thief.y += stepY;
          enforceCucumberKeepOut(thief, s.cucumber);
          thief.runPhase += dt * 18;
          thief.tailPhase += dt * 13;

          // Position the stolen ball/toy right in front of the thief's mouth
          const facingRight = Math.cos(thief.angle) >= 0;
          const hop = Math.abs(Math.cos(thief.runPhase)) * 3.5;
          const toyPos: Point = {
            x: thief.x + (facingRight ? 20 : -20) * thief.scale,
            y: thief.y + (-3 - hop) * thief.scale,
          };
          const moveDist = Math.hypot(
            toyPos.x - s.prevTarget.x,
            toyPos.y - s.prevTarget.y
          );
          s.toyRotation += moveDist * 0.055;
          s.target = toyPos;
          if (moveDist > 2) {
            s.trail.push({ x: toyPos.x, y: toyPos.y });
            if (s.trail.length > 20) {
              s.trail.shift();
            }
          }
          s.prevTarget = { ...toyPos };

          // Drop rapid paw prints while inside the mat
          if (thief.x > 4 && thief.x < s.width - 4 && thief.y > 4 && thief.y < s.height - 4) {
            thief.pawDistanceAccum += Math.hypot(stepX, stepY);
            if (thief.pawDistanceAccum >= 24) {
              thief.pawDistanceAccum = 0;
              const perpAngle = thief.angle + Math.PI / 2;
              const sideOffset = 5.5 * thief.scale * thief.nextPawSide;
              s.pawPrints.push({
                x: thief.x - Math.cos(thief.angle) * 10 * thief.scale + Math.cos(perpAngle) * sideOffset,
                y: thief.y - Math.sin(thief.angle) * 10 * thief.scale + Math.sin(perpAngle) * sideOffset,
                angle: thief.angle,
                age: 0,
                maxAge: 2.5,
                scale: thief.scale * 0.9,
                color: 'rgba(154, 124, 102, 1)',
              });
              thief.nextPawSide = thief.nextPawSide === 1 ? -1 : 1;
            }
          }
        }

        // Frantic follower kittens chase after the thief & stolen toy
        for (let i = 0; i < s.kittens.length; i++) {
          const k = s.kittens[i];
          if (thief && k.id === thief.id) continue;

          k.spawnAge += dt;
          if (k.meowBubbleTimer > 0) {
            k.meowBubbleTimer = Math.max(0, k.meowBubbleTimer - dt);
          }

          const chaseTarget = thief ? s.target : s.escapeExit;
          const desiredAngle = Math.atan2(chaseTarget.y - k.y, chaseTarget.x - k.x);
          const angleDiff = normalizeAngle(desiredAngle - k.angle);
          const franticTurn = 9.0 * dt;
          k.angle += Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), franticTurn);

          // Slightly faster than normal + jittery urgency so they scramble behind
          const franticSpeed = Math.max(285, k.speed * 1.55) + (i % 3) * 14;
          let moveX = Math.cos(k.angle) * franticSpeed;
          let moveY = Math.sin(k.angle) * franticSpeed;

          // Keep a lively swarm separation so they don't collapse into one dot
          for (let j = 0; j < s.kittens.length; j++) {
            if (i === j) continue;
            const other = s.kittens[j];
            const dx = k.x - other.x;
            const dy = k.y - other.y;
            const dist = Math.hypot(dx, dy);
            const minSep = 30;
            if (dist > 0.01 && dist < minSep) {
              const push = ((minSep - dist) / minSep) * 140;
              moveX += (dx / dist) * push;
              moveY += (dy / dist) * push;
            }
          }

          const followerAvoided = applyCucumberAvoidance(
            k,
            s.cucumber,
            chaseTarget,
            moveX,
            moveY,
            franticSpeed,
            dt
          );
          moveX = followerAvoided.moveX;
          moveY = followerAvoided.moveY;

          const stepX = moveX * dt;
          const stepY = moveY * dt;
          k.x += stepX;
          k.y += stepY;
          enforceCucumberKeepOut(k, s.cucumber);
          k.runPhase += dt * 19;
          k.tailPhase += dt * 14;

          if (k.x > 4 && k.x < s.width - 4 && k.y > 4 && k.y < s.height - 4) {
            k.pawDistanceAccum += Math.hypot(stepX, stepY);
            if (k.pawDistanceAccum >= 24) {
              k.pawDistanceAccum = 0;
              const perpAngle = k.angle + Math.PI / 2;
              const sideOffset = 5.5 * k.scale * k.nextPawSide;
              s.pawPrints.push({
                x: k.x - Math.cos(k.angle) * 10 * k.scale + Math.cos(perpAngle) * sideOffset,
                y: k.y - Math.sin(k.angle) * 10 * k.scale + Math.sin(perpAngle) * sideOffset,
                angle: k.angle,
                age: 0,
                maxAge: 2.5,
                scale: k.scale * 0.9,
                color: 'rgba(154, 124, 102, 1)',
              });
              k.nextPawSide = k.nextPawSide === 1 ? -1 : 1;
            }
          }
        }

        // Check if thief & pack have exited the screen area
        const isOffScreen = (k: Kitten, pad = 55) =>
          k.x < -pad || k.x > s.width + pad || k.y < -pad || k.y > s.height + pad;

        const thiefExited = !thief || isOffScreen(thief, 55);
        if (thiefExited) {
          s.thiefExitedElapsed += dt;
        }
        const allExited = s.kittens.every((k) => isOffScreen(k, 50));

        if (
          allExited ||
          (thiefExited && s.thiefExitedElapsed >= 0.75) ||
          s.escapeElapsed >= 3.8
        ) {
          s.mode = 'GAME_OVER';
          setGameState('GAME_OVER');
        }
      }

      // Render frame
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        drawPlayMatBackground(ctx, s.width, s.height);
        drawPawPrints(ctx, s.pawPrints);

        if (s.cucumber && s.mode !== 'TITLE_MENU') {
          drawCucumber(ctx, s.cucumber);
        }

        if (s.mode === 'PLAYING') {
          drawCursorToy(
            ctx,
            s.target,
            s.trail,
            s.toyType,
            s.toyRotation,
            s.ambientTime
          );
        }

        // Depth-sort kittens by Y so lower kittens naturally overlap upper ones
        const sortedKittens = [...s.kittens].sort((a, b) => a.y - b.y);
        for (const kitten of sortedKittens) {
          const isHappy =
            s.mode === 'GAME_OVER' ||
            (s.mode === 'ESCAPING' && kitten.id === s.thiefKittenId);
          drawKitten(ctx, kitten, s.target, isHappy);
        }

        // Draw stolen toy in front of the thief kitten during ESCAPING
        if (s.mode === 'ESCAPING') {
          drawCursorToy(
            ctx,
            s.target,
            s.trail,
            s.toyType,
            s.toyRotation,
            s.ambientTime
          );
        }

        drawSparkles(ctx, s.sparkles);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [spawnCatchSparkles]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current.mode !== 'PLAYING') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(16, Math.min(stateRef.current.width - 16, e.clientX - rect.left));
    const y = Math.max(16, Math.min(stateRef.current.height - 16, e.clientY - rect.top));
    stateRef.current.target = { x, y };
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current.mode !== 'PLAYING') return;
    soundEngine.unlock();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(16, Math.min(stateRef.current.width - 16, e.clientX - rect.left));
    const y = Math.max(16, Math.min(stateRef.current.height - 16, e.clientY - rect.top));
    stateRef.current.target = { x, y };
  }, []);

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#FAF6EE] text-[#2D241E]">
      {/* Clean Top Bar: Wordmark — Live Stats — Sound Toggle */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E7DEC8] bg-[#FFFDF9] px-5 sm:px-7">
        <span className="font-display text-xl font-semibold tracking-tight text-[#2D241E] whitespace-nowrap shrink-0">
          Kitten Chase
        </span>

        <div
          aria-live="polite"
          className="flex items-center gap-3 sm:gap-5 text-sm text-[#6B5B4E]"
        >
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-xs font-medium text-[#8C7A6B]">Time</span>
            <span className="font-mono text-base font-semibold tabular-nums text-[#2D241E]">
              {formatTime(elapsedSeconds)}
            </span>
          </div>

          <span aria-hidden="true" className="text-[#D2C5B0]">
            ·
          </span>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-xs font-medium text-[#8C7A6B]">Kittens Chasing</span>
            <span className="font-mono text-base font-semibold tabular-nums text-[#D95D39]">
              {kittensCount}
            </span>
          </div>

          <span aria-hidden="true" className="hidden sm:inline text-[#D2C5B0]">
            ·
          </span>

          <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-xs font-medium text-[#8C7A6B]">Best</span>
            <span className="font-mono text-base font-semibold tabular-nums text-[#2D241E]">
              {formatTime(bestTime)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#E2D6C1] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#4A3D34] transition-colors duration-150 hover:bg-[#F2E9D8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? (
            <>
              <VolumeX className="h-4 w-4 text-[#8C7A6B]" />
              <span className="hidden sm:inline">Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4 text-[#D95D39]" />
              <span className="hidden sm:inline">Sound On</span>
            </>
          )}
        </button>
      </header>

      {/* Main Sunlit Play Arena */}
      <main ref={containerRef} className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          className={`block h-full w-full touch-none ${
            gameState === 'PLAYING' ? 'cursor-none' : 'cursor-default'
          }`}
        />

        {/* Kids-style semi-transparent corner label */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-4 right-5 select-none opacity-55 -rotate-2 sm:top-5 sm:right-7"
        >
          <span className="font-display text-xl font-bold tracking-wide text-[#E76F51] drop-shadow-[0_2px_0_rgba(255,253,249,0.95)] sm:text-2xl">
            Labu&apos;s game
          </span>
        </div>

        {/* Title / Start Screen */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2D241E]/10 p-4 backdrop-blur-[1.5px]">
            <div className="max-h-[calc(100dvh-5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E7DEC8] bg-[#FFFDF9] p-7 text-center shadow-[0_20px_50px_rgba(72,52,38,0.12)]">
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#2D241E] sm:text-4xl">
                Kitten Chase
              </h1>
              <p className="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-[#6B5B4E]">
                Move your cursor to keep your toy away from the playful kittens. Every 4 seconds,
                another kitten joins the chase!
              </p>

              {/* Cursor Toy Selector */}
              <div className="mt-5">
                <div className="mb-2 text-xs font-semibold text-[#8C7A6B]">
                  Choose your cursor toy
                </div>
                <div
                  role="radiogroup"
                  aria-label="Cursor toy"
                  className="mx-auto inline-flex rounded-xl border border-[#E7DEC8] bg-[#FAF6EE] p-1"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={toyType === 'yarn'}
                    onClick={() => setToyType('yarn')}
                    className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                      toyType === 'yarn'
                        ? 'bg-[#FFFDF9] text-[#D95D39] shadow-sm'
                        : 'text-[#6B5B4E] hover:text-[#2D241E]'
                    }`}
                  >
                    Yarn Ball
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={toyType === 'feather'}
                    onClick={() => setToyType('feather')}
                    className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                      toyType === 'feather'
                        ? 'bg-[#FFFDF9] text-[#2D6A4F] shadow-sm'
                        : 'text-[#6B5B4E] hover:text-[#2D241E]'
                    }`}
                  >
                    Feather Toy
                  </button>
                </div>
              </div>

              {/* Monthly Top 3 Hall of Fame */}
              <div className="mt-6 border-t border-[#ECE3D3] pt-4 text-left">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B5B4E]">
                    <Trophy className="h-3.5 w-3.5 text-[#D9822B]" />
                    <span>Hall of Fame</span>
                    <span aria-hidden="true" className="text-[#D2C5B0]">
                      ·
                    </span>
                    <span className="font-medium text-[#8C7A6B]">{currentMonthLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void openPastChampions()}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E2D6C1] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold text-[#5C4D42] transition-colors duration-150 hover:bg-[#F2E9D8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Award className="h-3.5 w-3.5 text-[#D9822B]" />
                    <span>Past Champions</span>
                  </button>
                </div>

                {hallOfFame.length === 0 ? (
                  <p className="py-2 text-center text-xs text-[#8C7A6B]">
                    No {currentMonthLabel} records yet. Be the first!
                  </p>
                ) : (
                  <ol className="divide-y divide-[#F1E9DA]">
                    {[0, 1, 2].map((slotIdx) => {
                      const entry = hallOfFame[slotIdx];
                      return (
                        <li
                          key={entry ? entry.id : `empty-title-${slotIdx}`}
                          className="flex items-center justify-between gap-3 py-1.5 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`w-4 font-mono text-xs font-semibold tabular-nums ${
                                slotIdx === 0 ? 'text-[#D9822B]' : 'text-[#8C7A6B]'
                              }`}
                            >
                              {slotIdx + 1}.
                            </span>
                            {entry ? (
                              <span className="truncate font-medium text-[#2D241E]">
                                {entry.name}
                              </span>
                            ) : (
                              <span className="text-xs text-[#B8A99A]">—</span>
                            )}
                          </div>
                          {entry ? (
                            <div className="flex shrink-0 items-baseline gap-2 text-xs text-[#8C7A6B]">
                              <span>
                                {entry.kittens} {entry.kittens === 1 ? 'kitten' : 'kittens'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-sm font-semibold tabular-nums text-[#2D241E]">
                                {formatTime(entry.time)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-[#B8A99A]">—</span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}

                {isOfflineFallback && (
                  <p className="mt-1.5 text-center text-[11px] text-[#8C7A6B]">
                    Showing local records while offline
                  </p>
                )}
              </div>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={(e) => startGame(e.clientX, e.clientY)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D95D39] px-7 py-3 text-base font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#C34B29] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Game</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Past Champions Modal */}
        {showPastChampions && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="past-champions-title"
            onClick={() => setShowPastChampions(false)}
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#2D241E]/25 p-4 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[calc(100dvh-5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E7DEC8] bg-[#FFFDF9] p-6 shadow-[0_24px_60px_rgba(72,52,38,0.18)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#ECE3D3] pb-3.5">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-[#D9822B]" />
                  <h2
                    id="past-champions-title"
                    className="font-display text-xl font-bold text-[#2D241E]"
                  >
                    Past Champions
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPastChampions(false)}
                  aria-label="Close Past Champions"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6B5B4E] transition-colors hover:bg-[#FAF6EE] hover:text-[#2D241E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4">
                {loadingChampions ? (
                  <p className="py-8 text-center text-sm text-[#8C7A6B]">
                    Loading past monthly champions...
                  </p>
                ) : pastChampions.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#8C7A6B]">
                    No past monthly champions archived yet. Top scorers are archived at the start
                    of each new month!
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1E9DA]">
                    {pastChampions.map((winner) => (
                      <li
                        key={winner.monthKey}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#8C7A6B]">
                            {winner.monthLabel}
                          </div>
                          <div className="truncate font-semibold text-[#2D241E]">
                            {winner.winnerName}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-2 text-xs text-[#8C7A6B]">
                          <span>
                            {winner.kittens} {winner.kittens === 1 ? 'kitten' : 'kittens'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-base font-semibold tabular-nums text-[#D95D39]">
                            {formatTime(winner.time)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => setShowPastChampions(false)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-[#E2D6C1] bg-[#FAF6EE] px-5 py-2 text-sm font-semibold text-[#4A3D34] transition-colors hover:bg-[#F2E9D8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] whitespace-nowrap cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Caught! Game Over Screen */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2D241E]/14 p-4 backdrop-blur-[2px]">
            <div className="max-h-[calc(100dvh-5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E7DEC8] bg-[#FFFDF9] p-7 text-center shadow-[0_20px_50px_rgba(72,52,38,0.14)]">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#D95D39] sm:text-4xl">
                Caught!
              </h2>
              <p className="mt-1.5 text-sm text-[#6B5B4E]">
                {caughtBy
                  ? `${caughtBy.name} pounced right onto your ${
                      toyType === 'yarn' ? 'yarn ball' : 'feather toy'
                    }!`
                  : 'A playful kitten caught your cursor!'}
              </p>

              {/* Clean Unboxed Stats Grid */}
              <div className="mt-5 grid grid-cols-3 gap-3 border-y border-[#ECE3D3] py-3.5">
                <div>
                  <div className="text-xs font-medium text-[#8C7A6B]">Survival Time</div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#2D241E]">
                    {formatTime(elapsedSeconds)}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[#8C7A6B]">
                    Highest Record
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#2D241E]">
                    {formatTime(bestTime)}
                  </div>
                  {isNewRecord && (
                    <div className="mt-0.5 text-[11px] font-semibold text-[#2D6A4F]">
                      New #1 Record!
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-medium text-[#8C7A6B]">Kittens</div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#D95D39]">
                    {kittensCount}
                  </div>
                </div>
              </div>

              {/* Name Entry Form when player qualifies for Top 3 Hall of Fame */}
              {qualifiesForHallOfFame && !savedEntryId && (
                <form
                  onSubmit={(e) => void handleSaveHallOfFame(e)}
                  className="mt-4 border-b border-[#ECE3D3] pb-4 text-left"
                >
                  <label
                    htmlFor="hall-of-fame-name"
                    className="block text-xs font-semibold text-[#2D6A4F]"
                  >
                    {isNewRecord
                      ? `New #1 ${currentMonthLabel} Record! Enter your nickname:`
                      : `${currentMonthLabel} Top 3! Enter your nickname:`}
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      ref={nameInputRef}
                      id="hall-of-fame-name"
                      type="text"
                      maxLength={24}
                      disabled={isSubmittingScore}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Your nickname"
                      className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#D9CCB8] bg-[#FAF6EE] px-3 py-1.5 text-sm font-medium text-[#2D241E] placeholder-[#9C8B7B] focus:border-[#D95D39] focus:bg-[#FFFDF9] focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={isSubmittingScore}
                      className="min-h-[40px] shrink-0 rounded-lg bg-[#2D6A4F] px-4 py-1.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#23543E] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F] whitespace-nowrap cursor-pointer"
                    >
                      {isSubmittingScore ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              )}

              {scoreSubmitNotice && (
                <p className="mt-2.5 text-xs font-medium text-[#8C7A6B]">
                  {scoreSubmitNotice}
                </p>
              )}

              {/* Monthly Top 3 Hall of Fame */}
              <div className="mt-4 text-left">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B5B4E]">
                    <Trophy className="h-3.5 w-3.5 text-[#D9822B]" />
                    <span>Hall of Fame</span>
                    <span aria-hidden="true" className="text-[#D2C5B0]">
                      ·
                    </span>
                    <span className="font-medium text-[#8C7A6B]">{currentMonthLabel}</span>
                  </span>
                  <span className="text-xs text-[#8C7A6B]">Top 3</span>
                </div>

                {hallOfFame.length === 0 ? (
                  <p className="py-1.5 text-center text-xs text-[#8C7A6B]">
                    Save your nickname above to claim the first spot!
                  </p>
                ) : (
                  <ol className="divide-y divide-[#F1E9DA]">
                    {[0, 1, 2].map((slotIdx) => {
                      const entry = hallOfFame[slotIdx];
                      const isJustSaved = entry && entry.id === savedEntryId;
                      return (
                        <li
                          key={entry ? entry.id : `empty-over-${slotIdx}`}
                          className="flex items-center justify-between gap-3 py-1.5 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`w-4 font-mono text-xs font-semibold tabular-nums ${
                                slotIdx === 0 ? 'text-[#D9822B]' : 'text-[#8C7A6B]'
                              }`}
                            >
                              {slotIdx + 1}.
                            </span>
                            {entry ? (
                              <span
                                className={`truncate ${
                                  isJustSaved
                                    ? 'font-bold text-[#2D6A4F]'
                                    : 'font-medium text-[#2D241E]'
                                }`}
                              >
                                {entry.name}
                              </span>
                            ) : (
                              <span className="text-xs text-[#B8A99A]">—</span>
                            )}
                          </div>
                          {entry ? (
                            <div className="flex shrink-0 items-baseline gap-2 text-xs text-[#8C7A6B]">
                              <span>
                                {entry.kittens} {entry.kittens === 1 ? 'kitten' : 'kittens'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-sm font-semibold tabular-nums text-[#2D241E]">
                                {formatTime(entry.time)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-[#B8A99A]">—</span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {/* Toy toggle for next run */}
              <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#7A6A5D]">
                <span>Toy:</span>
                <button
                  type="button"
                  onClick={() => setToyType('yarn')}
                  className={`font-semibold transition-colors cursor-pointer ${
                    toyType === 'yarn'
                      ? 'text-[#D95D39] underline underline-offset-4'
                      : 'text-[#6B5B4E] hover:text-[#2D241E]'
                  }`}
                >
                  Yarn Ball
                </button>
                <span aria-hidden="true" className="text-[#D2C5B0]">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => setToyType('feather')}
                  className={`font-semibold transition-colors cursor-pointer ${
                    toyType === 'feather'
                      ? 'text-[#2D6A4F] underline underline-offset-4'
                      : 'text-[#6B5B4E] hover:text-[#2D241E]'
                  }`}
                >
                  Feather Toy
                </button>
              </div>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={(e) => startGame(e.clientX, e.clientY)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D95D39] px-7 py-3 text-base font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#C34B29] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Play Again</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
