"""Publica fichas (PVS) na tabela fichas_modelo de uma obra (módulo FVS).

Uso (no PC, na raiz do repositório):
    py pipeline/fvs/publicar_fichas.py EXE fichas.json
    py pipeline/fvs/publicar_fichas.py OBRA fichas_da_empresa.json      (fichas de pilar e viga no formato do HTML legado)
    py pipeline/fvs/publicar_fichas.py EXE fichas.json --so-conferir            (só mostra o que entraria)
    py pipeline/fvs/publicar_fichas.py EXE fichas_ambiente.json --aplica-a A    (fichas por ambiente: alvenaria, reboco...)

Servidor (29/11/2026): sem --url nem --oficial o script para. --url só aceita o servidor de testes (lista de
permitidos, pipeline/destino_seguro.py). Para o servidor da obra: --oficial, que pede para digitar o endereço
dele; numa rodada sem ninguém para digitar, --oficial --confirmo-oficial <host do servidor da obra>.

Aceita três formatos de arquivo:
  1. o do sistema: [{"codigo", "titulo", "revisao", "tipo_modelo", "aplica_a": ["P"], "itens": [{"n", "etapa",
     "titulo", "descricao", "dispositivo", "tolerancia", "parte"}]}]
     "parte" (opcional, só em ficha de pilar): "consolo" ou "capitel". O item só vale no pilar que tem a
     parte na planta (exemplo: pipeline/fvs/fichas_partes.exemplo.json).
     "furos": true (opcional, só em ficha de viga, um por ficha): o item de furação, que os furos marcam.
     "barras": true (opcional, só em ficha de laje, um por ficha): o item de armadura, que as barras de aço
     da laje marcam na planta (exemplo: pipeline/fvs/fichas_laje.exemplo.json).
     "concretagem": true/false (opcional): a etapa da concretagem marcada à mão (sem a marca, o app
     adivinha pelo nome da etapa).
     "rastreio_concreto": true (opcional, só em ficha de pilar ou de viga, um por ficha): o item que o
     módulo Concreto marca quando a peça tem caminhão lançado.
     "instalacao": "esgoto", "agua" ou "eletrica" (opcional, só em ficha de laje, uma de cada por ficha): o
     item dos pontos de instalação na laje. Esgoto e água são marcados pelos furos de laje (SAN e HID) da
     área; a elétrica fica à mão, e furo elétrico errado deixa o item NC (item 4, 19/11/2026).
     "esquadrias": true (opcional, só em ficha de ambiente, um ou mais por ficha): item de vão ou esquadria
     ("eixos e vãos", "requadros", "recorte na porta"), que as esquadrias do ambiente marcam, uma a uma.
     "pontos": "hidro", "sanitario", "eletrico" ou "spda" (opcional, só em ficha de ambiente): o item que os pontos de instalação
     daquela disciplina marcam na planta dela, um a um (pipeline/fvs/instalacoes.py, 20/11/2026). Desde 23/11
     também uma lista (["hidro", "sanitario"]) e, junto, "pontos_tipos": ["tubo", "coluna"] (opcional): só os
     pontos desses tipos marcam o item (5.1 a 5.3: duas fichas da mesma disciplina no mesmo ambiente).
  2. o do HTML legado (exemplo: pipeline/legado/itens_fvs.exemplo.json): {"P": {"codigo", "titulo", "itens": [...]}, "V": {...}}
     (as marcas "parte", "furos", "barras", "concretagem", "rastreio_concreto", "instalacao", "esquadrias" e "pontos" passam como no formato 1)
  3. o de um sistema oficial, quando o galho dele está em pipeline/integracoes/ (docs/modulos/integracoes.md):
     o galho reconhece o arquivo e converte para o formato 1.

Ficha que já existe na obra com o mesmo código e revisão fica como está (não duplica). Com --trocar-itens (só
fora do servidor da obra, 23/11), os itens dela são trocados pelos do arquivo quando mudaram (as marcas novas).

Revisão feita no app (29/11/2026, aprovada pelo Professor): o gestor pode revisar a ficha no computador (origem
"app", com o motivo). A revisão do app vale; o script nunca passa por cima dela em silêncio:
  - mesma revisão no arquivo e no app: fica a do app, com aviso (quem, quando e o motivo);
  - revisão do arquivo mais velha (ou igual) que a última do app: não publica, com aviso;
  - revisão do arquivo mais nova que a última do app: não publica e o script termina com problema. Só com
    --por-cima-do-app ela entra, com o próximo nome de revisão livre, origem "legado" e o motivo "Publicada do
    PDF por cima da revisão do app";
  - --trocar-itens nunca troca os itens de uma revisão do app;
  - ficha sem revisão do app: como antes.
O conteúdo das fichas é da empresa: o arquivo fica fora do repositório. No repositório, só o exemplo fictício.
"""

