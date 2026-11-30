// @arquivo  papeis.js: papéis (Responsável, Acompanhado(a), Outro), parentescos e o que cada um pode (acesso()).
// @tipo     regra
// @usado-por app/(app)/agenda/page.js, app/(app)/ajuda/page.js, app/(app)/config/familias/[id]/page.js, app/(app)/config/pessoas/page.js, app/(app)/hoje/page.js, app/(app)/ideias/page.js e mais 9
// @cuidado  papel no banco é gestor ou filho; função e parentesco são rótulos e chaves.
// Papéis das pessoas. "papel" no banco continua sendo gestor (pai/mãe) ou filho (quem recebe tarefas).
export const FUNCOES = [
  // Responsável: no banco continua funcao 'pai' (papel gestor). Pai ou Mãe é só o parentesco.
  { id: 'pai', nome: 'Responsável', papel: 'gestor', desc: 'Cuida da família: cria tarefas, confere, vê relatórios e cuida das pessoas e do tempo de tela. Acesso total.',
    // @decisao 30/11 Thomas: o Responsável também tem a chave "Cria tarefa para si" (ligada de início).
    chaves: [['criar_tarefa_si', 'Cria tarefa para si', true]] },
  { id: 'filho', ga: true, nome: 'Acompanhado', papel: 'filho', desc: 'Faz só as próprias tarefas e o próprio tempo de tela. Os responsáveis conferem.',
    // @decisao 30/11 Thomas: "Lança o tempo previsto" (desligada) liga o ícone e a tela Tempo de tela do Acompanhado (ex.: adolescente). Desligada, ele lança só pela tarefa em Hoje.
    chaves: [['criar_tarefa_si', 'Cria tarefa para si', false], ['lancar_previsto', 'Lança o tempo combinado', false]] },
  { id: 'outro', nome: 'Outro', papel: 'filho', desc: 'Cuida das próprias tarefas, sem ser responsável por ninguém. Você libera o resto nas chaves.',
    chaves: [['criar_tarefa_si', 'Cria tarefa para si', true], ['lancar_previsto', 'Lança o tempo combinado', true], ['conferir', 'Confere tarefas', false], ['ver_relatorios', 'Vê relatórios', false]] },
];
// Papéis antigos (Supervisor, Sobrinho, Aluno) valem como os novos até o SQL 0023 converter os cadastros.
const ANTIGOS = { mae: 'pai', supervisor: 'outro', sobrinho: 'filho', aluno: 'filho' };
// Parentesco: só um rótulo exibido no perfil. Não muda permissões. "papel" é a sugestão ao escolher.
// ga = tem forma feminina (Filho/Filha); sem o sexo escolhido, mostra "Filho(a)".
export const PARENTESCOS = [
  { id: 'pai', nome: 'Pai', papel: 'pai' },
  { id: 'mae', nome: 'Mãe', papel: 'pai' },
  { id: 'padrasto', nome: 'Padrasto', papel: 'outro' },
  { id: 'madrasta', nome: 'Madrasta', papel: 'outro' },
  { id: 'filho', nome: 'Filho', ga: ['Filha'], papel: 'filho' },
  { id: 'enteado', nome: 'Enteado', ga: ['Enteada'], papel: 'filho' },
  { id: 'irmao', nome: 'Irmão', papel: 'filho' },
  { id: 'irma', nome: 'Irmã', papel: 'filho' },
  { id: 'avo', nome: 'Avô', papel: 'outro' },
  { id: 'avoa', nome: 'Avó', papel: 'outro' },
  { id: 'tio', nome: 'Tio', papel: 'outro' },
  { id: 'tia', nome: 'Tia', papel: 'outro' },
  { id: 'sobrinho', nome: 'Sobrinho', ga: ['Sobrinha'], papel: 'filho' },
  { id: 'neto', nome: 'Neto', ga: ['Neta'], papel: 'filho' },
  { id: 'padrinho', nome: 'Padrinho', papel: 'outro' },
  { id: 'madrinha', nome: 'Madrinha', papel: 'outro' },
  { id: 'afilhado', nome: 'Afilhado', ga: ['Afilhada'], papel: 'filho' },
  { id: 'cuidador', nome: 'Cuidador', ga: ['Cuidadora'], papel: 'outro' },
  { id: 'outro', nome: 'Outro', papel: null },
];
export const parentescoValido = (id) => PARENTESCOS.some((x) => x.id === id);
export const parentescoDe = (id) => PARENTESCOS.find((x) => x.id === id);
export const rotuloParentesco = (id, sexo) => {
  const x = parentescoDe(id);
  if (!x) return '';
  if (!x.ga) return x.nome;
  return sexo === 'f' ? x.ga[0] : sexo === 'm' ? x.nome : `${x.nome}(a)`;
};
// Rótulo da lista de escolha (sem sexo ainda): "Filho(a)", "Neto(a)"...
export const nomeListaParentesco = (x) => (x.ga ? `${x.nome}(a)` : x.nome);
const FEM = { filho: 'Acompanhada' };
const MASC = { filho: 'Acompanhado' };
export function rotuloFuncao(id, sexo) {
  const f = funcaoDe(id);
  if (!f) return '';
  if (!f.ga) return f.nome;
  return sexo === 'f' ? FEM[f.id] : sexo === 'm' ? MASC[f.id] : `${f.nome}(a)`;
}
export const funcaoDe = (id) => FUNCOES.find((f) => f.id === (ANTIGOS[id] || id));
// @regra 30/11: Acompanhado = quem não é responsável e tem a função "filho" (inclui sobrinho, neto etc.). Não tem a tela Tempo de tela.
export const ehAcompanhado = (m) => m?.papel !== 'gestor' && (funcaoDe(m?.funcao)?.id || 'filho') === 'filho';
// @regra 30/11 Thomas: quem lança o tempo COMBINADO para si. Adulto ("Outro"): ligado de início; adolescente: desligado de início; criança (modo criança): nunca.
// Sem essa chave a pessoa só lança o realizado, pela tarefa "Lançar tempo de tela" em Hoje, e não tem ícone nem tela de Tempo de tela.
export const lancaCombinado = (m) => m?.papel === 'gestor' || (!m?.modo_crianca && (funcaoDe(m?.funcao)?.id === 'outro' ? m?.permissoes?.lancar_previsto !== false : m?.permissoes?.lancar_previsto === true));
// Quem vê o ícone e a tela Tempo de tela: Responsável sempre; os outros só com "Tempo de tela" ligado E "Lança o tempo combinado" ligado.
export const telaVisivel = (m) => m?.papel === 'gestor' || (!!m?.tela_ativo && lancaCombinado(m));
// Modo criança só para quem é acompanhado como criança (não vale para perfis de adulto).
export const temModoCrianca = (id) => (ANTIGOS[id] || id) === 'filho';
// Parentesco guardado (ou o de quem ainda era "Sobrinho" antes do SQL 0023).
const parentescoGuardado = (m) => m?.parentesco || (m?.funcao === 'sobrinho' ? 'sobrinho' : '');
export function nomeFuncao(m) {
  const papel = funcaoDe(m?.funcao) ? rotuloFuncao(funcaoDe(m.funcao).id, m.sexo) : m?.papel === 'gestor' ? 'Responsável' : 'Acompanhado(a)';
  const par = parentescoGuardado(m);
  // Com parentesco: "Pai · Responsável", "Neta · Acompanhada". Sem parentesco, só o papel.
  if (!par) return papel;
  return `${rotuloParentesco(par, m.sexo)} · ${papel}`;
}
// @regra Responsável com "Cria tarefa para si" desligada não aparece como "Eu mesmo" na lista de Nova tarefa.
// Sem a chave guardada (cadastro antigo), vale ligada. Só vale para Responsável: Acompanhado/Outro seguem como antes.
export const podeCriarParaSi = (m) => !(m?.papel === 'gestor' && m?.permissoes?.criar_tarefa_si === false);
export function chavesIniciais(funcaoId, salvas) {
  const f = funcaoDe(funcaoId);
  const out = {};
  (f?.chaves || []).forEach(([k, , padrao]) => { out[k] = salvas && k in salvas ? !!salvas[k] : (funcaoId === 'supervisor' && k !== 'criar_tarefa_si' && k !== 'ver_painel') || padrao; });
  return out;
}

// O que cada pessoa pode fazer, pelas chaves do cadastro. Pai e Mãe: tudo.
// Os padrões são os mesmos das chaves no cadastro (e os mesmos do banco, função ra_pode).
export function acesso(eu) {
  const gestor = eu?.papel === 'gestor';
  const k = gestor ? {} : chavesIniciais(eu?.funcao || 'filho', eu?.permissoes);
  // @regra só Responsável vê o painel da família (a chave ver_painel foi retirada, SQL 0035).
  const painel = gestor, relatorios = gestor || !!k.ver_relatorios;
  return {
    gestor, painel, relatorios, conferir: gestor || !!k.conferir,
  };
}
