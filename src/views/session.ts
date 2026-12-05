import type { View } from '../app';
import type { PauseReason, TimerSnapshot } from '../engine/timer';
import { showDialog } from '../ui/dialog';
import { clock, duration } from '../ui/format';
import { icons } from '../ui/icons';

const RADIUS = 90;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const BREATH_SCALE = 0.12;

const PAUSE_TEXT: Record<PauseReason, string> = {
  user: 'Paused',
  hidden: 'Paused while the app was in the background',
  suspended: 'Paused because the timer was interrupted',
};

const easeInOut = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

export const sessionView: View = (root, app) => {
  const timer = app.timer;
  if (!timer) {
    app.go('home');
    return () => {};
  }

  root.innerHTML = `
    <main class="session">
      <header class="session-top">
        <div class="eyebrow" data-el="phase"></div>
        <div class="rep" data-el="rep"></div>
      </header>

      <section class="ring-area">
        <div class="ring-wrap" data-el="ringWrap">
          <svg class="ring" viewBox="0 0 200 200" aria-hidden="true">
            <circle class="ring-track" cx="100" cy="100" r="${RADIUS}" />
            <circle class="ring-arc" data-el="arc" cx="100" cy="100" r="${RADIUS}"
              stroke-dasharray="${CIRCUMFERENCE}" transform="rotate(-90 100 100)" />
          </svg>
          <div class="ring-center">
            <div class="ring-label" data-el="label"></div>
            <div class="ring-count" data-el="count" role="timer" aria-live="off"></div>
          </div>
        </div>
        <div class="next" data-el="next"></div>
        <div class="paused" data-el="paused" hidden>
          <p data-el="pausedText"></p>
          <button class="text-btn" data-action="restart">${icons.restart}<span>Restart</span></button>
        </div>
      </section>

      <footer class="session-bottom">
        <div class="progress" role="progressbar" aria-label="Session progress" aria-valuemin="0" aria-valuemax="100" data-el="progress">
          <div class="progress-fill" data-el="bar"></div>
        </div>
        <div class="progress-meta">
          <span data-el="elapsed"></span>
          <span data-el="total"></span>
        </div>
        <div class="controls">
          <button class="ctrl" data-action="stop" aria-label="Stop session">${icons.stop}</button>
          <button class="ctrl ctrl-main" data-action="toggle" data-el="toggle" aria-label="Pause">${icons.pause}</button>
          <button class="ctrl" data-action="skip" aria-label="Skip interval">${icons.skip}</button>
        </div>
      </footer>
    </main>
  `;

  const el = Object.fromEntries(
    [...root.querySelectorAll<HTMLElement>('[data-el]')].map((n) => [n.dataset.el!, n]),
  ) as Record<string, HTMLElement>;
  const $ = (name: string) => el[name]!;

  let frame = 0;
  // Cache of last-written text so we only touch the DOM on change.
  const last: Record<string, string> = {};
  const setText = (name: string, value: string) => {
    if (last[name] !== value) {
      last[name] = value;
      $(name).textContent = value;
    }
  };

  const render = () => {
    const s = timer.snapshot();
    const type = s.preparing ? 'prepare' : (s.step?.interval.type ?? 'active');
    root.querySelector<HTMLElement>('.session')!.dataset.type = type;

    if (s.preparing) {
      setText('phase', 'Get ready');
      setText('rep', s.nextStep ? s.nextStep.phaseName : '');
      setText('label', 'Starting in');
    } else if (s.step) {
      setText('phase', s.step.phaseName);
      setText('rep', s.step.totalRepetitions > 1 ? `${s.step.repetition} of ${s.step.totalRepetitions}` : '');
      setText('label', s.step.interval.label);
    }
    setText('count', String(Math.ceil(s.intervalRemainingMs / 1000)));
    setText('next', s.nextStep ? `Next · ${s.nextStep.interval.label} ${duration(s.nextStep.interval.durationSeconds)}` : 'Last interval');

    // Ring empties as the interval runs out.
    $('arc').style.strokeDashoffset = String(CIRCUMFERENCE * s.intervalProgress);
    $('ringWrap').style.transform = `scale(${breathScale(s, app.reducedMotion)})`;

    const pct = s.sessionProgress * 100;
    $('bar').style.transform = `scaleX(${s.sessionProgress})`;
    $('progress').setAttribute('aria-valuenow', String(Math.round(pct)));
    setText('elapsed', clock(s.sessionElapsedMs / 1000));
    setText('total', clock(s.sessionTotalMs / 1000));

    const paused = s.status === 'paused';
    $('paused').hidden = !paused;
    if (paused && s.pauseReason) setText('pausedText', PAUSE_TEXT[s.pauseReason]);
    const toggleState = paused ? 'resume' : 'pause';
    if (last.toggle !== toggleState) {
      last.toggle = toggleState;
      $('toggle').innerHTML = paused ? icons.play : icons.pause;
      $('toggle').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    }
  };

  const loop = () => {
    render();
    frame = requestAnimationFrame(loop);
  };
  loop();

  const toggle = () => {
    if (timer.currentStatus === 'paused') {
      app.audio.unlock();
      timer.resume();
    } else {
      timer.pause('user');
    }
  };

  let confirming = false;
  const confirmStop = async () => {
    if (confirming) return;
    confirming = true;
    timer.pause('user');
    const end = await showDialog({
      title: 'End session?',
      message: 'Only completed sessions count towards your streak.',
      confirmLabel: 'End session',
      cancelLabel: 'Keep going',
      destructive: true,
    });
    confirming = false;
    if (end) {
      app.stopSession();
    } else {
      app.audio.unlock();
      timer.resume();
    }
  };

  const onClick = (e: Event) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
    switch (action) {
      case 'toggle':
        toggle();
        break;
      case 'skip':
        timer.skip();
        break;
      case 'stop':
        void confirmStop();
        break;
      case 'restart':
        app.audio.unlock();
        timer.restart();
        break;
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (confirming) return; // the dialog handles its own keys
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      toggle();
    } else if (e.key === 'Escape') {
      void confirmStop();
    }
  };

  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);

  return () => {
    cancelAnimationFrame(frame);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
  };
};

function breathScale(s: TimerSnapshot, reduced: boolean): number {
  const breath = s.step?.interval.type === 'breathing' ? s.step.interval.breath : undefined;
  if (reduced || !breath) return 1;
  const p = easeInOut(s.intervalProgress);
  if (breath === 'in') return 1 + BREATH_SCALE * p;
  if (breath === 'out') return 1 + BREATH_SCALE * (1 - p);
  return 1 + BREATH_SCALE; // hold after an inhale
}