from __future__ import annotations

import argparse
import datetime as dt
import functools
import json
import pathlib
import re
import sys
import uuid

AQUI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
sys.path.insert(0, str(AQUI.parent))
sys.path.insert(0, str(AQUI.parent / "projetos"))

import destino_seguro  # noqa: E402
import integracoes  # noqa: E402
from exportar_obra import CHAVE_PADRAO, ErroExportacao, Supabase  # noqa: E402

# Fichas no formato do HTML legado: o código e o título de cada ficha vêm do próprio arquivo
# ("codigo" e "titulo" em cada tipo). Nada da empresa fica fixo aqui.
TIPOS_LEGADO = ("P", "V")
# P pilar, V viga, L laje, A ambiente (ficha por ambiente: alvenaria, reboco, pintura...), M parede (modulação:
# a ficha de alvenaria por parede, vedacao.py), K bloco de fundação (planta de locação, blocos.py; migração
# 20261123180000_fvs_aplica_a_k.sql)
TIPOS = ("P", "V", "L", "A", "M", "K", "S")  # S estaca (20261124100000_fvs_aplica_a_s.sql)
# partes do pilar que um item pode ter (as mesmas do pacote da planta: pacote.TIPOS_DE_PARTE)
PARTES = ("consolo", "capitel")
# disciplinas dos pontos de instalações (as mesmas do pacote: pacote.DISCIPLINAS_DE_PONTOS; instalacoes.py)
DISCIPLINAS_DOS_PONTOS = ("hidro", "sanitario", "eletrico", "preventivo", "spda")
# tipos de ponto que um item pode pedir ("pontos_tipos"; os mesmos do pacote: pacote.TIPOS_DE_PONTO)
from pacote import TIPOS_DE_PONTO  # noqa: E402



INSTALACOES = ("esgoto", "agua", "eletrica")


class ErroFichas(Exception):
    pass


def _texto(v) -> str:
    return str(v or "").strip()


def de_legado(dados: dict) -> list[dict]:
    fichas = []
    for tipo in TIPOS_LEGADO:
        if tipo not in dados:
            continue
        codigo = _texto(dados[tipo].get("codigo"))
        titulo = _texto(dados[tipo].get("titulo") or dados[tipo].get("nome"))
        if not codigo:
            raise ErroFichas(f'A ficha "{tipo}" do arquivo não tem "codigo". Ponha o código da ficha no arquivo.')
        itens = [{"n": int(i["n"]), "etapa": _texto(i.get("etapa")), "titulo": _texto(i.get("titulo")),
                  "descricao": _texto(i.get("desc")), "dispositivo": _texto(i.get("disp")), "tolerancia": _texto(i.get("tol")),
                  **({"parte": _texto(i["parte"]).lower()} if _texto(i.get("parte")) else {}),
                  **({"furos": i["furos"]} if i.get("furos") is not None else {}),
                  **({"barras": i["barras"]} if i.get("barras") is not None else {}),
                  **({"concretagem": i["concretagem"]} if i.get("concretagem") is not None else {}),
                  **({"rastreio_concreto": i["rastreio_concreto"]} if i.get("rastreio_concreto") is not None else {}),
                  **({"instalacao": i["instalacao"]} if i.get("instalacao") is not None else {}),
                  **({"esquadrias": i["esquadrias"]} if i.get("esquadrias") is not None else {}),
                  **({"pontos": i["pontos"]} if i.get("pontos") is not None else {}),
                  **({"pontos_tipos": i["pontos_tipos"]} if i.get("pontos_tipos") is not None else {})}
                 for i in dados[tipo]["itens"]]
        fichas.append({"codigo": codigo, "titulo": titulo, "revisao": "0", "tipo_modelo": "ESTRUTURA",
                       "aplica_a": [tipo], "itens": itens, "origem": "legado"})
    return fichas


