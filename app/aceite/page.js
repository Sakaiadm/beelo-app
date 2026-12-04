// @arquivo  page.js: passo antes de entrar: aceitar termos e privacidade (e autorização do responsável).
// @tipo     tela
// @usa      lib/sessao, lib/aceite, components/AceiteForm, components/Icone
// @usado-por Next.js (rota /aceite)
import Icone from '@/components/Icone';
import { redirect } from 'next/navigation';
import { exigirMembro } from '@/lib/sessao';
import { pendencias, ehMenor } from '@/lib/aceite';
import AceiteForm from '@/components/AceiteForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Antes de continuar · beelo' };

export default async function Aceite() {
  const { eu, membros, gestor, familia } = await exigirMembro();
  const p = pendencias(eu, membros, gestor);
  if (!p.algum) redirect('/');
  const crianca = ehMenor(eu);
  const primeiro = (eu.nome || '').split(' ')[0];
  return (
    <main className="estreito" style={{ paddingTop: 32 }}>
      <span className="logo-beelo" role="img" aria-label="beelo" style={{ marginBottom: 18 }} />
      {crianca ? (
        <>
          <h1 className="titulo">Oi, {primeiro}!</h1>
          <p className="sub" style={{ marginBottom: 16 }}>Antes de começar, um recado rápido sobre os seus dados.</p>
          {/* @decisao 03/12 Thomas (tela 15 da prévia das 23 telas): cada recado numa linha com ícone em quadradinho; ele pediu os ícones com cor, mais fortes. */}
          <div className="card recados">
            <div className="pt2"><span className="q"><Icone nome="lista" tam={19} /></span><span>O beelo guarda as suas tarefas, o que você já fez e as fotos que você manda das tarefas.</span></div>
            <div className="pt2"><span className="q vd"><Icone nome="familia" tam={19} /></span><span>Quem vê é só a sua família: o pai, a mãe ou quem cuida de você.</span></div>
            <div className="pt2"><span className="q vm"><Icone nome="escudo" tam={19} /></span><span>Ninguém de fora vê nada, e o beelo não mostra propaganda.</span></div>
            <div className="pt2"><span className="q mel"><Icone nome="camera" tam={19} /></span><span>Fotografe a tarefa feita (a cama arrumada, o caderno), não você.</span></div>
            <div className="pt2"><span className="q"><Icone nome="fala" tam={19} /></span><span>Ficou com dúvida? Pergunte para quem cuida de você.</span></div>
          </div>
        </>
      ) : (
        <>
          <h1 className="titulo">Antes de continuar</h1>
          <p className="sub" style={{ marginBottom: 16 }}>
            {p.meu ? 'Leia e aceite os documentos do beelo. É rapidinho e só pedimos de novo quando o texto mudar.' : `Falta só autorizar o uso dos dados de quem é criança ou adolescente no grupo ${familia.nome}.`}
          </p>
        </>
      )}
      <AceiteForm meu={p.meu} crianca={crianca}
        menores={p.menores.map((m) => ({ id: m.id, nome: m.nome }))} />
      <form action="/auth/sair" method="post" style={{ marginTop: 8, textAlign: 'center' }}>
        <button style={{ background: "none", border: 0, padding: 8, fontSize: 'var(--f-apoio)', color: "var(--cinza)", textDecoration: "underline", cursor: "pointer" }}>Sair</button>
      </form>
    </main>
  );
}
