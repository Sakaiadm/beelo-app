'use client';
// @arquivo  PessoaForm.js: formulário de cadastro/edição de pessoa.
// @tipo     componente
// @usa      ./Form, ./AvatarUpload, ./Avatar, app/acoes, lib/email, lib/papeis, ./CorFolha, lib/statusConvite, ./ReenviarConvite, ./ConfirmarBotao, lib/jeito, ./PreviaCrianca
// @usado-por app/(app)/config/pessoas/[id]/page.js, app/(app)/config/pessoas/nova/page.js
import { useState } from 'react';
import Link from 'next/link';
import Form from './Form';
import AvatarUpload from './AvatarUpload';
import Avatar from './Avatar';
import { salvarPessoa, excluirPessoa } from '@/app/acoes';
import { validarEmail } from '@/lib/email';
import InfoI from './InfoI';
import { FUNCOES, PARENTESCOS, parentescoDe, nomeListaParentesco, funcaoDe, chavesIniciais, rotuloFuncao, nomeFuncao, temModoCrianca } from '@/lib/papeis';
import CorFolha, { CorBotao } from './CorFolha';
import { statusConvite } from '@/lib/statusConvite';
import ReenviarConvite from './ReenviarConvite';
import ConfirmarBotao from './ConfirmarBotao';
import { jeitoDe } from '@/lib/jeito';
import PreviaCrianca from './PreviaCrianca';

// Explicações do ⓘ de cada interruptor do cadastro (Thomas 30/11).
const INFO_CHAVE = {
  criar_tarefa_si: 'A pessoa pode criar tarefas só para ela mesma. Desligado, só você cria as tarefas dela.',
  lancar_previsto: 'A pessoa define o próprio tempo combinado de tela e ganha o ícone Tela no menu. Desligado, ela só lança o que usou, pela tarefa "Lançar tempo de tela" em Hoje. Precisa do Tempo de tela ligado.',
  conferir: 'A pessoa passa a conferir as tarefas feitas pelos outros, como um responsável.',
  ver_relatorios: 'A pessoa pode ver os relatórios da família.',
  tela_ativo: 'Liga o tempo de tela da pessoa: aparece todo dia a tarefa "Lançar tempo de tela" e você define o tempo combinado. Desligado, some tudo isso (o que já foi lançado continua nos relatórios).',
  acesso: 'Desligado, a pessoa não consegue entrar no app, mas nada é apagado. Ligue de novo quando quiser.',
};

