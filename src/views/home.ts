import type { View } from '../app';
import { routineDurationSeconds } from '../routine/compile';
import { duration, esc, plural } from '../ui/format';
import { icons } from '../ui/icons';

export const homeView: View = (root, app) => {
  const stats = app.stats();
  const routine = app.routine;
  const total = routineDurationSeconds(routine);

  const phases = routine.phases
    .map((phase) => {
      const type = phase.intervals[0]?.type ?? 'active';
      const parts = phase.intervals.map((i) => `${esc(i.label)} ${duration(i.durationSeconds)}`).join(' · ');
      const reps = phase.repetitions > 1 ? `${phase.repetitions} × ` : '';
      return `
        <li class="phase-row" data-type="${type}">
          <span class="dot" aria-hidden="true"></span>
          <span class="phase-name">${esc(phase.name)}</span>
          <span class="phase-detail">${reps}${parts}</span>
        </li>`;
    })
    .join('');

  root.innerHTML = `
    <header class="topbar">
      <div>
        <h1 class="app-title">Daily Reset</h1>
        <p class="tagline">A moment for yourself.</p>
      </div>
      <nav class="topbar-actions">
        <button class="icon-btn" data-action="history" aria-label="History">${icons.history}</button>
        <button class="icon-btn" data-action="settings" aria-label="Settings">${icons.settings}</button>
      </nav>
    </header>

    <main class="page home">
      ${app.updateAvailable ? `<button class="update-pill" data-action="update">New version available · Reload</button>` : ''}

      <section class="streak" aria-label="Streak">
        <div class="streak-value">${stats.currentStreak}</div>
        <div class="streak-label">day streak</div>
        <div class="today ${stats.completedToday ? 'is-done' : ''}">
          ${stats.completedToday ? `${icons.check}<span>Done today</span>` : '<span>Not done today</span>'}
        </div>
      </section>

      <section class="card routine-card" aria-label="Routine">
        <div class="routine-head">
          <h2>${esc(routine.name)}</h2>
          <span class="routine-duration">${duration(total)}</span>
        </div>
        ${routine.description ? `<p class="muted">${esc(routine.description)}</p>` : ''}
        <ul class="phase-list">${phases}</ul>
      </section>
    </main>

    <footer class="dock">
      <button class="primary-btn" data-action="start">${icons.play}<span>Start session</span></button>
      <p class="dock-note muted">${plural(stats.totalSessions, 'session', 'sessions')} completed</p>
    </footer>
  `;

  const onClick = (e: Event) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'start') app.startSession();
    else if (action === 'history') app.go('history');
    else if (action === 'settings') app.go('settings');
    else if (action === 'update') app.updateAvailable?.();
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
};
