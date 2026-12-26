// Som do Estica!, gerado na hora, sem arquivos (veio de efcsys-skills/skills/jogos/modelo/jogo.js).
export function criaSom(chave) {
  let ac, geral, efeitos, chiado, quieto = false;
  try { quieto = localStorage.getItem(chave + '-mudo') === '1'; } catch {}
  const ultimo = {};
  const canal = (v, para) => { const g = ac.createGain(); g.gain.value = v; g.connect(para); return g; };
  function abre() { // só pode ser chamado depois de um toque
    if (!ac) {
      const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return false;
      ac = new A(); geral = canal(quieto ? 0 : 1, ac.destination); efeitos = canal(.8, geral);
      chiado = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = chiado.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
    return true;
  }
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, abre, { capture: true });
  document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
  const envelope = (t, dur, v) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + dur); g.connect(efeitos); return g; };
  function nota(f0, f1, dur, v = .25, tipo = 'triangle', espera = 0) {
    const t = ac.currentTime + espera, o = ac.createOscillator(); o.type = tipo;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(envelope(t, dur, v)); o.start(t); o.stop(t + dur);
  }
  function sopro(freq, dur, v = .3, tipo = 'lowpass', espera = 0) {
    const t = ac.currentTime + espera, s = ac.createBufferSource(), f = ac.createBiquadFilter();
    s.buffer = chiado; s.loop = true; f.type = tipo; f.frequency.value = freq;
    s.connect(f).connect(envelope(t, dur, v)); s.start(t, Math.random() * .9); s.stop(t + dur);
  }
  const receitas = { // k = variação de tom
    pino: k => nota(620 * k, 480 * k, .06, .16),
    larga: k => nota(420 * k, 300 * k, .07, .12),
    // o elástico sobe de tom enquanto estica e estala ao prender (a animação dura 0,26 s)
    elastico: k => { nota(170 * k, 520 * k, .24, .16, 'sawtooth'); sopro(2400, .05, .5, 'bandpass', .24); nota(240 * k, 150 * k, .22, .3, 'triangle', .24); },
    // peça cai no triângulo (0,52 s depois da jogada)
    ponto: k => { sopro(700, .07, .4, 'lowpass', .5); [659, 880, 1175].forEach((f, i) => nota(f * k, f * k, .2, .2, 'triangle', .5 + i * .07)); },
    vez: () => { nota(587, 587, .12, .16, 'triangle', .75); nota(784, 784, .2, .16, 'triangle', .87); },
    erro: k => nota(230 * k, 170 * k, .16, .2),
    comeca: () => [392, 523, 659].forEach((f, i) => nota(f, f, .16, .2, 'triangle', i * .1)),
    vitoria: () => [523, 659, 784, 1047].forEach((f, i) => nota(f, f, i === 3 ? .6 : .16, .22, 'triangle', i * .12)),
    derrota: () => [440, 370, 294].forEach((f, i) => nota(f, f * .97, i === 2 ? .5 : .2, .18, 'triangle', i * .17)),
  };
  return {
    receitas,
    toca(nome) {
      if (!ac || ac.state !== 'running') return;
      if (ac.currentTime - (ultimo[nome] ?? -1) < .03) return; ultimo[nome] = ac.currentTime; // mesmo som em cima do outro estoura
      receitas[nome](.95 + Math.random() * .1);
    },
    mudo(v) { if (v === undefined) return quieto; quieto = v; try { localStorage.setItem(chave + '-mudo', v ? '1' : '0'); } catch {} geral?.gain.setTargetAtTime(v ? 0 : 1, ac.currentTime, .01); return v; },
    get saida() { return geral; }, // para medir no teste
  };
}