def normalizar(dados, aplica_a_padrao: list[str] | None = None) -> list[dict]:
    """aplica_a_padrao: para as fichas do arquivo que não dizem a que se aplicam (ex.: ["A"] num
    arquivo só de fichas por ambiente lidas de um sistema oficial, onde o título não fala em pilar ou viga)."""
    if isinstance(dados, dict) and any(k in dados for k in TIPOS_LEGADO):
        fichas = de_legado(dados)
    elif (leitor := integracoes.leitor_de_fichas(dados)) is not None:
        fichas = leitor(dados)
    elif isinstance(dados, list):
        fichas = dados
    else:
        raise ErroFichas("formato de arquivo de fichas desconhecido")
    for f in fichas:
        if not f.get("codigo") or not f.get("titulo") or not f.get("itens"):
            raise ErroFichas(f"ficha sem código, título ou itens: {f.get('codigo') or f.get('titulo')}")
        if not f.get("aplica_a") and aplica_a_padrao:
            f["aplica_a"] = list(aplica_a_padrao)
        if not f.get("aplica_a"):
            raise ErroFichas(f"{f['codigo']}: diga a que a ficha se aplica (\"aplica_a\": [\"P\"] pilar, [\"V\"] viga, [\"L\"] laje "
                             "ou [\"A\"] ambiente), ou use --aplica-a")
        if not set(f["aplica_a"]) <= set(TIPOS):
            raise ErroFichas(f"{f['codigo']}: \"aplica_a\" só aceita {', '.join(TIPOS)} (veio {f['aplica_a']})")
        furos = [i for i in f["itens"] if i.get("furos") is not None]
        for i in furos:
            if i["furos"] is not True:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "furos" só aceita true (o item de furação, que os furos marcam)')
            if f["aplica_a"] != ["V"]:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item de furação só em ficha de viga ("aplica_a": ["V"])')
        if len(furos) > 1:
            raise ErroFichas(f'{f["codigo"]}: só um item de furação ("furos": true) por ficha')
        barras = [i for i in f["itens"] if i.get("barras") is not None]
        for i in barras:
            if i["barras"] is not True:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "barras" só aceita true (o item de armadura, que as barras marcam)')
            if f["aplica_a"] != ["L"]:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item de armadura pelas barras só em ficha de laje ("aplica_a": ["L"])')
            if i.get("furos") or i.get("parte"):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: o item das barras não pode ser também de furos ou de parte')
        if len(barras) > 1:
            raise ErroFichas(f'{f["codigo"]}: só um item de armadura pelas barras ("barras": true) por ficha')
        for i in f["itens"]:
            disc = i.get("pontos")
            if disc is None:
                if i.get("pontos_tipos") is not None:
                    raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "pontos_tipos" só junto com "pontos"')
                continue
            # 23/11 (5.1 a 5.3): uma disciplina ou uma lista (["hidro", "sanitario"]: o item vale para as duas)
            discs = disc if isinstance(disc, list) else [disc]
            tipos = i.get("pontos_tipos")
            if tipos is not None and (not isinstance(tipos, list) or not tipos or not set(tipos) <= set(TIPOS_DE_PONTO)):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "pontos_tipos" é uma lista de tipos de ponto '
                                 f'({", ".join(TIPOS_DE_PONTO)})')
            if not discs or not all(isinstance(d, str) and d in DISCIPLINAS_DOS_PONTOS for d in discs):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "pontos" só aceita {", ".join(DISCIPLINAS_DOS_PONTOS)} (os pontos que marcam o item)')
            if f["aplica_a"] != ["A"]:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item dos pontos de instalação só em ficha de ambiente ("aplica_a": ["A"])')
            if i.get("furos") or i.get("barras") or i.get("parte") or i.get("esquadrias"):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: o item dos pontos não pode ser também de furos, barras, parte ou esquadrias')
        # um tipo de ponto da mesma disciplina só marca um item da ficha (pedido do 10, 23/11); item sem
        # "pontos_tipos" vale para todos os tipos da disciplina
        vistos_pontos: dict[str, set | None] = {}
        for i in f["itens"]:
            if i.get("pontos") is None:
                continue
            tipos = set(i["pontos_tipos"]) if i.get("pontos_tipos") else None
            for d in (i["pontos"] if isinstance(i["pontos"], list) else [i["pontos"]]):
                if d in vistos_pontos and (tipos is None or vistos_pontos[d] is None or tipos & vistos_pontos[d]):
                    raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: o mesmo tipo de ponto de {d} já marca outro item da ficha')
                vistos_pontos[d] = None if tipos is None or vistos_pontos.get(d, set()) is None else vistos_pontos.get(d, set()) | tipos
        for i in f["itens"]:
            if i.get("concretagem") is not None and not isinstance(i["concretagem"], bool):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "concretagem" só aceita true ou false (a etapa da concretagem)')
        rastreio = [i for i in f["itens"] if i.get("rastreio_concreto") is not None]
        for i in rastreio:
            if i["rastreio_concreto"] is not True:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "rastreio_concreto" só aceita true '
                                 "(o item que o Concreto marca quando a peça tem caminhão)")
            if f["aplica_a"] not in (["P"], ["V"]):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item do rastreio do concreto só em ficha de pilar ou de viga')
            if i.get("furos") or i.get("barras") or i.get("parte"):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: o item do rastreio não pode ser também de furos, de barras ou de parte')
        if len(rastreio) > 1:
            raise ErroFichas(f'{f["codigo"]}: só um item do rastreio do concreto ("rastreio_concreto": true) por ficha')
        vistas: set[str] = set()
        for i in f["itens"]:
            inst = i.get("instalacao")
            if inst is None:
                continue
            if inst not in INSTALACOES:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "instalacao" só aceita "esgoto", "agua" ou "eletrica"')
            if "L" not in f["aplica_a"]:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item de instalação na laje só em ficha de laje ("aplica_a": ["L"])')
            if i.get("furos") or i.get("barras") or i.get("parte") or i.get("rastreio_concreto"):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: o item de instalação não pode ser também de furos, de barras, de parte ou do rastreio')
            if inst in vistas:
                raise ErroFichas(f'{f["codigo"]}: só um item de "instalacao": "{inst}" por ficha')
            vistas.add(inst)
        for i in f["itens"]:
            if i.get("esquadrias") is None:
                continue
            if i["esquadrias"] is not True:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "esquadrias" só aceita true (item que as esquadrias do ambiente marcam)')
            if f["aplica_a"] != ["A"]:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item pelas esquadrias só em ficha de ambiente ("aplica_a": ["A"])')
            if i.get("furos") or i.get("barras") or i.get("parte"):
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: o item das esquadrias não pode ser também de furos, barras ou parte')
        for i in f["itens"]:
            if i.get("parte") is None:
                continue
            if i["parte"] not in PARTES:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: "parte" só aceita {", ".join(PARTES)} (veio "{i["parte"]}")')
            if f["aplica_a"] != ["P"]:
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: item de {i["parte"]} só em ficha de pilar ("aplica_a": ["P"])')
            if "concret" in _texto(i.get("etapa")).lower():
                raise ErroFichas(f'{f["codigo"]} item {i.get("n")}: a etapa de um item de {i["parte"]} não pode falar em concretagem '
                                 "(o app acharia que é a etapa da concretagem)")
        numeros = [i["n"] for i in f["itens"]]
        if len(set(numeros)) != len(numeros):
            raise ErroFichas(f"{f['codigo']}: número de item repetido")
    return fichas


