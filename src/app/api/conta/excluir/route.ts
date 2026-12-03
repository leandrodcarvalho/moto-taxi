import { NextResponse } from "next/server";
import { BUCKET_DOCUMENTOS } from "@/lib/cadastroMotorista";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";

/**
 * Exclusão da conta pelo próprio usuário (exigência da Apple e do Google).
 *
 * Apaga os dados pessoais (nome, celular, e-mail, endereço, documentos, localização e
 * aparelhos) e desativa o login. As corridas e os lançamentos financeiros continuam
 * no banco, mas ligados a um perfil "Conta excluída", sem identificar a pessoa.
 */
export async function POST(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Entre na sua conta para excluí-la." }, { status: 401 });

  const corpo = (await request.json().catch(() => ({}))) as { confirmacao?: string };
  if (corpo.confirmacao?.trim().toUpperCase() !== "EXCLUIR") {
    return NextResponse.json({ erro: "Digite EXCLUIR para confirmar." }, { status: 400 });
  }

  const admin = criarClienteAdmin();
  const { data: perfil } = await admin.from("perfis").select("id, empresa_id, papel").eq("id", user.id).single();
  if (!perfil) return NextResponse.json({ erro: "Conta não encontrada." }, { status: 404 });
  if (perfil.papel === "admin") {
    return NextResponse.json(
      { erro: "Conta de administrador não pode ser excluída por aqui. Fale com o suporte do sistema." },
      { status: 403 },
    );
  }

  const { count: ativas } = await admin
    .from("corridas")
    .select("id", { count: "exact", head: true })
    .or(`cliente_id.eq.${user.id},motorista_id.eq.${user.id}`)
    .in("status", ["solicitada", "atribuida", "em_andamento"]);
  if (ativas) {
    return NextResponse.json(
      { erro: "Você tem uma corrida em andamento. Termine ou cancele a corrida antes de excluir a conta." },
      { status: 409 },
    );
  }

  // 1) Motorista: documentos, dados pessoais da ficha e posição no mapa.
  const { data: ficha } = await admin.from("motoristas").select("perfil_id").eq("perfil_id", user.id).maybeSingle();
  if (ficha) {
    const pasta = `${perfil.empresa_id}/${user.id}`;
    const { data: arquivos } = await admin.storage.from(BUCKET_DOCUMENTOS).list(pasta, { limit: 1000 });
    if (arquivos?.length) {
      await admin.storage.from(BUCKET_DOCUMENTOS).remove(arquivos.map((a) => `${pasta}/${a.name}`));
    }
    const { error } = await admin.from("motoristas").update({
      ativo: false,
      disponivel: false,
      placa: `EXCLUIDA-${user.id.slice(0, 8)}`,
      cpf: null, rg: null,
      cnh_numero: null, cnh_categoria: null, cnh_validade: null,
      moto_renavam: null,
      foto_path: null, cnh_path: null, crlv_path: null, comprovante_path: null,
    }).eq("perfil_id", user.id);
    if (error) return NextResponse.json({ erro: `Não foi possível excluir: ${error.message}` }, { status: 500 });
    await admin.from("posicoes_motorista").delete().eq("motorista_id", user.id);
  }

  // 2) Aparelhos que recebiam notificação.
  await admin.from("dispositivos").delete().eq("perfil_id", user.id);

  // 3) Perfil sem dados pessoais.
  const { error: erroPerfil } = await admin.from("perfis").update({
    nome_completo: "Conta excluída",
    telefone: null, email: null, data_nascimento: null,
    rua: null, numero: null, bairro: null, cidade: null, uf: null,
    endereco: null, endereco_lat: null, endereco_lng: null,
  }).eq("id", user.id);
  if (erroPerfil) return NextResponse.json({ erro: `Não foi possível excluir: ${erroPerfil.message}` }, { status: 500 });

  // 4) Login desativado. A exclusão "suave" do Supabase apaga celular, e-mail e senha do
  //    login, mas mantém o registro, para as corridas antigas continuarem ligadas a ele.
  const { error: erroLogin } = await admin.auth.admin.deleteUser(user.id, true);
  if (erroLogin) return NextResponse.json({ erro: `Não foi possível excluir: ${erroLogin.message}` }, { status: 500 });

  await supabase.auth.signOut().catch(() => {});
  return NextResponse.json({ ok: true });
}
