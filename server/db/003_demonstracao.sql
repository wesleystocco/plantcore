-- Fazenda aberta ao público para demonstração. Só o servidor marca: ela é refeita e apagada sem pedir confirmação.
alter table orgs add column demo boolean not null default false;
update orgs set demo = true where id in (select org_id from usuarios where email = 'demonstracao@plantcore.local');