export default function PessoaForm({ m, familia, url, corInicial, usadas = [], euId, existentes = [], guia = false }) {
  const [nome, setNome] = useState(m?.nome || '');
  const [email, setEmail] = useState(m?.email || '');
  const [funcao, setFuncao] = useState(funcaoDe(m?.funcao)?.id || (m ? (m.papel === 'gestor' ? 'pai' : 'filho') : ''));
  const [parentesco, setParentesco] = useState(m?.parentesco || (m?.funcao === 'sobrinho' ? 'sobrinho' : ''));
  const [cor, setCor] = useState(m?.cor || corInicial || '#1a6fe0');
  const [ativo, setAtivo] = useState(m ? m.ativo : true);
  const [crianca, setCrianca] = useState(!!m?.modo_crianca);
  // @banco ra_membros.tela_ativo: liga o tempo de tela da pessoa (cria/encerra a tarefa "Lançar tempo de tela" ao salvar).
  // @decisao 30/11 Thomas: pessoa nova já vem com Tempo de tela ligado (e, para adulto, também "Lança o tempo combinado").
  const [tela, setTela] = useState(m ? !!m.tela_ativo : true);
  // Jeito de ver o beelo (SQL 0022). Só é gravado quando Pai ou Mãe mexem na lista; assim, quem ainda
  // não tem jeito escolhido começa pelo da idade, quando ela for informada no Painel.
  const comJeito = !m || m.jeito_livre !== undefined;
  const [jeito, setJeito] = useState(m ? jeitoDe({ ...m, modo_crianca: true }) : 'divertido');
  const [jeitoMexido, setJeitoMexido] = useState(false);
  const [livre, setLivre] = useState(m?.jeito_livre !== false);
  const [chaves, setChaves] = useState(chavesIniciais(funcaoDe(m?.funcao)?.id || (m ? (m.papel === 'gestor' ? 'pai' : 'filho') : ''), m?.permissoes));
  const [folha, setFolha] = useState(false);
  const [autorizo, setAutorizo] = useState(false);
  const v = validarEmail(email);
  const f = funcaoDe(funcao);
  const mudaFuncao = (id) => { setFuncao(id); setChaves(chavesIniciais(id, null)); };
  // Escolher o parentesco sugere o papel (quem cadastra pode trocar). Em pessoa já cadastrada, o papel não muda sozinho.
  const mudaParentesco = (id) => {
    setParentesco(id);
    const sug = parentescoDe(id)?.papel;
    if (!m && sug && !funcao) mudaFuncao(sug);
  };
  const eu = m && m.id === euId;
  // Em "Adicionar pessoa", o e-mail digitado já é de alguém deste grupo (ex.: o responsável
  // cadastrado junto com o grupo): não dá erro, o botão só manda o convite para essa pessoa.
  const ja = !m && v.ok ? existentes.find((x) => x.email && x.email.toLowerCase() === v.email) : null;
  // Criança ou adolescente ainda sem autorização registrada: o responsável marca a caixa (LGPD art. 14).
  const pedeAutorizacao = !ja && !!f && temModoCrianca(f.id) && !m?.autorizado_em;
  const bloqueado = !ja && ((email && !v.ok) || !nome.trim() || !funcao || (pedeAutorizacao && !autorizo));
  // Pessoa nova com e-mail válido: um botão só, que salva e já manda o convite.
  const convidar = !m && !!email && v.ok;
  const rotuloJa = ja ? (ja.user_id ? 'Enviar e-mail de acesso' : ja.convidado_em ? 'Reenviar convite' : 'Enviar convite') : '';
  const crianca2 = crianca && temModoCrianca(funcao);
  const falta = [!nome.trim() && 'nome', !funcao && 'papel', email && !v.ok && 'e-mail certo', pedeAutorizacao && !autorizo && 'marcar a autorização'].filter(Boolean);
  // Campo Nome ao lado da foto (mesmo padrão para adulto e criança).
  const campoNome = (
    <>
      <label htmlFor="p-nome" style={{ marginTop: 0 }}>Nome</label>
      <input id="p-nome" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} required={!ja} maxLength={60} placeholder="Ex.: Tia Ana" />
    </>
  );
  const blocoParentesco = (
    <>
      <label htmlFor="p-parentesco">Parentesco (opcional)</label>
      <select id="p-parentesco" value={parentesco} onChange={(e) => mudaParentesco(e.target.value)}>
          <option value="">Sem parentesco</option>
          {PARENTESCOS.map((x) => <option key={x.id} value={x.id}>{nomeListaParentesco(x)}</option>)}
        </select>
        <p className="peq-cinza">Só aparece no perfil. Não muda o que a pessoa pode fazer.</p>
    </>
  );
  return (
    <>
      <Form acao={salvarPessoa} okTxt="Salvo." limpar={!m} className="card">
        {m && <input type="hidden" name="id" value={m.id} />}
        <input type="hidden" name="funcao" value={funcao} />
        <input type="hidden" name="parentesco" value={parentesco} />
        <input type="hidden" name="cor" value={cor} />
        {ativo && <input type="hidden" name="ativo" value="1" />}
        {crianca2 && <input type="hidden" name="modo_crianca" value="1" />}
        {crianca2 && comJeito && livre && <input type="hidden" name="jeito_livre" value="1" />}
        {crianca2 && comJeito && jeitoMexido && <input type="hidden" name="jeito" value={jeito} />}
        {Object.entries(chaves).map(([k, on]) => on && <input key={k} type="hidden" name={`perm_${k}`} value="1" />)}
        <input type="hidden" name="tela_ativo" value={tela ? '1' : '0'} />
        {m ? (
          <AvatarUpload familia={familia} pasta={m.id} atualUrl={url} atualAvatar={m.avatar} rotulo={nome || m.nome} cor={cor} crianca={crianca2} lado={campoNome} />
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}><Avatar nome={nome || '?'} cor={cor} tam={56} /><div style={{ flex: 1, minWidth: 0 }}>{campoNome}</div></div>
        )}
        {/* U60: ao adicionar, a cor vem sozinha (a próxima livre) e pode ser trocada depois. */}
        {m && <CorBotao cor={cor} rotulo="Cor da pessoa" style={{ marginTop: 14 }} onClick={() => setFolha(true)} />}
        <label htmlFor="p-email">E-mail Google</label>
        <div className={`campo-ok ${email ? (v.ok ? 'ok' : 'erro') : ''}`}>
          <input id="p-email" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} name="email" value={email}
            onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ''))} onBlur={() => setEmail(v.email || '')} placeholder="nome@gmail.com" />
          {email && v.ok && <span className="certo" aria-label="E-mail válido">✓</span>}
        </div>
        {email && !v.ok && <p className="erro-campo" role="alert">{v.msg}</p>}
        {v.ok && v.sugestao && <p className="sug-campo">Você quis dizer <button type="button" onClick={() => setEmail(v.sugestao)}>{v.sugestao}</button>? Toque para corrigir.</p>}
        <label htmlFor="p-papel">Papel</label>
        <select id="p-papel" value={funcao} onChange={(e) => mudaFuncao(e.target.value)} required={!ja}>
          <option value="" disabled>Selecione</option>
          {FUNCOES.map((x) => <option key={x.id} value={x.id}>{x.ga ? `${x.nome}(a)` : x.nome}</option>)}
        </select>
        {!m && parentescoDe(parentesco)?.papel && parentescoDe(parentesco).papel === funcao && <p className="peq-cinza">Sugerido pelo parentesco. Você pode mudar.</p>}
        {!f && blocoParentesco}
        {f && (
          <>
            <div className="caixa-papel"><b>{rotuloFuncao(f.id, null)}:</b> {f.desc}</div>
            {blocoParentesco}
            {temModoCrianca(f.id) && (
              <div className="lin-chave" style={{ borderTop: 0, marginTop: 4 }}><span>Modo criança<small>Estrelinhas e festa a cada tarefa feita. Bom para até uns 10 anos.</small></span><button type="button" role="switch" aria-checked={crianca} aria-label="Modo criança" className={`chave ${crianca ? 'on' : ''}`} onClick={() => setCrianca(!crianca)} /></div>
            )}
            {temModoCrianca(f.id) && crianca && comJeito && (
              <>
                <PreviaCrianca nome={nome} jeito={jeito} onMudar={(id) => { setJeito(id); setJeitoMexido(true); }} />
                <div className="lin-chave" style={{ marginTop: 10 }}><span>Pode trocar {m?.sexo === 'f' ? 'sozinha' : m?.sexo === 'm' ? 'sozinho' : 'sozinho(a)'}<small>{nome.trim().split(' ')[0] || 'A pessoa'} escolhe o jeito em Meu perfil.</small></span><button type="button" role="switch" aria-checked={livre} aria-label="Pode trocar sozinho" className={`chave ${livre ? 'on' : ''}`} onClick={() => setLivre(!livre)} /></div>
              </>
            )}
            {f.chaves.length > 0 && (
              <>
                <p className="peq-cinza" style={{ margin: '12px 0 2px' }}>O que {nome.trim().split(' ')[0] || 'a pessoa'} pode fazer</p>
                {f.chaves.filter(([k]) => !(k === 'lancar_previsto' && crianca2)).map(([k, t]) => (
                  <div className="lin-chave" key={k}><span>{t}<InfoI nome={t} texto={INFO_CHAVE[k] || t} /></span>
                    <button type="button" role="switch" aria-checked={!!chaves[k]} aria-label={t} className={`chave ${chaves[k] ? 'on' : ''}`} onClick={() => setChaves((x) => ({ ...x, [k]: !x[k] }))} />
                  </div>
                ))}
              </>
            )}
          </>
        )}
        {f && (
          <div className="lin-chave" style={{ marginTop: 6 }}><span>Tempo de tela<InfoI nome="Tempo de tela" texto={INFO_CHAVE.tela_ativo} /></span>
            <button type="button" role="switch" aria-checked={tela} aria-label="Tempo de tela" className={`chave ${tela ? 'on' : ''}`} onClick={() => setTela(!tela)} /></div>
        )}
        {pedeAutorizacao && (
          <label className="aceite" style={{ marginTop: 14 }}>
            <input type="checkbox" name="autorizo" value="1" checked={autorizo} onChange={(e) => setAutorizo(e.target.checked)} />
            <span>Sou pai, mãe ou responsável legal de {nome.trim().split(' ')[0] || 'esta pessoa'} (ou tenho a autorização de quem é) e autorizo o uso dos dados no beelo, como explica o <a href="/consentimento" target="_blank" rel="noopener">Termo de consentimento</a>.</span>
          </label>
        )}
        {m && <div className="lin-chave" style={{ marginTop: 14 }}><span>Acesso ativo<InfoI nome="Acesso ativo" texto={INFO_CHAVE.acesso} />{eu && <small>Você não pode desativar a si mesmo</small>}</span>{ativo && !eu
          /* @decisao 04/12 Thomas: desligar pergunta antes (balão padrão); ligar não pergunta. Só vale ao tocar em Salvar. */
          ? <ConfirmarBotao aoSim={() => setAtivo(false)} rotulo={null} classe="chave on" gatilho={{ role: 'switch', 'aria-checked': true, 'aria-label': 'Acesso ativo' }}
              icone="bloquear" titulo="Tirar o acesso?" nome={m.nome} pergunta="A pessoa não consegue mais entrar no app. Nada é apagado e dá para ligar de novo. Vale quando você tocar em Salvar." sim="Sim, tirar o acesso" />
          : <button type="button" role="switch" aria-checked={ativo} aria-label="Acesso ativo" disabled={eu} className={`chave ${ativo ? 'on' : ''}`} onClick={() => setAtivo(!ativo)} />}</div>}
        {m && <p className="peq-cinza">{m.user_id ? 'Já entrou no app' : m.email ? 'Convite pendente' : 'Sem e-mail: não consegue entrar'}</p>}
        {convidar && <input type="hidden" name="enviar" value="1" />}
        {ja && <input type="hidden" name="existente" value={ja.id} />}
        {ja && <div className="caixa-papel" role="status" style={{ marginTop: 12 }}><b>{ja.nome}</b> já está neste grupo com este e-mail. {ja.user_id ? 'Toque abaixo para mandar um novo e-mail de acesso.' : 'Toque abaixo para mandar o convite.'}</div>}
        {/* U58: o Salvar fica preso embaixo da tela. U60: o que falta preencher aparece escrito. */}
        <div className={m ? 'salvar-fixo' : ''}>
          {!m && !ja && falta.length > 0 && <p className="falta" role="status">Falta: {falta.join(', ')}</p>}
          <button className="btn bloco" style={{ marginTop: 12 }} disabled={bloqueado}>{m ? 'Salvar' : ja ? rotuloJa : convidar ? 'Adicionar e enviar convite' : 'Adicionar pessoa'}</button>
        </div>
        {!m && !ja && <p className="peq-cinza">Com o e-mail, o convite já vai junto. A foto e a cor podem ser trocadas depois.</p>}
        {folha && (
          <CorFolha cor={cor} setCor={setCor} fechar={() => setFolha(false)} usadas={usadas}
            topo={<div className="cartao-l"><Avatar nome={nome || '?'} cor={cor} tam={42} /><span><b>{nome || 'Nova pessoa'}</b><small className="peq-cinza">{f ? rotuloFuncao(f.id, null) : ''}</small></span></div>} />
        )}
      </Form>
      {m && m.email && !eu && (m.user_id ? (
        <div className="card">
          <h2 className="bloco-tit" style={{ marginTop: 0 }}>Problemas para entrar?</h2>
          <p style={{ margin: '6px 0 12px', fontSize: 'var(--f-apoio)', color: 'var(--cinza)', lineHeight: 1.45 }}>Se {m.nome} trocou de celular ou perdeu o link, mande um novo e-mail de acesso para o e-mail cadastrado.</p>
          <ReenviarConvite id={m.id} rotulo="Enviar e-mail de acesso" />
        </div>
      ) : (
        <div className="card">
          <h2 className="bloco-tit" style={{ marginTop: 0 }}>Convite por e-mail</h2>
          <p style={{ margin: '6px 0 10px', fontSize: 'var(--f-apoio)', color: 'var(--cinza)' }}>{statusConvite(m)?.txt}</p>
          <ReenviarConvite id={m.id} rotulo={m.convidado_em ? 'Reenviar convite' : 'Enviar convite'} />
        </div>
      ))}
      {m && !eu && (
        <div className="card">
          <ConfirmarBotao acao={excluirPessoa} campos={{ id: m.id }} rotulo="Excluir pessoa" classe="btn perigo sec"
            titulo="Excluir pessoa?" nome={m.nome} detalhe={nomeFuncao(m)}
            avatar={<Avatar nome={m.nome} cor={m.cor || '#1a6fe0'} url={url} avatar={m.avatar} tam={40} />}
            pergunta={<>Excluir <b>{m.nome}</b> apaga também as tarefas, as fotos e o histórico dela. Se só quiser tirar o acesso, desative “Acesso ativo”.</>}
            sim="Sim, excluir" nao="Cancelar" />
        </div>
      )}
    </>
  );
}
