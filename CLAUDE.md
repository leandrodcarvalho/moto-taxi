# Regras do projeto

## Versão do app (obrigatório em toda alteração)

- A versão fica em `src/lib/versao.ts` (`VERSAO_APP`) e aparece no rodapé de todas as telas.
- Toda publicação (todo PR que vai para a `main`, inclusive correções) soma 1 ao número depois do ponto: 0.1 → 0.2 → 0.3 ... → 0.10 → 0.11. Assim o Leandro vê no rodapé quando cada mudança subiu.
- Nunca mude o número antes do ponto por conta própria: só quando o Leandro pedir.
- Vários commits dentro do mesmo PR somam só 1. Se o PR de outra thread já usou o número, use o próximo livre na `main`.

## Comunicação

- O Leandro não é desenvolvedor: explique as mudanças em português simples.
