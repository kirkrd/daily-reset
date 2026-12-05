import type { View } from '../app';
import { duration, longDate, plural } from '../ui/format';
import { icons } from '../ui/icons';

export const completeView: View = (root, app) => {
  const done = app.lastCompleted;
  if (!done) {
    app.go('home');
    return () => {};
  }
  const { record, stats } = done;
  const skipped = record.skippedSeconds > 0 ? ` · ${duration(record.skippedSeconds)} skipped` : '';

  root.innerHTML = `
    <main class="page complete">
      <div class="complete-mark" aria-hidden="true">${icons.check}</div>
      <h1>Session complete</h1>
      <p class="muted">${longDate(new Date(record.completedAt))}</p>

      <dl class="stat-grid">
        <div class="stat"><dt>Duration</dt><dd>${duration(record.durationSeconds)}</dd></div>
        <div class="stat"><dt>Streak</dt><dd>${plural(stats.currentStreak, 'day', 'days')}</dd></div>
      </dl>
      <p class="muted small">${plural(stats.totalSessions, 'session', 'sessions')} in total${skipped}</p>
    </main>
    <footer class="dock">
      <button class="primary-btn" data-action="home"><span>Return home</span></button>
    </footer>
  `;

  const onClick = (e: Event) => {
    if ((e.target as HTMLElement).closest('[data-action="home"]')) app.go('home');
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
};
