import type { View } from '../app';
import { routineDurationSeconds } from '../routine/compile';
import { INTERVAL_TYPES, type Interval, type IntervalType, type Phase, type Routine } from '../routine/types';
import { LIMITS } from '../routine/validate';
import { showDialog } from '../ui/dialog';
import { duration, esc } from '../ui/format';
import { icons } from '../ui/icons';

const TYPE_LABELS: Record<IntervalType, string> = {
  active: 'Active',
  rest: 'Rest',
  breathing: 'Breathing',
  recovery: 'Recovery',
};

const shortId = () => Math.random().toString(36).slice(2, 8);

function newInterval(): Interval {
  return { id: `i-${shortId()}`, label: 'Rest', durationSeconds: 5, type: 'rest' };
}

function newPhase(n: number): Phase {
  return {
    id: `p-${shortId()}`,
    name: `Phase ${n}`,
    repetitions: 1,
    intervals: [{ id: `i-${shortId()}`, label: 'Hold', durationSeconds: 5, type: 'active' }],
  };
}

function move<T>(list: T[], from: number, to: number): void {
  if (to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item!);
}

/** Total seconds, tolerating half-typed values while editing. */
function safeTotal(r: Routine): number {
  const total = routineDurationSeconds({
    ...r,
    phases: r.phases.map((p) => ({
      ...p,
      repetitions: Number.isFinite(p.repetitions) ? p.repetitions : 0,
      intervals: p.intervals.map((i) => ({ ...i, durationSeconds: Number.isFinite(i.durationSeconds) ? i.durationSeconds : 0 })),
    })),
  });
  return Math.max(0, total);
}

