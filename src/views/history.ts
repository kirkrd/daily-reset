import type { View } from '../app';
import { addDays, fromLocalDate, startOfWeek, toLocalDate } from '../storage/dates';
import { computeStats, loadHistory, type SessionRecord } from '../storage/history';
import { duration, esc, monthTitle, shortDateTime, weekdayLabels } from '../ui/format';
import { icons } from '../ui/icons';

const RECENT_LIMIT = 10;

export const historyView: View = (root, app) => {
  const history = loadHistory();
  const stats = computeStats(history);
  const doneDays = new Set(history.map((r) => r.date));
  const today = toLocalDate(new Date());
  let month = new Date();
  month = new Date(month.getFullYear(), month.getMonth(), 1);

  const recent = history.slice(-RECENT_LIMIT).reverse();

  root.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-action="back" aria-label="Back">${icons.back}</button>
      <h1 class="topbar-title">History</h1>
      <span class="icon-btn-spacer"></span>
    </header>
    <main class="page history">
      <dl class="stat-grid four">
        <div class="stat"><dt>Sessions</dt><dd>${stats.totalSessions}</dd></div>
        <div class="stat"><dt>Current streak</dt><dd>${stats.currentStreak}</dd></div>
        <div class="stat"><dt>Longest streak</dt><dd>${stats.longestStreak}</dd></div>
        <div class="stat"><dt>This week</dt><dd>${stats.sessionsThisWeek}</dd></div>
      </dl>

      <section class="card calendar" aria-label="Monthly calendar">
        <div class="calendar-head">
          <button class="icon-btn small" data-action="prev" aria-label="Previous month">${icons.back}</button>
          <h2 data-el="month"></h2>
          <button class="icon-btn small flip" data-action="next" aria-label="Next month">${icons.back}</button>
        </div>
        <div class="calendar-grid" data-el="grid"></div>
      </section>

      <section aria-label="Recent sessions">
        <h2 class="section-title">Recent</h2>
        ${recent.length ? `<ul class="list">${recent.map(recentRow).join('')}</ul>` : '<p class="muted empty">No completed sessions yet.</p>'}
      </section>
    </main>
  `;

  const monthEl = root.querySelector<HTMLElement>('[data-el="month"]')!;
  const gridEl = root.querySelector<HTMLElement>('[data-el="grid"]')!;
  const nextBtn = root.querySelector<HTMLButtonElement>('[data-action="next"]')!;
  const labels = weekdayLabels();

  const renderMonth = () => {
    monthEl.textContent = monthTitle(month);
    const first = toLocalDate(month);
    const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const gridStart = startOfWeek(first);
    const cells: string[] = labels.map((l) => `<span class="cal-weekday" aria-hidden="true">${esc(l)}</span>`);
    const leading = Math.round((fromLocalDate(first).getTime() - fromLocalDate(gridStart).getTime()) / 86_400_000);
    for (let i = 0; i < leading; i++) cells.push('<span class="cal-day is-empty"></span>');
    for (let d = 1; d <= lastDay; d++) {
      const date = addDays(first, d - 1);
      const done = doneDays.has(date);
      const cls = ['cal-day', done && 'is-done', date === today && 'is-today', date > today && 'is-future']
        .filter(Boolean)
        .join(' ');
      const label = `${fromLocalDate(date).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}${done ? ', completed' : ''}`;
      cells.push(`<span class="${cls}" aria-label="${esc(label)}">${d}</span>`);
    }
    gridEl.innerHTML = cells.join('');
    const now = new Date();
    nextBtn.disabled = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  };
  renderMonth();

  const onClick = (e: Event) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'back') app.go('home');
    else if (action === 'prev' || action === 'next') {
      month = new Date(month.getFullYear(), month.getMonth() + (action === 'prev' ? -1 : 1), 1);
      renderMonth();
    }
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
};

function recentRow(r: SessionRecord): string {
  return `
    <li class="list-row">
      <span class="list-main">${esc(r.routineName)}</span>
      <span class="list-sub">${esc(shortDateTime(new Date(r.completedAt)))}</span>
      <span class="list-end">${duration(r.durationSeconds)}</span>
    </li>`;
}
