// @arquivo  Vazio.js: aviso de tela vazia ou de erro: hexágono colorido com ícone, uma frase curta e, se tiver, o próximo passo.
// @tipo     componente (sem estado; serve em tela do servidor e do navegador)
// @usa      components/Icone
// @usado-por app/(app)/hoje/page.js, components/AgendaNova.js, app/(app)/desafios/page.js, components/TelaErro.js
// @decisao  03/12 Thomas aprovou as telas 22 e 23 da prévia https://claude.ai/artifact/SHJx6y5XJqP7fXxSpjASMC :
//           azul para Agenda e página não encontrada, mel para Desafios, criança e erro, verde para "tudo em dia".
// @cuidado  o hexágono é enfeite (escondido de leitores de tela); o recado está no título e no texto.
import Icone from './Icone';

export default function Vazio({ icone = 'agenda', cor = '', titulo, texto, children, alerta = false }) {
  return (
    <div className="vaz" role={alerta ? 'alert' : undefined}>
      <span className={`ic ${cor}`} aria-hidden="true"><Icone nome={icone} tam={34} larg={2.4} /></span>
      <b>{titulo}</b>
      {texto && <p>{texto}</p>}
      {children && <div className="vaz-ac">{children}</div>}
    </div>
  );
}
