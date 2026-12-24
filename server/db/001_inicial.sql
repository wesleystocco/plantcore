-- Isolamento por cliente: toda tabela carrega org_id e as referências são compostas
-- (org_id, id). O próprio banco impede ligar um registro ao dado de outro cliente.
create table orgs (
  id uuid primary key default gen_random_uuid(), nome text not null, criado_em timestamptz not null default now(),
  proxima_carga int not null default 1
);
create table usuarios (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade,
  nome text not null, email text not null, senha_hash text, papel text not null check (papel in ('proprietario','gerente','agronomo','almoxarife','operador','financeiro')),
  custo_hora numeric(10,2) not null default 0, ativo boolean not null default true, unique (org_id, id)
);
create unique index usuarios_email on usuarios (lower(email));
create table sessoes (token_hash text primary key, usuario_id uuid not null references usuarios on delete cascade, expira_em timestamptz not null);

create table fazendas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade,
  nome text not null, municipio text not null default '', uf text not null default '', car text, matriculas text,
  area_documento_ha double precision, unique (org_id, id)
);
create table areas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, fazenda_id uuid not null,
  nome text not null, tipo text not null check (tipo in ('talhao','preservacao','agua','instalacao')),
  posse text not null default 'propria' check (posse in ('propria','arrendada','parceria')),
  geometria jsonb not null, area_ha double precision not null check (area_ha > 0), arquivada boolean not null default false,
  unique (org_id, id), foreign key (org_id, fazenda_id) references fazendas (org_id, id) on delete cascade
);
create index on areas (org_id, fazenda_id);
create table areas_historico (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, area_id uuid not null, nome text not null,
  geometria jsonb not null, area_ha double precision not null, usuario_id uuid, em timestamptz not null default now(),
  foreign key (org_id, area_id) references areas (org_id, id) on delete cascade
);
create table analises_solo (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, area_id uuid not null, data date not null,
  ph double precision, fosforo double precision, potassio double precision, materia_organica double precision,
  argila double precision, ctc double precision, v_bases double precision,
  foreign key (org_id, area_id) references areas (org_id, id) on delete cascade
);
create index on analises_solo (org_id, area_id, data);

create table culturas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, nome text not null, cor text not null,
  kg_saca double precision not null default 60, umidade_padrao double precision not null default 14, preco_ref numeric(12,2) not null default 0,
  unique (org_id, id), unique (org_id, nome)
);
create table safras (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, nome text not null,
  inicio date not null, fim date not null, check (fim > inicio), unique (org_id, id), unique (org_id, nome)
);
create table cultivos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, safra_id uuid not null, area_id uuid not null, cultura_id uuid not null,
  variedade text not null default '', area_ha double precision not null check (area_ha > 0),
  plantio_previsto date not null, plantio_real date, colheita_prevista date not null, colheita_final date,
  meta_sc_ha double precision not null default 0, orcamento_ha numeric(12,2) not null default 0,
  situacao text not null default 'planejado' check (situacao in ('planejado','em_campo','colhido','perdido')),
  unique (org_id, id),
  foreign key (org_id, safra_id) references safras (org_id, id), foreign key (org_id, area_id) references areas (org_id, id),
  foreign key (org_id, cultura_id) references culturas (org_id, id)
);
create index on cultivos (org_id, safra_id);
create index on cultivos (org_id, area_id);

create table produtos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, nome text not null,
  categoria text not null, unidade text not null, principio_ativo text, estoque_minimo double precision not null default 0,
  carencia_dias int check (carencia_dias >= 0), unique (org_id, id)
);
create table lotes (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, produto_id uuid not null, codigo text not null, validade date,
  local text not null default '', fornecedor text, nota text, custo_unit numeric(14,4) not null default 0, unique (org_id, id),
  foreign key (org_id, produto_id) references produtos (org_id, id)
);
create table maquinas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, nome text not null, tipo text not null,
  modelo text not null default '', ano int, horimetro double precision not null default 0, custo_hora numeric(10,2) not null default 0,
  revisao_intervalo double precision not null default 250, revisao_ultima double precision not null default 0, unique (org_id, id)
);
create table manutencoes (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, maquina_id uuid not null, tipo text not null check (tipo in ('revisao','conserto')),
  data date not null, horimetro double precision not null, descricao text not null, custo numeric(14,2) not null default 0,
  foreign key (org_id, maquina_id) references maquinas (org_id, id)
);
create table abastecimentos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, maquina_id uuid not null, data date not null,
  litros double precision not null check (litros > 0), custo_total numeric(14,2) not null, horimetro double precision not null,
  foreign key (org_id, maquina_id) references maquinas (org_id, id)
);
create index on manutencoes (org_id, maquina_id);
create index on abastecimentos (org_id, maquina_id);
create table operacoes (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, area_id uuid not null, cultivo_id uuid,
  tipo text not null, titulo text not null, data_prevista date not null, prioridade text not null default 'normal' check (prioridade in ('normal','alta')),
  area_prevista_ha double precision not null check (area_prevista_ha > 0), maquina_id uuid, operador_id uuid,
  situacao text not null default 'planejada' check (situacao in ('planejada','em_andamento','concluida','validada','cancelada')),
  iniciada_em timestamptz, concluida_em timestamptz, area_feita_ha double precision, horas double precision, combustivel_l double precision,
  custo_insumos numeric(14,2) not null default 0, custo_maquina numeric(14,2) not null default 0,
  custo_combustivel numeric(14,2) not null default 0, custo_mao_obra numeric(14,2) not null default 0, obs text not null default '', validada_por uuid,
  unique (org_id, id), foreign key (org_id, area_id) references areas (org_id, id), foreign key (org_id, cultivo_id) references cultivos (org_id, id),
  foreign key (org_id, maquina_id) references maquinas (org_id, id), foreign key (org_id, operador_id) references usuarios (org_id, id)
);
create index on operacoes (org_id, cultivo_id);
create index on operacoes (org_id, situacao, data_prevista);
create table operacao_insumos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, operacao_id uuid not null, produto_id uuid not null,
  dose_ha double precision not null check (dose_ha > 0), quantidade_usada double precision, custo numeric(14,2),
  foreign key (org_id, operacao_id) references operacoes (org_id, id) on delete cascade, foreign key (org_id, produto_id) references produtos (org_id, id)
);
create index on operacao_insumos (org_id, operacao_id);
create table movimentos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, produto_id uuid not null, lote_id uuid, quantidade double precision not null,
  custo_unit numeric(14,4) not null default 0, motivo text not null check (motivo in ('entrada','aplicacao','ajuste')), operacao_id uuid,
  usuario_id uuid, em timestamptz not null default now(), obs text not null default '',
  foreign key (org_id, produto_id) references produtos (org_id, id), foreign key (org_id, lote_id) references lotes (org_id, id),
  foreign key (org_id, operacao_id) references operacoes (org_id, id)
);
create index on movimentos (org_id, produto_id, lote_id);
create index on movimentos (org_id, operacao_id);

