import { esc } from './format';

export interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Omit for an informational dialog with a single button. */
  cancelLabel?: string;
  destructive?: boolean;
}

/**
 * Modal confirmation built on the native <dialog> element, which provides focus
 * trapping, Escape-to-cancel and an inert background. Resolves true on confirm.
 */
export function showDialog(opts: DialogOptions): Promise<boolean> {
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.innerHTML = `
    <form method="dialog" class="dialog-body">
      <h2 id="dialog-title">${esc(opts.title)}</h2>
      ${opts.message ? `<p class="muted">${esc(opts.message)}</p>` : ''}
      <button value="confirm" class="${opts.destructive ? 'danger-btn' : 'primary-btn'}">${esc(opts.confirmLabel)}</button>
      ${opts.cancelLabel ? `<button value="cancel" class="secondary-btn" autofocus>${esc(opts.cancelLabel)}</button>` : ''}
    </form>
  `;
  document.body.append(dialog);

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    });
    // Tapping the backdrop cancels.
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close('cancel');
    });
    dialog.showModal();
  });
}
