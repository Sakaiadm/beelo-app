'use client';
// @arquivo  Imprimir.js: abre as partes fechadas antes de imprimir o relatório.
// @tipo     componente
// @usado-por app/(app)/relatorios/page.js
import { useEffect } from 'react';

// Abre as partes fechadas antes de imprimir: o PDF sai com o relatório inteiro (Raio-X U45).
const abrirTudo = () => document.querySelectorAll('main details').forEach((d) => { d.open = true; });
// "curto": botão branco pequeno para o cabeçalho azul do layout novo (tela 5 da prévia aprovada em 03/12).
export default function Imprimir({ curto = false }) {
  useEffect(() => { window.addEventListener('beforeprint', abrirTudo); return () => window.removeEventListener('beforeprint', abrirTudo); }, []);
  return <button className={curto ? 'btn pdf3' : 'btn sec'} onClick={() => { abrirTudo(); window.print(); }}>{curto ? 'PDF' : 'Exportar PDF'}</button>;
}
