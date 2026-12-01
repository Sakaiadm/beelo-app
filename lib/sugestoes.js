// @arquivo  sugestoes.js: sugestões prontas de tarefas por idade e categoria (lista fixa).
// @tipo     regra
// @usado-por components/TarefaForm.js
// Sugestões de atividades para quem está começando. Lista fixa dentro do app.
// idade: c = criança (até ~12), a = adolescente (13 a 17), j = adulto (18+)
// rec: uma | diaria | semana (seg. a sex.) | pers (usa dias) | semanal | mensal
export const IDADES = [['c', 'Criança'], ['a', 'Adolescente'], ['j', 'Adulto']];

// Ícone de cada categoria na grade de Sugestões (nomes em components/Icone.js)
export const ICONE_CAT = { 'Casa': 'cCasa', 'Estudo': 'cEstudo', 'Saúde': 'cSaude', 'Cuidado pessoal': 'cCuidado', 'Esporte e lazer': 'cEsporte', 'Pet': 'cPet', 'Social': 'cSocial', 'Espiritual': 'cEspiritual', 'Financeiro': 'cFinanceiro', 'Trabalho': 'cTrabalho', 'Música': 'cMusica', 'Cursos': 'cCursos', 'Outros': 'cOutros' };

// Ícone do "Sem categoria" (só no seletor da tarefa; não entra nas Sugestões).
export const ICONE_SEM_CAT = 'cSemCat';