# revisão feita no app (app/src/fvs/pc/editor_ficha.ts, ORIGEM_DO_APP) e o motivo de quando o PDF passa por cima
ORIGEM_DO_APP = "app"
MOTIVO_POR_CIMA = "Publicada do PDF por cima da revisão do app"


def _rev(f: dict) -> str:
    return str(f.get("revisao") or "0")


def _numero(r: str) -> int:
    d = re.sub(r"\D", "", r)
    return int(d) if d else 0


def comparar_revisao(a: str, b: str) -> int:
    """A mesma conta do app (situacao.ts, compararRevisao): pelo número; no empate, pelo texto."""
    na, nb = _numero(a), _numero(b)
    if na != nb:
        return na - nb
    return (a > b) - (a < b)


_CHAVE_REV = functools.cmp_to_key(comparar_revisao)


def proxima_revisao(existentes: list[str]) -> str:
    """O próximo nome livre, como o app (editor_ficha.ts, proximaRevisao): "0" → "1", "R03" → "R04"."""
    if not existentes:
        return "0"
    ultima = sorted(existentes, key=_CHAVE_REV)[-1]
    m = re.match(r"^(.*?)(\d+)$", ultima)
    nova = f"{m.group(1)}{str(int(m.group(2)) + 1).zfill(len(m.group(2)))}" if m else f"{ultima}.1"
    while nova in existentes:
        nova = f"{nova}.1"
    return nova[:10]


