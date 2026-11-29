// Bancada do módulo Projetos (ver projetos.html). Põe no banco do navegador, como se tivessem sido
// baixados do servidor, projetos de uma obra inventada (TST): 4 disciplinas, 10 pranchas, revisões
// EX/LO (uma obsoleta, uma prancha sem vigente), 4 empresas e entregas cobrindo as quatro situações
// (OK, RECOLHER, DEVOLVIDO, CONFERIR) e uma pasta de escritório vencida.
// Sem login: a sincronização falha e o módulo trabalha só com o aparelho (como sem internet).
// ?papel=campo ou ?papel=leitura troca o papel do usuário (padrão: gestor).
import { render } from 'preact'
import '../src/style.css'
import { banco } from '../src/nucleo/servicos'
import type { ObraLocal, PapelNaObra, UsuarioLocal } from '../src/nucleo/conta'
import { ModuloProjetos } from '../src/projetos/telas/ModuloProjetos'
import { dataLocal, somarDias } from '../src/projetos/regras'
import { importarBase } from '../src/projetos/base'
import { DISTRIBUICAO_EXE, VIGENTES_EXE } from '../src/projetos/exemplo_exe'
import { usarServidorDePedidos, type PedidoAtualizacao } from '../src/projetos/pedido_autodoc'
import { CONSULTA_MS } from '../src/projetos/telas/PedidoAutodoc'

const OBRA = 'b0000000-0000-0000-0000-0000000000bb'
const papel = (new URLSearchParams(location.search).get('papel') as PapelNaObra | null) ?? 'gestor'
const usuario: UsuarioLocal = { id: '00000000-0000-0000-0000-0000000000a1', email: 'bancada@teste.local' }
const obra: ObraLocal = { id: OBRA, codigo: 'TST', nome: 'Bancada dos Projetos', empresa: null, papel }

const uuid = (prefixo: string, n: number) => `${prefixo}-0000-0000-0000-${String(n).padStart(12, '0')}`
const HOJE = dataLocal(new Date())
const dia = (n: number) => somarDias(HOJE, -n)
const hora = (diasAtras: number, h = 10) => new Date(new Date(`${dia(diasAtras)}T00:00:00`).getTime() + h * 3600_000).toISOString()

