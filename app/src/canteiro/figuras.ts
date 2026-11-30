// Figuras do mapa do canteiro: desenhos genéricos em SVG, feitos para este app (nenhum ícone de terceiros).
// Cada figura é um pedaço de SVG dentro de uma caixa `vb` (largura x altura). O mesmo texto serve para a
// tela e para a imagem exportada. As cores ficam aqui (e não no tema) porque a figura vai sempre sobre
// a folha branca, na tela e no papel.
//
// Traço da marca VIGA (29/11/2026): contorno no azul da marca (#183951), detalhe no amarelo dela
// (#e8a317), cantos e pontas arredondados. Cada figura tem uma categoria (a paleta abre por categoria).
// O `id` nunca muda: é o que fica guardado no mapa da pessoa.

export interface Figura {
  id: string
  nome: string
  /** caixa do desenho: [largura, altura] */
  vb: readonly [number, number]
  /** largura inicial na folha (a folha tem 1000 de largura) */
  tamanho: number
  svg: string
  categoria: IdCategoria
  /** o item nasce sem nome escrito na folha (o norte já diz o que é) */
  semNome?: boolean
}

export const CATEGORIAS = [
  { id: 'desenhar', nome: 'Desenhar', curto: 'Desenhar' },
  { id: 'equipamentos', nome: 'Equipamentos', curto: 'Equipamentos' },
  { id: 'materiais', nome: 'Materiais e baias', curto: 'Materiais' },
  { id: 'instalacoes', nome: 'Instalações do canteiro', curto: 'Instalações' },
  { id: 'seguranca', nome: 'Segurança', curto: 'Segurança' },
  { id: 'circulacao', nome: 'Circulação e logística', curto: 'Circulação' },
  { id: 'utilidades', nome: 'Utilidades', curto: 'Utilidades' },
] as const
export type IdCategoria = (typeof CATEGORIAS)[number]['id']

const T = '#183951' // traço: azul da marca
const C = `stroke="${T}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`
const FINO = `stroke="${T}" stroke-width="1.5" stroke-linecap="round" fill="none"`
const AMARELO = '#e8a317' // amarelo da marca
const LARANJA = '#e8772e'
const CINZA = '#9aa3ad'
const CLARO = '#dfe3e8'
const AZUL = '#3b82c4'
const VIDRO = '#cfe6f5'
const VERMELHO = '#d23c3c'
const VERDE = '#4c9a5b'
const MADEIRA = '#c08a55'
const AREIA = '#e6cf8e'
const BRANCO = '#ffffff'

const roda = (x: number, y: number, r = 7) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${T}"/><circle cx="${x}" cy="${y}" r="${r * 0.4}" fill="${CLARO}"/>`

/** Três paredes de uma baia, vistas de frente, com o monte dentro. */
const baia = (monte: string) =>
  `<path d="M6 54 V14 H14 V46 H86 V14 H94 V54 Z" fill="${CINZA}" ${C}/>${monte}`

/** Galpão simples com telhado de uma água. */
const galpao = (cor: string, dentro: string) =>
  `<path d="M6 22 L94 12 V64 H6 Z" fill="${cor}" ${C}/><path d="M2 23 L98 12" ${C} fill="none"/>${dentro}`

/** Container com as ondas da chapa. */
const container = (cor: string, dentro: string) =>
  `<rect x="4" y="8" width="92" height="36" rx="2" fill="${cor}" ${C}/>` +
  `<path d="M12 12 V40 M20 12 V40 M28 12 V40 M80 12 V40 M88 12 V40" ${FINO}/>${dentro}` +
  `<path d="M10 44 V48 M90 44 V48" ${C}/>`

const pessoa = (x: number, cor: string) =>
  `<circle cx="${x}" cy="19" r="4" fill="${cor}"/><path d="M${x - 5} 38 V28 Q${x} 23 ${x + 5} 28 V38 Z" fill="${cor}"/>`