create table fotos (id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, tipo text not null, dados bytea not null, unique (org_id, id));
create table ocorrencias (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, area_id uuid not null, tipo text not null, descricao text not null default '',
  severidade int not null check (severidade between 1 and 3), lng double precision, lat double precision, foto_id uuid,
  situacao text not null default 'aberta' check (situacao in ('aberta','resolvida')), usuario_id uuid, em timestamptz not null default now(),
  foreign key (org_id, area_id) references areas (org_id, id), foreign key (org_id, foto_id) references fotos (org_id, id)
);
create index on ocorrencias (org_id, area_id);

create table silos (id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, nome text not null, capacidade_t double precision not null check (capacidade_t > 0), unique (org_id, id));
create table contratos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, safra_id uuid not null, cultura_id uuid not null, comprador text not null,
  sacas double precision not null check (sacas > 0), preco_sc numeric(12,2) not null, entrega_ate date not null, unique (org_id, id),
  foreign key (org_id, safra_id) references safras (org_id, id), foreign key (org_id, cultura_id) references culturas (org_id, id)
);
create table cargas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, numero int not null, cultivo_id uuid not null, silo_id uuid not null, data date not null,
  placa text not null default '', motorista text not null default '', peso_bruto double precision not null, tara double precision not null,
  umidade double precision not null, impureza double precision not null, peso_liquido double precision not null, peso_final double precision not null,
  unique (org_id, numero), foreign key (org_id, cultivo_id) references cultivos (org_id, id), foreign key (org_id, silo_id) references silos (org_id, id)
);
create index on cargas (org_id, cultivo_id);
create table lancamentos (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, tipo text not null check (tipo in ('pagar','receber')), categoria text not null,
  descricao text not null, valor numeric(14,2) not null check (valor > 0), vencimento date not null, pago_em date, safra_id uuid, cultivo_id uuid,
  no_custo boolean not null default false, unique (org_id, id),
  foreign key (org_id, safra_id) references safras (org_id, id), foreign key (org_id, cultivo_id) references cultivos (org_id, id)
);
create index on lancamentos (org_id, vencimento);
create table entregas (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, contrato_id uuid not null, silo_id uuid not null, data date not null,
  sacas double precision not null check (sacas > 0), lancamento_id uuid,
  foreign key (org_id, contrato_id) references contratos (org_id, id), foreign key (org_id, silo_id) references silos (org_id, id),
  foreign key (org_id, lancamento_id) references lancamentos (org_id, id)
);
create index on entregas (org_id, contrato_id);

create table chuvas (org_id uuid not null, fazenda_id uuid not null, data date not null, mm double precision not null check (mm >= 0), primary key (org_id, fazenda_id, data),
  foreign key (org_id, fazenda_id) references fazendas (org_id, id) on delete cascade);
create table ndvi (org_id uuid not null, area_id uuid not null, data date not null, media double precision not null, p10 double precision, p90 double precision, cena text not null,
  primary key (org_id, area_id, data), foreign key (org_id, area_id) references areas (org_id, id) on delete cascade);

create table auditoria (id bigint generated always as identity primary key, org_id uuid not null references orgs on delete cascade, usuario_id uuid, acao text not null, entidade_id uuid, dados jsonb, em timestamptz not null default now());
create index on auditoria (org_id, id desc);
-- Reenvios do celular após ficar sem internet não podem duplicar registros.
create table envios (org_id uuid not null references orgs on delete cascade, chave uuid not null, resposta jsonb, em timestamptz not null default now(), primary key (org_id, chave));
