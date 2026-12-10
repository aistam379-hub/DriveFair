// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { StoreProvider } from '../src/app/ctx';
import { memoryPersistence, Store } from '../src/app/store';
import { Slide } from '../src/ui/Slide';

const NOW = '2026-11-20T10:00:00';

async function boot(userId: string | null, hash: string) {
  const store = new Store(memoryPersistence(), () => NOW);
  await store.init();
  store.setUser(userId);
  location.hash = hash;
  render(
    <StoreProvider store={store}>
      <App />
    </StoreProvider>,
  );
  return store;
}
const go = (hash: string) =>
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('منع الغريب في الواجهة', () => {
  it('يظهر المنع بالرسالة نفسها ويُسجَّل كل رقم عقد يجرّبه الغريب', async () => {
    const store = await boot('u-outsider', '#/c/RN-2026-0042');
    expect(await screen.findByText('تعذّر فتح العقد')).toBeTruthy();
    await waitFor(() => expect(store.getState().data.accessLog).toHaveLength(1));
    go('#/c/RN-2026-9999');
    await waitFor(() => expect(store.getState().data.accessLog).toHaveLength(2));
    expect(screen.getByText('تعذّر فتح العقد')).toBeTruthy();
    expect(screen.queryByText(/غير موجود/)).toBeNull(); // لا يُكشف وجود العقد من عدمه
  });

  it('المراجع لا يرى العقد قبل الإحالة، ويراه بعدها', async () => {
    const store = new Store(memoryPersistence(), () => NOW);
    await store.init();
    store.seed('claim');
    store.setUser('u-reviewer');
    location.hash = '#/c/RN-2026-0042';
    render(
      <StoreProvider store={store}>
        <App />
      </StoreProvider>,
    );
    expect(await screen.findByText('تعذّر فتح العقد')).toBeTruthy();
    cleanup();
    const store2 = new Store(memoryPersistence(), () => NOW);
    await store2.init();
    store2.seed('escalated');
    store2.setUser('u-reviewer');
    location.hash = '#/cases';
    render(
      <StoreProvider store={store2}>
        <App />
      </StoreProvider>,
    );
    expect(await screen.findByText(/ادعاء 120/)).toBeTruthy();
  });
});

describe('الأدوار والأزرار الصحيحة لكل دور', () => {
  it('المكتب يرى «عقد جديد»، والمستأجر لا يراه، وكل منهما يرى إجراءه التالي', async () => {
    const store = new Store(memoryPersistence(), () => NOW);
    await store.init();
    store.seed('agreed');
    store.setUser('u-office');
    location.hash = '#/contracts';
    render(
      <StoreProvider store={store}>
        <App />
      </StoreProvider>,
    );
    expect(await screen.findByText('عقد جديد')).toBeTruthy();
    expect(screen.getByText(/وثّق محضر التسليم/)).toBeTruthy();
    act(() => store.setUser('u-tenant'));
    expect(screen.queryByText('عقد جديد')).toBeNull();
    expect(screen.getByText(/وثّق محضر التسليم/)).toBeTruthy();
  });

  it('المستأجر لا يفتح شاشة الإنشاء', async () => {
    const store = await boot('u-tenant', '#/new');
    expect(await screen.findByText('تعذّر فتح العقد')).toBeTruthy();
    expect(store.getState().data.accessLog).toHaveLength(1);
  });

  it('غير المسجّل يُحوَّل إلى الدخول', async () => {
    await boot(null, '#/contracts');
    expect(await screen.findByText(/اختر دوراً/)).toBeTruthy();
  });
});