export const FIGURAS: readonly Figura[] = [
  {
    id: 'caminhao_betoneira',
    categoria: 'equipamentos',
    nome: 'Caminhão betoneira',
    vb: [100, 60],
    tamanho: 120,
    svg:
      `<rect x="6" y="40" width="88" height="7" fill="#6b7280" ${C}/>` +
      `<path d="M68 40 V22 Q68 18 72 18 H84 L94 30 V40 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M78 22 H84 L90 30 H78 Z" fill="${VIDRO}" ${C}/>` +
      `<ellipse cx="36" cy="25" rx="29" ry="15" transform="rotate(-10 36 25)" fill="${CLARO}" ${C}/>` +
      `<path d="M20 15 L26 40 M34 11 L41 39 M49 9 L55 35" ${FINO}/>` +
      `<path d="M60 6 H70 L66 18 H60 Z" fill="${CINZA}" ${C}/>` +
      roda(20, 50) + roda(37, 50) + roda(80, 50),
  },
  {
    id: 'bomba_concreto',
    categoria: 'equipamentos',
    nome: 'Bomba de concreto',
    vb: [100, 64],
    tamanho: 130,
    svg:
      `<rect x="6" y="44" width="88" height="7" fill="#6b7280" ${C}/>` +
      `<path d="M70 44 V28 Q70 24 74 24 H84 L94 35 V44 Z" fill="${VERMELHO}" ${C}/>` +
      `<path d="M79 28 H84 L90 35 H79 Z" fill="${VIDRO}" ${C}/>` +
      `<rect x="10" y="32" width="54" height="12" fill="${CLARO}" ${C}/>` +
      `<path d="M14 30 L60 12 L24 8 L70 4" stroke="${T}" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<path d="M14 30 L60 12 L24 8 L70 4" stroke="${AMARELO}" stroke-width="2.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<path d="M4 34 H12 V44 H4 Z" fill="${CINZA}" ${C}/>` +
      `<path d="M30 51 V60 M24 60 H36 M60 51 V60 M54 60 H66" ${C}/>` +
      roda(18, 54) + roda(46, 54) + roda(82, 54),
  },
  {
    id: 'cacamba_entulho',
    categoria: 'circulacao',
    nome: 'Caçamba de entulho',
    vb: [100, 56],
    tamanho: 90,
    svg:
      `<path d="M16 16 L24 6 L36 12 L46 5 L58 12 L70 6 L84 16 Z" fill="${CINZA}" ${C}/>` +
      `<path d="M4 16 H96 L84 50 H16 Z" fill="${LARANJA}" ${C}/>` +
      `<path d="M30 16 L34 50 M50 16 V50 M70 16 L66 50" ${FINO}/>` +
      `<path d="M8 22 H2 M92 22 H98" ${C}/>`,
  },
  {
    id: 'grua',
    categoria: 'equipamentos',
    nome: 'Grua',
    vb: [100, 110],
    tamanho: 150,
    svg:
      `<path d="M49 6 L8 22 M49 6 L92 22 M49 6 L24 22" ${FINO}/>` +
      `<rect x="6" y="20" width="90" height="6" fill="${AMARELO}" ${C}/>` +
      `<rect x="8" y="26" width="16" height="12" fill="${CINZA}" ${C}/>` +
      `<rect x="43" y="6" width="12" height="94" fill="${AMARELO}" ${C}/>` +
      `<path d="M43 26 L55 40 L43 54 L55 68 L43 82 L55 96 M55 26 L43 40 L55 54 L43 68 L55 82 L43 96" ${FINO}/>` +
      `<rect x="55" y="28" width="12" height="12" fill="${VIDRO}" ${C}/>` +
      `<path d="M82 26 V52 M78 52 H86 M82 52 V58 Q82 63 78 62" ${C} fill="none"/>` +
      `<rect x="30" y="100" width="38" height="7" fill="${CINZA}" ${C}/>`,
  },
  {
    id: 'guincho',
    categoria: 'equipamentos',
    nome: 'Elevador cremalheira',
    vb: [70, 110],
    tamanho: 80,
    svg:
      `<rect x="10" y="6" width="14" height="96" fill="${AMARELO}" ${C}/>` +
      `<path d="M10 14 L24 28 L10 42 L24 56 L10 70 L24 84 L10 98 M24 14 L10 28 L24 42 L10 56 L24 70 L10 84 L24 98" ${FINO}/>` +
      `<rect x="24" y="44" width="38" height="34" fill="${VERMELHO}" ${C}/>` +
      `<path d="M30 50 H56 V72 H30 Z M43 50 V72" ${FINO}/>` +
      `<path d="M43 44 V8 H17" ${FINO}/>` +
      `<rect x="4" y="102" width="62" height="6" fill="${CINZA}" ${C}/>`,
  },
  {
    id: 'betoneira',
    categoria: 'equipamentos',
    nome: 'Betoneira',
    vb: [80, 80],
    tamanho: 70,
    svg:
      `<path d="M14 72 L30 44 M56 72 L42 44 M10 72 H24" ${C} fill="none"/>` +
      `<path d="M20 44 H52" ${C}/>` +
      `<path d="M22 40 L18 20 Q20 10 34 8 L56 6 L62 26 L50 44 Z" fill="${LARANJA}" ${C}/>` +
      `<path d="M56 6 L62 26" stroke="${T}" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M26 22 L46 18 M27 31 L50 27" ${FINO}/>` +
      `<circle cx="66" cy="50" r="9" fill="none" ${C}/><path d="M66 41 V59 M57 50 H75" ${FINO}/>` +
      roda(56, 70, 8),
  },
  {
    id: 'andaime',
    categoria: 'equipamentos',
    nome: 'Andaime',
    vb: [90, 100],
    tamanho: 90,
    svg:
      `<path d="M14 96 V6 M76 96 V6" ${C}/>` +
      `<path d="M14 66 L76 36 M14 36 L76 66 M14 96 L76 66 M14 66 L76 96" ${FINO}/>` +
      `<rect x="8" y="32" width="74" height="5" fill="${MADEIRA}" ${C}/>` +
      `<rect x="8" y="63" width="74" height="5" fill="${MADEIRA}" ${C}/>` +
      `<path d="M14 14 H76 M14 22 H76" ${C}/>` +
      `<path d="M6 96 H22 M68 96 H84" ${C}/>`,
  },
  {
    id: 'baia_areia',
    categoria: 'materiais',
    nome: 'Baia de areia',
    vb: [100, 60],
    tamanho: 110,
    svg: baia(`<path d="M15 46 Q32 34 48 22 Q54 18 60 24 Q74 36 85 46 Z" fill="${AREIA}" ${C}/>`),
  },
  {
    id: 'baia_brita',
    categoria: 'materiais',
    nome: 'Baia de brita',
    vb: [100, 60],
    tamanho: 110,
    svg: baia(
      `<path d="M15 46 L40 24 L58 20 L85 46 Z" fill="${CLARO}" ${C}/>` +
        `<path d="M36 34 l5 -3 l5 3 l-2 5 h-6 Z M54 30 l5 -2 l4 4 l-4 4 h-5 Z M26 42 l5 -2 l3 4 M64 42 l5 -3 l5 4" ${FINO}/>`,
    ),
  },
  {
    id: 'deposito_cimento',
    categoria: 'materiais',
    nome: 'Depósito de cimento',
    vb: [100, 70],
    tamanho: 110,
    svg: galpao(
      BRANCO,
      [0, 1, 2].map((i) => `<rect x="${16 + i * 24}" y="50" width="22" height="10" rx="3" fill="${CLARO}" ${C}/>`).join('') +
        [0, 1].map((i) => `<rect x="${28 + i * 24}" y="40" width="22" height="10" rx="3" fill="${CLARO}" ${C}/>`).join('') +
        `<rect x="40" y="30" width="22" height="10" rx="3" fill="${CLARO}" ${C}/>`,
    ),
  },
  {
    id: 'almoxarifado',
    categoria: 'instalacoes',
    nome: 'Almoxarifado',
    vb: [100, 70],
    tamanho: 110,
    svg: galpao(
      AZUL,
      `<rect x="14" y="30" width="44" height="34" fill="${BRANCO}" ${C}/>` +
        `<path d="M14 41 H58 M14 52 H58" ${FINO}/>` +
        `<rect x="19" y="33" width="9" height="8" fill="${MADEIRA}" ${C}/><rect x="34" y="44" width="12" height="8" fill="${MADEIRA}" ${C}/><rect x="22" y="55" width="10" height="9" fill="${MADEIRA}" ${C}/>` +
        `<rect x="68" y="36" width="18" height="28" fill="${CLARO}" ${C}/><circle cx="72" cy="51" r="1.5" fill="${T}"/>`,
    ),
  },
  {
    id: 'container_escritorio',
    categoria: 'instalacoes',
    nome: 'Escritório',
    vb: [100, 52],
    tamanho: 120,
    svg: container(
      BRANCO,
      `<rect x="36" y="16" width="14" height="28" fill="${CLARO}" ${C}/><circle cx="47" cy="31" r="1.5" fill="${T}"/>` +
        `<rect x="56" y="16" width="20" height="14" fill="${VIDRO}" ${C}/><path d="M66 16 V30" ${FINO}/>`,
    ),
  },
  {
    id: 'vestiario',
    categoria: 'instalacoes',
    nome: 'Vestiário',
    vb: [100, 52],
    tamanho: 120,
    svg: container(AZUL, `<rect x="34" y="12" width="44" height="30" fill="${BRANCO}" ${C}/>` + pessoa(46, T) + `<path d="M56 14 V40" ${FINO}/>` + pessoa(66, T)),
  },
  {
    id: 'refeitorio',
    categoria: 'instalacoes',
    nome: 'Refeitório',
    vb: [100, 70],
    tamanho: 110,
    svg: galpao(
      VERDE,
      `<circle cx="50" cy="42" r="17" fill="${BRANCO}" ${C}/>` +
        `<path d="M43 31 V53 M39 31 V38 Q39 41 43 41 Q47 41 47 38 V31" ${C} fill="none"/>` +
        `<path d="M58 53 V31 Q52 35 53 43 H58" ${C} fill="none"/>`,
    ),
  },
  {
    id: 'portao',
    categoria: 'circulacao',
    nome: 'Portão de acesso',
    vb: [100, 50],
    tamanho: 120,
    svg:
      `<rect x="4" y="6" width="8" height="40" fill="${CINZA}" ${C}/><rect x="88" y="6" width="8" height="40" fill="${CINZA}" ${C}/>` +
      `<rect x="12" y="14" width="37" height="30" fill="${BRANCO}" ${C}/><rect x="51" y="14" width="37" height="30" fill="${BRANCO}" ${C}/>` +
      `<path d="M20 14 V44 M28 14 V44 M36 14 V44 M43 14 V44 M58 14 V44 M65 14 V44 M73 14 V44 M81 14 V44" ${FINO}/>` +
      `<path d="M12 14 L49 44 M88 14 L51 44" ${FINO}/>`,
  },
  {
    id: 'tapume',
    categoria: 'seguranca',
    nome: 'Tapume',
    vb: [100, 34],
    tamanho: 160,
    svg:
      `<rect x="2" y="6" width="96" height="22" fill="${VERDE}" ${C}/>` +
      `<path d="M14 6 V28 M26 6 V28 M38 6 V28 M50 6 V28 M62 6 V28 M74 6 V28 M86 6 V28" ${FINO}/>` +
      `<path d="M8 28 V32 M50 28 V32 M92 28 V32" ${C}/>`,
  },
  {
    id: 'extintor',
    categoria: 'seguranca',
    nome: 'Extintor',
    vb: [50, 80],
    tamanho: 40,
    svg:
      `<rect x="13" y="24" width="24" height="50" rx="8" fill="${VERMELHO}" ${C}/>` +
      `<rect x="20" y="14" width="10" height="10" fill="${CINZA}" ${C}/>` +
      `<path d="M16 12 H34 M30 16 Q44 16 42 36" ${C} fill="none"/>` +
      `<rect x="17" y="40" width="16" height="12" fill="${BRANCO}" ${C}/>`,
  },
  {
    id: 'ponto_agua',
    categoria: 'utilidades',
    nome: 'Ponto de água',
    vb: [70, 80],
    tamanho: 45,
    svg:
      `<path d="M6 30 H40 Q50 30 50 40 V46 H40 V40 H6 Z" fill="${CINZA}" ${C}/>` +
      `<path d="M24 30 V18 M14 18 H34" ${C}/>` +
      `<path d="M45 54 Q53 66 45 72 Q37 66 45 54 Z" fill="${AZUL}" ${C}/>`,
  },
  {
    id: 'quadro_energia',
    categoria: 'utilidades',
    nome: 'Quadro de energia',
    vb: [70, 80],
    tamanho: 45,
    svg:
      `<rect x="10" y="6" width="50" height="60" rx="3" fill="${CLARO}" ${C}/>` +
      `<path d="M38 14 L24 38 H35 L30 58 L48 32 H37 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M26 66 V76 M44 66 V76" ${C}/>`,
  },
  {
    id: 'central_aco',
    categoria: 'materiais',
    nome: 'Central de aço',
    vb: [100, 64],
    tamanho: 120,
    svg:
      `<rect x="8" y="34" width="84" height="6" fill="${MADEIRA}" ${C}/>` +
      `<path d="M16 40 V58 M84 40 V58" ${C}/>` +
      `<path d="M10 26 H90 M10 30 H90 M10 22 H90" stroke="#b5532a" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M28 18 V34 M70 18 V34" ${C}/>` +
      `<path d="M30 52 H62 V46 M36 58 H70 V52" stroke="#b5532a" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M44 6 L56 6 L52 16 Z" fill="${CINZA}" ${C}/>`,
  },
  {
    id: 'central_formas',
    categoria: 'materiais',
    nome: 'Central de fôrmas',
    vb: [100, 64],
    tamanho: 120,
    svg:
      `<rect x="8" y="34" width="84" height="6" fill="${MADEIRA}" ${C}/>` +
      `<path d="M16 40 V58 M84 40 V58" ${C}/>` +
      `<path d="M52 34 A16 16 0 0 1 84 34 Z" fill="${CLARO}" ${C}/>` +
      `<path d="M56 26 l4 -4 l3 5 M66 19 l5 -1 l0 6 M77 24 l4 3 l-4 3" ${FINO}/>` +
      `<rect x="12" y="24" width="34" height="5" fill="${AREIA}" ${C}/><rect x="16" y="29" width="34" height="5" fill="${AREIA}" ${C}/>` +
      `<rect x="26" y="46" width="48" height="5" fill="${AREIA}" ${C}/><rect x="22" y="51" width="48" height="5" fill="${AREIA}" ${C}/>`,
  },
  {
    id: 'area_descarga',
    categoria: 'circulacao',
    nome: 'Área de descarga',
    vb: [100, 70],
    tamanho: 140,
    svg:
      `<rect x="4" y="4" width="92" height="62" fill="#fff6d6" stroke="${T}" stroke-width="2.5" stroke-dasharray="7 5"/>` +
      `<path d="M4 20 L20 4 M4 44 L44 4 M4 66 L66 4 M26 66 L88 4 M50 66 L96 20 M74 66 L96 44" stroke="${AMARELO}" stroke-width="5"/>` +
      `<path d="M50 14 V44 M36 34 L50 50 L64 34" stroke="${T}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M30 58 H70" stroke="${T}" stroke-width="6" stroke-linecap="round"/>`,
  },
  {
    // Setor: uma área marcada com o nome dentro (o nome é escrito por quem desenha o item).
    id: 'setor',
    categoria: 'desenhar',
    nome: 'Retângulo (setor)',
    vb: [100, 60],
    tamanho: 220,
    svg: `<rect x="1.5" y="1.5" width="97" height="57" rx="3" fill="${AZUL}" fill-opacity="0.14" stroke="${AZUL}" stroke-width="1.5" stroke-dasharray="6 4"/>`,
  },
  // ---------------- figuras de 29/11/2026 ----------------
  {
    id: 'guincho_coluna',
    categoria: 'equipamentos',
    nome: 'Guincho de coluna',
    vb: [70, 100],
    tamanho: 60,
    svg:
      `<rect x="10" y="8" width="8" height="86" fill="${CINZA}" ${C}/>` +
      `<path d="M14 12 H58" stroke="${T}" stroke-width="4" stroke-linecap="round"/>` +
      `<circle cx="56" cy="12" r="4" fill="${CLARO}" ${C}/>` +
      `<path d="M56 16 V58" ${FINO}/>` +
      `<path d="M46 58 H66 L62 74 H50 Z" fill="${AMARELO}" ${C}/>` +
      `<rect x="18" y="66" width="20" height="16" rx="2" fill="${AMARELO}" ${C}/><circle cx="28" cy="74" r="4" fill="${CLARO}" ${C}/>` +
      `<rect x="4" y="92" width="40" height="5" fill="${CINZA}" ${C}/>`,
  },
  {
    id: 'caminhao_munck',
    categoria: 'equipamentos',
    nome: 'Caminhão munck',
    vb: [100, 60],
    tamanho: 120,
    svg:
      `<rect x="6" y="40" width="88" height="7" fill="${CINZA}" ${C}/>` +
      `<path d="M68 40 V22 Q68 18 72 18 H84 L94 30 V40 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M78 22 H84 L90 30 H78 Z" fill="${VIDRO}" ${C}/>` +
      `<rect x="8" y="32" width="50" height="8" fill="${CLARO}" ${C}/>` +
      `<rect x="56" y="18" width="9" height="22" fill="${AMARELO}" ${C}/>` +
      `<path d="M60 21 L16 7" stroke="${T}" stroke-width="6" stroke-linecap="round"/><path d="M60 21 L16 7" stroke="${AMARELO}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M16 8 V20 M12 20 Q16 27 20 20" ${FINO}/>` +
      roda(22, 50) + roda(44, 50) + roda(82, 50),
  },
  {
    id: 'retroescavadeira',
    categoria: 'equipamentos',
    nome: 'Retroescavadeira',
    vb: [100, 64],
    tamanho: 120,
    svg:
      `<path d="M30 44 V26 H52 L56 12 H72 V44 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M58 16 H68 V30 H55 Z" fill="${VIDRO}" ${C}/>` +
      `<path d="M72 34 L84 38" stroke="${T}" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M83 29 L97 31 L95 46 L81 44 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M32 32 L16 12 L8 28" fill="none" stroke="${T}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M3 27 H12 V38 Q5 38 3 32 Z" fill="${AMARELO}" ${C}/>` +
      `<rect x="26" y="44" width="50" height="5" fill="${CINZA}" ${C}/>` +
      roda(36, 52, 9) + roda(68, 54, 7),
  },
  {
    id: 'balancim',
    categoria: 'equipamentos',
    nome: 'Balancim',
    vb: [100, 64],
    tamanho: 100,
    svg:
      `<path d="M4 4 H96" ${C}/>` +
      `<path d="M14 4 V44 M86 4 V44" ${FINO}/>` +
      `<path d="M8 46 V30 H92 V46 M30 30 V46 M50 30 V46 M70 30 V46" fill="none" ${C}/>` +
      `<rect x="8" y="46" width="84" height="10" fill="${AMARELO}" ${C}/>`,
  },
  {
    id: 'silo_argamassa',
    categoria: 'equipamentos',
    nome: 'Silo de argamassa',
    vb: [60, 100],
    tamanho: 55,
    svg:
      `<path d="M12 12 Q30 2 48 12 V62 L34 78 H26 L12 62 Z" fill="${CLARO}" ${C}/>` +
      `<path d="M12 28 H48" ${FINO}/>` +
      `<rect x="20" y="36" width="20" height="10" fill="${AMARELO}" ${C}/>` +
      `<rect x="26" y="78" width="8" height="8" fill="${CINZA}" ${C}/>` +
      `<path d="M14 62 L8 96 M46 62 L52 96 M10 84 H50" fill="none" ${C}/>`,
  },
  {
    id: 'pallet_blocos',
    categoria: 'materiais',
    nome: 'Blocos (pallet)',
    vb: [100, 64],
    tamanho: 100,
    svg:
      [0, 1, 2]
        .map((r) =>
          [0, 1, 2, 3]
            .map((c) => `<rect x="${8 + c * 21}" y="${14 + r * 12}" width="21" height="12" fill="${(r + c) % 2 ? CLARO : CINZA}" ${C}/>`)
            .join(''),
        )
        .join('') +
      `<rect x="4" y="50" width="92" height="6" fill="${MADEIRA}" ${C}/>` +
      `<path d="M12 56 V62 M50 56 V62 M88 56 V62" ${C}/>`,
  },
  {
    id: 'tubos',
    categoria: 'materiais',
    nome: 'Tubos',
    vb: [100, 64],
    tamanho: 100,
    svg:
      `<path d="M4 59 H96" ${C}/>` +
      [
        [20, 48], [40, 48], [60, 48], [80, 48],
        [30, 31], [50, 31], [70, 31],
        [40, 14], [60, 14],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${CLARO}" ${C}/><circle cx="${x}" cy="${y}" r="5" fill="${BRANCO}" stroke="${T}" stroke-width="1.5"/>`)
        .join(''),
  },
  {
    id: 'madeira',
    categoria: 'materiais',
    nome: 'Madeira',
    vb: [100, 60],
    tamanho: 100,
    svg:
      `<rect x="6" y="38" width="88" height="10" fill="${MADEIRA}" ${C}/>` +
      `<rect x="12" y="26" width="82" height="10" fill="${MADEIRA}" ${C}/>` +
      `<rect x="6" y="14" width="80" height="10" fill="${MADEIRA}" ${C}/>` +
      `<path d="M30 19 H50 M60 31 H82 M20 43 H44" ${FINO}/>` +
      `<path d="M16 48 V56 M84 48 V56" ${C}/>`,
  },
  {
    id: 'banheiro',
    categoria: 'instalacoes',
    nome: 'Banheiro químico',
    vb: [60, 100],
    tamanho: 42,
    svg:
      `<rect x="8" y="14" width="44" height="82" rx="3" fill="${AZUL}" ${C}/>` +
      `<path d="M4 15 Q30 0 56 15 Z" fill="${CLARO}" ${C}/>` +
      `<rect x="15" y="24" width="30" height="66" rx="2" fill="${VIDRO}" ${C}/>` +
      `<path d="M21 30 H39" ${FINO}/>` +
      `<circle cx="39" cy="58" r="2.5" fill="${T}"/>`,
  },
  {
    id: 'guarita',
    categoria: 'instalacoes',
    nome: 'Guarita',
    vb: [80, 90],
    tamanho: 70,
    svg:
      `<rect x="10" y="24" width="60" height="60" fill="${CLARO}" ${C}/>` +
      `<path d="M4 25 L40 6 L76 25 Z" fill="${AMARELO}" ${C}/>` +
      `<rect x="18" y="32" width="44" height="20" fill="${VIDRO}" ${C}/>` +
      `<path d="M40 32 V52 M14 58 H66" ${FINO}/>` +
      `<path d="M4 84 H76" ${C}/>`,
  },
  {
    id: 'container_deposito',
    categoria: 'instalacoes',
    nome: 'Container (depósito)',
    vb: [100, 52],
    tamanho: 120,
    svg: container(
      '#7f9bb5',
      `<path d="M50 10 V42" ${C}/><path d="M44 18 V34 M56 18 V34" stroke="${AMARELO}" stroke-width="3" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'ponto_encontro',
    categoria: 'seguranca',
    nome: 'Ponto de encontro',
    vb: [80, 80],
    tamanho: 50,
    svg:
      `<rect x="4" y="4" width="72" height="72" rx="6" fill="${VERDE}" ${C}/>` +
      [0, 90, 180, 270]
        .map((g) => `<path transform="rotate(${g} 40 40)" d="M13 13 L24 24 M24 15 V24 H15" fill="none" stroke="${BRANCO}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`)
        .join('') +
      `<circle cx="34" cy="33" r="4" fill="${BRANCO}"/><circle cx="46" cy="33" r="4" fill="${BRANCO}"/>` +
      `<path d="M29 50 V43 Q34 38 39 43 V50 Z M41 50 V43 Q46 38 51 43 V50 Z" fill="${BRANCO}"/>`,
  },
  {
    id: 'epi',
    categoria: 'seguranca',
    nome: 'Uso obrigatório de EPI',
    vb: [80, 80],
    tamanho: 50,
    svg:
      `<circle cx="40" cy="40" r="36" fill="${AZUL}" ${C}/>` +
      `<path d="M21 50 Q21 25 40 25 Q59 25 59 50 Z" fill="${BRANCO}"/>` +
      `<path d="M14 52 H66" stroke="${BRANCO}" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M40 26 V40" stroke="${AZUL}" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: 'area_isolada',
    categoria: 'seguranca',
    nome: 'Área isolada',
    vb: [100, 60],
    tamanho: 110,
    svg:
      `<path d="M12 24 H88" stroke="${VERMELHO}" stroke-width="6"/><path d="M12 24 H88" stroke="${BRANCO}" stroke-width="6" stroke-dasharray="7 7"/>` +
      [12, 50, 88]
        .map(
          (x) =>
            `<path d="M${x - 8} 52 L${x} 16 L${x + 8} 52 Z" fill="${LARANJA}" ${C}/>` +
            `<path d="M${x - 5} 40 H${x + 5} M${x - 3} 30 H${x + 3}" stroke="${BRANCO}" stroke-width="3" stroke-linecap="round"/>` +
            `<rect x="${x - 12}" y="51" width="24" height="5" fill="${LARANJA}" ${C}/>`,
        )
        .join(''),
  },
  {
    id: 'linha_vida',
    categoria: 'seguranca',
    nome: 'Linha de vida',
    vb: [100, 50],
    tamanho: 140,
    svg:
      `<path d="M2 46 H98" ${C}/>` +
      `<path d="M8 14 V46 M92 14 V46" stroke="${T}" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M8 13 Q50 24 92 13" fill="none" stroke="${T}" stroke-width="2"/>` +
      `<circle cx="8" cy="12" r="4" fill="${AMARELO}" ${C}/><circle cx="92" cy="12" r="4" fill="${AMARELO}" ${C}/>` +
      `<path d="M50 19 V28" ${FINO}/><path d="M46 28 H54 V33 Q50 38 46 33 Z" fill="${AMARELO}" ${C}/>`,
  },
  {
    id: 'bandeja',
    categoria: 'seguranca',
    nome: 'Bandeja de proteção',
    vb: [100, 60],
    tamanho: 110,
    svg:
      `<rect x="4" y="4" width="22" height="52" fill="${CLARO}" ${C}/>` +
      `<path d="M26 12 H4 M26 30 H4" ${FINO}/>` +
      `<path d="M26 30 L96 16 L96 23 L26 37 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M26 50 L62 30" fill="none" ${C}/>`,
  },
  {
    id: 'primeiros_socorros',
    categoria: 'seguranca',
    nome: 'Primeiros socorros',
    vb: [80, 80],
    tamanho: 50,
    svg:
      `<rect x="4" y="4" width="72" height="72" rx="6" fill="${VERDE}" ${C}/>` +
      `<path d="M32 16 H48 V32 H64 V48 H48 V64 H32 V48 H16 V32 H32 Z" fill="${BRANCO}"/>`,
  },
  {
    id: 'placa_atencao',
    categoria: 'seguranca',
    nome: 'Atenção',
    vb: [80, 72],
    tamanho: 50,
    svg:
      `<path d="M40 5 L76 67 H4 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M40 25 V46" stroke="${T}" stroke-width="6" stroke-linecap="round"/><circle cx="40" cy="57" r="3.5" fill="${T}"/>`,
  },
  {
    id: 'acesso_caminhao',
    categoria: 'circulacao',
    nome: 'Acesso de caminhão',
    vb: [80, 80],
    tamanho: 55,
    svg:
      `<rect x="4" y="4" width="72" height="72" rx="6" fill="${AZUL}" ${C}/>` +
      `<path d="M18 20 H58 M50 13 L58 20 L50 27" fill="none" stroke="${BRANCO}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<rect x="13" y="34" width="34" height="20" fill="${BRANCO}"/><path d="M47 40 H57 L66 48 V54 H47 Z" fill="${BRANCO}"/>` +
      `<circle cx="23" cy="58" r="5" fill="${BRANCO}" stroke="${AZUL}" stroke-width="2"/><circle cx="56" cy="58" r="5" fill="${BRANCO}" stroke="${AZUL}" stroke-width="2"/>`,
  },
  {
    id: 'rota_pedestre',
    categoria: 'circulacao',
    nome: 'Passagem de pedestre',
    vb: [80, 80],
    tamanho: 50,
    svg:
      `<rect x="4" y="4" width="72" height="72" rx="6" fill="${AZUL}" ${C}/>` +
      `<circle cx="43" cy="17" r="6" fill="${BRANCO}"/>` +
      `<path d="M41 26 L35 44 M39 31 L27 39 M39 31 L52 37 M35 44 L25 62 M35 44 L46 53 L48 65" fill="none" stroke="${BRANCO}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    id: 'estacionamento',
    categoria: 'circulacao',
    nome: 'Estacionamento',
    vb: [80, 80],
    tamanho: 50,
    svg:
      `<rect x="4" y="4" width="72" height="72" rx="6" fill="${AZUL}" ${C}/>` +
      `<path d="M30 63 V17 H44 Q58 17 58 31 Q58 45 44 45 H30" fill="none" stroke="${BRANCO}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    id: 'lava_rodas',
    categoria: 'circulacao',
    nome: 'Lava-rodas',
    vb: [100, 60],
    tamanho: 100,
    svg:
      `<rect x="4" y="44" width="92" height="10" fill="${CLARO}" ${C}/>` +
      `<path d="M16 44 V54 M28 44 V54 M40 44 V54 M60 44 V54 M72 44 V54 M84 44 V54" ${FINO}/>` +
      roda(50, 30, 14) +
      `<path d="M8 8 L24 22 M92 8 L76 22" stroke="${AZUL}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="3 4"/>` +
      [[16, 26], [26, 12], [84, 26], [74, 12]].map(([x, y]) => `<path d="M${x} ${y} q-4 6 0 8 q4 -2 0 -8 z" fill="${AZUL}"/>`).join(''),
  },
  {
    id: 'norte',
    categoria: 'circulacao',
    nome: 'Norte',
    vb: [60, 80],
    tamanho: 40,
    semNome: true,
    svg:
      `<path d="M30 4 L46 50 L30 40 L14 50 Z" fill="${BRANCO}" ${C}/>` +
      `<path d="M30 4 L46 50 L30 40 Z" fill="${T}"/>` +
      `<path d="M22 76 V58 L38 76 V58" fill="none" stroke="${T}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    id: 'reservatorio',
    categoria: 'utilidades',
    nome: 'Reservatório de água',
    vb: [70, 90],
    tamanho: 55,
    svg:
      `<path d="M8 18 Q35 4 62 18 V50 Q35 58 8 50 Z" fill="${AZUL}" ${C}/>` +
      `<path d="M35 22 q-7 10 0 14 q7 -4 0 -14 z" fill="${BRANCO}"/>` +
      `<path d="M14 52 L10 86 M56 52 L60 86 M12 72 H58" fill="none" ${C}/>`,
  },
  {
    id: 'iluminacao',
    categoria: 'utilidades',
    nome: 'Iluminação',
    vb: [60, 100],
    tamanho: 40,
    svg:
      `<path d="M28 96 V20 Q28 10 42 10" fill="none" stroke="${T}" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M36 10 H54 L50 18 H40 Z" fill="${AMARELO}" ${C}/>` +
      `<path d="M45 24 V31 M37 22 L33 28 M53 22 L57 28" stroke="${AMARELO}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M16 96 H40" ${C}/>`,
  },
  {
    id: 'gerador',
    categoria: 'utilidades',
    nome: 'Gerador',
    vb: [100, 64],
    tamanho: 90,
    svg:
      `<rect x="6" y="12" width="88" height="40" rx="3" fill="${AMARELO}" ${C}/>` +
      `<path d="M14 22 V42 M20 22 V42 M26 22 V42" ${FINO}/>` +
      `<rect x="62" y="20" width="24" height="16" fill="${CLARO}" ${C}/>` +
      `<path d="M46 16 L36 34 H44 L40 48 L54 28 H46 L50 16 Z" fill="${T}"/>` +
      `<path d="M14 52 V58 M86 52 V58" ${C}/>`,
  },
  {
    id: 'bebedouro',
    categoria: 'utilidades',
    nome: 'Bebedouro',
    vb: [60, 90],
    tamanho: 38,
    svg:
      `<rect x="12" y="26" width="36" height="60" rx="3" fill="${CLARO}" ${C}/>` +
      `<path d="M8 26 H52 L46 36 H14 Z" fill="${BRANCO}" ${C}/>` +
      `<path d="M30 22 Q34 8 43 15" fill="none" stroke="${AZUL}" stroke-width="3" stroke-linecap="round"/>` +
      `<circle cx="30" cy="52" r="5" fill="${AZUL}" ${C}/>`,
  },
]

const POR_ID = new Map(FIGURAS.map((f) => [f.id, f]))

export function figuraPorId(id: string): Figura | undefined {
  return POR_ID.get(id)
}

/** Texto sem acento e em minúsculas (a busca acha "cacamba" e "Caçamba"). */
export function semAcento(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

/** A figura sozinha, como SVG completo (botões da paleta). */
export function svgDaFigura(f: Figura): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.vb[0]} ${f.vb[1]}">${f.svg}</svg>`
}