async function semear() {
  if ((await banco.registros.where('[tabela+obra_id]').equals(['documentos', OBRA]).count()) > 0) return
  const base = { obra_id: OBRA, usuario_id: usuario.id, dispositivo_id: '00000000-0000-0000-0000-000000000000', criado_em_dispositivo: hora(30), apagado: false }
  const linhas: Array<{ tabela: string; linha: Record<string, unknown> & { id: string } }> = []
  const por = (tabela: string, linha: Record<string, unknown> & { id: string }) => linhas.push({ tabela, linha: { ...base, ...linha } })

  // Empresas
  const E = { alfa: uuid('e0000000', 1), beta: uuid('e0000000', 2), gama: uuid('e0000000', 3), antiga: uuid('e0000000', 4) }
  por('empresas', { id: E.alfa, nome: 'Empreiteira Alfa', contato: 'João · (48) 9 9999-0001', ativa: true })
  por('empresas', { id: E.beta, nome: 'Hidráulica Beta', contato: 'Maria', ativa: true })
  por('empresas', { id: E.gama, nome: 'Elétrica Gama', contato: null, ativa: true })
  por('empresas', { id: E.antiga, nome: 'Antiga Ltda', contato: null, ativa: false })

  // Documentos
  const docs = [
    ['ES', 'Estrutura', '112', 'FORPILOTIS', 'PLANTA DE FORMA DO PILOTIS - TRECHO 1'],
    ['ES', 'Estrutura', '113', 'FORPILOTIS', 'PLANTA DE FORMA DO PILOTIS - TRECHO 2'],
    ['ES', 'Estrutura', '130', 'FOR3PAVTIP', 'PLANTA DE FORMA DO 3º PAVIMENTO TIPO - TRECHO 1'],
    ['ES', 'Estrutura', '200', 'PILPILOTIS', 'DETALHAMENTO DE PILARES DO PILOTIS'],
    ['AR', 'Arquitetura', '010', 'PLANTABAIX', 'PLANTA BAIXA DO PAVIMENTO TIPO'],
    ['AR', 'Arquitetura', '011', 'CORTESXXXX', 'CORTES AA E BB'],
    ['HS', 'Hidrossanitário', '020', 'ESGOTOTERR', 'ESGOTO DO TÉRREO'],
    ['HS', 'Hidrossanitário', '021', 'AGUAFRIATI', 'ÁGUA FRIA DO PAVIMENTO TIPO'],
    ['FR', 'Furação', '030', '3PVTOXXXXA', 'PISO DO 3º PAVIMENTO - SETOR A'],
    ['FR', 'Furação', '031', '3PVTOXXXXB', 'PISO DO 3º PAVIMENTO - SETOR B'],
  ] as const
  const D: string[] = []
  docs.forEach(([sigla, disciplina, numero, nome, titulo], i) => {
    const id = uuid('d0000000', i + 1)
    D.push(id)
    por('documentos', {
      id,
      codigo: `TST.${sigla}.${numero}.${nome}`,
      disciplina_sigla: sigla,
      disciplina,
      numero,
      nome_curto: nome,
      titulo,
      pasta_autodoc: `129 - TST (Obra de Teste)/PROJETOS/${disciplina}/Liberado Obra/`,
      link_pasta: 'https://plataforma.autodoc.com.br/projetos/directories',
    })
  })

  // Revisões: [doc, fase, numero, obsoleta, vista há N dias]
  const revs: Array<[number, string, string, boolean, number]> = [
    [0, 'EX', '05', false, 40], [0, 'LO', '02', false, 2],
    [1, 'LO', '01', false, 20],
    [2, 'EX', '03', false, 30], [2, 'EX', '04', false, 1],
    [3, 'LO', '00', false, 60],
    [4, 'EX', '04', false, 15],
    [5, 'EX', '02', true, 50],
    [6, 'LO', '01', true, 45], [6, 'LO', '02', false, 10],
    [7, 'EX', '01', false, 25],
    [8, 'EX', '02', false, 0],
    [9, 'EX', '02', false, 5],
  ]
  const R: Record<string, string> = {}
  revs.forEach(([d, fase, numero, obsoleta, vista], i) => {
    const id = uuid('a0000000', i + 1)
    R[`${d}:${fase}${numero}`] = id
    por('revisoes', {
      id,
      documento_id: D[d],
      fase,
      numero,
      titulo: docs[d][4],
      status_autodoc: 'Aprovado',
      obsoleta,
      data_obsoleta: obsoleta ? hora(vista - 5) : null,
      cadastrada_em_autodoc: hora(vista + 1, 15),
      cadastrada_por: 'projetos@exemplo.test',
      atualizada_em_autodoc: hora(vista + 1, 17),
      extensoes: 'dwg,pdf',
      vista_em: dia(vista),
    })
  })

  // Escritório: D1 ficou na EX R05 (vencida); D2 com a vigente
  por('escritorio_eventos', { id: uuid('c0000000', 1), documento_id: D[0], revisao_id: R['0:EX05'], data_evento: dia(35), observacao: null, criado_em_dispositivo: hora(35) })
  por('escritorio_eventos', { id: uuid('c0000000', 2), documento_id: D[1], revisao_id: R['1:LO01'], data_evento: dia(18), observacao: null, criado_em_dispositivo: hora(18) })

  // Entregas e devoluções
  let n = 0
  const evento = (campos: Record<string, unknown>) => {
    n++
    const id = uuid('f0000000', n)
    // ?entregas=nao: servidor sem entregas, para ver o canteiro só com a ficha importada (?base=exe)
    if (new URLSearchParams(location.search).get('entregas') !== 'nao') por('distribuicao_eventos', { id, colaborador: null, entrega_id: null, foto_id: null, observacao: null, ...campos })
    return id
  }
  evento({ tipo: 'entrega', empresa_id: E.alfa, colaborador: 'João', documento_id: D[0], revisao_id: R['0:EX05'], data_evento: dia(30), criado_em_dispositivo: hora(30) }) // RECOLHER
  evento({ tipo: 'entrega', empresa_id: E.alfa, documento_id: D[1], revisao_id: R['1:LO01'], data_evento: dia(18), criado_em_dispositivo: hora(18) }) // OK
  const devolvida = evento({ tipo: 'entrega', empresa_id: E.beta, colaborador: 'Maria', documento_id: D[6], revisao_id: R['6:LO01'], data_evento: dia(40), criado_em_dispositivo: hora(40) })
  evento({ tipo: 'devolucao', empresa_id: E.beta, colaborador: 'Maria', documento_id: D[6], revisao_id: R['6:LO01'], entrega_id: devolvida, data_evento: dia(9), criado_em_dispositivo: hora(9) }) // DEVOLVIDO
  evento({ tipo: 'entrega', empresa_id: E.beta, documento_id: D[2], revisao_id: R['2:EX03'], data_evento: dia(28), criado_em_dispositivo: hora(28) })
  evento({ tipo: 'entrega', empresa_id: E.beta, documento_id: D[2], revisao_id: R['2:EX04'], data_evento: dia(1), criado_em_dispositivo: hora(1) }) // CONFERIR (2 abertas)
  evento({ tipo: 'entrega', empresa_id: E.gama, documento_id: D[5], revisao_id: R['5:EX02'], data_evento: dia(48), criado_em_dispositivo: hora(48) }) // CONFERIR (sem vigente)
  evento({ tipo: 'entrega', empresa_id: E.gama, colaborador: 'Carlos', documento_id: D[4], revisao_id: R['4:EX04'], data_evento: dia(14), criado_em_dispositivo: hora(14) }) // OK

  // ?retirada=1: uma pasta do Autodoc com todas as pranchas obsoletas (pasta retirada da obra, 24/11/2026) e
  // duas cópias em campo dela: não aparecem no canteiro
  if (new URLSearchParams(location.search).get('retirada') === '1') {
    for (const [i, numero, nome] of [[1, '090', 'ANTIGAXXXA'], [2, '091', 'ANTIGAXXXB']] as const) {
      const id = uuid('d0000009', i)
      const rid = uuid('a0000009', i)
      por('documentos', { id, codigo: `TST.FR.${numero}.${nome}`, disciplina_sigla: 'FR', disciplina: 'Furação', numero, nome_curto: nome, titulo: `FURAÇÃO DE PASTA ANTIGA ${i}`, pasta_autodoc: '129 - TST (Obra de Teste)/PROJETOS/Furação/Pasta Antiga/', link_pasta: null })
      por('revisoes', { id: rid, documento_id: id, fase: 'EX', numero: '00', titulo: `FURAÇÃO DE PASTA ANTIGA ${i}`, status_autodoc: 'Aprovado', obsoleta: true, data_obsoleta: hora(3), cadastrada_em_autodoc: hora(70), cadastrada_por: 'projetos@exemplo.test', atualizada_em_autodoc: hora(70), extensoes: 'pdf', vista_em: dia(70) })
      evento({ tipo: 'entrega', empresa_id: E.alfa, colaborador: 'João', documento_id: id, revisao_id: rid, data_evento: dia(60), criado_em_dispositivo: hora(60) })
    }
  }

  await banco.registros.bulkPut(linhas.map((l) => ({ tabela: l.tabela, id: l.linha.id, obra_id: OBRA, linha: l.linha as never, pendente: 0 as const })))
}

