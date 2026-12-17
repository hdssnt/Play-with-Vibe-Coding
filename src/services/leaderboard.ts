import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
} from 'firebase/firestore';
import { db } from '../firebase';
import { HallOfFameEntry, MonthlyWinner } from '../game/types';

export const MAX_HALL_OF_FAME = 3;

const LEGACY_HOF_KEY = 'kitten_chase_hall_of_fame_v1';
const MONTHLY_HOF_PREFIX = 'kitten_chase_monthly_hof_v1_';
const LOCAL_WINNERS_KEY = 'kitten_chase_monthly_winners_v1';

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return getCurrentMonthKey(d);
  }
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return monthKey;
  }
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

interface RawFirestoreTop3Item {
  name?: unknown;
  time?: unknown;
  kittens?: unknown;
  updatedAt?: unknown;
}

function toMillis(updatedAt: unknown): number {
  if (updatedAt instanceof Timestamp) {
    return updatedAt.toMillis();
  }
  if (
    updatedAt &&
    typeof updatedAt === 'object' &&
    'toMillis' in updatedAt &&
    typeof (updatedAt as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (updatedAt as { toMillis: () => number }).toMillis();
  }
  if (typeof updatedAt === 'number' && Number.isFinite(updatedAt)) {
    return updatedAt;
  }
  return Date.now();
}

function normalizeEntries(rawList: unknown): HallOfFameEntry[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item, index): HallOfFameEntry | null => {
      if (!item || typeof item !== 'object') return null;
      const raw = item as RawFirestoreTop3Item;
      const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 24) : '';
      const time = typeof raw.time === 'number' && Number.isFinite(raw.time) ? raw.time : 0;
      const kittens =
        typeof raw.kittens === 'number' && Number.isFinite(raw.kittens)
          ? Math.max(1, Math.round(raw.kittens))
          : 1;
      if (!name || time <= 0) return null;
      const updatedAtMs = toMillis(raw.updatedAt);
      return {
        id: `${name}-${time.toFixed(2)}-${updatedAtMs}-${index}`,
        name,
        time: Number(time.toFixed(2)),
        kittens,
        updatedAtMs,
      };
    })
    .filter((x): x is HallOfFameEntry => x !== null)
    .sort((a, b) => b.time - a.time)
    .slice(0, MAX_HALL_OF_FAME);
}

export function loadLocalMonthlyTop3(monthKey: string): HallOfFameEntry[] {
  try {
    const raw = window.localStorage.getItem(`${MONTHLY_HOF_PREFIX}${monthKey}`);
    if (raw) {
      return normalizeEntries(JSON.parse(raw));
    }
    const legacyRaw = window.localStorage.getItem(LEGACY_HOF_KEY);
    if (legacyRaw) {
      return normalizeEntries(JSON.parse(legacyRaw));
    }
    return [];
  } catch {
    return [];
  }
}

