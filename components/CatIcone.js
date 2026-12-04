// @arquivo  CatIcone.js: quadradinho com o ícone da categoria da tarefa, na cor clarinha da categoria.
// @tipo     componente
// @usa      components/Icone, lib/sugestoes (ICONE_CAT: nome da categoria -> ícone), lib/util (CORES_CAT: cor da categoria)
// @usado-por components/Tarefa.js, components/AtencaoAbas.js
// @decisao  03/12 Thomas escolheu "Ícones: Quadrado" na prévia https://claude.ai/artifact/CQAb7aS7bf8YxKUFCiyfrz e disse "pode atualizar tudo".
// @cuidado  é só enfeite: o nome da categoria continua escrito na etiqueta da tarefa, por isso o ícone fica escondido de leitores de tela.
//           Tarefa sem categoria não mostra nada (fica como era antes).
import Icone from './Icone';
import { ICONE_CAT } from '@/lib/sugestoes';
import { CORES_CAT } from '@/lib/util';

export default function CatIcone({ cat }) {
  if (!cat?.nome) return null;
  const [fundo, letra] = CORES_CAT[cat.cor] || CORES_CAT.cinza;
  return (
    <span className="cat-ic" style={{ background: fundo, color: letra }} aria-hidden="true">
      <Icone nome={ICONE_CAT[cat.nome] || 'etiqueta'} tam={19} larg={1.9} />
    </span>
  );
}
