/**
 * Máscaras de digitação dos campos de telefone e CPF.
 * Funcionam enquanto a pessoa digita e também para mostrar valores já salvos.
 */

/** Telefone no padrão (11) 98203-9579. Fixos com 8 dígitos ficam (14) 3732-0000. */
export function mascararTelefone(valor: string): string {
  let d = valor.replace(/\D/g, "");
  // Números salvos com o código do país (+55...) aparecem sem ele.
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  const meio = resto.length === 9 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, meio)}-${resto.slice(meio)}`;
}

/** CPF no padrão 218.142.888-30. */
export function mascararCPF(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/**
 * Campo "celular ou e-mail": aplica a máscara de telefone só quando
 * o texto parece um número (sem letras nem @).
 */
export function mascararCelularOuEmail(valor: string): string {
  return /^[\d\s()+-]*$/.test(valor) && /\d/.test(valor) ? mascararTelefone(valor) : valor;
}

/** Para campos sem estado (defaultValue): reescreve o texto do campo com a máscara. */
export function aoDigitarComMascara(mascara: (v: string) => string) {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    const campo = e.currentTarget;
    const novo = mascara(campo.value);
    if (novo !== campo.value) campo.value = novo;
  };
}