export function saveLocalMonthlyTop3(monthKey: string, entries: HallOfFameEntry[]): void {
  try {
    const clean = entries.slice(0, MAX_HALL_OF_FAME);
    window.localStorage.setItem(`${MONTHLY_HOF_PREFIX}${monthKey}`, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalWinners(): MonthlyWinner[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_WINNERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (w): w is MonthlyWinner =>
          Boolean(w) &&
          typeof w.monthKey === 'string' &&
          typeof w.monthLabel === 'string' &&
          typeof w.winnerName === 'string' &&
          typeof w.time === 'number' &&
          typeof w.kittens === 'number'
      )
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  } catch {
    return [];
  }
}

function saveLocalWinners(winners: MonthlyWinner[]): void {
  try {
    window.localStorage.setItem(LOCAL_WINNERS_KEY, JSON.stringify(winners));
  } catch {
    // Ignore storage quota errors
  }
}

export function qualifiesForTop3(time: number, currentTop3: HallOfFameEntry[]): boolean {
  if (time <= 0) return false;
  if (currentTop3.length < MAX_HALL_OF_FAME) return true;
  return time > currentTop3[currentTop3.length - 1].time;
}

export function subscribeToMonthlyLeaderboard(
  monthKey: string,
  onData: (entries: HallOfFameEntry[], isOfflineFallback: boolean) => void
): () => void {
  const cached = loadLocalMonthlyTop3(monthKey);
  onData(cached, false);

  try {
    const ref = doc(db, 'monthly_leaderboards', monthKey);
    const unsubscribe = onSnapshot(
      ref,
      (snapshot) => {
        if (!snapshot.exists()) {
          saveLocalMonthlyTop3(monthKey, []);
          onData([], false);
          return;
        }
        const data = snapshot.data();
        const entries = normalizeEntries(data?.top3);
        saveLocalMonthlyTop3(monthKey, entries);
        onData(entries, false);
      },
      () => {
        // Gracefully fall back to local cache on offline or Firestore error
        onData(loadLocalMonthlyTop3(monthKey), true);
      }
    );
    return unsubscribe;
  } catch {
    onData(cached, true);
    return () => {};
  }
}

export interface SubmitScoreResult {
  saved: boolean;
  entries: HallOfFameEntry[];
  savedEntryId: string | null;
  usedLocalFallback: boolean;
}

export async function submitMonthlyScore(
  monthKey: string,
  name: string,
  time: number,
  kittens: number
): Promise<SubmitScoreResult> {
  const cleanName = (name.trim() || 'Anonymous').slice(0, 24);
  const cleanTime = Number(Math.max(0.01, time).toFixed(2));
  const cleanKittens = Math.max(1, Math.round(kittens));

  try {
    const ref = doc(db, 'monthly_leaderboards', monthKey);
    const nowTimestamp = Timestamp.now();
    const nowMs = nowTimestamp.toMillis();

    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const existingRaw = snap.exists() ? snap.data()?.top3 : [];
      const existingList: Array<{
        name: string;
        time: number;
        kittens: number;
        updatedAt: Timestamp;
      }> = Array.isArray(existingRaw)
        ? existingRaw
            .map((item) => {
              if (!item || typeof item !== 'object') return null;
              const r = item as RawFirestoreTop3Item;
              const n = typeof r.name === 'string' ? r.name.trim().slice(0, 24) : '';
              const t = typeof r.time === 'number' && Number.isFinite(r.time) ? r.time : 0;
              const k =
                typeof r.kittens === 'number' && Number.isFinite(r.kittens)
                  ? Math.max(1, Math.round(r.kittens))
                  : 1;
              if (!n || t <= 0) return null;
              const ts =
                r.updatedAt instanceof Timestamp
                  ? r.updatedAt
                  : Timestamp.fromMillis(toMillis(r.updatedAt));
              return { name: n, time: Number(t.toFixed(2)), kittens: k, updatedAt: ts };
            })
            .filter(
              (
                x
              ): x is { name: string; time: number; kittens: number; updatedAt: Timestamp } =>
                x !== null
            )
            .sort((a, b) => b.time - a.time)
            .slice(0, MAX_HALL_OF_FAME)
        : [];

      const qualifies =
        existingList.length < MAX_HALL_OF_FAME ||
        cleanTime > existingList[existingList.length - 1].time;

      if (!qualifies) {
        return {
          saved: false,
          rawTop3: existingList,
        };
      }

      const nextTop3 = [
        ...existingList,
        {
          name: cleanName,
          time: cleanTime,
          kittens: cleanKittens,
          updatedAt: nowTimestamp,
        },
      ]
        .sort((a, b) => b.time - a.time)
        .slice(0, MAX_HALL_OF_FAME);

      tx.set(ref, {
        monthKey,
        top3: nextTop3,
      });

      return {
        saved: true,
        rawTop3: nextTop3,
      };
    });

    const normalized = normalizeEntries(result.rawTop3);
    saveLocalMonthlyTop3(monthKey, normalized);

    const matched = result.saved
      ? normalized.find(
          (e) =>
            e.name === cleanName &&
            Math.abs(e.time - cleanTime) < 0.01 &&
            Math.abs((e.updatedAtMs ?? 0) - nowMs) < 5000
        ) ?? normalized.find((e) => e.name === cleanName && Math.abs(e.time - cleanTime) < 0.01)
      : undefined;

    return {
      saved: result.saved,
      entries: normalized,
      savedEntryId: matched?.id ?? null,
      usedLocalFallback: false,
    };
  } catch {
    // Graceful fallback to localStorage when offline or Firestore fails
    const existing = loadLocalMonthlyTop3(monthKey);
    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newEntry: HallOfFameEntry = {
      id: localId,
      name: cleanName,
      time: cleanTime,
      kittens: cleanKittens,
      updatedAtMs: Date.now(),
    };
    const updated = [...existing, newEntry]
      .sort((a, b) => b.time - a.time)
      .slice(0, MAX_HALL_OF_FAME);
    saveLocalMonthlyTop3(monthKey, updated);

    const stayed = updated.some((e) => e.id === localId);
    return {
      saved: stayed,
      entries: updated,
      savedEntryId: stayed ? localId : null,
      usedLocalFallback: true,
    };
  }
}