// ?autodoc=ok|atrasada|nunca: a cópia guardada da última atualização do Autodoc (sem servidor na bancada,
// a faixa mostra a cópia guardada). Sem o parâmetro: "ainda não consultada".
async function semearAutodoc() {
  const qual = new URLSearchParams(location.search).get('autodoc')
  const chave = `projetos_autodoc:${OBRA}`
  if (!qual) return banco.gravarMeta(chave, null)
  const horas = qual === 'atrasada' ? 50 : 2
  await banco.gravarMeta(chave, {
    conferidoEm: new Date().toISOString(),
    // leitura anterior há 3 dias: no painel da obra, "nova" = vista depois dela
    anterior: qual === 'nunca' ? null : dia(3),
    ultima:
      qual === 'nunca'
        ? null
        : { dataLista: HOJE, publicadaEm: new Date(Date.now() - horas * 3600_000).toISOString(), quem: 'Ana Exemplo', revisoesNovas: 3, documentosNovos: 1, resultado: '' },
  })
}

// ?base=exe: importa a base fictícia EXE (lista vigente + distribuição de exemplo) para ver o painel e a aba Pessoas.
async function semearBase() {
  if (new URLSearchParams(location.search).get('base') !== 'exe') return
  const arquivo = (texto: string, nome: string) => new File([texto], nome, { type: 'text/csv' })
  // índice do escritório fictício: uma folha em dia, uma com EX na pasta e a LO vigente
  const indice = [
    'codigo;arquivo',
    'EXE.ES.LO.100.FORPILOTIS-R02 - FORMAS;EXE.ES.LO.100.FORPILOTIS-R02.pdf',
    'EXE.ES.EX.200.PILSUBSOLO-R00 - PILARES;EXE.ES.EX.200.PILSUBSOLO-R00.pdf',
  ].join('\n')
  await importarBase(OBRA, {
    vigentes: arquivo(VIGENTES_EXE, 'vigentes_exe.csv'),
    distribuicao: arquivo(DISTRIBUICAO_EXE, 'distribuicao_exe.csv'),
    escritorio: arquivo(indice, 'indice_escritorio_exe.csv'),
  })
}

