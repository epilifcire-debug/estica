-- Administrador Master: o cadastro com o e-mail de ADMIN_EMAIL (epilif.cire@gmail.com) já nasce admin.
-- Se a conta já existir sem admin, rode isto no banco "efcsys" da Shard:
update estica.usuarios set admin = true where email = 'epilif.cire@gmail.com';
-- Depois saia e entre de novo no jogo para o acesso valer.