describe('شريط اسحب للتأكيد', () => {
  it('النقرة الأولى لا تؤكد، والثانية تؤكد', () => {
    const f = vi.fn();
    render(<Slide label="اسحب" doneLabel="تم" onConfirm={f} />);
    const knob = screen.getByRole('button');
    fireEvent.click(knob, { detail: 1 });
    expect(f).not.toHaveBeenCalled();
    expect(screen.getByText('اضغط مرة أخرى للتأكيد')).toBeTruthy();
    fireEvent.click(knob, { detail: 1 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('لوحة المفاتيح تؤكد مباشرة، والمعطّل لا يؤكد', () => {
    const f = vi.fn();
    const { rerender } = render(<Slide label="اسحب" doneLabel="تم" onConfirm={f} />);
    fireEvent.click(screen.getByRole('button'), { detail: 0 });
    expect(f).toHaveBeenCalledTimes(1);
    const g = vi.fn();
    rerender(<Slide key="b" label="اسحب" doneLabel="تم" onConfirm={g} disabled />);
    fireEvent.click(screen.getByRole('button'), { detail: 0 });
    expect(g).not.toHaveBeenCalled();
  });

  it('يعود المقبض إذا فشل التنفيذ', () => {
    render(<Slide label="اسحب" doneLabel="تم" onConfirm={() => false} />);
    fireEvent.click(screen.getByRole('button'), { detail: 0 });
    expect(screen.getByText('اسحب')).toBeTruthy();
  });
});

describe('كل دور يرى ما يخصه فقط (المزامنة وأدوات التجربة)', () => {
  const ID = 'RN-2026-0042';
  const bodyText = () => document.body.textContent ?? '';
  const open = async (userId: string, hash: string, seedStage: 'handover' | 'escalated' | null = 'handover') => {
    const store = new Store(memoryPersistence(), () => NOW);
    await store.init();
    if (seedStage) store.seed(seedStage);
    store.setUser(userId);
    store.setOnline(false);
    location.hash = hash;
    render(
      <StoreProvider store={store}>
        <App />
      </StoreProvider>,
    );
    return store;
  };
  const tabs = ['الاتصال', 'الصادر', 'الخادم'];

  it('الغريب لا يرى أي رقم عقد في شاشة المزامنة بكل تبويباتها', async () => {
    const store = await open('u-outsider', '#/sync');
    // تغيير غير متزامن على العقد من طرف مخوّل لتظهر عناصر في الصادر
    store.setUser('u-office');
    store.run({ type: 'addScratch', contractId: ID, note: 'خدش' });
    store.setUser('u-outsider');
    for (const t of tabs) {
      fireEvent.click(await screen.findByRole('tab', { name: t }));
      expect(bodyText(), `تبويب ${t}`).not.toContain(ID);
    }
    // ولا عدّاد تغييرات منتظرة في الرأس
    expect(document.querySelector('.iconbtn .pip')).toBeNull();
  });

  it('الغريب لا يرى عقوداً في أدوات التجربة ولا سجل غيره', async () => {
    const store = await open('u-outsider', '#/tools');
    store.denied('RN-2026-0042', 'view:hub'); // محاولته هو
    store.setUser('u-tenant');
    store.denied('RN-2026-7777', 'view:hub'); // محاولة شخص آخر
    store.setUser('u-outsider');
    fireEvent.click(await screen.findByRole('tab', { name: 'التلاعب' }));
    expect(bodyText()).not.toContain(ID);
    fireEvent.click(await screen.findByRole('tab', { name: 'سجل الوصول' }));
    expect(bodyText()).toContain('RN-2026-0042'); // محاولته
    expect(bodyText()).not.toContain('RN-2026-7777'); // محاولة غيره
  });

  it('المراجع قبل الإحالة لا يرى شيئاً، وبعدها يرى القضية فقط', async () => {
    await open('u-reviewer', '#/sync', 'handover');
    fireEvent.click(await screen.findByRole('tab', { name: 'الخادم' }));
    expect(bodyText()).not.toContain(ID);
    cleanup();
    await open('u-reviewer', '#/sync', 'escalated');
    fireEvent.click(await screen.findByRole('tab', { name: 'الخادم' }));
    expect(bodyText()).toContain(ID);
  });

  it('الطرف يرى عقده في المزامنة', async () => {
    await open('u-tenant', '#/sync', 'handover');
    fireEvent.click(await screen.findByRole('tab', { name: 'الخادم' }));
    expect(bodyText()).toContain(ID);
  });

  it('الغريب لا يستطيع التلاعب بعقد أو استعادته من المخزن مباشرة، وتُسجَّل المحاولة', async () => {
    const store = await open('u-outsider', '#/contracts');
    const before = store.getState().data.contracts[ID];
    store.tamper('evidence', ID);
    store.tamper('log', ID);
    store.restoreFromServer(ID);
    expect(store.getState().data.contracts[ID]).toEqual(before);
    expect(store.getState().data.accessLog.length).toBe(3);
  });
});

describe('مصفوفة كاملة: كل دور × كل مسار', () => {
  const ID = 'RN-2026-0042';
  type Exp = 'ok' | 'denied' | string; // string = مسار إعادة التوجيه
  const DENIED = 'تعذّر فتح العقد';

  const routes: Record<string, string> = {
    hub: `/c/${ID}`,
    terms: `/c/${ID}/terms`,
    handover: `/c/${ID}/handover`,
    return: `/c/${ID}/return`,
    compare: `/c/${ID}/compare`,
    settlement: `/c/${ID}/settlement`,
    dispute: `/c/${ID}/dispute`,
    record: `/c/${ID}/record`,
    case: `/case/${ID}`,
    new: '/new',
    cases: '/cases',
    contracts: '/contracts',
  };

  const table: Record<string, Record<string, Exp>> = {
    'u-tenant': { hub: 'ok', terms: 'ok', handover: 'ok', return: 'ok', compare: 'ok', settlement: 'ok', dispute: 'ok', record: 'ok', case: `/c/${ID}`, new: 'denied', cases: '/contracts', contracts: 'ok' },
    'u-office': { hub: 'ok', terms: 'ok', handover: 'ok', return: 'ok', compare: 'ok', settlement: 'ok', dispute: 'ok', record: 'ok', case: `/c/${ID}`, new: 'ok', cases: '/contracts', contracts: 'ok' },
    'u-reviewer': { hub: `/case/${ID}`, terms: `/case/${ID}`, handover: `/case/${ID}`, return: `/case/${ID}`, compare: 'ok', settlement: `/case/${ID}`, dispute: `/case/${ID}`, record: 'ok', case: 'ok', new: 'denied', cases: 'ok', contracts: '/cases' },
    'u-outsider': { hub: 'denied', terms: 'denied', handover: 'denied', return: 'denied', compare: 'denied', settlement: 'denied', dispute: 'denied', record: 'denied', case: 'denied', new: 'denied', cases: '/contracts', contracts: 'ok' },
  };

  const mount = async (userId: string, stage: Parameters<Store['seed']>[0], hash: string) => {
    cleanup();
    const store = new Store(memoryPersistence(), () => NOW);
    await store.init();
    store.seed(stage);
    store.setUser(userId);
    location.hash = `#${hash}`;
    render(
      <StoreProvider store={store}>
        <App />
      </StoreProvider>,
    );
    return store;
  };

  const rows = Object.entries(table).flatMap(([user, r]) => Object.entries(r).map(([route, exp]) => [user, route, exp] as const));

  it.each(rows)('%s ← %s ⇒ %s', async (user, route, exp) => {
    await mount(user, 'escalated', routes[route]!);
    if (exp === 'denied') {
      expect(await screen.findByText(DENIED)).toBeTruthy();
    } else if (exp === 'ok') {
      await waitFor(() => expect(document.querySelector('.am.ph header.top')).not.toBeNull());
      expect(screen.queryByText(DENIED)).toBeNull();
      expect(location.hash).toBe(`#${routes[route]}`);
    } else {
      await waitFor(() => expect(location.hash).toBe(`#${exp}`));
    }
  });

  it('المراجع قبل الإحالة يُمنع من كل شيء يخص العقد، حتى حزمة القضية', async () => {
    for (const r of ['hub', 'compare', 'record', 'case', 'settlement']) {
      await mount('u-reviewer', 'claim', routes[r]!);
      expect(await screen.findByText(DENIED), r).toBeTruthy();
    }
  });

  it('أزرار التأكيد (اسحب) تظهر لمن يحق له فقط', async () => {
    const slides = () => document.querySelectorAll('.slide').length;
    // قبل القرار: لا أحد من الطرفين يملك إجراء في النزاع، والمراجع يملك القرار
    await mount('u-tenant', 'escalated', routes.dispute!);
    await screen.findAllByText(/القضية عند المراجع/);
    expect(slides()).toBe(0);
    await mount('u-office', 'escalated', routes.dispute!);
    await screen.findAllByText(/القضية عند المراجع/);
    expect(slides()).toBe(0);
    await mount('u-reviewer', 'escalated', routes.case!);
    fireEvent.click(await screen.findByRole('tab', { name: 'القرار' }));
    expect(slides()).toBe(1);
    // المراجع لا يوافق على المحضر نيابة عن الطرفين
    await mount('u-reviewer', 'decided', routes.record!);
    await screen.findByText('محضر التسوية');
    expect(slides()).toBe(0);
    // الطرفان يوافقان على المحضر، وكل طرف مرة
    await mount('u-tenant', 'decided', routes.record!);
    await screen.findByText('محضر التسوية');
    expect(slides()).toBe(1);
    await mount('u-office', 'decided', routes.record!);
    await screen.findByText('محضر التسوية');
    expect(slides()).toBe(1);
  });

  it('المكتب لا يرى إقرار الرسوم، والمستأجر لا يرى الادعاء ولا الرد', async () => {
    await mount('u-office', 'returned', routes.settlement!);
    await screen.findByText('كشف التسوية');
    expect(screen.queryByText(/اسحب لإقرار الرسوم/)).toBeNull();
    await mount('u-tenant', 'returned', routes.settlement!);
    await screen.findByText(/اسحب لإقرار الرسوم/);
    await mount('u-tenant', 'returned', routes.dispute!);
    await screen.findByText(/لا ادعاء على هذا العقد/);
    expect(document.querySelectorAll('.slide').length).toBe(0); // لا ادعاء ولا زر ادعاء للمستأجر
    await mount('u-office', 'returned', routes.dispute!);
    await screen.findByText('ادّعاء ضرر');
    expect(document.querySelectorAll('.slide').length).toBe(1);
  });
});
