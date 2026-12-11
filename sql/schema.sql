-- Roda sozinho toda vez que o servidor sobe (não apaga nada).
create schema if not exists estica;
create table if not exists estica.usuarios (
  id bigint generated always as identity primary key,
  usuario text not null,
  email text,
  senha text not null,
  admin boolean not null default false,
  criado_em timestamptz not null default now()
);
create unique index if not exists usuarios_usuario_un on estica.usuarios (lower(usuario));
create unique index if not exists usuarios_email_un on estica.usuarios (email) where email is not null;
create table if not exists estica.partidas (
  id bigint generated always as identity primary key,
  sala text not null,
  jogadores jsonb not null,
  placar jsonb not null,
  terminou_em timestamptz not null default now()
);
