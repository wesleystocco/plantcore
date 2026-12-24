-- Notas de compra já lançadas. A chave de acesso impede dar entrada duas vezes na mesma nota.
create table notas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, chave text, numero text not null,
  fornecedor text not null, documento text, emitida date not null, valor numeric(14,2) not null default 0, usuario_id uuid, em timestamptz not null default now(),
  unique (org_id, id), unique (org_id, chave)
);
-- Documentos da propriedade, com o arquivo e o vencimento.
create table arquivos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, nome text not null, tipo text not null,
  tamanho int not null, dados bytea not null, unique (org_id, id)
);
create table documentos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, fazenda_id uuid, area_id uuid,
  tipo text not null, nome text not null, numero text, validade date, obs text not null default '', arquivo_id uuid, usuario_id uuid,
  em timestamptz not null default now(), unique (org_id, id),
  foreign key (org_id, fazenda_id) references fazendas (org_id, id), foreign key (org_id, area_id) references areas (org_id, id),
  foreign key (org_id, arquivo_id) references arquivos (org_id, id)
);
create index on documentos (org_id, validade);
