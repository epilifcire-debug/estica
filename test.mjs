// Teste de ponta a ponta: sobe o servidor, cadastra 4 jogadores, joga uma partida inteira pelo WebSocket.
// Uso: DATABASE_URL=... node test.mjs   (precisa de um Postgres de teste)
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import http from 'node:http';
import { buildBoard, newGame, play, isLegal, forfeit, fromPublic, jogadaDoComputador } from './public/logic.js';

// regras: triângulo que ficou sem peça não vai para o próximo jogador; desistência
{
  const b0 = buildBoard(), g = newGame(b0, 2); g.piecesLeft[0] = 0;
  // fecha um triângulo com o jogador 0 sem peças, depois o jogador 1 joga longe: não pode ganhar aquele triângulo
  const tri = b0.tris[0], usados = [];
  for (const e of tri.edges) { const bd = b0.bands.find(x => x.edges.includes(e) && isLegal(g, x)); if (bd && !usados.includes(bd.id)) { g.turn = 0; play(g, bd.id); usados.push(bd.id); } }
  assert.ok(tri.edges.every(e => g.edges.has(e)), 'o teste precisa fechar o triângulo');
  {
    assert.equal(g.owner[tri.id], -1);
    g.turn = 1; const outra = b0.bands.find(x => isLegal(g, x) && !b0.tris.some(t => g.owner[t.id] === -1 && t.edges.every(e => g.edges.has(e) || x.edges.includes(e)) && t.edges.some(e => x.edges.includes(e) && !g.edges.has(e))));
    play(g, outra.id); assert.equal(g.owner[tri.id], -1);
  }
  const h = newGame(b0, 3); assert.equal(forfeit(h, 0), true); assert.equal(h.turn, 1); assert.equal(h.over, false);
  forfeit(h, 2); assert.equal(h.over, true);
  const k = fromPublic(b0, { players: 2, turn: 1, over: false, bandsLeft: [9, 10], score: [0, 0], owner: Array(b0.tris.length).fill(-1), placed: [0], out: [false, false] });
  assert.equal(k.turn, 1); assert.ok(k.pegsUsed.size === 4);
  // treino: o computador só faz jogada válida, termina a partida e ganha de quem joga ao acaso
  let ganhou = 0;
  for (let n = 0; n < 12; n++) {
    const t = newGame(b0, 2);
    while (!t.over) { const L = b0.bands.filter(b => isLegal(t, b)), b = t.turn ? jogadaDoComputador(t) : L[Math.floor(Math.random() * L.length)]; assert.ok(play(t, b.id)); }
    ganhou += t.score[1] > t.score[0];
  }
  assert.ok(ganhou >= 9, 'computador ganhou só ' + ganhou + ' de 12');
  // no Fácil ganha bem menos do que no Normal contra o próprio Normal
  let facil = 0;
  for (let k = 0; k < 20; k++) { const t = newGame(b0, 2); while (!t.over) assert.ok(play(t, jogadaDoComputador(t, Math.random, t.turn === 1).id)); facil += t.score[1] > t.score[0]; }
  assert.ok(facil <= 6, 'o Fácil ganhou ' + facil + ' de 20 do Normal');
  console.log('regras ok');
}
const PORT = 3999, URL0 = `http://localhost:${PORT}`;
// Google de mentira: o token é o JSON que o tokeninfo devolveria
const fakeG = http.createServer((q, r) => { const tok = new URL(q.url, 'http://x').searchParams.get('id_token'); r.writeHead(tok === 'ruim' ? 400 : 200); r.end(tok === 'ruim' ? '{}' : tok); }).listen(4011);
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT, ESPERA_VOLTA_MS: '400', SESSION_SECRET: 'teste', ADMIN_EMAIL: 'admin@teste.com', GOOGLE_CLIENT_ID: 'cid', GOOGLE_TOKENINFO_URL: 'http://localhost:4011/' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(ok => srv.stdout.on('data', d => String(d).includes('no ar') && ok()));
const post = async (r, b, t) => { const x = await fetch(URL0 + r, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return [x.status, await x.json()]; };
const sufixo = Date.now() % 1e6;
try {
  assert.equal((await fetch(URL0 + '/health')).status, 200);
  assert.equal((await fetch(URL0 + '/nao-existe')).status, 404);
  assert.equal((await fetch(URL0 + '/../server.mjs')).status, 404);
  // token forjado (assinatura com outro tamanho em bytes) não pode derrubar o servidor
  await new Promise(ok => { const w = new WebSocket(`ws://localhost:${PORT}/ws?token=eyJpZCI6MX0.${'é'.repeat(43)}`); w.on('close', ok); w.on('error', ok); });
  await new Promise(ok => { const w = new WebSocket(`ws://localhost:${PORT}/ws?token=%%%.x`); w.on('close', ok); w.on('error', ok); });
  assert.equal((await fetch(URL0 + '/api/eu', { headers: { authorization: 'Bearer abc.' + 'é'.repeat(43) } })).status, 401);
  assert.equal((await fetch(URL0 + '/health')).status, 200);
  // cadastro: com e-mail do admin, sem e-mail, inválidos
  const [c1, a] = await post('/api/cadastro', { usuario: 'eric' + sufixo, email: 'admin@teste.com'.replace('@', sufixo + '@'), senha: '123456' });
  assert.equal(c1, 201);
  const [c2, adm] = await post('/api/cadastro', { usuario: 'adm' + sufixo, email: 'admin@teste.com', senha: '123456' });
  if (c2 === 201) assert.equal(adm.admin, false); // e-mail digitado não é confirmado: cadastro nunca vira admin
  assert.equal((await post('/api/cadastro', { usuario: 'x', senha: '123456' }))[0], 400);
  assert.equal((await post('/api/cadastro', { usuario: 'eric' + sufixo, senha: '123456' }))[0], 409);
  // login por usuário e por e-mail
  assert.equal((await post('/api/entrar', { login: 'ERIC' + sufixo, senha: '123456' }))[0], 200);
  assert.equal((await post('/api/entrar', { login: 'admin' + sufixo + '@teste.com', senha: '123456' }))[0], 200);
  assert.equal((await post('/api/entrar', { login: 'eric' + sufixo, senha: 'errada' }))[0], 401);
  const r = await fetch(URL0 + '/api/admin/resumo', { headers: { authorization: 'Bearer ' + a.token } });
  assert.equal(r.status, 403);

  // Google: conta nova, mesma conta de novo, ligação por e-mail (senha antiga cai), token de outro app recusado
  const gtok = (sub, email, aud = 'cid') => JSON.stringify({ aud, iss: 'https://accounts.google.com', email_verified: 'true', sub, email });
  const [g1, gu] = await post('/api/google', { credential: gtok('s1' + sufixo, 'novo' + sufixo + '@gmail.com') });
  assert.equal(g1, 200); assert.equal(gu.usuario, 'novo' + sufixo);
  assert.equal((await post('/api/google', { credential: gtok('s1' + sufixo, 'novo' + sufixo + '@gmail.com') }))[1].usuario, gu.usuario);
  const [, ligada] = await post('/api/google', { credential: gtok('s2' + sufixo, 'admin' + sufixo + '@teste.com') });
  assert.equal(ligada.usuario, 'eric' + sufixo);
  assert.equal((await post('/api/entrar', { login: 'eric' + sufixo, senha: '123456' }))[0], 401);
  assert.equal((await post('/api/google', { credential: gtok('s3', 'x@gmail.com', 'outro') }))[0], 401);
  assert.equal((await post('/api/google', { credential: 'ruim' }))[0], 401);
  assert.equal((await post('/api/google', { credential: gtok('s4' + sufixo, 'ab@gmail.com') }))[1].usuario.startsWith('abjogador'), true);
  const tokens = [a.token];
  for (let i = 2; i <= 4; i++) tokens.push((await post('/api/cadastro', { usuario: `j${i}_${sufixo}`, senha: '123456' }))[1].token);
  const cli = await Promise.all(tokens.map(t => new Promise(ok => {
    const w = new WebSocket(`ws://localhost:${PORT}/ws?token=${t}`); w.ult = null;
    w.on('message', d => { const m = JSON.parse(d); if (m.t === 'sala') w.ult = m.sala; if (m.t === 'erro') w.erro = m.erro; });
    w.on('open', () => ok(w));
  })));
  const espera = (ms = 120) => new Promise(ok => setTimeout(ok, ms));
  const m = (w, o) => w.send(JSON.stringify(o));
  m(cli[0], { t: 'criar' }); await espera();
  const cod = cli[0].ult.codigo; assert.match(cod, /^[A-Z]{4}$/);
  for (const w of cli.slice(1)) m(w, { t: 'entrar', codigo: cod.toLowerCase() });
  await espera();
  assert.equal(cli[0].ult.jogadores.length, 4);
  m(cli[1], { t: 'iniciar' }); await espera(); assert.match(cli[1].erro, /criou/);
  m(cli[0], { t: 'iniciar' }); await espera(); assert.ok(cli[3].ult.jogo);
  const b = buildBoard();
  // jogada fora da vez é recusada
  m(cli[2], { t: 'jogar', band: 0 }); await espera(); assert.match(cli[2].erro, /vez/);
  // partida inteira com jogadas válidas (espelho local para escolher)
  const espelho = newGame(b, 4); let n = 0;
  while (!espelho.over && n++ < 200) {
    const L = b.bands.filter(x => isLegal(espelho, x)), id = L[Math.floor(Math.random() * L.length)].id;
    m(cli[espelho.turn], { t: 'jogar', band: id }); play(espelho, id); await espera(40);
  }
  await espera(300);
  const fim = cli[3].ult.jogo;
  assert.equal(fim.over, true); assert.deepEqual(fim.score, espelho.score);
  console.log('partida ok, placar', fim.score);

  // desistência: quem sai no meio não trava a vez; com 1 só na mesa a partida acaba
  m(cli[0], { t: 'iniciar' }); await espera();
  assert.equal(cli[0].ult.jogo.placed.length, 0);
  m(cli[1], { t: 'sair' }); await espera();
  assert.deepEqual(cli[0].ult.jogo.out, [false, true, false, false]);
  m(cli[0], { t: 'jogar', band: b.bands.find(x => isLegal(newGame(b, 4), x)).id }); await espera();
  assert.equal(cli[0].ult.jogo.turn, 2); // pulou quem saiu
  cli[2].close(); await espera(700); // caiu e não voltou a tempo
  assert.equal(cli[0].ult.jogo.out[2], true);
  assert.equal(cli[0].ult.jogo.turn, 3);
  m(cli[3], { t: 'sair' }); await espera();
  assert.equal(cli[0].ult.jogo, null); // acabou; quem saiu deixou a sala
  console.log('desistência ok');
  cli.forEach(w => w.close());
  console.log('TUDO OK');
} finally { srv.kill(); fakeG.close(); }
