// @arquivo  page.js: criar um novo grupo/família.
// @tipo     tela
// @usa      lib/sessao, components/Voltar, components/NovaFamiliaForm
// @usado-por Next.js (rota /config/familias/nova)
// @regra    T17 (testes de 03/12): ao criar o grupo, o convite do responsável sai sozinho por e-mail (app/acoes.js, adminCriarFamilia).
import { redirect } from 'next/navigation';
import { exigirGestor } from '@/lib/sessao';
import Voltar from '@/components/Voltar';
import NovaFamiliaForm from '@/components/NovaFamiliaForm';

export const dynamic = 'force-dynamic';

export default async function NovaFamilia() {
  const { superAdmin } = await exigirGestor();
  if (!superAdmin) redirect('/config');
  return (
    <main className="estreito">
      <Voltar href="/config/familias" titulo="Novo grupo" />
      <NovaFamiliaForm />
      <p className="peq-cinza">O responsável entra como gestor do novo grupo e cadastra as outras pessoas. O convite vai sozinho para esse e-mail.</p>
    </main>
  );
}
