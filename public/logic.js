// Regras do jogo (puro, sem DOM) — o mesmo código vai rodar no servidor na versão online.
export const N = 4; // hexágono de lado 4: 61 pinos, 96 triângulos
const DIRS = [[1, 0], [0, 1], [-1, 1]];
const key = (q, r) => q + ',' + r;
const edgeKey = (a, b) => { const x = key(...a), y = key(...b); return x < y ? x + '|' + y : y + '|' + x; };

export function buildBoard() {
  const pegs = [], set = new Set();
  for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++)
    if (Math.abs(q + r) <= N) { pegs.push([q, r]); set.add(key(q, r)); }
  const has = (q, r) => set.has(key(q, r));
  const bands = [];
  for (const [q, r] of pegs) for (const [dq, dr] of DIRS) {
    if (!has(q + 3 * dq, r + 3 * dr)) continue;
    const p = [0, 1, 2, 3].map(i => [q + i * dq, r + i * dr]);
    bands.push({ id: bands.length, pegs: p, ends: [key(...p[0]), key(...p[3])], edges: [0, 1, 2].map(i => edgeKey(p[i], p[i + 1])) });
  }
  const tris = [];
  for (const [q, r] of pegs) {
    const up = [[q, r], [q + 1, r], [q, r + 1]], down = [[q, r], [q - 1, r + 1], [q, r + 1]];
    for (const t of [up, down]) if (t.every(p => has(...p)))
      tris.push({ id: tris.length, pts: t, edges: [edgeKey(t[0], t[1]), edgeKey(t[1], t[2]), edgeKey(t[0], t[2])] });
  }
  return { pegs, bands, tris, key };
}

export function newGame(board, players) {
  return {
    board, players, turn: 0, over: false,
    bandsLeft: Array(players).fill(players === 2 ? 10 : 12),
    piecesLeft: Array(players).fill(21),
    score: Array(players).fill(0),
    placed: [],               // ids dos elásticos, em ordem
    edges: new Set(), pegsUsed: new Set(),
    owner: Array(board.tris.length).fill(-1),
    out: Array(players).fill(false), // quem saiu ou ficou fora tempo demais: perde a vez de vez
  };
}

// Monta o estado a partir do que o servidor manda (o servidor é a fonte da verdade)
export function fromPublic(board, j) {
  const s = newGame(board, j.players);
  for (const id of j.placed) { const b = board.bands[id]; s.placed.push(id); b.edges.forEach(e => s.edges.add(e)); b.pegs.forEach(pg => s.pegsUsed.add(key(...pg))); }
  Object.assign(s, { turn: j.turn, over: j.over, bandsLeft: [...j.bandsLeft], score: [...j.score], owner: [...j.owner], out: j.out ? [...j.out] : s.out });
  return s;
}

// próximo jogador que ainda tem jogada; se ninguém tiver (ou só sobrou um na mesa), acabou
function avança(s, de) {
  if (s.out.filter(x => !x).length < 2) { s.over = true; return; }
  for (let i = 1; i <= s.players; i++) {
    s.turn = (de + i) % s.players;
    if (s.board.bands.some(b => isLegal(s, b))) return;
  }
  s.over = true;
}

// Tira um jogador da partida (saiu ou sumiu); devolve true se mudou algo
export function forfeit(s, p) {
  if (s.over || s.out[p]) return false;
  s.out[p] = true;
  if (s.turn === p || s.out.filter(x => !x).length < 2) avança(s, p);
  return true;
}

export function isLegal(s, band) {
  if (s.over || s.out[s.turn] || s.bandsLeft[s.turn] <= 0 || s.placed.includes(band.id)) return false;
  if (band.edges.every(e => s.edges.has(e))) return false;         // precisa esticar algo novo
  if (s.placed.length && !band.pegs.some(p => s.pegsUsed.has(key(...p)))) return false; // tem que encostar em outro elástico
  return true;
}

// Aplica a jogada; devolve os triângulos fechados nela ou null se for inválida.
export function play(s, bandId) {
  const band = s.board.bands[bandId];
  if (!band || !isLegal(s, band)) return null;
  const p = s.turn;
  const novas = new Set(band.edges.filter(e => !s.edges.has(e)));
  s.placed.push(band.id); s.bandsLeft[p]--;
  band.edges.forEach(e => s.edges.add(e));
  band.pegs.forEach(pg => s.pegsUsed.add(key(...pg)));
  // só conta triângulo fechado por esta jogada (um que ficou sem peça antes não passa para o próximo)
  const closed = [];
  for (const t of s.board.tris) {
    if (s.owner[t.id] !== -1 || !t.edges.some(e => novas.has(e)) || !t.edges.every(e => s.edges.has(e))) continue;
    if (s.piecesLeft[p] <= 0) break;
    s.owner[t.id] = p; s.piecesLeft[p]--; s.score[p]++; closed.push(t.id);
  }
  avança(s, p);
  return closed;
}

export const pegKey = key;

// ---------- computador do treino ----------
// quantos triângulos esta jogada fecha; `antes` são ligações que já teriam sido feitas
function fecharia(s, band, antes = []) {
  const e = new Set([...s.edges, ...antes, ...band.edges]), tem = new Set([...s.edges, ...antes]);
  return s.board.tris.filter(t => s.owner[t.id] === -1 && t.edges.some(x => !tem.has(x)) && t.edges.every(x => e.has(x))).length;
}
// fecha o máximo que der; sem nada para fechar, escolhe a jogada que menos entrega ao adversário
export function jogadaDoComputador(s, rnd = Math.random, facil = false) {
  const pode = s.board.bands.filter(b => isLegal(s, b)).sort(() => rnd() - .5);
  if (facil && rnd() < .7) return pode[0]; // no Fácil, quase sempre joga sem olhar o tabuleiro
  const melhor = pode.map(b => [fecharia(s, b), b]).sort((a, b) => b[0] - a[0])[0];
  if (!melhor || melhor[0]) return melhor?.[1];
  const entrega = b => Math.max(0, ...pode.filter(o => o !== b).map(o => fecharia(s, o, b.edges)));
  return pode.slice(0, 16).map(b => [entrega(b), b]).sort((a, b) => a[0] - b[0])[0][1];
}