def _quem_quando(e: dict, nomes: dict[str, str]) -> str:
    quem = nomes.get(e.get("usuario_id") or "") or f"usuário {str(e.get('usuario_id') or '?')[:8]}"
    quando = str(e.get("criado_em_dispositivo") or "?")[:16].replace("T", " ")
    motivo = _texto(e.get("motivo")) or "sem motivo"
    return f'por {quem} em {quando} (motivo: "{motivo}")'


def separar(fichas: list[dict], existentes: list[dict], por_cima: bool = False,
            nomes: dict[str, str] | None = None) -> tuple[list[dict], list[str], list[str]]:
    """Que fichas do arquivo entram na obra. Devolve (as que entram, avisos, barradas).
    A revisão do app vale: barradas são as revisões do arquivo mais novas que a do app, que só entram com por_cima."""
    nomes = nomes or {}
    ativos: dict[str, list[dict]] = {}
    for e in existentes:
        if not e.get("apagado"):
            ativos.setdefault(e["codigo"], []).append(e)
    entram: list[dict] = []
    avisos: list[str] = []
    barradas: list[str] = []
    for f in fichas:
        cod, rev = f["codigo"], _rev(f)
        da_obra = ativos.get(cod, [])
        mesma = next((e for e in da_obra if e["revisao"] == rev), None)
        if mesma is not None:
            if mesma.get("origem") == ORIGEM_DO_APP:
                avisos.append(f"{cod} rev. {rev}: já é a revisão feita no app {_quem_quando(mesma, nomes)}; fica a do app.")
            continue
        do_app = [e for e in da_obra if e.get("origem") == ORIGEM_DO_APP]
        if not do_app:
            entram.append(f)
            continue
        ultima = sorted(do_app, key=lambda e: _CHAVE_REV(e["revisao"]))[-1]
        if comparar_revisao(rev, ultima["revisao"]) <= 0:
            avisos.append(f"{cod} rev. {rev}: não publico; o app já tem a rev. {ultima['revisao']} {_quem_quando(ultima, nomes)}, "
                          "que vale.")
            continue
        if not por_cima:
            barradas.append(f"{cod} rev. {rev}: o arquivo é mais novo que a rev. {ultima['revisao']} feita no app "
                            f"{_quem_quando(ultima, nomes)}. Não publico: a do app vale. Para publicar o PDF por cima, "
                            "rode de novo com --por-cima-do-app.")
            continue
        revs = [e["revisao"] for e in da_obra]
        nome = rev if all(comparar_revisao(rev, r) > 0 for r in revs) else proxima_revisao(revs)
        entram.append({**f, "revisao": nome, "origem": "legado", "motivo": MOTIVO_POR_CIMA})
        avisos.append(f"{cod} rev. {rev}: publicada como rev. {nome} por cima da rev. {ultima['revisao']} do app "
                      f'(motivo: "{MOTIVO_POR_CIMA}").')
    return entram, avisos, barradas


def novas(fichas: list[dict], existentes: list[dict]) -> list[dict]:
    return separar(fichas, existentes)[0]


def _nomes(srv, existentes: list[dict]) -> dict[str, str]:
    """Os nomes de quem fez revisão no app, para o aviso (sem eles, o aviso sai com o começo do id)."""
    ids = sorted({e["usuario_id"] for e in existentes if e.get("origem") == ORIGEM_DO_APP and e.get("usuario_id")})
    if not ids:
        return {}
    try:
        return {p["id"]: p.get("nome") or "" for p in srv.obter("perfis", {"id": f"in.({','.join(ids)})"})}
    except Exception:  # noqa: BLE001
        return {}


def publicar(srv, obra: dict, fichas: list[dict], por_cima: bool = False) -> tuple[int, list[str], list[str]]:
    """Grava na obra as fichas que ainda não estão lá. Devolve (quantas entraram, avisos, barradas)."""
    existentes = srv.obter("fichas_modelo", {"obra_id": f"eq.{obra['id']}"})
    faltam, avisos, barradas = separar(fichas, existentes, por_cima, _nomes(srv, existentes))
    agora = dt.datetime.now(dt.timezone.utc).isoformat()
    srv.inserir("fichas_modelo", [
        {**srv._base(obra["id"]), "id": str(uuid.uuid4()), "codigo": f["codigo"], "titulo": f["titulo"],
         "revisao": _rev(f), "tipo_modelo": f.get("tipo_modelo"), "aplica_a": f["aplica_a"],
         "itens": f["itens"], "origem": f.get("origem"), "criado_em_dispositivo": agora,
         **({"motivo": f["motivo"]} if f.get("motivo") else {})}
        for f in faltam
    ])
    return len(faltam), avisos, barradas


