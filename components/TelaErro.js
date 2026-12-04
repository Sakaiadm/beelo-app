'use client';
// @arquivo  TelaErro.js: tela de erro amigável com tentar de novo.
// @tipo     componente
// @usa      components/Vazio (hexágono com ícone, telas 22 e 23 da prévia aprovada em 03/12)
// @usado-por app/error.js, app/global-error.js, app/not-found.js
import { startTransition, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Vazio from './Vazio';

// Tela de erro do app, em português, no lugar da tela branca ou de mensagens em inglês.
// Sem internet: explica e tenta de novo sozinha quando a conexão volta.
export default function TelaErro({ reset, tipo }) {
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  const tentar = () => startTransition(() => { router.refresh(); reset?.(); });
  useEffect(() => {
    const ver = () => setOffline(navigator.onLine === false);
    ver();
    const voltou = () => { ver(); tentar(); };
    window.addEventListener('online', voltou);
    window.addEventListener('offline', ver);
    return () => { window.removeEventListener('online', voltou); window.removeEventListener('offline', ver); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [titulo, texto] = tipo === 'naoEncontrada'
    ? ['Página não encontrada', 'Este endereço não existe ou o item foi apagado. Volte para o início e continue de lá.']
    : offline
      ? ['Sem internet', 'O aparelho está sem conexão, então esta tela não pôde ser aberta. Confira o Wi-Fi ou os dados móveis. Assim que a internet voltar, o app abre esta tela automaticamente.']
      : ['Algo não deu certo', 'Não foi possível abrir esta tela agora. Isso costuma ser passageiro. Toque em Tentar de novo. Se continuar, feche o app e abra de novo daqui a alguns minutos.'];
  return (
    <main className="estreito" style={{ paddingTop: 60 }}>
      <div className="card">
        <Vazio alerta icone={tipo === 'naoEncontrada' ? 'x' : 'alerta'} cor={tipo === 'naoEncontrada' ? '' : 'ml'} titulo={titulo} texto={texto}>
          {tipo !== 'naoEncontrada' && <button type="button" className="btn" onClick={tentar}>Tentar de novo</button>}
          <a className={tipo === 'naoEncontrada' ? 'btn' : 'btn sec'} href="/">Ir para o início</a>
        </Vazio>
      </div>
    </main>
  );
}
