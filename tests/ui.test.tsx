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
