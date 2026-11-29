# Mapa do canteiro: histórico

Referência, não leitura obrigatória. O que vale hoje fica em [docs/modulos/8_canteiro.md](../modulos/8_canteiro.md).

## Movido de docs/modulos/8_canteiro.md em 29/11/2026

## Status (26/11/2026, segunda rodada): pronto na branch, sem push
Branch `claude/mapa-canteiro-911791`. A primeira versão (9ee4767) já está na `trabalho` (0aa0e50); a segunda rodada são commits locais em cima dela. Quem junta é o Professor.
- **No menu** do app de testes, com o selo "beta" (`app/src/modulos.ts`), com e sem conta.
- **Só no aparelho:** o mapa fica num banco próprio do navegador (`sistema-obra-canteiro`). Não vai para o servidor, não entra no "Salvar arquivo" (.obra) nem na sincronização. O núcleo não foi mexido, não há migração e o módulo não consulta servidor nenhum.
- **Não testado em tablet nem celular de verdade:** só no Chrome do PC, com toque e caneta simulados, em 375 x 700 e 768 x 1024.

## O que foi feito
### 26/11/2026, primeira versão (9ee4767)
Tela, 23 figuras, colocar, arrastar, girar, tamanho, renomear, apagar, desfazer, fundo com planta ou grade, banco próprio por obra e folha, PNG, testes e bancada.

### 26/11/2026, segunda rodada
Usei o módulo em 768 x 1024 e 375 x 700 com 13 figuras (capturas a cada passo) e consertei, um commit por conserto:
1. `03b9512` **Toque pegava a figura vizinha.** Extintor, ponto de água e quadro de energia juntos: o toque no extintor pegava o quadro, colocado por último. Agora ganha a menor figura debaixo do dedo.
2. `2f60f3e` **Zoom tirava a figura da tela.** O + ampliava o meio da folha. Agora o zoom dos botões é em volta da figura escolhida.
3. `f65ab00` **Nome ilegível no celular.** Com a folha inteira em 375 px o nome ficava com uns 5 px. Na tela o nome tem pelo menos 11 px (a imagem exportada continua proporcional).
4. `175e9f9` Botões de 42 px passaram a 44; no celular as ações ficam em duas filas (nome e Apagar; depois os botões) e no tablet numa só; as 25 figuras da paleta cabem em três filas no tablet; o nome da área fica no alto (no centro sumia atrás da figura). No mesmo commit as funções novas: caminho, área, cores, duplicar, ordem, mapas por fase, legenda e PDF A4.

### 29/11/2026, terceira rodada
Pedido do Nicolas (pelo Professor): "mapa do canteiro pelo que vi tá com poucos ícones e opções, além de faltar opções de colocar textos; complementa isso e coloca a parte dos ícones em categorias". Num commit só: 27 figuras novas (50 no total) no traço da marca VIGA, paleta em 7 abas com busca, texto livre (P/M/G, cor, fundo), seta e linha, retângulo de setor com cor e canto livre (conta do Concreto), travar, refazer, apagar com confirmação, legenda e PDF com tudo isso, migração do banco do aparelho para a versão 2 com teste. Prints em `03_Sistema_Obra_Gestao\Frontend\canteiro_2026-11-29\`.