// ?pedido=ciclo|nada|parado|erro|preso: servidor falso do botão "Atualizar do Autodoc" (sem servidor na bancada).
// ciclo: o pedido passa a buscando em 3 s e a pronto em 6 s (uma revisão falhou); nada: igual, mas sem revisão nova; parado: pendente há 20 min
// (PC não respondeu); erro: o último pedido deu erro de login; preso: buscando há 40 min (interrompido).
function servidorFalsoDePedidos() {
  const qual = new URLSearchParams(location.search).get('pedido')
  if (!qual) return
  CONSULTA_MS.valor = 1000
  const ha = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
  let atual: PedidoAtualizacao | null =
    qual === 'parado'
      ? { id: 'p1', estado: 'pendente', criado_em: ha(20), iniciado_em: null, concluido_em: null, resumo: null, erro: null }
      : qual === 'erro'
        ? { id: 'p1', estado: 'erro', criado_em: ha(12), iniciado_em: ha(10), concluido_em: ha(9), resumo: null, erro: 'login do Autodoc vencido: entre no PC' }
        : qual === 'preso'
          ? { id: 'p1', estado: 'buscando', criado_em: ha(45), iniciado_em: ha(40), concluido_em: null, resumo: null, erro: null }
          : null
  usarServidorDePedidos({
    async ultimo() {
      return atual
    },
    async pedir() {
      const criado = new Date().toISOString()
      atual = { id: `p${Date.now()}`, estado: 'pendente', criado_em: criado, iniciado_em: null, concluido_em: null, resumo: null, erro: null }
      setTimeout(() => atual && (atual = { ...atual, estado: 'buscando', iniciado_em: new Date().toISOString() }), 3000)
      setTimeout(
        () =>
          atual &&
          (atual = {
            ...atual,
            estado: 'pronto',
            concluido_em: new Date().toISOString(),
            resumo: qual === 'nada' ? { revisoes_novas: 0, baixadas: 0, falharam: [] } : { revisoes_novas: 3, baixadas: 2, falharam: [{ codigo: 'TST.ES.EX.130.FOR3PAVTIP-R04', motivo: 'tamanho não confere com o Autodoc' }] },
          }),
        6000,
      )
      return atual
    },
  })
}
servidorFalsoDePedidos()

