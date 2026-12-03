// Enquanto houver uma só empresa, o slug vem do ambiente.
// Na fase multi-empresa ele passa a vir do domínio/subdomínio.
export const EMPRESA_SLUG = process.env.NEXT_PUBLIC_EMPRESA_SLUG ?? "millenio";
export const EMPRESA_NOME = "Moto Táxi Millênio";
export const CIDADE_PADRAO = "Avaré";
export const UF_PADRAO = "SP";

// Dados mostrados na política de privacidade (/privacidade). Deixe "" se ainda não tiver.
// Ex.: "Moto Táxi Millênio Ltda., CNPJ 00.000.000/0001-00"
export const EMPRESA_RAZAO_SOCIAL_CNPJ = "";
export const EMPRESA_EMAIL_CONTATO = "";
