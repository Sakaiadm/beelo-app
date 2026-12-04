'use client';
// @arquivo  aparelho.js: os avisos no celular DESTE aparelho: a inscrição que o navegador guarda, quem ligou aqui e de quem ela é no servidor.
// @tipo     regra
// @usa      app/acoes (conferirAparelho), lib/fila (quemEsta), lib/contas (lerContas), lib/rede, lib/util
// @usado-por components/AvisosCelular.js, components/AvisosDono.js, components/MenuUsuario.js
// @cuidado  só roda no navegador. O que fica guardado aqui fica só neste aparelho (localStorage), nunca no banco.
// @regra    T7 (testes de 03/12): o aparelho recebe os avisos de quem está com a conta aberta nele. Ao entrar, o app confere no
//           servidor de quem é o aparelho (1 vez por dia por pessoa); ao sair, o aparelho sai do cadastro (app/auth/sair/route.js).
import { conferirAparelho } from '@/app/acoes';
import { quemEsta } from '@/lib/fila';
import { lerContas } from '@/lib/contas';
import { semRede } from '@/lib/rede';
import { hojeISO } from '@/lib/util';

const DONO = 'beelo_avisos_dono';   // id da pessoa que ligou os avisos neste aparelho
const CONF = 'beelo_avisos_conf';   // última resposta do servidor: { eu, dia, fim, estado }

export const nomeAparelho = () => {
  const u = navigator.userAgent;
  const so = /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Aparelho';
  return `${so} · ${/Edg/.test(u) ? 'Edge' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : /Firefox/.test(u) ? 'Firefox' : 'navegador'}`;
};

// A inscrição de avisos que o navegador guarda (ou null). Não pede permissão nem cria nada.
export async function inscricaoPush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
    const reg = await navigator.serviceWorker.getRegistration('/');
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch { return null; }
}

// Quem ligou os avisos neste aparelho. Fica guardado mesmo depois de Sair: se a mesma pessoa entrar de novo, os avisos voltam sozinhos.
export function lerDono() { try { return localStorage.getItem(DONO) || null; } catch { return null; } }
export function gravarDono(id) { try { if (id) localStorage.setItem(DONO, id); else localStorage.removeItem(DONO); } catch {} }
// Ao sair: a próxima pessoa que entrar confere na hora, sem esperar o dia seguinte.
export function esquecerConferencia() { try { localStorage.removeItem(CONF); } catch {} }
function lerConf() { try { return JSON.parse(localStorage.getItem(CONF) || 'null'); } catch { return null; } }
const fim = (sub) => String(sub?.endpoint || '').slice(-24);

// Guarda uma resposta já sabida (acabou de ligar ou de desligar aqui), para não perguntar de novo hoje.
export function anotarEstado(sub, eu, estado) {
  try { if (eu) localStorage.setItem(CONF, JSON.stringify({ eu, dia: hojeISO(), fim: fim(sub), estado })); } catch {}
}

// De quem é este aparelho no servidor? 'meu' | 'outro' | 'livre' | 'antigo' (banco sem o SQL 0045) | null (sem resposta agora).
// Pergunta no máximo 1 vez por dia por pessoa; no resto do dia usa a resposta guardada.
export async function conferirDono(sub, { forcar = false, eu: quem = null } = {}) {
  if (!sub?.endpoint) return null;
  const eu = quem || quemEsta();
  const g = lerConf();
  if (!forcar && eu && g && g.eu === eu && g.dia === hojeISO() && g.fim === fim(sub)) return g.estado;
  if (semRede()) return null;
  try {
    // @regra com contas de teste guardadas neste aparelho (troca de contas do administrador), o cadastro de outra conta fica como está.
    const r = await conferirAparelho(sub.toJSON(), nomeAparelho(), lerDono(), lerContas().length < 2);
    if (!r?.eu || !r.estado) return null;
    anotarEstado(sub, r.eu, r.estado);
    return r.estado;
  } catch { return null; }
}
