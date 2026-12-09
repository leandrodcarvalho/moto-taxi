import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { EMPRESA_EMAIL_CONTATO, EMPRESA_NOME, EMPRESA_RAZAO_SOCIAL_CNPJ, EMPRESA_SLUG } from "@/lib/empresa";
import { mascararTelefone } from "@/lib/mascaras";

export const metadata: Metadata = { title: `Política de privacidade · ${EMPRESA_NOME}` };

/** Data da última alteração deste texto (mude ao alterar a política). */
const ATUALIZADA_EM = "3 de dezembro de 2026";

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold text-verde-escuro">{titulo}</h2>
      {children}
    </section>
  );
}

export default async function Privacidade() {
  const config = await buscarConfigEmpresa({ slug: EMPRESA_SLUG });
  const telefone = config.telefone_suporte ? mascararTelefone(config.telefone_suporte) : null;

  return (
    <>
      <Cabecalho titulo="Privacidade" />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6 text-[15px] leading-relaxed">
        <div>
          <h1 className="text-2xl font-bold">Política de privacidade</h1>
          <p className="text-sm text-gray-500">Atualizada em {ATUALIZADA_EM}</p>
        </div>

        <p>
          Esta política explica quais dados o app e o site <strong>{EMPRESA_NOME}</strong> (millenio.app.br)
          coletam, para que usamos e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados
          (LGPD, Lei 13.709/2018).
          {EMPRESA_RAZAO_SOCIAL_CNPJ && <> O responsável pelos dados é {EMPRESA_RAZAO_SOCIAL_CNPJ}.</>}
        </p>

        <Secao titulo="1. Dados que coletamos">
          <p><strong>De todos os usuários:</strong> nome, celular, e-mail (se informado), data de nascimento
            e endereço; e o histórico das corridas (origem, destino, data, valor e avaliações).</p>
          <p><strong>Localização:</strong> usada para marcar o ponto de partida e mostrar o mapa da corrida.
            Do motorista, a posição é enviada enquanto ele está <em>disponível</em> ou atendendo uma corrida,
            para o cliente acompanhar a chegada e para a central oferecer a chamada ao motorista mais perto.
            Fora disso, a localização não é coletada.</p>
          <p><strong>Dos motoristas:</strong> CPF, RG, CNH, dados da moto (marca, modelo, cor, ano, placa,
            RENAVAM), foto e documentos enviados no cadastro (CNH, documento da moto e comprovante de
            residência), saldo e extrato, e o aceite do contrato (data, hora, endereço IP e aparelho).</p>
          <p><strong>Do aparelho:</strong> no app de celular, um código para envio de notificações
            (por exemplo, o aviso de chamada nova ao motorista).</p>
        </Secao>

        <Secao titulo="2. Para que usamos">
          <ul className="list-disc space-y-1 pl-5">
            <li>Criar sua conta e confirmar seu celular com código por SMS.</li>
            <li>Pedir, distribuir e acompanhar corridas, calcular o valor e mostrar o trajeto.</li>
            <li>Analisar e aprovar o cadastro de motoristas e cumprir o contrato com eles.</li>
            <li>Atendimento, segurança, prevenção de fraudes e obrigações legais.</li>
          </ul>
          <p>Não vendemos seus dados e não usamos seus dados para propaganda.</p>
        </Secao>

        <Secao titulo="3. Com quem compartilhamos">
          <p>Durante uma corrida, o cliente vê o nome, a moto, a placa, a avaliação e a posição do motorista,
            e o motorista vê o nome, o telefone e o endereço de partida do cliente.</p>
          <p>Usamos empresas que prestam serviço para o app funcionar, apenas para essa finalidade:
            Supabase (banco de dados e login), Cloudflare (hospedagem do site), Google (mapas, busca de
            endereços e notificações pelo Firebase), Apple (notificações no iPhone) e Comtele (envio de SMS).
            Alguns desses serviços guardam dados fora do Brasil, com as proteções exigidas pela LGPD.</p>
          <p>Também podemos informar dados a autoridades quando a lei ou uma ordem judicial exigir.</p>
        </Secao>

        <Secao titulo="4. Por quanto tempo guardamos">
          <p>Enquanto sua conta existir. Ao excluir a conta, apagamos seu nome, celular, e-mail, endereço,
            documentos e localização. Ficam guardados, sem identificar você, os registros de corridas e de
            pagamentos necessários para a contabilidade e para cumprir a lei (por exemplo, os registros de
            acesso que o Marco Civil da Internet manda guardar por 6 meses).</p>
        </Secao>

        <Secao titulo="5. Seus direitos">
          <p>Você pode pedir a qualquer momento: confirmação e acesso aos seus dados, correção, explicação
            sobre o uso, portabilidade e exclusão. Você mesmo pode{" "}
            <Link href="/excluir-conta" className="font-bold text-verde underline">excluir sua conta</Link>
            {" "}pelo app, sem precisar falar com ninguém.</p>
          <p>Você pode negar o acesso à localização e às notificações nas configurações do celular. O app
            continua funcionando, mas sem o mapa da sua posição e sem o aviso com a tela bloqueada.</p>
        </Secao>

        <Secao titulo="6. Segurança">
          <p>Os dados trafegam com criptografia (HTTPS). Os documentos dos motoristas ficam em área privada,
            vista só pela central com links temporários. Cada pessoa só enxerga os dados de que precisa.</p>
        </Secao>

        <Secao titulo="7. Crianças">
          <p>O app não é destinado a menores de 18 anos sem autorização dos responsáveis.</p>
        </Secao>

        <Secao titulo="8. Contato">
          <p>Dúvidas ou pedidos sobre seus dados:
            {telefone && <> telefone <strong>{telefone}</strong> ({config.horario_suporte})</>}
            {telefone && EMPRESA_EMAIL_CONTATO && " ou"}
            {EMPRESA_EMAIL_CONTATO && <> e-mail <a className="font-bold text-verde underline" href={`mailto:${EMPRESA_EMAIL_CONTATO}`}>{EMPRESA_EMAIL_CONTATO}</a></>}
            {!telefone && !EMPRESA_EMAIL_CONTATO && " fale com a central da Millenio Mobilidade"}.
          </p>
          <p>Se esta política mudar, avisaremos no app e a data acima será atualizada.</p>
        </Secao>
      </main>
    </>
  );
}
