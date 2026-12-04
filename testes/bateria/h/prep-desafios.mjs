// @arquivo  prep-desafios.mjs: liga os desafios no grupo de teste e cria os prêmios padrão (preparo dos roteiros 07a em diante).
// @tipo     teste
// @usa      h/lib/t.mjs, lib/desafios.js
// @usado-por h/bateria.sh ("prep")
// Preparo para repetir só os roteiros de desafios (07a) e de segurança (09) sem rodar a bateria inteira:
// devolve o nome do grupo de teste (o caso G11 do roteiro 03 deixa "… 2" enquanto o T19 não está corrigido),
// liga os desafios no grupo e cria os prêmios padrão, como o app faz ao ligar a chave.
import * as t from './lib/t.mjs';
const { PREMIOS } = await import('../../../lib/desafios.js');
await t.sql(`update ra_familias set nome='Família Teste Colmeia' where nome='Família Teste Colmeia 2'`);
const f = await t.um(`select id, desafios_beta from ra_familias where nome='Família Teste Colmeia'`);
if (!f) { console.log('grupo de teste não existe: rode os roteiros 01 a 03 antes'); process.exit(1); }
await t.sql(`alter table ra_familias disable trigger ra_trava_desafios_beta`);
await t.sql(`update ra_familias set desafios_beta=true where id=$1`, [f.id]);
await t.sql(`alter table ra_familias enable trigger ra_trava_desafios_beta`);
const n = (await t.um(`select count(*)::int n from ra_premios where familia_id=$1`, [f.id])).n;
if (!n) for (const p of PREMIOS.filter((x) => x.padrao)) await t.sql(`insert into ra_premios(familia_id, catalogo, nome, custo, moeda, faixa) values ($1,$2,$3,$4,$5,$6)`, [f.id, p.id, p.nome, p.custo, p.moeda, p.faixa]);
console.log('pronto:', await t.um(`select nome, desafios_beta, (select count(*)::int from ra_premios p where p.familia_id=f.id) premios from ra_familias f where id=$1`, [f.id]));
await t.fechar?.();
process.exit(0);