// @decisao 01/12 Thomas: dentro de cada categoria as sugestões vêm do mais provável para o menos provável; 'Outros' e 'Sem categoria' não têm sugestões.
export const SUGESTOES = [
  // Casa
  { nome: 'Arrumar a cama', cat: 'Casa', idade: 'ca', rec: 'diaria', hora: '07:30' },
  { nome: 'Arrumar o quarto', cat: 'Casa', idade: 'caj', rec: 'diaria', hora: '18:00' },
  { nome: 'Lavar a louça', cat: 'Casa', idade: 'caj', rec: 'diaria', hora: '20:00' },
  { nome: 'Tirar o lixo', cat: 'Casa', idade: 'caj', rec: 'pers', dias: [1, 3, 5] },
  { nome: 'Ajudar a pôr a mesa', cat: 'Casa', idade: 'ca', rec: 'diaria', hora: '12:00' },
  { nome: 'Colocar a roupa suja no cesto', cat: 'Casa', idade: 'ca', rec: 'diaria', hora: '21:00' },
  { nome: 'Arrumar os brinquedos', cat: 'Casa', idade: 'c', rec: 'diaria', hora: '19:00' },
  { nome: 'Lavar as roupas', cat: 'Casa', idade: 'aj', rec: 'semanal' },
  { nome: 'Limpar o banheiro', cat: 'Casa', idade: 'caj', rec: 'semanal', foto: true },
  { nome: 'Ajudar a cozinhar', cat: 'Casa', idade: 'ca', rec: 'semanal' },
  { nome: 'Regar as plantas', cat: 'Casa', idade: 'caj', rec: 'pers', dias: [2, 5] },
  { nome: 'Guardar as compras', cat: 'Casa', idade: 'caj', rec: 'semanal' },
  { nome: 'Supermercado', cat: 'Casa', idade: 'j', rec: 'semanal' },
  { nome: 'Padaria', cat: 'Casa', idade: 'j', rec: 'diaria', hora: '07:00' },
  { nome: 'Abastecer o carro', cat: 'Casa', idade: 'j', rec: 'semanal' },
  { nome: 'Revisão do carro', cat: 'Casa', idade: 'j', rec: 'mensal' },
  { nome: 'Seguro do carro', cat: 'Casa', idade: 'j', rec: 'mensal' },
  // Estudo
  { nome: 'Lição de casa', cat: 'Estudo', idade: 'ca', rec: 'semana', hora: '16:00' },
  { nome: 'Leitura do dia', cat: 'Estudo', idade: 'caj', rec: 'diaria', hora: '21:00' },
  { nome: 'Estudar para a prova', cat: 'Estudo', idade: 'ca', rec: 'uma' },
  { nome: 'Revisar a matéria do dia', cat: 'Estudo', idade: 'caj', rec: 'semana', hora: '19:00' },
  { nome: 'Treinar a tabuada', cat: 'Estudo', idade: 'c', rec: 'semana', hora: '17:00' },
  { nome: 'Fazer o resumo da matéria', cat: 'Estudo', idade: 'caj', rec: 'semana', hora: '18:00' },
  { nome: 'Fazer o trabalho em grupo', cat: 'Estudo', idade: 'ca', rec: 'uma' },
  { nome: 'Aula de reforço', cat: 'Estudo', idade: 'ca', rec: 'pers', dias: [2, 4], hora: '14:00' },
  { nome: 'Revisar os erros da prova', cat: 'Estudo', idade: 'ca', rec: 'uma' },
  { nome: 'Escrever uma redação', cat: 'Estudo', idade: 'ca', rec: 'semanal' },
  // Saúde
  { nome: 'Tomar o remédio', cat: 'Saúde', idade: 'caj', rec: 'diaria', hora: '08:00' },
  { nome: 'Beber água ao longo do dia', cat: 'Saúde', idade: 'caj', rec: 'diaria' },
  { nome: 'Dormir cedo', cat: 'Saúde', idade: 'caj', rec: 'diaria', hora: '21:30' },
  { nome: 'Dormir até as 21h', cat: 'Saúde', idade: 'ca', rec: 'diaria', hora: '21:00' },
  { nome: 'Comer uma fruta', cat: 'Saúde', idade: 'caj', rec: 'diaria', hora: '15:00' },
  { nome: 'Dentista', cat: 'Saúde', idade: 'aj', rec: 'uma' },
  { nome: 'Consulta', cat: 'Saúde', idade: 'aj', rec: 'uma' },
  { nome: 'Fazer exame', cat: 'Saúde', idade: 'aj', rec: 'uma' },
  // Cuidado pessoal
  { nome: 'Escovar os dentes', cat: 'Cuidado pessoal', idade: 'ca', rec: 'diaria', hora: '21:30' },
  { nome: 'Tomar banho', cat: 'Cuidado pessoal', idade: 'ca', rec: 'diaria', hora: '18:30' },
  { nome: 'Passar o fio dental', cat: 'Cuidado pessoal', idade: 'caj', rec: 'diaria', hora: '21:30' },
  { nome: 'Pentear o cabelo', cat: 'Cuidado pessoal', idade: 'c', rec: 'diaria', hora: '07:15' },
  { nome: 'Lavar o cabelo', cat: 'Cuidado pessoal', idade: 'c', rec: 'pers', dias: [1, 3, 5] },
  { nome: 'Usar desodorante', cat: 'Cuidado pessoal', idade: 'c', rec: 'diaria', hora: '07:20' },
  { nome: 'Cortar as unhas', cat: 'Cuidado pessoal', idade: 'c', rec: 'semanal' },
  { nome: 'Escovar a língua', cat: 'Cuidado pessoal', idade: 'c', rec: 'diaria', hora: '07:10' },
  // Esporte e lazer
  { nome: 'Academia', cat: 'Esporte e lazer', idade: 'caj', rec: 'pers', dias: [1, 3, 5], hora: '18:00' },
  { nome: 'Caminhar por 30 minutos', cat: 'Esporte e lazer', idade: 'caj', rec: 'diaria', hora: '17:00' },
  { nome: 'Brincar ao ar livre', cat: 'Esporte e lazer', idade: 'c', rec: 'diaria', hora: '16:30' },
  { nome: 'Andar de bicicleta', cat: 'Esporte e lazer', idade: 'c', rec: 'semanal' },
  { nome: 'Jogar bola', cat: 'Esporte e lazer', idade: 'c', rec: 'semanal' },
  { nome: 'Brincar com os amigos', cat: 'Esporte e lazer', idade: 'c', rec: 'semanal' },
  { nome: 'Tempo livre sem tela', cat: 'Esporte e lazer', idade: 'caj', rec: 'diaria', hora: '19:00' },
  { nome: 'Jogo ou atividade em família', cat: 'Esporte e lazer', idade: 'caj', rec: 'pers', dias: [6], hora: '16:00' },
  { nome: 'Natação', cat: 'Esporte e lazer', idade: 'caj', rec: 'pers', dias: [2, 4], hora: '17:00' },
  { nome: 'Karatê, judô ou jiu-jitsu', cat: 'Esporte e lazer', idade: 'caj', rec: 'pers', dias: [2, 4], hora: '19:00' },
  { nome: 'Passeio no parque', cat: 'Esporte e lazer', idade: 'caj', rec: 'semanal' },
  { nome: 'Dançar', cat: 'Esporte e lazer', idade: 'caj', rec: 'semanal' },
  { nome: 'Desenhar ou pintar', cat: 'Esporte e lazer', idade: 'c', rec: 'semanal' },
  { nome: 'Pedal', cat: 'Esporte e lazer', idade: 'aj', rec: 'semanal' },
  { nome: 'Fazer trilha', cat: 'Esporte e lazer', idade: 'aj', rec: 'mensal' },
  // Pet
  { nome: 'Dar água e comida', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '08:00' },
  { nome: 'Passear com o pet', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '17:30' },
  { nome: 'Brincar com o pet', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '17:00' },
  { nome: 'Fazer carinho no pet', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '20:00' },
  { nome: 'Limpar cocô e xixi', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '18:00' },
  { nome: 'Trocar a água do pet', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '08:00' },
  { nome: 'Dar petisco', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '17:00' },
  { nome: 'Escovar os pelos do pet', cat: 'Pet', idade: 'caj', rec: 'semanal' },
  { nome: 'Dar banho no pet', cat: 'Pet', idade: 'caj', rec: 'semanal' },
  { nome: 'Dar o remédio do pet', cat: 'Pet', idade: 'caj', rec: 'diaria', hora: '08:30' },
  { nome: 'Levar ao pet shop', cat: 'Pet', idade: 'aj', rec: 'uma' },
  { nome: 'Limpar a casinha do pet', cat: 'Pet', idade: 'caj', rec: 'semanal' },
  { nome: 'Lavar os potes de água e comida', cat: 'Pet', idade: 'caj', rec: 'semanal' },
  { nome: 'Comprar ração', cat: 'Pet', idade: 'aj', rec: 'mensal' },
  { nome: 'Vacina e vermífugo', cat: 'Pet', idade: 'aj', rec: 'mensal' },
  // Social
  { nome: 'Ligar para os avós', cat: 'Social', idade: 'ca', rec: 'semanal' },
  { nome: 'Encontrar os amigos', cat: 'Social', idade: 'caj', rec: 'semanal' },
  { nome: 'Aniversário', cat: 'Social', idade: 'caj', rec: 'uma' },
  { nome: 'Agradecer alguém', cat: 'Social', idade: 'caj', rec: 'semanal' },
  { nome: 'Convidar um amigo para casa', cat: 'Social', idade: 'ca', rec: 'semanal' },
  { nome: 'Ajudar um colega', cat: 'Social', idade: 'ca', rec: 'semanal' },
  { nome: 'Ligar para os padrinhos', cat: 'Social', idade: 'caj', rec: 'mensal' },
  { nome: 'Escrever um cartão de carinho', cat: 'Social', idade: 'caj', rec: 'mensal' },
  // Espiritual
  { nome: 'Momento de oração ou reflexão', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '21:45' },
  { nome: 'Orar antes de dormir', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '21:30' },
  { nome: 'Agradecer antes de comer', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '12:00' },
  { nome: 'Ir à igreja ou ao culto', cat: 'Espiritual', idade: 'caj', rec: 'semanal' },
  { nome: 'Ler um trecho da Bíblia', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '20:30' },
  { nome: 'Escola bíblica', cat: 'Espiritual', idade: 'ca', rec: 'semanal' },
  { nome: 'Catequese', cat: 'Espiritual', idade: 'ca', rec: 'semanal' },
  { nome: 'Fazer uma boa ação', cat: 'Espiritual', idade: 'caj', rec: 'semanal' },
  { nome: 'Ajudar quem precisa', cat: 'Espiritual', idade: 'caj', rec: 'semanal' },
  { nome: 'Escrever três gratidões do dia', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '22:00' },
  { nome: 'Meditar', cat: 'Espiritual', idade: 'aj', rec: 'diaria', hora: '06:30' },
  { nome: 'Perdoar alguém', cat: 'Espiritual', idade: 'caj', rec: 'uma' },
  { nome: 'Escrever uma intenção do dia', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '07:00' },
  { nome: 'Ler o livro de fé', cat: 'Espiritual', idade: 'caj', rec: 'diaria', hora: '21:00' },
  // Financeiro
  { nome: 'Guardar parte da mesada', cat: 'Financeiro', idade: 'ca', rec: 'mensal' },
  { nome: 'Conferir o cofrinho', cat: 'Financeiro', idade: 'c', rec: 'semanal' },
  { nome: 'Conferir saldo da conta', cat: 'Financeiro', idade: 'a', rec: 'semanal' },
  { nome: 'Anotar os gastos da semana', cat: 'Financeiro', idade: 'caj', rec: 'semanal' },
  { nome: 'Anotar o que gastou', cat: 'Financeiro', idade: 'caj', rec: 'diaria', hora: '21:00' },
  { nome: 'Pagar as contas do mês', cat: 'Financeiro', idade: 'j', rec: 'mensal' },
  { nome: 'Definir uma meta de economia', cat: 'Financeiro', idade: 'aj', rec: 'mensal' },
  { nome: 'Anotar um desejo e quanto custa', cat: 'Financeiro', idade: 'caj', rec: 'uma' },
  { nome: 'Pesquisar preços antes de comprar', cat: 'Financeiro', idade: 'aj', rec: 'uma' },
  { nome: 'Planejar o orçamento do mês', cat: 'Financeiro', idade: 'j', rec: 'mensal' },
  { nome: 'Guardar parte do salário', cat: 'Financeiro', idade: 'j', rec: 'mensal' },
  { nome: 'Vender algo que não usa mais', cat: 'Financeiro', idade: 'caj', rec: 'uma' },
  // Trabalho
  { nome: 'Conferir a agenda do dia', cat: 'Trabalho', idade: 'j', rec: 'semana', hora: '08:30' },
  { nome: 'Responder e-mails', cat: 'Trabalho', idade: 'j', rec: 'semana', hora: '09:00' },
  { nome: 'Entregar relatórios', cat: 'Trabalho', idade: 'j', rec: 'semanal' },
  { nome: 'Organizar a agenda da semana', cat: 'Trabalho', idade: 'j', rec: 'semanal', hora: '20:00' },
  { nome: 'Planejar a semana', cat: 'Trabalho', idade: 'j', rec: 'semanal' },
  { nome: 'Preparar a reunião', cat: 'Trabalho', idade: 'j', rec: 'uma' },
  { nome: 'Ligar para o cliente', cat: 'Trabalho', idade: 'j', rec: 'uma' },
  { nome: 'Fazer orçamento', cat: 'Trabalho', idade: 'j', rec: 'uma' },
  { nome: 'Enviar orçamento', cat: 'Trabalho', idade: 'j', rec: 'uma' },
  { nome: 'Atualizar o relatório', cat: 'Trabalho', idade: 'j', rec: 'semanal' },
  { nome: 'Organizar a mesa de trabalho', cat: 'Trabalho', idade: 'j', rec: 'semana', hora: '17:30' },
  { nome: 'Anotar o que fez no dia', cat: 'Trabalho', idade: 'j', rec: 'semana', hora: '18:00' },
  { nome: 'Estudar para o trabalho', cat: 'Trabalho', idade: 'j', rec: 'pers', dias: [2, 4] },
  // Música
  { nome: 'Aula de música', cat: 'Música', idade: 'caj', rec: 'pers', dias: [2, 4], hora: '17:00' },
  { nome: 'Praticar o instrumento por 20 minutos', cat: 'Música', idade: 'caj', rec: 'diaria', hora: '17:30' },
  { nome: 'Aula de violão', cat: 'Música', idade: 'caj', rec: 'pers', dias: [3], hora: '17:00' },
  { nome: 'Aula de piano', cat: 'Música', idade: 'caj', rec: 'pers', dias: [3], hora: '17:00' },
  { nome: 'Aula de canto', cat: 'Música', idade: 'caj', rec: 'pers', dias: [3], hora: '17:00' },
  { nome: 'Ensaio da banda ou do coral', cat: 'Música', idade: 'caj', rec: 'semanal' },
  { nome: 'Treinar a música da semana', cat: 'Música', idade: 'caj', rec: 'diaria', hora: '18:00' },
  { nome: 'Fazer a lição de música', cat: 'Música', idade: 'ca', rec: 'semana', hora: '18:30' },
  { nome: 'Tocar para a família', cat: 'Música', idade: 'caj', rec: 'semanal' },
  { nome: 'Ouvir uma música nova com atenção', cat: 'Música', idade: 'caj', rec: 'semanal' },
  // Cursos
  { nome: 'Aula de inglês', cat: 'Cursos', idade: 'caj', rec: 'pers', dias: [2, 4], hora: '19:00' },
  { nome: 'Aula de informática', cat: 'Cursos', idade: 'caj', rec: 'semanal' },
  { nome: 'Aula de desenho ou artes', cat: 'Cursos', idade: 'ca', rec: 'semanal' },
  { nome: 'Aula de dança', cat: 'Cursos', idade: 'caj', rec: 'semanal' },
  { nome: 'Aula de teatro', cat: 'Cursos', idade: 'caj', rec: 'semanal' },
  { nome: 'Aula de espanhol', cat: 'Cursos', idade: 'caj', rec: 'pers', dias: [2, 4], hora: '19:00' },
  { nome: 'Fazer a atividade do curso', cat: 'Cursos', idade: 'caj', rec: 'semanal' },
  { nome: 'Assistir à aula gravada', cat: 'Cursos', idade: 'aj', rec: 'semanal' },
  { nome: 'Revisar as anotações do curso', cat: 'Cursos', idade: 'aj', rec: 'semanal' },
  { nome: 'Entregar o trabalho do curso', cat: 'Cursos', idade: 'aj', rec: 'uma' },
  { nome: 'Pagar a mensalidade do curso', cat: 'Cursos', idade: 'j', rec: 'mensal' },
];