def trocar_itens(srv, obra: dict, fichas: list[dict]) -> int:
    """Troca os itens das fichas que já estão na obra (mesmo código e revisão) quando mudaram. Devolve quantas."""
    por_chave = {(e["codigo"], e["revisao"]): e for e in srv.obter("fichas_modelo", {"obra_id": f"eq.{obra['id']}"})
                 if not e.get("apagado")}
    trocadas = 0
    for f in fichas:
        e = por_chave.get((f["codigo"], str(f.get("revisao") or "0")))
        if e is None or e.get("itens") == f["itens"]:
            continue
        if e.get("origem") == ORIGEM_DO_APP:
            print(f'  {f["codigo"]} rev. {e["revisao"]}: é revisão feita no app; os itens dela não se trocam.')
            continue
        if [i["n"] for i in e["itens"]] != [i["n"] for i in f["itens"]]:
            raise ErroFichas(f'{f["codigo"]}: os itens do arquivo não têm os mesmos números dos da obra; não troco '
                             "(os registros apontam para o número do item)")
        srv.sb.json("PATCH", f"/rest/v1/fichas_modelo?id=eq.{e['id']}", {"itens": f["itens"]}, {"Prefer": "return=representation"})
        trocadas += 1
    return trocadas


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Publica fichas (PVS) numa obra.")
    ap.add_argument("obra")
    ap.add_argument("arquivo")
    ap.add_argument("--so-conferir", action="store_true")
    ap.add_argument("--aplica-a", metavar="TIPOS", help="para as fichas do arquivo que não dizem a que se aplicam: "
                    "P, V, L ou A (ambiente); mais de um separado por vírgula")
    ap.add_argument("--trocar-itens", action="store_true",
                    help="fora do servidor da obra: troca os itens das fichas que já existem quando mudaram")
    ap.add_argument("--por-cima-do-app", action="store_true",
                    help="publica a revisão do arquivo mesmo sendo mais nova que a revisão feita no app (próximo "
                         "nome livre, origem legado, com o motivo)")
    ap.add_argument("--email")
    destino_seguro.acrescentar_opcoes(ap)  # --url, --oficial, --confirmo-oficial (29/11)
    ap.add_argument("--chave", default=CHAVE_PADRAO)
    args = ap.parse_args(argv)
    try:
        padrao = [t.strip().upper() for t in (args.aplica_a or "").split(",") if t.strip()] or None
        fichas = normalizar(json.loads(pathlib.Path(args.arquivo).read_text(encoding="utf-8")), padrao)
        for f in fichas:
            print(f"- {f['codigo']} rev. {f.get('revisao') or '0'} {f['titulo']}: {len(f['itens'])} itens, para {'/'.join(f['aplica_a'])}")
            if "V" in f["aplica_a"] and not any(i.get("furos") for i in f["itens"]):
                print("  sem item de furação (\"furos\": true): os furos das vigas ficam só para ver na planta")
            if "L" in f["aplica_a"] and not any(i.get("barras") for i in f["itens"]):
                print("  sem item de armadura pelas barras (\"barras\": true): as barras de laje ficam só para ver na planta")
        if args.so_conferir:
            return 0
        if args.trocar_itens and args.oficial:
            raise ErroFichas("--trocar-itens não vale no servidor da obra (só no de testes)")
        args.url = destino_seguro.escolher_destino(args)
        import sessao_local
        from publicar_planta import Servidor, entrar

        sb = Supabase(args.url, args.chave)
        entrar(sb, args.email)
        srv = Servidor(sb, sessao_local.dispositivo_id())
        obra = srv.obra(args.obra.upper())
        entraram, avisos, barradas = publicar(srv, obra, fichas, args.por_cima_do_app)
        for a in avisos:
            print(f"AVISO: {a}")
        print(f"{entraram} ficha(s) nova(s) publicada(s); {len(fichas) - entraram - len(barradas)} já estavam na obra "
              "ou ficaram com a revisão do app.")
        if args.trocar_itens:
            print(f"{trocar_itens(srv, obra, fichas)} ficha(s) com os itens trocados.")
        if barradas:
            raise ErroFichas("a revisão do app está na frente:\n  " + "\n  ".join(barradas))
    except (ErroFichas, ErroExportacao, destino_seguro.DestinoRecusado) as e:
        print(f"PROBLEMA: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
