'use client';
// @arquivo  VoltarHistorico.js: seta de voltar que usa o histórico do navegador.
// @tipo     componente
// @usa      ./Icone
// @usado-por app/(app)/hoje/page.js, app/(app)/ajuda/page.js, app/(app)/notificacoes/page.js, app/(app)/perfil/page.js, app/(app)/seguranca/page.js
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icone from './Icone';

// Igual ao Voltar, mas volta para a tela em que a pessoa estava (href só vale se não houver histórico).
// so: só a setinha, sem título (cabeçalho azul do layout novo, que já tem o título ao lado).
export default function VoltarHistorico({ href, titulo, sub, so }) {
  const router = useRouter();
  const voltar = (e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); router.back(); } };
  if (so) return <Link prefetch={false} className="st3" href={href} aria-label="Voltar" onClick={voltar}><Icone nome="esq" tam={22} /></Link>;
  return (
    <div className="vt">
      <Link prefetch={false} className="volta" href={href} aria-label="Voltar" onClick={voltar}><Icone nome="esq" tam={26} /></Link>
      <div><h1>{titulo}</h1>{sub && <p className="sub">{sub}</p>}</div>
    </div>
  );
}