// ?muitas=1: mais 84 pranchas fictícias em pastas do Autodoc (LO/Vigas, LO/Pilares, LO/Laje, EX/Formas),
// para ver a lista em pastas e subpastas com volume de obra (23/11). Sem o parâmetro, elas saem.
async function semearMuitas() {
  const PAVS = ['PILOTIS', 'MEZANINO', '2º PAVIMENTO TIPO', '3º PAVIMENTO TIPO', '4º PAVIMENTO TIPO', 'COBERTURA']
  const TIPOS: Array<[string, string, string, number]> = [
    ['LO/Vigas', 'VIG', 'DETALHAMENTO DAS VIGAS D', 5],
    ['LO/Pilares', 'PIL', 'DETALHAMENTO DOS PILARES D', 3],
    ['LO/Laje', 'LAJ', 'ARMAÇÃO DA LAJE D', 3],
    ['EX/Formas', 'FOR', 'PLANTA DE FORMA D', 3],
  ]
  const linhas: Array<{ tabela: string; id: string; linha: Record<string, unknown> & { id: string } }> = []
  const base = { obra_id: OBRA, usuario_id: usuario.id, dispositivo_id: '00000000-0000-0000-0000-000000000000', criado_em_dispositivo: hora(20), apagado: false }
  let n = 0
  for (const [pasta, sigla, titulo, qtd] of TIPOS)
    for (const pav of PAVS)
      for (let i = 1; i <= qtd; i++) {
        n++
        const id = uuid('d1000000', n)
        const curto = `${sigla}${pav.replace(/\D/g, '') || pav.slice(0, 3)}${i}`
        const fase = pasta.slice(0, 2)
        const numero = String(300 + n)
        linhas.push({ tabela: 'documentos', id, linha: { ...base, id, codigo: `TST.ES.${fase}.${numero}.${curto}`, disciplina_sigla: 'ES', disciplina: 'Estrutura', numero, nome_curto: curto, titulo: `${titulo}O ${pav} - ${i}`, pasta_autodoc: pasta, link_pasta: null } })
        const rid = uuid('a1000000', n)
        linhas.push({ tabela: 'revisoes', id: rid, linha: { ...base, id: rid, documento_id: id, fase, numero: '00', titulo: `${titulo}O ${pav}`, status_autodoc: 'Aprovado', obsoleta: false, data_obsoleta: null, cadastrada_em_autodoc: hora(21), cadastrada_por: 'projetos@exemplo.test', atualizada_em_autodoc: hora(21), extensoes: 'pdf', vista_em: dia(n % 9 === 0 ? 1 : 20) } })
      }
  if (new URLSearchParams(location.search).get('muitas') !== '1') {
    await banco.registros.bulkDelete(linhas.map((l) => [l.tabela, l.id]) as never).catch(() => undefined)
    return
  }
  if (await banco.registros.get(['documentos', linhas[0].id] as never)) return
  await banco.registros.bulkPut(linhas.map((l) => ({ tabela: l.tabela, id: l.id, obra_id: OBRA, linha: l.linha as never, pendente: 0 as const })))
}

