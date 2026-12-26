# Estica!

Jogo 3D online de esticar elásticos e fechar triângulos (2 a 4 jogadores, cada um no seu celular). PWA instalável.

- `server.mjs`: arquivos do app, login (usuário ou e-mail + senha), salas por código e WebSocket. O servidor confere cada jogada com `public/logic.js`.
- Banco: Postgres "efcsys" da Shard Cloud, schema `estica` (criado sozinho ao subir: `sql/schema.sql`).
- Administrador Master: a conta cadastrada com o e-mail de `ADMIN_EMAIL` já nasce admin; para uma conta antiga, rode `sql/admin-master.sql`.

## Variáveis (painel da Shard Cloud)
- `DATABASE_URL`: conexão do Postgres
- `SESSION_SECRET`: segredo que assina o login (texto aleatório longo)
- `ADMIN_EMAIL`: e-mail do Administrador Master
- `GOOGLE_CLIENT_ID`: ID do cliente OAuth do Google (botão "Continuar com o Google")
- `PORT`: porta (80)

## Rodar e testar
`npm install && npm start` · `DATABASE_URL=<postgres de teste> npm test` (joga uma partida de 4 pelo WebSocket)

## Ao publicar versão nova
Troque a versão em `public/index.html` (VERSAO e o `?v=` dos imports de `logic.js` e `som.js`), `public/404.html`, `public/offline.html`, `public/privacidade.html`, `public/sw.js` (VERSAO e o `?v=`) e `package.json`, para o celular mostrar o aviso de atualização.
