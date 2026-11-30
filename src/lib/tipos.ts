export type Papel = "cliente" | "admin" | "motorista";

export type StatusCorrida =
  | "solicitada"
  | "atribuida"
  | "em_andamento"
  | "concluida"
  | "cancelada";

export type Perfil = {
  id: string;
  empresa_id: string;
  papel: Papel;
  nome_completo: string;
  telefone: string | null;
  email: string | null;
};

export type Motorista = {
  perfil_id: string;
  marca: string;
  modelo: string;
  cor: string;
  placa: string;
  ativo: boolean;
  saldo: number;
};

export type Corrida = {
  id: string;
  protocolo: string;
  empresa_id: string;
  cliente_id: string;
  motorista_id: string | null;
  origem_endereco: string;
  destino_endereco: string;
  distancia_km: number;
  duracao_min: number | null;
  valor_estimado: number;
  status: StatusCorrida;
  solicitada_em: string;
  atribuida_em: string | null;
  iniciada_em: string | null;
  concluida_em: string | null;
};

export const ROTULO_STATUS: Record<StatusCorrida, string> = {
  solicitada: "Aguardando motorista",
  atribuida: "Motorista a caminho",
  em_andamento: "Em andamento",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

/** Configurações da empresa usadas nas telas (suporte e controle de saldo). */
export type ConfigEmpresa = {
  telefone_suporte: string | null;
  horario_suporte: string;
  controle_saldo: boolean;
  desconto_percentual: number;
  desconto_fixo: number;
};

export type TipoMovimentacao = "recarga" | "corrida" | "ajuste";

export type Movimentacao = {
  id: string;
  motorista_id: string;
  tipo: TipoMovimentacao;
  valor: number;
  saldo_anterior: number;
  saldo_apos: number;
  corrida_id: string | null;
  descricao: string;
  forma_pagamento: string | null;
  criado_em: string;
};

export const ROTULO_MOVIMENTACAO: Record<TipoMovimentacao, string> = {
  recarga: "Recarga",
  corrida: "Corrida",
  ajuste: "Ajuste",
};

export type Conta = {
  id: string;
  tipo: "receber" | "pagar";
  descricao: string;
  valor: number;
  vencimento: string;
  pago_em: string | null;
  origem: "manual" | "recarga";
  criado_em: string;
};

export type Recusa = {
  id: string;
  corrida_id: string;
  motorista_id: string;
  recusada_em: string;
  motivo: string | null;
  protocolo: string;
  origem_endereco: string;
  destino_endereco: string;
  distancia_km: number;
  valor_estimado: number;
  solicitada_em: string;
  atribuida_em: string | null;
};
