export default defineNuxtPlugin((nuxtApp) => {
  if (!import.meta.client) return;

  let tipEl: HTMLDivElement | null = null;
  let activeTarget: HTMLElement | null = null;
  let showTimer: ReturnType<typeof setTimeout> | null = null;

  function ensureTipEl() {
    if (tipEl) return tipEl;
    tipEl = document.createElement('div');
    tipEl.setAttribute('role', 'tooltip');
    tipEl.style.cssText = [
      'position:fixed',
      'z-index:9999',
      'pointer-events:none',
      'max-width:260px',
      'padding:5px 9px',
      'border-radius:7px',
      'font-size:11px',
      'line-height:1.35',
      'font-weight:500',
      'letter-spacing:0.01em',
      'background:rgba(25,28,30,0.94)',
      'color:#F8FAFC',
      'box-shadow:0 6px 18px -4px rgba(0,0,0,0.24), 0 0 0 1px rgba(255,255,255,0.08)',
      'backdrop-filter:blur(6px)',
      'opacity:0',
      'transform:translateY(3px)',
      'transition:opacity 140ms ease, transform 140ms ease',
    ].join(';');
    document.body.appendChild(tipEl);
    return tipEl;
  }

  function positionTip(target: HTMLElement, text: string) {
    const el = ensureTipEl();
    const isDark = document.documentElement.classList.contains('dark');
    el.style.background = isDark ? 'rgba(241,245,249,0.96)' : 'rgba(25,28,30,0.94)';
    el.style.color = isDark ? '#0F172A' : '#F8FAFC';
    el.textContent = text;

    const rect = target.getBoundingClientRect();
    const tipRect = el.getBoundingClientRect();
    const gap = 7;

    let top = rect.top - tipRect.height - gap;
    if (top < 8) {
      top = rect.bottom + gap;
    }
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - tipRect.width - 8));

    el.style.top = `${Math.round(top)}px`;
    el.style.left = `${Math.round(left)}px`;
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  }

  function hideTip() {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    activeTarget = null;
    if (tipEl) {
      tipEl.style.opacity = '0';
      tipEl.style.transform = 'translateY(3px)';
    }
  }

  // Directiva explícita v-tooltip="'Texto sutil'"
  nuxtApp.vueApp.directive('tooltip', {
    mounted(el: HTMLElement, binding) {
      if (binding.value) el.dataset.tooltip = String(binding.value);
    },
    updated(el: HTMLElement, binding) {
      if (binding.value) el.dataset.tooltip = String(binding.value);
      else delete el.dataset.tooltip;
    },
  });

  // Mejora automática y sutil de atributos title y data-tooltip en toda la interfaz
  document.addEventListener(
    'mouseover',
    (ev) => {
      const raw = ev.target as HTMLElement | null;
      const target = raw?.closest?.('[data-tooltip], [title]') as HTMLElement | null;
      if (!target) {
        hideTip();
        return;
      }
      if (target.hasAttribute('title')) {
        const t = target.getAttribute('title')?.trim();
        if (t) target.dataset.tooltip = t;
        target.removeAttribute('title');
      }
      const text = target.dataset.tooltip?.trim();
      if (!text) return;
      if (activeTarget === target) return;

      hideTip();
      activeTarget = target;
      showTimer = setTimeout(() => {
        if (activeTarget === target && document.body.contains(target)) {
          positionTip(target, text);
        }
      }, 160);
    },
    { passive: true },
  );

  document.addEventListener('mouseout', (ev) => {
    if (!activeTarget) return;
    const rel = (ev as MouseEvent).relatedTarget as Node | null;
    if (rel && activeTarget.contains(rel)) return;
    hideTip();
  }, { passive: true });

  document.addEventListener('mousedown', hideTip, { passive: true });
  document.addEventListener('scroll', hideTip, { passive: true, capture: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
});
