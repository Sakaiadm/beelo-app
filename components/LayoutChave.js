'use client';
// @arquivo  LayoutChave.js: seletor "Layout do app (teste)" Atual | Novo em Cadastros (só administrador geral), com ⓘ explicando.
// @tipo     componente
// @usa      cookie "layout" (lido em lib/layout.js)
// @usado-por app/(app)/config/page.js
// @decisao  02/12 Thomas: troca o visual das telas que já estão prontas no jeito novo (etapa 1: Painel). Nada se perde ao voltar para Atual.
// @cuidado  a escolha fica só neste aparelho (cookie de 1 ano), igual ao modo claro/escuro. Outras contas nunca veem o novo (lib/layout.js confere o administrador).
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LayoutChave({ atual }) {
  const [valor, setValor] = useState(atual === 'novo' ? 'novo' : 'atual');
  const [info, setInfo] = useState(false);
  const router = useRouter();
  const escolher = (v) => {
    setValor(v);
    document.cookie = `layout=${v}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <div className="card guia-chave">
      <div className="lin-chave" style={{ border: 0, padding: 0 }}>
        <span>
          Layout do app (teste)
          <button type="button" className="info-i" aria-label="O que este seletor faz" aria-expanded={info} onClick={() => setInfo((v) => !v)}
            style={{ marginLeft: 6, width: 20, height: 20, borderRadius: '50%', border: 0, background: 'var(--azul-claro, #e8f1fd)', color: 'var(--azul, #1a6fe0)', fontWeight: 800, fontSize: 12, cursor: 'pointer', padding: 0 }}>i</button>
          <small>Só você vê. As outras contas continuam no Atual.</small>
        </span>
      </div>
      <div className="seg" role="group" aria-label="Layout do app" style={{ margin: '12px 0 0' }}>
        <button type="button" className={valor === 'atual' ? 'on' : ''} aria-pressed={valor === 'atual'} onClick={() => escolher('atual')}>Atual</button>
        <button type="button" className={valor === 'novo' ? 'on' : ''} aria-pressed={valor === 'novo'} onClick={() => escolher('novo')}>Novo</button>
      </div>
      {info && (
        <p className="sub" role="note" style={{ fontSize: 'var(--f-apoio)', margin: '10px 0 0' }}>
          Troca o visual das telas que já estão prontas no jeito novo. Hoje: Painel (cartão Precisa da sua atenção). As outras telas continuam iguais até a próxima etapa.
          Volta para o Atual quando quiser: nada se perde.
        </p>
      )}
    </div>
  );
}