// ?abas=1 (com ?muitas=1): o protótipo em abas (29/11/2026) e entregas nos grupos das pranchas fictícias, para ver
// os grupos com volume: Vigas do Pilotis e do 3º pavimento ganham a R01 e ficam com a R00 em campo (a trocar);
// Vigas do Mezanino e Pilares do Pilotis em dia.
async function semearAbas() {
  const q = new URLSearchParams(location.search)
  if (q.get('abas') !== '1' || q.get('muitas') !== '1') return
  if (await banco.registros.get(['revisoes', uuid('a2000000', 1)] as never)) return
  const base = { obra_id: OBRA, usuario_id: usuario.id, dispositivo_id: '00000000-0000-0000-0000-000000000000', criado_em_dispositivo: hora(6), apagado: false }
  const E = { alfa: uuid('e0000000', 1), beta: uuid('e0000000', 2), gama: uuid('e0000000', 3) }
  const linhas: Array<{ tabela: string; id: string; linha: Record<string, unknown> & { id: string } }> = []
  const doc = (n: number) => uuid('d1000000', n)
  const r00 = (n: number) => uuid('a1000000', n)
  let k = 0
  const entregar = (n: number, empresa_id: string, colaborador: string | null, diasAtras: number) => {
    k++
    const id = uuid('f2000000', k)
    linhas.push({ tabela: 'distribuicao_eventos', id, linha: { ...base, id, tipo: 'entrega', empresa_id, colaborador, documento_id: doc(n), revisao_id: r00(n), entrega_id: null, foto_id: null, observacao: null, data_evento: dia(diasAtras), criado_em_dispositivo: hora(diasAtras) } })
  }
  for (const n of [1, 2, 3, 4, 5, 16, 17, 18, 19, 20]) {
    const id = uuid('a2000000', n)
    linhas.push({ tabela: 'revisoes', id, linha: { ...base, id, documento_id: doc(n), fase: 'LO', numero: '01', titulo: 'DETALHAMENTO DAS VIGAS (REVISÃO 01)', status_autodoc: 'Aprovado', obsoleta: false, data_obsoleta: null, cadastrada_em_autodoc: hora(2), cadastrada_por: 'projetos@exemplo.test', atualizada_em_autodoc: hora(2), extensoes: 'pdf', vista_em: dia(1) } })
  }
  for (const n of [1, 2, 3, 4, 5]) entregar(n, E.alfa, 'João', 12)
  for (const n of [16, 17, 18]) entregar(n, E.gama, 'Carlos', 10)
  for (const n of [6, 7, 8, 9, 10]) entregar(n, E.beta, 'Maria', 8)
  for (const n of [31, 32, 33]) entregar(n, E.alfa, 'João', 7)
  await banco.registros.bulkPut(linhas.map((l) => ({ tabela: l.tabela, id: l.id, obra_id: OBRA, linha: l.linha as never, pendente: 0 as const })))
}

// ?ficha=1: a obra tem o formulário próprio de entrega (modelo fictício, como viria de projetos_formularios)
async function semearFicha() {
  const id = uuid('f0000000', 1)
  if (new URLSearchParams(location.search).get('ficha') !== '1') {
    await banco.registros.delete(['projetos_formularios', id] as never).catch(() => undefined)
    return
  }
  if (await banco.registros.get(['projetos_formularios', id] as never)) return
  const linha = {
    id,
    obra_id: OBRA,
    tipo: 'entrega',
    modelo: {
      titulo: ['LISTA MESTRA DE PROJETOS –', 'CONTROLE DE DISTRIBUIÇÃO DE PROJETOS NO CANTEIRO'],
      referencia: 'EXE-FOR-001',
      emissao: '01/01/2026',
      revisao: '01/01/2026',
      versao: '00',
      tipo: 'FORMULÁRIO',
      setores: 'ENGENHARIA',
      empresa: 'Construtora Exemplo',
      disciplinas: [
        { nome: 'Arquitetônico', siglas: ['AR'] },
        { nome: 'Estrutural', siglas: ['ES'] },
        { nome: 'Elétrico', siglas: ['EL'] },
        { nome: 'Hidrossanitário', siglas: ['HS', 'HI'] },
        { nome: 'Topográfico', siglas: ['TO'] },
        { nome: 'Fundações', siglas: ['FU'] },
        { nome: 'Alvenaria', siglas: ['AL'] },
        { nome: 'Gás', siglas: ['GA'] },
        { nome: 'Paisagismo', siglas: ['PA'] },
        { nome: 'Segurança', siglas: ['SE'] },
        { nome: 'Impermeabilização', siglas: ['IM'] },
        { nome: 'Outros', siglas: [], outros: true },
      ],
      linhas_por_pagina: 15,
    },
    usuario_id: usuario.id,
    dispositivo_id: '00000000-0000-0000-0000-000000000000',
    criado_em_dispositivo: hora(1),
    apagado: false,
  }
  await banco.registros.put({ tabela: 'projetos_formularios', id, obra_id: OBRA, linha: linha as never, pendente: 0 as const })
}

Promise.all([semear(), semearAutodoc(), semearBase(), semearFicha(), semearMuitas().then(semearAbas)]).then(() => {
  history.replaceState({ tela: 'projetos' }, '')
  render(<ModuloProjetos usuario={usuario} obra={obra} aoSair={() => location.reload()} aoPerderObra={() => {}} />, document.getElementById('app')!)
})