export async function archivePreviousMonthWinnerIfNeeded(
  currentMonthKey: string
): Promise<void> {
  const prevMonthKey = getPreviousMonthKey(currentMonthKey);
  try {
    const winnerRef = doc(db, 'monthly_winners', prevMonthKey);
    const winnerSnap = await getDoc(winnerRef);
    if (winnerSnap.exists()) {
      return;
    }

    const prevLeaderboardRef = doc(db, 'monthly_leaderboards', prevMonthKey);
    const prevLeaderboardSnap = await getDoc(prevLeaderboardRef);
    if (!prevLeaderboardSnap.exists()) {
      return;
    }

    const entries = normalizeEntries(prevLeaderboardSnap.data()?.top3);
    if (entries.length === 0) {
      return;
    }

    const champion = entries[0];
    const winnerPayload: MonthlyWinner = {
      monthKey: prevMonthKey,
      monthLabel: formatMonthLabel(prevMonthKey),
      winnerName: champion.name,
      time: champion.time,
      kittens: champion.kittens,
    };

    await runTransaction(db, async (tx) => {
      const existingWinner = await tx.get(winnerRef);
      if (existingWinner.exists()) return;
      tx.set(winnerRef, winnerPayload);
    });

    const cachedWinners = loadLocalWinners();
    if (!cachedWinners.some((w) => w.monthKey === prevMonthKey)) {
      saveLocalWinners(
        [...cachedWinners, winnerPayload].sort((a, b) =>
          b.monthKey.localeCompare(a.monthKey)
        )
      );
    }
  } catch {
    // Offline or no previous month document — fail silently without blocking app
  }
}

export async function fetchPastChampions(): Promise<{
  winners: MonthlyWinner[];
  usedLocalFallback: boolean;
}> {
  try {
    const winnersQuery = query(
      collection(db, 'monthly_winners'),
      orderBy('monthKey', 'desc'),
      limit(36)
    );
    const snap = await getDocs(winnersQuery);
    const winners: MonthlyWinner[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const monthKey =
        typeof data.monthKey === 'string' ? data.monthKey : docSnap.id;
      const monthLabel =
        typeof data.monthLabel === 'string'
          ? data.monthLabel
          : formatMonthLabel(monthKey);
      const winnerName =
        typeof data.winnerName === 'string' ? data.winnerName : '';
      const time = typeof data.time === 'number' ? data.time : 0;
      const kittens = typeof data.kittens === 'number' ? data.kittens : 1;
      if (winnerName && time > 0) {
        winners.push({
          monthKey,
          monthLabel,
          winnerName,
          time: Number(time.toFixed(2)),
          kittens: Math.max(1, Math.round(kittens)),
        });
      }
    });
    winners.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    saveLocalWinners(winners);
    return { winners, usedLocalFallback: false };
  } catch {
    return {
      winners: loadLocalWinners(),
      usedLocalFallback: true,
    };
  }
}