export const routineEditorView: View = (root, app) => {
  const draft: Routine = structuredClone(app.routine);
  let errors: string[] = [];
  let dirty = false;

  const intervalRow = (interval: Interval, p: number, i: number, count: number) => `
    <li class="interval-edit" data-type="${interval.type}">
      <div class="field-row">
        <label class="field grow">
          <span class="field-label">Label</span>
          <input type="text" data-p="${p}" data-i="${i}" data-field="label" value="${esc(interval.label)}" maxlength="${LIMITS.maxLabelLength}" required />
        </label>
        <label class="field narrow">
          <span class="field-label">Seconds</span>
          <input type="number" inputmode="decimal" data-p="${p}" data-i="${i}" data-field="durationSeconds" value="${Number.isFinite(interval.durationSeconds) ? interval.durationSeconds : ''}" min="0.5" max="${LIMITS.maxDurationSeconds}" step="0.5" required />
        </label>
      </div>
      <div class="field-row">
        <label class="field grow">
          <span class="field-label">Type</span>
          <select data-p="${p}" data-i="${i}" data-field="type">
            ${INTERVAL_TYPES.map((t) => `<option value="${t}" ${t === interval.type ? 'selected' : ''}>${TYPE_LABELS[t]}</option>`).join('')}
          </select>
        </label>
        ${
          interval.type === 'breathing'
            ? `<label class="field grow">
                <span class="field-label">Animation</span>
                <select data-p="${p}" data-i="${i}" data-field="breath">
                  <option value="" ${!interval.breath ? 'selected' : ''}>None</option>
                  <option value="in" ${interval.breath === 'in' ? 'selected' : ''}>Expand</option>
                  <option value="out" ${interval.breath === 'out' ? 'selected' : ''}>Contract</option>
                </select>
              </label>`
            : ''
        }
      </div>
      <div class="item-actions">
        <button type="button" class="icon-btn small" data-action="interval-up" data-p="${p}" data-i="${i}" aria-label="Move interval up" ${i === 0 ? 'disabled' : ''}>${icons.up}</button>
        <button type="button" class="icon-btn small" data-action="interval-down" data-p="${p}" data-i="${i}" aria-label="Move interval down" ${i === count - 1 ? 'disabled' : ''}>${icons.down}</button>
        <button type="button" class="icon-btn small" data-action="interval-remove" data-p="${p}" data-i="${i}" aria-label="Remove interval ${esc(interval.label)}" ${count === 1 ? 'disabled' : ''}>${icons.trash}</button>
      </div>
    </li>`;

  const phaseCard = (phase: Phase, p: number, count: number) => `
    <section class="card phase-edit" aria-label="Phase ${p + 1}">
      <div class="field-row">
        <label class="field grow">
          <span class="field-label">Phase name</span>
          <input type="text" data-p="${p}" data-field="phaseName" value="${esc(phase.name)}" maxlength="${LIMITS.maxLabelLength}" required />
        </label>
        <label class="field narrow">
          <span class="field-label">Repeat</span>
          <input type="number" inputmode="numeric" data-p="${p}" data-field="repetitions" value="${Number.isFinite(phase.repetitions) ? phase.repetitions : ''}" min="1" max="${LIMITS.maxRepetitions}" step="1" required />
        </label>
      </div>
      <ol class="interval-list">
        ${phase.intervals.map((iv, i) => intervalRow(iv, p, i, phase.intervals.length)).join('')}
      </ol>
      <div class="phase-actions">
        <button type="button" class="text-btn" data-action="interval-add" data-p="${p}">${icons.plus}<span>Add interval</span></button>
        <span class="item-actions">
          <button type="button" class="icon-btn small" data-action="phase-up" data-p="${p}" aria-label="Move phase up" ${p === 0 ? 'disabled' : ''}>${icons.up}</button>
          <button type="button" class="icon-btn small" data-action="phase-down" data-p="${p}" aria-label="Move phase down" ${p === count - 1 ? 'disabled' : ''}>${icons.down}</button>
          <button type="button" class="icon-btn small" data-action="phase-remove" data-p="${p}" aria-label="Remove phase ${esc(phase.name)}" ${count === 1 ? 'disabled' : ''}>${icons.trash}</button>
        </span>
      </div>
    </section>`;

  const render = () => {
    root.innerHTML = `
      <header class="topbar">
        <button class="icon-btn" data-action="back" aria-label="Back">${icons.back}</button>
        <h1 class="topbar-title">Routine</h1>
        <span class="icon-btn-spacer"></span>
      </header>
      <form class="page editor" novalidate>
        ${
          errors.length
            ? `<div class="errors" role="alert" tabindex="-1"><strong>Please fix the following:</strong><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>`
            : ''
        }
        <section class="card">
          <label class="field">
            <span class="field-label">Routine name</span>
            <input type="text" data-field="name" value="${esc(draft.name)}" maxlength="${LIMITS.maxLabelLength}" required />
          </label>
          <label class="field">
            <span class="field-label">Description</span>
            <input type="text" data-field="description" value="${esc(draft.description ?? '')}" maxlength="120" />
          </label>
          <p class="muted small" data-el="total"></p>
        </section>
        ${draft.phases.map((ph, p) => phaseCard(ph, p, draft.phases.length)).join('')}
        <button type="button" class="secondary-btn" data-action="phase-add">${icons.plus}<span>Add phase</span></button>
      </form>
      <footer class="dock">
        <button class="primary-btn" data-action="save">Save routine</button>
      </footer>
    `;
    updateTotal();
    root.querySelector<HTMLElement>('.errors')?.focus();
  };

  const updateTotal = () => {
    const el = root.querySelector('[data-el="total"]');
    const steps = draft.phases.reduce((n, p) => n + (Number.isFinite(p.repetitions) ? p.repetitions : 0) * p.intervals.length, 0);
    if (el) el.textContent = `Total ${duration(safeTotal(draft))} · ${steps} intervals`;
  };

  const onInput = (e: Event) => {
    const input = e.target as HTMLInputElement | HTMLSelectElement;
    const field = input.dataset.field;
    if (!field) return;
    const phase = input.dataset.p !== undefined ? draft.phases[Number(input.dataset.p)] : undefined;
    const interval = phase && input.dataset.i !== undefined ? phase.intervals[Number(input.dataset.i)] : undefined;
    const value = input.value;
    const num = value.trim() === '' ? Number.NaN : Number(value);
    dirty = true;

    switch (field) {
      case 'name':
        draft.name = value;
        break;
      case 'description':
        if (value.trim()) draft.description = value;
        else delete draft.description;
        break;
      case 'phaseName':
        if (phase) phase.name = value;
        break;
      case 'repetitions':
        if (phase) phase.repetitions = num;
        break;
      case 'label':
        if (interval) interval.label = value;
        break;
      case 'durationSeconds':
        if (interval) interval.durationSeconds = num;
        break;
      case 'type':
        if (interval) {
          interval.type = value as IntervalType;
          if (interval.type !== 'breathing') delete interval.breath;
          render(); // shows/hides the animation field
          root.querySelector<HTMLElement>(`[data-p="${input.dataset.p}"][data-i="${input.dataset.i}"][data-field="type"]`)?.focus();
        }
        break;
      case 'breath':
        if (interval) {
          if (value === 'in' || value === 'out') interval.breath = value;
          else delete interval.breath;
        }
        break;
    }
    updateTotal();
  };

  const leave = async () => {
    if (dirty) {
      const discard = await showDialog({
        title: 'Discard changes?',
        message: 'Your edits to the routine will be lost.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        destructive: true,
      });
      if (!discard) return;
    }
    app.go('settings');
  };

  const save = () => {
    // Trim text fields before validation so stray spaces don't become part of labels.
    draft.name = draft.name.trim();
    draft.phases.forEach((p) => {
      p.name = p.name.trim();
      p.intervals.forEach((i) => (i.label = i.label.trim()));
    });
    errors = app.saveRoutine(structuredClone(draft));
    if (errors.length) {
      render();
      window.scrollTo(0, 0);
      return;
    }
    dirty = false;
    app.go('settings');
  };

  const onClick = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const p = Number(btn.dataset.p);
    const i = Number(btn.dataset.i);
    const phase = draft.phases[p];

    switch (btn.dataset.action) {
      case 'back':
        void leave();
        return;
      case 'save':
        save();
        return;
      case 'phase-add':
        draft.phases.push(newPhase(draft.phases.length + 1));
        break;
      case 'phase-remove':
        draft.phases.splice(p, 1);
        break;
      case 'phase-up':
        move(draft.phases, p, p - 1);
        break;
      case 'phase-down':
        move(draft.phases, p, p + 1);
        break;
      case 'interval-add':
        phase?.intervals.push(newInterval());
        break;
      case 'interval-remove':
        phase?.intervals.splice(i, 1);
        break;
      case 'interval-up':
        if (phase) move(phase.intervals, i, i - 1);
        break;
      case 'interval-down':
        if (phase) move(phase.intervals, i, i + 1);
        break;
      default:
        return;
    }
    dirty = true;
    render();
    // Keep keyboard focus near where the user was.
    root.querySelector<HTMLElement>(`[data-action="${btn.dataset.action}"][data-p="${btn.dataset.p}"]`)?.focus();
  };

  const onSubmit = (e: Event) => {
    e.preventDefault();
    save();
  };

  render();
  root.addEventListener('input', onInput);
  root.addEventListener('change', onInput);
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  return () => {
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onInput);
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
  };
};
