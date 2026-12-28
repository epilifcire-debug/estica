// Ajustes do jogo (veio de efcsys-skills/skills/jogos/modelo/ajustes.js).
// Qualidade: 2 alta, 1 média, 0 baixa. `muda(nivel)` aplica na cena. Chamar passo(dt) com o tempo real do quadro, sem o limite de 0,05.
// Desce sozinha se travar; nunca sobe sozinha nem contraria a escolha da pessoa.
export function criaQualidade(muda, { nivel = 2, escolhida = false, minimo = 27, segundos = 4 } = {}) {
  let t = 0, quadros = 0, ruins = 0;
  return {
    get nivel() { return nivel; },
    escolhe(n) { nivel = n; escolhida = true; muda(n); },
    passo(dt) {
      if (dt > .25) { t = quadros = ruins = 0; return; } // aba voltou ou fase carregou: não é lentidão
      t += dt; quadros++; if (t < 1) return;
      ruins = quadros / t < minimo ? ruins + 1 : 0; t = quadros = 0;
      if (ruins >= segundos && !escolhida && nivel > 0) { ruins = 0; muda(--nivel); }
    },
  };
}

const le = k => { try { return localStorage.getItem(k); } catch { return null; } };
const poe = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// Janela "Ajustes" pronta. Usa o <dialog> e os botões que o jogo já tem; só acrescenta as linhas de escolha.
// chave: começo das chaves no aparelho (chave-qualidade, chave-calmo).
// qualidade: { muda(nivel), nivel, textos: [baixa, media, alta] }, só em jogo 3D.
// calmo: função chamada com true/false quando a pessoa liga ou desliga "Reduzir movimento".
// chaves: outras de ligar e desligar: [{ nome, texto, ligada(), muda(v) }] (sons, música…).
// "Reduzir movimento" vale pela classe `calmo` no <html>, que o jogo já põe antes de desenhar (ver menu-e-botoes.md).
export function criaAjustes(chave, { qualidade, calmo, chaves = [] }) {
  const html = document.documentElement, d = document.createElement('dialog');
  d.id = 'ajustes'; d.setAttribute('aria-labelledby', 'tAjustes');
  d.innerHTML = `<style>
#ajustes fieldset{border:0;padding:0;margin:14px 0 0;min-width:0}#ajustes legend{padding:0;margin-bottom:6px;font-weight:700}
#ajustes label{display:flex;gap:12px;align-items:center;min-height:48px;margin:0;padding:6px 0;font-size:16px;line-height:1.3;color:inherit;cursor:pointer}
#ajustes label span{flex:1}#ajustes small{display:block;font-size:14px;opacity:.8}
#ajustes input{flex:none;width:24px;height:24px;min-height:0;margin:0;accent-color:currentColor}
#ajustes>button{width:100%;margin-top:14px}
@media (max-height:460px){#ajustes{max-height:calc(100dvh - 12px);padding:12px 18px}#ajustes label{min-height:44px;padding:2px 0}#ajustes fieldset,#ajustes>button{margin-top:8px}}
</style><h2 id="tAjustes" tabindex="-1" autofocus style="outline:none">Ajustes</h2>`;
  const linha = (pai, tipo, nome, texto, ligada, muda) => {
    const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'), p = document.createElement('small');
    i.type = tipo; if (tipo === 'radio') i.name = 'ajQualidade'; i.checked = ligada; i.onchange = () => muda(i.checked);
    s.append(nome, p); p.textContent = texto; l.append(i, s); pai.append(l); return i;
  };
  const caixas = chaves.map(c => [linha(d, 'checkbox', c.nome, c.texto, c.ligada(), c.muda), c.ligada]);
  caixas.push([linha(d, 'checkbox', 'Reduzir movimento', 'Menos animação, tremor e balanço', html.classList.contains('calmo'), v => { html.classList.toggle('calmo', v); poe(chave + '-calmo', v ? '1' : '0'); calmo?.(v); }), () => html.classList.contains('calmo')]);
  let q = null;
  if (qualidade) {
    const f = document.createElement('fieldset'), salva = le(chave + '-qualidade'); f.innerHTML = '<legend>Qualidade</legend>'; d.append(f);
    q = criaQualidade(qualidade.muda, salva === null ? { nivel: qualidade.nivel } : { nivel: +salva, escolhida: true });
    for (const n of [2, 1, 0]) caixas.push([linha(f, 'radio', ['Baixa', 'Média', 'Alta'][n], qualidade.textos[n], q.nivel === n, () => { q.escolhe(n); poe(chave + '-qualidade', n); }), () => q.nivel === n]);
  }
  const b = document.createElement('button'); b.className = 'prim vivo'; b.textContent = 'Fechar'; b.onclick = () => d.close(); d.append(b);
  document.body.append(d);
  return {
    abre() { for (const [i, v] of caixas) i.checked = v(); d.showModal(); }, // a qualidade pode ter baixado sozinha
    get nivel() { return q?.nivel; },
    passo(dt) { q?.passo(dt); },
  };
}
