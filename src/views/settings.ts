import type { View } from '../app';
import { Haptics } from '../platform/haptics';
import { ScreenWakeLock } from '../platform/wakeLock';
import { backupFileName, createBackup, parseBackup, restoreBackup, serializeBackup } from '../storage/backup';
import { clearHistory, loadHistory } from '../storage/history';
import { PREPARATION_OPTIONS } from '../storage/settings';
import { showDialog } from '../ui/dialog';
import { esc, plural, shortDateTime } from '../ui/format';
import { icons } from '../ui/icons';

const switchRow = (name: string, label: string, hint: string, checked: boolean, disabled = false) => `
  <label class="row">
    <span class="row-text">
      <span>${label}</span>
      <span class="row-hint">${hint}</span>
    </span>
    <input type="checkbox" role="switch" class="switch" name="${name}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
  </label>`;

export const settingsView: View = (root, app) => {
  const render = () => {
    const s = app.settings;
    const wakeLockSupported = ScreenWakeLock.supported;
    const vibrationSupported = Haptics.supported;
    const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sessions = loadHistory().length;

    root.innerHTML = `
      <header class="topbar">
        <button class="icon-btn" data-action="back" aria-label="Back">${icons.back}</button>
        <h1 class="topbar-title">Settings</h1>
        <span class="icon-btn-spacer"></span>
      </header>
      <main class="page settings">
        <section aria-labelledby="s-sound">
          <h2 class="section-title" id="s-sound">Sound and vibration</h2>
          <div class="card group">
            ${switchRow('soundEnabled', 'Sound cues', 'Tones at each interval change', s.soundEnabled)}
            <label class="row column" data-el="volumeRow">
              <span class="row-text"><span>Volume</span></span>
              <input type="range" class="slider" name="volume" min="0" max="100" step="5" value="${Math.round(s.volume * 100)}" aria-label="Volume" />
            </label>
            ${switchRow('vibration', 'Vibration', vibrationSupported ? 'Short pulses at interval changes' : 'Not supported on this device', s.vibration && vibrationSupported, !vibrationSupported)}
          </div>
        </section>

        <section aria-labelledby="s-session">
          <h2 class="section-title" id="s-session">Session</h2>
          <div class="card group">
            <div class="row column">
              <span class="row-text" id="prep-label">
                <span>Preparation countdown</span>
                <span class="row-hint">Time to get ready before the first interval</span>
              </span>
              <div class="segmented" role="radiogroup" aria-labelledby="prep-label">
                ${PREPARATION_OPTIONS.map(
                  (n) => `
                  <label class="segment">
                    <input type="radio" name="preparationSeconds" value="${n}" ${s.preparationSeconds === n ? 'checked' : ''} />
                    <span>${n === 0 ? 'Off' : `${n} s`}</span>
                  </label>`,
                ).join('')}
              </div>
            </div>
            ${switchRow('wakeLock', 'Keep screen on', wakeLockSupported ? 'During an active session' : 'Not supported in this browser', s.wakeLock && wakeLockSupported, !wakeLockSupported)}
            ${switchRow('reduceMotion', 'Reduce animations', systemReduced ? 'Already reduced by your device settings' : 'Turns off breathing and transition animations', s.reduceMotion || systemReduced, systemReduced)}
          </div>
        </section>

        <section aria-labelledby="s-routine">
          <h2 class="section-title" id="s-routine">Routine</h2>
          <div class="card group">
            <button class="row link-row" data-action="edit-routine">
              <span class="row-text">
                <span>Edit routine</span>
                <span class="row-hint">${esc(app.routine.name)}${app.isCustomRoutine ? ' · customised' : ''}</span>
              </span>
              ${icons.chevron}
            </button>
            <button class="row link-row" data-action="restore-routine" ${app.isCustomRoutine ? '' : 'disabled'}>
              <span class="row-text"><span>Restore default routine</span></span>
            </button>
          </div>
        </section>

        <section aria-labelledby="s-data">
          <h2 class="section-title" id="s-data">Data</h2>
          <div class="card group">
            <button class="row link-row" data-action="export">
              <span class="row-text">
                <span>Export data</span>
                <span class="row-hint">Save settings, routine and history as JSON</span>
              </span>
            </button>
            <button class="row link-row" data-action="import">
              <span class="row-text">
                <span>Import data</span>
                <span class="row-hint">Replace local data with a backup file</span>
              </span>
            </button>
            <button class="row link-row danger" data-action="clear-history" ${sessions ? '' : 'disabled'}>
              <span class="row-text">
                <span>Clear session history</span>
                <span class="row-hint">${plural(sessions, 'session', 'sessions')} stored</span>
              </span>
            </button>
          </div>
          <input type="file" accept="application/json,.json" data-el="file" hidden />
          <p class="muted small footnote">
            Everything is stored only in this browser. The browser or operating system may clear it
            (for example when storage is low, or after a long time without use), so export a backup now and then.
          </p>
        </section>

        <p class="muted small center">Daily Reset ${__APP_VERSION__} · No accounts, no tracking.</p>
      </main>
    `;
    syncVolume();
  };

  const syncVolume = () => {
    const on = app.settings.soundEnabled;
    root.querySelector('[data-el="volumeRow"]')?.classList.toggle('is-disabled', !on);
    const slider = root.querySelector<HTMLInputElement>('input[name="volume"]');
    if (slider) slider.disabled = !on;
  };

  const previewTone = () => {
    app.audio.unlock();
    app.audio.intervalStart({ id: 'preview', label: 'Preview', durationSeconds: 1, type: 'active' });
  };

  const exportData = async () => {
    const json = serializeBackup(createBackup());
    const name = backupFileName();
    const file = new File([json], name, { type: 'application/json' });
    // In an installed iOS web app a download link has nowhere to go; the share sheet can save to Files.
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    if (standalone && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch (err) {
        if ((err as DOMException).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const importData = async (file: File) => {
    const result = parseBackup(await file.text());
    if (!result.ok) {
      await showDialog({ title: 'Import failed', message: result.error, confirmLabel: 'OK' });
      return;
    }
    const { backup, skippedSessions, skippedRoutines } = result;
    const when = backup.exportedAt ? ` from ${shortDateTime(new Date(backup.exportedAt))}` : '';
    const skipped = skippedSessions + skippedRoutines;
    const ok = await showDialog({
      title: 'Replace local data?',
      message:
        `The backup${when} contains ${plural(backup.history.length, 'session', 'sessions')}` +
        `${backup.routines.length ? ' and a custom routine' : ''}. ` +
        `${skipped ? `${plural(skipped, 'invalid entry', 'invalid entries')} will be skipped. ` : ''}` +
        'Your current settings, routine and history on this device will be replaced.',
      confirmLabel: 'Replace',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    if (!restoreBackup(backup)) {
      await showDialog({ title: 'Import failed', message: 'Could not write to browser storage.', confirmLabel: 'OK' });
      return;
    }
    app.reloadFromStorage();
    render();
    app.announce('Data imported');
  };

  const onChange = (e: Event) => {
    const input = e.target as HTMLInputElement;
    switch (input.name) {
      case 'soundEnabled':
        app.updateSettings({ soundEnabled: input.checked });
        syncVolume();
        if (input.checked) previewTone();
        break;
      case 'volume':
        app.updateSettings({ volume: Number(input.value) / 100 });
        previewTone();
        break;
      case 'vibration':
        app.updateSettings({ vibration: input.checked });
        if (input.checked) app.haptics.intervalStart({ id: 'p', label: 'p', durationSeconds: 1, type: 'active' });
        break;
      case 'wakeLock':
        app.updateSettings({ wakeLock: input.checked });
        break;
      case 'reduceMotion':
        app.updateSettings({ reduceMotion: input.checked });
        break;
      case 'preparationSeconds':
        app.updateSettings({ preparationSeconds: Number(input.value) });
        break;
      default:
        if (input.dataset.el === 'file' && input.files?.[0]) {
          void importData(input.files[0]);
          input.value = '';
        }
    }
  };

  const onClick = async (e: Event) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
    switch (action) {
      case 'back':
        app.go('home');
        break;
      case 'edit-routine':
        app.go('routine');
        break;
      case 'restore-routine':
        if (
          await showDialog({
            title: 'Restore default routine?',
            message: 'Your customised routine will be replaced by the default. Session history is kept.',
            confirmLabel: 'Restore default',
            cancelLabel: 'Cancel',
            destructive: true,
          })
        ) {
          app.restoreDefaultRoutine();
          render();
          app.announce('Default routine restored');
        }
        break;
      case 'export':
        await exportData();
        break;
      case 'import':
        root.querySelector<HTMLInputElement>('[data-el="file"]')?.click();
        break;
      case 'clear-history':
        if (
          await showDialog({
            title: 'Clear session history?',
            message: 'All completed sessions and streaks will be permanently deleted from this device. Consider exporting a backup first.',
            confirmLabel: 'Clear history',
            cancelLabel: 'Cancel',
            destructive: true,
          })
        ) {
          clearHistory();
          render();
          app.announce('Session history cleared');
        }
        break;
    }
  };

  render();
  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);
  return () => {
    root.removeEventListener('change', onChange);
    root.removeEventListener('click', onClick);
  };
};
