export type GameState = 'TITLE_MENU' | 'PLAYING' | 'ESCAPING' | 'GAME_OVER';

export type ToyType = 'yarn' | 'feather';

export interface HallOfFameEntry {
  id: string;
  name: string;
  time: number;
  kittens: number;
  updatedAtMs?: number;
}

export interface MonthlyWinner {
  monthKey: string;
  monthLabel: string;
  winnerName: string;
  time: number;
  kittens: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface KittenBreed {
  id: string;
  name: string;
  bodyColor: string;
  secondaryColor: string;
  bellyColor: string;
  earInnerColor: string;
  pattern: 'tabby' | 'tuxedo' | 'calico' | 'siamese' | 'solid' | 'spotted';
  noseColor: string;
  eyeColor: string;
  pitchScale: number;
}

export interface Kitten {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  turnRate: number;
  radius: number;
  scale: number;
  breed: KittenBreed;
  runPhase: number;
  tailPhase: number;
  pawDistanceAccum: number;
  nextPawSide: 1 | -1;
  spawnAge: number;
  meowBubbleTimer: number;
  bubbleText?: string;
  cucumberSpookCooldown?: number;
}

export interface Cucumber {
  x: number;
  y: number;
  angle: number;
  radius: number;
  avoidRadius: number;
}

export interface PawPrint {
  x: number;
  y: number;
  angle: number;
  age: number;
  maxAge: number;
  scale: number;
  color: string;
}

export interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  size: number;
  color: string;
  kind: 'heart' | 'dot' | 'ring';
}

export const KITTEN_BREEDS: KittenBreed[] = [
  {
    id: 'ginger-tabby',
    name: 'Marmalade Tabby',
    bodyColor: '#F4A261',
    secondaryColor: '#D97236',
    bellyColor: '#FFF3E4',
    earInnerColor: '#F7B2BD',
    pattern: 'tabby',
    noseColor: '#F08080',
    eyeColor: '#2D241E',
    pitchScale: 1.04,
  },
  {
    id: 'tuxedo',
    name: 'Tuxedo Kitten',
    bodyColor: '#3A3637',
    secondaryColor: '#242122',
    bellyColor: '#FFFDF9',
    earInnerColor: '#F4ACB7',
    pattern: 'tuxedo',
    noseColor: '#F2949C',
    eyeColor: '#242122',
    pitchScale: 0.96,
  },
  {
    id: 'calico',
    name: 'Sunny Calico',
    bodyColor: '#FFF9F0',
    secondaryColor: '#E78A4E',
    bellyColor: '#FFFFFF',
    earInnerColor: '#F7B2BD',
    pattern: 'calico',
    noseColor: '#F08080',
    eyeColor: '#2D241E',
    pitchScale: 1.12,
  },
  {
    id: 'russian-blue',
    name: 'Misty Blue',
    bodyColor: '#909EB2',
    secondaryColor: '#6D7B91',
    bellyColor: '#E5E9F0',
    earInnerColor: '#F2B5C4',
    pattern: 'solid',
    noseColor: '#C48A96',
    eyeColor: '#232830',
    pitchScale: 1.0,
  },
  {
    id: 'siamese',
    name: 'Cocoa Siamese',
    bodyColor: '#F3E5D0',
    secondaryColor: '#6D5447',
    bellyColor: '#FAF3E8',
    earInnerColor: '#E8A5B0',
    pattern: 'siamese',
    noseColor: '#6D5447',
    eyeColor: '#3A6EA5',
    pitchScale: 1.16,
  },
  {
    id: 'butterscotch',
    name: 'Butterscotch',
    bodyColor: '#F6CF7D',
    secondaryColor: '#D99B38',
    bellyColor: '#FFF9EB',
    earInnerColor: '#F7B2BD',
    pattern: 'spotted',
    noseColor: '#EE8B8B',
    eyeColor: '#2D241E',
    pitchScale: 0.92,
  },
];
