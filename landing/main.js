// Comportamento da landing (index.html): monta os mocks do painel, parallax, seção verde, revelações.
// Fica em arquivo próprio porque a CSP (script-src 'self') bloqueia script inline.
import '@fontsource-variable/inter';

(() => {
  // Monta os mocks do painel a partir do template.
  const tpl = document.getElementById('mock-tpl');
  document.querySelectorAll('[data-mock]').forEach((el) => el.appendChild(tpl.content.cloneNode(true)));

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 960px)');
  const nav = document.querySelector('.topnav');
  const layers = [...document.querySelectorAll('[data-speed]')];
  const sim = document.querySelector('[data-sim]');
  const reveal = document.getElementById('simreveal');
  const dots = [...document.querySelectorAll('.progress-dots i')];
  const compare = document.querySelector('[data-compare]');
  const themes = document.querySelector('[data-themes]');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Mocks desenhados em 1200x760 e reduzidos para caber no container.
  const hosts = [...document.querySelectorAll('[data-mock]')];
  const fit = () => hosts.forEach((h) => h.style.setProperty('--s', mobile.matches ? 1 : Math.min(1, h.clientWidth / 1200)));

  // Velocidade 1 = acompanha a rolagem. <1 fica para trás, >1 adianta. No mobile, metade do efeito.
  function frame() {
    const vh = innerHeight;
    nav.classList.toggle('scrolled', scrollY > 8);
    // A barra fica escura enquanto passa sobre a seção claro/escuro.
    const tr = themes.getBoundingClientRect();
    nav.classList.toggle('dark', tr.top < 36 && tr.bottom > 36);
    const sr = sim.getBoundingClientRect();
    nav.classList.toggle('green', parseFloat(sim.style.getPropertyValue('--g') || 0) > 0.5 && sr.top < 36 && sr.bottom > 36);
    if (reduce.matches) { sim.style.setProperty('--g', 1); sim.classList.add('is-green'); reveal.setAttribute('width', 560); compare.style.setProperty('--split', '50%'); dots.forEach((d) => d.classList.add('on')); return; }
    const k = mobile.matches ? 0.5 : 1;
    for (const el of layers) {
      const s = 1 + (parseFloat(el.dataset.speed) - 1) * k;
      let y;
      if (el.closest('.hero')) {
        // Hero: parado no topo da página, o efeito começa com a rolagem.
        y = mobile.matches ? 0 : scrollY * (1 - s); // no mobile os cartões ficam empilhados, sem sobreposição
      } else {
        // Demais seções: neutro quando o bloco passa pelo meio da tela, limitado a 120px.
        const host = el.parentElement.getBoundingClientRect();
        y = clamp(-(host.top + host.height / 2 - vh / 2) * (1 - s), -120, 120);
      }
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    }
    // Pilar 2: a linha da simulação se desenha durante a seção fixa.
    const r = sim.getBoundingClientRect();
    const gIn = clamp((vh * 0.85 - r.top) / (vh * 0.3), 0, 1);
    const gOut = clamp((r.bottom - vh * 0.15) / (vh * 0.3), 0, 1);
    const g = Math.min(gIn, gOut);
    sim.style.setProperty('--g', g.toFixed(3));
    sim.classList.toggle('is-green', g >= 0.5);
    const p = mobile.matches ? 1 : clamp(-r.top / (r.height - vh), 0, 1);
    reveal.setAttribute('width', (40 + p * 520).toFixed(1));
    dots.forEach((d, i) => d.classList.toggle('on', p >= i / 3 + 0.01 || p === 1));
    // Claro e escuro: o corte acompanha a rolagem, de 70% a 30%.
    const c = compare.getBoundingClientRect();
    const q = clamp((vh - c.top) / (vh + c.height), 0, 1);
    compare.style.setProperty('--split', `${70 - q * 40}%`);
  }
  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { frame(); ticking = false; }); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { fit(); onScroll(); });
  fit();
  frame();

  // Pilar 3: linhas do orçamento entram em cascata uma vez.
  const cascade = document.querySelector('[data-cascade]');
  new IntersectionObserver((entries, obs) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); obs.disconnect(); }
  }, { threshold: 0.25 }).observe(cascade);
})();
