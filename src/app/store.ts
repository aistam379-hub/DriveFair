// حالة التطبيق: بيانات العقود (تُحفظ في IndexedDB) وتفضيلات الجلسة (localStorage).
// كل تغيير على العقود يمر عبر execute ثم recordChange فيُحفظ محلياً أولاً ويُزامَن عند الاتصال.
import { execute, logDenied, tamperEvidence, tamperLog } from '../core/contract';
import type { Command, Result } from '../core/contract';
import { nowIso } from '../core/format';
import { roleIn } from '../core/permissions';
import { seedReference } from '../core/seed';
import type { SeedStage } from '../core/seed';
import { recordChange, syncNow } from '../core/sync';
import { emptyData, USERS } from '../core/types';
import type { AppData, User } from '../core/types';

export type Mode = 'reference' | 'free';
export type Theme = 'light' | 'dark';
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type CmdInput = DistOmit<Command, 'actor'>;

export interface Prefs {
  userId: string | null;
  online: boolean;
  mode: Mode;
  theme: Theme;
  currentId: string | null;
}
export interface ToastMsg {
  id: number;
  kind: 'ok' | 'bad' | 'info';
  msg: string;
}
export interface AppState extends Prefs {
  data: AppData;
  ready: boolean;
  toast: ToastMsg | null;
}

export interface Persistence {
  load(): Promise<{ data: AppData | null; prefs: Partial<Prefs> | null }>;
  saveData(d: AppData): void;
  savePrefs(p: Prefs): void;
}

// ---------- التخزين ----------

export function memoryPersistence(): Persistence {
  let data: AppData | null = null;
  let prefs: Prefs | null = null;
  return {
    load: async () => ({ data, prefs }),
    saveData: (d) => {
      data = d;
    },
    savePrefs: (p) => {
      prefs = p;
    },
  };
}

const DB = 'drivefair';
const KV = 'kv';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(KV);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** IndexedDB للبيانات (تتسع للصور) وlocalStorage للتفضيلات. يتراجع بصمت إلى الذاكرة عند الفشل. */
export function browserPersistence(): Persistence {
  const fallback = memoryPersistence();
  const hasIdb = typeof indexedDB !== 'undefined';
  return {
    async load() {
      let data: AppData | null = null;
      if (hasIdb) {
        try {
          const db = await openDb();
          data = await new Promise<AppData | null>((resolve, reject) => {
            const q = db.transaction(KV, 'readonly').objectStore(KV).get('data');
            q.onsuccess = () => resolve((q.result as AppData | undefined) ?? null);
            q.onerror = () => reject(q.error);
          });
          db.close();
        } catch {
          data = null;
        }
      }
      let prefs: Partial<Prefs> | null = null;
      try {
        const raw = localStorage.getItem('drivefair.prefs');
        prefs = raw ? (JSON.parse(raw) as Partial<Prefs>) : null;
      } catch {
        prefs = null;
      }
      return { data: data && data.version === 1 ? data : null, prefs };
    },
    saveData(d) {
      void fallback.saveData(d);
      if (!hasIdb) return;
      openDb()
        .then((db) => {
          const tx = db.transaction(KV, 'readwrite');
          tx.objectStore(KV).put(d, 'data');
          tx.oncomplete = () => db.close();
          tx.onerror = () => db.close();
        })
        .catch(() => undefined);
    },
    savePrefs(p) {
      try {
        localStorage.setItem('drivefair.prefs', JSON.stringify(p));
      } catch {
        /* التخزين ممتلئ أو ممنوع: نتجاهل */
      }
    },
  };
}

// ---------- المخزن ----------

const DEFAULT_PREFS: Prefs = { userId: null, online: true, mode: 'reference', theme: 'light', currentId: null };

export class Store {
  private s: AppState = { ...DEFAULT_PREFS, data: emptyData(), ready: false, toast: null };
  private subs = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private toastSeq = 0;

  constructor(
    private persistence: Persistence,
    private clock: () => string = nowIso,
  ) {}

  getState = (): AppState => this.s;
  subscribe = (f: () => void): (() => void) => {
    this.subs.add(f);
    return () => this.subs.delete(f);
  };

  async init(): Promise<void> {
    const { data, prefs } = await this.persistence.load();
    const p = { ...DEFAULT_PREFS, ...(prefs ?? {}) };
    if (p.userId && !USERS.some((u) => u.id === p.userId)) p.userId = null;
    this.s = { ...this.s, ...p, data: data ?? emptyData(), ready: true };
    this.emit();
  }

  private emit(): void {
    this.subs.forEach((f) => f());
  }

  private set(patch: Partial<AppState>): void {
    const prev = this.s;
    this.s = { ...prev, ...patch };
    if (patch.data && patch.data !== prev.data) this.scheduleSave();
    const prefsChanged = (['userId', 'online', 'mode', 'theme', 'currentId'] as const).some((k) => k in patch && patch[k] !== prev[k]);
    if (prefsChanged) this.persistence.savePrefs(this.prefs());
    this.emit();
  }

