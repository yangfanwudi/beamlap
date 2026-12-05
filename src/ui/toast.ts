/** 轻量 toast：非法链接、并列最优等提示用；不出现空白页。 */
export function showToast(message: string, ms = 3600): void {
  const host = document.querySelector<HTMLElement>('[data-toast-host]') ?? document.body;
  for (const old of host.querySelectorAll('.toast')) old.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.textContent = message;
  host.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}
