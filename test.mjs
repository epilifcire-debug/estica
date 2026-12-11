// Teste de ponta a ponta: sobe o servidor, cadastra 4 jogadores, joga uma partida inteira pelo WebSocket.
// Uso: DATABASE_URL=... node test.mjs   (precisa de um Postgres de teste)
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import http from 'node:http';
import { buildBoard, newGame, play, isLegal } from './public/logic.js';

const PORT = 3999, URL0 = `http://localhost:${PORT}`;
// Google de mentira: o token é o JSON que o tokeninfo devolveria
const fakeG = http.createServer((q, r) => { const tok = new URL(q.url, 'http://x').searchParams.get('id_token'); r.writeHead(tok === 'ruim' ? 400 : 200); r.end(tok === 'ruim' ? '{}' : tok); }).listen(4011);
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT, SESSION_SECRET: 'teste', ADMIN_EMAIL: 'admin@teste.com', GOOGLE_CLIENT_ID: 'cid', GOOGLE_TOKENINFO_URL: 'http://localhost:4011/' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(ok => srv.stdout.on('data', d => String(d).includes('no ar') && ok()));
const post = async (r, b, t) => { const x = await fetch(URL0 + r, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return [x.status, await x.json()]; };
const sufixo = Date.now() % 1e6;
try {
  assert.equal((await fetch(URL0 + '/health')).status, 200);
  assert.equal((await fetch(URL0 + '/nao-existe')).status, 404);
  assert.equal((await fetch(URL0 + '/../server.mjs')).status, 404);
  // cadastro: com e-mail do admin, sem e-mail, inválidos
  const [c1, a] = await post('/api/cadastro', { usuario: 'eric' + sufixo, email: 'admin@teste.com'.replace('@', sufixo + '@'), senha: '123456' });
  assert.equal(c1, 201);
  const [c2, adm] = await post('/api/cadastro', { usuario: 'adm' + sufixo, email: 'admin@teste.com', senha: '123456' });
  if (c2 === 201) assert.equal(adm.admin, true); // na 1ª rodada do teste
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
  cli.forEach(w => w.close());
  console.log('TUDO OK');
} finally { srv.kill(); fakeG.close(); }