const NOMES_DIA = ['Dom.', 'Seg.', 'Ter.', 'Qua.', 'Qui.', 'Sex.', 'Sáb.'];
export function resumoSugestao(s) {
  const r = s.rec === 'uma' ? 'Uma vez' : s.rec === 'diaria' ? 'Todo dia' : s.rec === 'semana' ? 'Seg. a Sex.' : s.rec === 'semanal' ? 'Toda semana' : s.rec === 'mensal' ? 'Todo mês'
    : [...s.dias].sort().map((d) => NOMES_DIA[d]).join(', ').replace(/, ([^,]*)$/, ' e $1');
  return s.hora ? `${r} · ${s.hora}` : r;
}

// ═══ SEÇÃO: Destinos de Chegada ═══
// @regra Sugestões da tarefa tipo Chegada, na ordem que o Thomas escolheu (26/11): quem mais acontece vem primeiro.
// Cada toque preenche só o título; a pessoa escolhe o horário. Dá para digitar outro destino.
export const CHEGADAS = [
  'Chegar na escola', 'Chegar em casa', 'Chegar no curso', 'Chegar no treino', 'Chegar na casa do amigo',
  'Chegar na casa da mãe', 'Chegar na casa do pai', 'Chegar na igreja', 'Chegar no shopping', 'Chegar no trabalho', 'Chegar na faculdade',
];