  private prefs(): Prefs {
    const { userId, online, mode, theme, currentId } = this.s;
    return { userId, online, mode, theme, currentId };
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistence.saveData(this.s.data);
    }, 120);
  }

  /** يحفظ فوراً (للاختبارات وقبل إغلاق الصفحة) */
  flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.persistence.saveData(this.s.data);
  }

  user(): User | null {
    return USERS.find((u) => u.id === this.s.userId) ?? null;
  }

  toast(msg: string, kind: ToastMsg['kind'] = 'ok'): void {
    this.set({ toast: { id: ++this.toastSeq, kind, msg } });
  }
  dismissToast(id: number): void {
    if (this.s.toast?.id === id) this.set({ toast: null });
  }

  setUser(id: string | null): void {
    this.set({ userId: id });
  }
  setMode(mode: Mode): void {
    this.set({ mode });
  }
  setTheme(theme: Theme): void {
    this.set({ theme });
  }
  setCurrent(id: string | null): void {
    this.set({ currentId: id });
  }

  /** ينفّذ أمراً باسم المستخدم الحالي. الأخطاء تظهر كتنبيه، والنجاح يُحفظ ويُزامَن أو يدخل الصادر. */
  run(input: CmdInput): Result {
    const user = this.user();
    if (!user) {
      this.toast('سجّل الدخول بدور أولاً', 'bad');
      return { ok: false, code: 'no_user', error: 'لا مستخدم' };
    }
    const now = this.clock();
    const r = execute(this.s.data, { ...input, actor: user.id } as Command, { now });
    if (!r.ok) {
      if (r.data) this.set({ data: r.data });
      this.toast(r.error, 'bad');
      return r;
    }
    const data = recordChange(r.data, r.contractId, r.summary, this.s.online, now);
    this.set({ data, currentId: r.contractId });
    return r;
  }

  /** تسجيل محاولة اطلاع مرفوضة على عقد */
  denied(contractId: string, action: string): void {
    const user = this.user();
    if (!user) return;
    this.set({ data: logDenied(this.s.data, user.id, contractId, action, { now: this.clock() }) });
  }

  setOnline(online: boolean): void {
    this.set({ online });
    if (online) this.sync();
    else this.toast('أنت الآن دون اتصال. التغييرات تُحفظ على الجهاز', 'info');
  }

  sync(): void {
    if (!this.s.online) {
      this.toast('لا اتصال. فعّل الاتصال ثم زامن', 'bad');
      return;
    }
    const rep = syncNow(this.s.data, this.clock());
    this.set({ data: rep.data });
    if (rep.synced + rep.failed === 0) this.toast('لا شيء ينتظر المزامنة', 'info');
    else if (rep.failed) this.toast(`رفض الخادم ${rep.failed} تغييراً. راجع السبب في شاشة المزامنة`, 'bad');
    else this.toast(`تمت مزامنة ${rep.synced} تغييراً`, 'ok');
  }

  // ----- أدوات التجربة -----

  seed(stage: SeedStage): string {
    const { data, contractId } = seedReference(this.s.data, stage);
    const now = this.clock();
    const mirrored = recordChange(data, contractId, 'تهيئة تجريبية', true, now);
    this.set({ data: mirrored, currentId: contractId });
    return contractId;
  }

  reset(): void {
    this.set({ data: emptyData(), currentId: null });
    this.toast('مُسحت كل البيانات التجريبية', 'info');
  }

  /** يسمح بأدوات الاختبار لمن له دور في العقد فقط. غيره يُمنع وتُسجَّل المحاولة. */
  private canTouch(contractId: string, action: string): boolean {
    const user = this.user();
    if (user && roleIn(this.s.data.contracts[contractId], user.id) !== 'outsider') return true;
    this.denied(contractId, action);
    this.toast('لا تملك صلاحية على هذا العقد. سُجّلت المحاولة', 'bad');
    return false;
  }

  tamper(kind: 'evidence' | 'log', contractId: string): void {
    if (!this.canTouch(contractId, `tamper:${kind}`)) return;
    const next = kind === 'evidence' ? tamperEvidence(this.s.data, contractId) : tamperLog(this.s.data, contractId);
    this.set({ data: next });
    this.toast(kind === 'evidence' ? 'عُدّلت صورة دون تحديث بصمتها' : 'عُدّل حدث في السجل دون إعادة حساب تجزئته', 'info');
  }

  /** يستعيد نسخة العقد السليمة من الخادم المحاكى */
  restoreFromServer(contractId: string): void {
    if (!this.canTouch(contractId, 'restore')) return;
    const server = this.s.data.server[contractId];
    if (!server) {
      this.toast('لا نسخة على الخادم لهذا العقد', 'bad');
      return;
    }
    this.set({ data: { ...this.s.data, contracts: { ...this.s.data.contracts, [contractId]: structuredClone(server) } } });
    this.toast('استُعيدت النسخة السليمة من الخادم', 'ok');
  }
}
