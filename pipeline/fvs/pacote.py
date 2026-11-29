"""Pacote de planta da FVS: um trecho (uma prancha de forma) pronto para uso offline no app.

Dois arquivos, no armazenamento em {obra_id}/fvs/plantas/{planta_id}/:
    manifest.json   o que tem no pacote (JSON, UTF-8)
    pacote.bin      todas as imagens (tiles da planta, detalhes e tabelas de aço) uma depois da outra

O manifest diz onde cada imagem começa e quantos bytes tem dentro do pacote.bin ("pedacos").
Assim o app baixa só dois arquivos por trecho e corta as imagens sem precisar de biblioteca de zip.

Formato do manifest (versão 1). Coordenadas em pontos do PDF, x para a direita, y para baixo
(o mesmo do HTML legado e do Concreto, app/src/concreto/planta.ts):
{
  "formato": 1,
  "planta_id": "...", "obra": "EXE", "pavimento": "3º Pavimento", "trecho": "Trecho 1",
  "prancha": "EXE.ES.LO.129.FOR3PAVTIP-R03", "revisao": "R03",
  "largura": 2384.0, "altura": 1684.0, "tile": 512, "niveis": [-2, -1, 0, 1],
  "elementos": {"<elementos.id>": {"tipo": "P", "nome": "P32", "secao": "19x60",
                                   "rotulo": [x0, y0, x1, y1], "polys": [[[x, y], ...]],
                                   "detalhe": "P_P32"}},
               (ambiente: "tipo": "A", "nome": "303-04", "secao": "12,1 m²", "grupo": "Apto 303", opcional "comodo": "Suíte 01";
                opcional "sem_fichas": ["EXE-024"] (fichas que não valem neste cômodo; ambientes.marcar_fichas_do_comodo);
                opcional "pendencia": "nome" (recinto sem nome na prancha, o nome é provisório; ambientes_novos);
                opcional "detalhe" (modulação) e "projetos": ["PP_Apto_303", "I_Apto_303"] (paginação, impermeabilização...;
                pipeline/fvs/modulacao.py))
               (pilar com consolo ou capitel: "partes": [{"tipo": "consolo", "polys": [[[x, y], ...]], "detalhe": "C_CONSOLO_P32"}])
               (furo de viga: "tipo": "F", "nome": "V12-F1", "viga": "<id da viga>", "furo": {"forma": "circular", "diametro": 10,
                "topo": 25, "fundo": 273, "disciplinas": ["Hidráulica"]}, sem detalhe; pipeline/fvs/furos.py)
               (furo de laje: "tipo": "F", "nome": "FL12", sem "viga", "furo": {"laje": true, "forma": "circular", "diametro": 20,
                "espessura": 20, "disciplinas": ["Sanitário / drenagem"]}; a área de laje é achada no app)
               (esquadria do ambiente: "tipo": "E", "nome": "303-05-PM80", "secao": "PM80", "ambiente": "<id do ambiente>",
                "esquadria": {"codigo": "PM80", "classe": "porta", "outro_lado": "303-04"}, sem detalhe; pipeline/fvs/esquadrias.py)
  "detalhes": {"P_P32": {"titulo": "P32", "prancha": "EXE.ES.LO.285.PIL3PAVTIP-R00", "aco": true},
               "PP_Apto_303": {"titulo": "Paginação de piso · Apto 303", "prancha": "...", "aco": false,
                               "fichas": ["EXE-PVS-PISO"]}},   (fichas, opcional: só nessas fichas o app mostra o recorte)
  "barras": {"<id da barra>": {"camada": "longitudinal_inferior", "posicao": "N25", "texto": "N25 1ø10 C=850",
             "prancha": "EXE.ES.LO.466.LAJ2PAVTIP-R00", "linha": [[x, y], ...]}}   opcional (pipeline/fvs/barras_laje.py)
  "disciplina": "sanitario",   opcional: planta de instalações (pipeline/fvs/instalacoes.py), com os pontos dela;
               "furacao": a planta de furação (pipeline/fvs/furacao_fundo.py): só os furos, com a prancha de
               furação no fundo; o "viga" e o "pilar" do furo apontam para peças da forma
  "furos_separados": true,     opcional: na forma, os furos estão na planta de furação (o app não os mostra aqui)
  (furo de laje que cai num pilar: "pilar": "<id do pilar>")
  "pontos": {"<id do ponto>": {"disciplina": "sanitario", "tipo": "ralo", "ponto": [x, y], "nome": "Ralo seco",
             "modelo_id": "123456"}}   opcional (pipeline/fvs/instalacoes.py); o eletroduto tem também
             "linha": [[x, y], [x, y]] (o "ponto" é o meio dele)
  "furos_laje": "esgoto",   opcional: planta de furos de laje de uma camada (esgoto, agua, eletrica; pipeline/fvs/furos.py):
                            leva todos os furos de laje do pavimento, o app mostra e deixa tocar só os desta camada
  "furos_laje_separados": true,   opcional: forma com os furos de laje em plantas próprias (escondidos aqui)
  "pedacos": {"t:0/1/2": [inicio, tamanho], "d:P_P32": [..], "a:P_P32": [..]}
}
"t:" = tile z/x/y (WebP), "d:" = imagem do detalhe (WebP), "a:" = tabela de aço (WebP).

Só biblioteca padrão: testado em pipeline/testes/test_fvs_pacote.py.
"""

from __future__ import annotations

import hashlib
import json
import re

FORMATO = 1
# P pilar, V viga, L laje, A ambiente (planta de arquitetura; pipeline/fvs/ambientes.py), F furo de viga
# (furos.py), E esquadria do ambiente (esquadrias.py)
TIPOS = ("P", "V", "L", "A", "F", "E", "M", "K", "S")  # K bloco, S estaca de fundação (planta de locação, blocos.py)
# o nome do elemento como o banco aceita: sem espaço ("V46", não "V 46"; check da tabela elementos na migração do
# núcleo, conferido contra ela em test_fvs_nomes_no_banco). 28/11/2026: "Escada 2" só parou no servidor.
RE_NOME_DO_ELEMENTO = re.compile(r"^\S+$")
# Partes do pilar concretadas com a laje (pipeline/fvs/partes.py): itens na ficha do pilar, toque próprio na planta.
TIPOS_DE_PARTE = ("consolo", "capitel")
CAMPOS_DO_FURO = ("forma", "diametro", "largura", "altura", "topo", "fundo", "espessura", "laje", "disciplinas", "modelo_id",
                  "tipo_de", "a_conferir")
CAMPOS_DA_ESQUADRIA = ("codigo", "classe", "modelo", "outro_lado")
CLASSES_DE_ESQUADRIA = ("porta", "janela")
# Camadas das plantas de furos de laje (pipeline/fvs/furos.py, CAMADAS_DE_FURO)
CAMADAS_DE_FURO = ("esgoto", "agua", "eletrica")
# Barras de aço da laje (pipeline/fvs/barras_laje.py): as quatro camadas das pranchas de armação.
CAMADAS_DE_BARRAS = ("transversal_superior", "transversal_inferior", "longitudinal_superior", "longitudinal_inferior")
CAMPOS_DA_BARRA = ("posicao", "texto", "bitola", "comprimento", "quantidade", "espacamento", "prancha")
# Pontos de instalações (pipeline/fvs/instalacoes.py): sobreposição da planta da disciplina, como as barras
# (não são peças em "elementos"; a ficha fica no ambiente).
DISCIPLINAS_DE_PONTOS = ("hidro", "sanitario", "eletrico", "preventivo", "spda")
TIPOS_DE_PONTO = ("ponto_agua", "registro", "hidrometro", "ralo", "caixa_sifonada", "caixa", "ponto_esgoto",
                  "caixa_passagem", "ponto_luz", "quadro", "captor", "descida", "caixa_inspecao", "haste", "conector", "eletroduto",
                  "hidrante", "extintor", "sprinkler", "detector", "iluminacao_emergencia", "alarme", "sinalizacao",
                  # 5.1 a 5.3 da lista de conferências (23/11): tubo (linha), coluna (prumada) e caixa de parede
                  "tubo", "coluna", "caixa_parede")
# Chave de detalhe vira nome de pedaço: só letras, números, _ e -.
CHAVE_SEGURA = re.compile(r"^[A-Za-z0-9_-]{1,120}$")
RE_TILE = re.compile(r"^-?\d+/\d+/\d+$")


class ErroPacote(Exception):
    pass


def chave_de_detalhe(tipo: str, titulo: str) -> str:
    """"P" + "P39=P40" -> "P_P39_P40" (nome seguro para o pedaço)."""
    bruto = f"{tipo}_{titulo}"
    return re.sub(r"[^A-Za-z0-9_-]", "_", bruto)[:120]


def _tamanho_e_pontos(chave: str, d: dict) -> dict:
    """"tamanho" e "pontos" de um detalhe, conferidos: os pontos ficam dentro da imagem."""
    t = d.get("tamanho")
    if not (isinstance(t, (list, tuple)) and len(t) == 2 and all(isinstance(v, int) and v > 0 for v in t)):
        raise ErroPacote(f"detalhe {chave}: \"tamanho\" tem que ser [largura, altura] em pixels")
    saida = {"tamanho": [int(t[0]), int(t[1])]}
    pontos = d.get("pontos") or {}
    if not isinstance(pontos, dict):
        raise ErroPacote(f"detalhe {chave}: \"pontos\" tem que ser {{id: ponto}}")
    regs = {}
    for pid in sorted(pontos):
        p = pontos[pid]
        if not isinstance(pid, str) or not CHAVE_SEGURA.match(pid):
            raise ErroPacote(f"detalhe {chave}: id de ponto inválido ({pid!r})")
        if p.get("disciplina") not in DISCIPLINAS_DE_PONTOS:
            raise ErroPacote(f"detalhe {chave}, ponto {pid}: disciplina desconhecida ({p.get('disciplina')})")
        if p.get("tipo") not in TIPOS_DE_PONTO:
            raise ErroPacote(f"detalhe {chave}, ponto {pid}: tipo desconhecido ({p.get('tipo')})")
        xy = p.get("ponto") or []
        if len(xy) != 2 or not (0 <= float(xy[0]) <= t[0] and 0 <= float(xy[1]) <= t[1]):
            raise ErroPacote(f"detalhe {chave}, ponto {pid}: [x, y] fora da imagem")
        reg = {"disciplina": p["disciplina"], "tipo": p["tipo"], "ponto": [round(float(xy[0]), 1), round(float(xy[1]), 1)],
               "nome": str(p.get("nome") or "")}
        if p.get("altura_cm") is not None:
            if not isinstance(p["altura_cm"], (int, float)) or isinstance(p["altura_cm"], bool) or p["altura_cm"] < 0:
                raise ErroPacote(f"detalhe {chave}, ponto {pid}: \"altura_cm\" tem que ser um número")
            reg["altura_cm"] = p["altura_cm"]
        regs[pid] = reg
    if regs:
        saida["pontos"] = regs
    return saida


def montar(
    cabecalho: dict,
    tiles: dict[str, bytes],
    elementos: dict[str, dict],
    detalhes: dict[str, dict],
    barras: dict[str, dict] | None = None,
    pontos: dict[str, dict] | None = None,
) -> tuple[bytes, bytes]:
    """Monta (manifest.json, pacote.bin).

    cabecalho: planta_id, obra, pavimento, trecho, prancha, revisao, largura, altura, tile, niveis
    tiles: {"z/x/y": bytes WebP}
    elementos: {id: {tipo, nome, secao, rotulo, polys, detalhe?, so_detalhe?, detalhe_corrigido_em?, partes?}}
      partes (só pilar): [{tipo: "consolo" | "capitel", polys, detalhe?}], cada tipo uma vez
      so_detalhe: peça na planta só para ver o detalhe (arranque do pilar de cima), sem ficha
      detalhe_corrigido_em: "AAAA-MM-DD" em que a imagem do detalhe mudou em relação ao pacote anterior
    detalhes: {chave: {titulo, prancha, img: bytes, aco: bytes | None, fichas?, tamanho?, pontos?}}
      tamanho: [w, h] da imagem em pixels; pontos: {id: {disciplina, tipo, ponto: [x, y] em pixels da imagem, nome,
      altura_cm?}} (pontos clicáveis do detalhe hidrossanitário, detalhe_hidro.py, 29/11/2026)
    barras: {id: {camada, linha: [[x, y], ...], posicao?, texto?, ...}} (barras de aço da laje, já na folha)
    pontos: {id: {disciplina, tipo, ponto: [x, y], nome, modelo_id?}} (pontos de instalações, já na folha)
    """
    for campo in ("planta_id", "trecho", "prancha", "revisao", "largura", "altura", "tile", "niveis"):
        if campo not in cabecalho:
            raise ErroPacote(f"falta {campo} no cabeçalho do pacote")
    so_furos = cabecalho.get("disciplina") == "furacao"
    pedacos: dict[str, list[int]] = {}
    partes: list[bytes] = []
    posicao = 0

    def guardar(nome: str, dados: bytes) -> None:
        nonlocal posicao
        if nome in pedacos:
            raise ErroPacote(f"pedaço repetido: {nome}")
        pedacos[nome] = [posicao, len(dados)]
        partes.append(dados)
        posicao += len(dados)

    for z_x_y in sorted(tiles, key=_ordem_tile):
        if not RE_TILE.match(z_x_y):
            raise ErroPacote(f"nome de tile inválido: {z_x_y}")
        guardar("t:" + z_x_y, tiles[z_x_y])

    dets_manifest: dict[str, dict] = {}
    for chave in sorted(detalhes):
        if not CHAVE_SEGURA.match(chave):
            raise ErroPacote(f"chave de detalhe inválida: {chave}")
        d = detalhes[chave]
        guardar("d:" + chave, d["img"])
        if d.get("aco"):
            guardar("a:" + chave, d["aco"])
        dets_manifest[chave] = {"titulo": d.get("titulo", ""), "prancha": d.get("prancha", ""), "aco": bool(d.get("aco"))}
        if d.get("fichas"):
            if not isinstance(d["fichas"], list) or not all(isinstance(f, str) and f for f in d["fichas"]):
                raise ErroPacote(f"detalhe {chave}: \"fichas\" tem que ser uma lista de códigos")
            dets_manifest[chave]["fichas"] = list(d["fichas"])
        if d.get("tamanho") is not None or d.get("pontos"):
            dets_manifest[chave].update(_tamanho_e_pontos(chave, d))

    elem_manifest: dict[str, dict] = {}
    for eid in sorted(elementos):
        e = elementos[eid]
        if e.get("tipo") not in TIPOS:
            raise ErroPacote(f"tipo de peça inválido em {e.get('nome')}: {e.get('tipo')}")
        if not RE_NOME_DO_ELEMENTO.search(str(e.get("nome") or "")):
            raise ErroPacote(f"nome de elemento que o banco não aceita (sem espaço, \"V46\" e não \"V 46\"): {e.get('nome')!r}")
        det = e.get("detalhe")
        if det and det not in dets_manifest:
            raise ErroPacote(f"{e.get('nome')} aponta para um detalhe que não está no pacote ({det})")
        reg = {
            "tipo": e["tipo"],
            "nome": e["nome"],
            "secao": e.get("secao") or "",
            "rotulo": [round(float(v), 1) for v in e["rotulo"]],
            "polys": [[[round(float(x), 2), round(float(y), 2)] for x, y in p] for p in e.get("polys") or []],
        }
        if det:
            reg["detalhe"] = det
        if e.get("grupo"):
            reg["grupo"] = e["grupo"]
        if e.get("comodo"):
            if e["tipo"] != "A":
                raise ErroPacote(f"{e.get('nome')}: só ambiente tem nome de cômodo")
            reg["comodo"] = str(e["comodo"])
        if e.get("sem_fichas"):
            if e["tipo"] != "A":
                raise ErroPacote(f"{e.get('nome')}: só ambiente tem \"sem_fichas\"")
            if not isinstance(e["sem_fichas"], list) or not all(isinstance(c, str) and c for c in e["sem_fichas"]):
                raise ErroPacote(f"{e.get('nome')}: \"sem_fichas\" tem que ser uma lista de códigos de ficha")
            reg["sem_fichas"] = sorted(set(e["sem_fichas"]))
        if e.get("pendencia"):
            # "nome": recinto que as instalações acharam sem nome na prancha ("Recinto sem nome N", 26/11/2026)
            if e["tipo"] != "A" or e["pendencia"] != "nome":
                raise ErroPacote(f"{e.get('nome')}: \"pendencia\" só vale em ambiente, e só \"nome\"")
            reg["pendencia"] = "nome"
        if e.get("grade"):
            # quadrado da grade de escavação (ambiente) e viga baldrame (bloco) da planta de fundação (blocos.py, 24/11/2026)
            if (e["tipo"], e["grade"]) not in (("A", "escavacao"), ("K", "baldrame")):
                raise ErroPacote(f"{e.get('nome')}: \"grade\" só vale em ambiente (\"escavacao\") ou em bloco (\"baldrame\")")
            reg["grade"] = e["grade"]
        if e.get("projetos"):
            if e["tipo"] != "A":
                raise ErroPacote(f"{e.get('nome')}: só ambiente tem projetos")
            if not isinstance(e["projetos"], list) or len(set(e["projetos"])) != len(e["projetos"]):
                raise ErroPacote(f"{e.get('nome')}: \"projetos\" tem que ser uma lista sem repetição")
            for chave in e["projetos"]:
                if chave not in dets_manifest:
                    raise ErroPacote(f"{e.get('nome')} aponta para um projeto que não está no pacote ({chave})")
            reg["projetos"] = list(e["projetos"])
        if e.get("pontos_detalhe"):
            # o registro de cada ponto dos detalhes do cômodo: {id do ponto no detalhe: barra_id}
            if e["tipo"] != "A" or not isinstance(e["pontos_detalhe"], dict):
                raise ErroPacote(f"{e.get('nome')}: \"pontos_detalhe\" só vale em ambiente, como {{ponto: id}}")
            dos_projetos = {pid for ch in e.get("projetos") or [] for pid in (dets_manifest[ch].get("pontos") or {})}
            for pid, bid in e["pontos_detalhe"].items():
                if pid not in dos_projetos:
                    raise ErroPacote(f"{e.get('nome')}: \"pontos_detalhe\" tem {pid}, que não está nos detalhes do cômodo")
                if not isinstance(bid, str) or not bid:
                    raise ErroPacote(f"{e.get('nome')}: \"pontos_detalhe\" de {pid} sem id")
            reg["pontos_detalhe"] = {k: e["pontos_detalhe"][k] for k in sorted(e["pontos_detalhe"])}
        if e.get("so_detalhe"):
            reg["so_detalhe"] = True
        if e.get("detalhe_corrigido_em"):
            reg["detalhe_corrigido_em"] = str(e["detalhe_corrigido_em"])
        if e["tipo"] == "F":
            if not isinstance(e.get("furo"), dict):
                raise ErroPacote(f"{e.get('nome')}: furo sem as medidas")
            if e["furo"].get("laje") is True:
                # furo de laje: sem viga; a área de laje dele é achada no app
                if e.get("viga"):
                    raise ErroPacote(f"{e.get('nome')}: furo de laje não tem viga")
            else:
                if not e.get("viga"):
                    raise ErroPacote(f"{e.get('nome')}: furo sem a viga ou sem as medidas")
                # na planta de furação (furacao_fundo.py) só vão os furos: a viga fica na forma
                if not so_furos and (e["viga"] not in elementos or elementos[e["viga"]].get("tipo") != "V"):
                    raise ErroPacote(f"{e.get('nome')}: a viga do furo não está no pacote")
                reg["viga"] = e["viga"]
            if e.get("pilar"):
                if e.get("viga"):
                    raise ErroPacote(f"{e.get('nome')}: furo de viga não tem pilar")
                if not so_furos and (e["pilar"] not in elementos or elementos[e["pilar"]].get("tipo") != "P"):
                    raise ErroPacote(f"{e.get('nome')}: o pilar do furo não está no pacote")
                reg["pilar"] = e["pilar"]
            reg["furo"] = {k: v for k, v in e["furo"].items() if k in CAMPOS_DO_FURO and (k != "laje" or v is True)}
        elif e.get("viga") or e.get("furo") or e.get("pilar"):
            raise ErroPacote(f"{e.get('nome')}: só furo tem viga e medidas de furo")
        if e["tipo"] == "E":
            esq = e.get("esquadria")
            if not e.get("ambiente") or not isinstance(esq, dict) or not esq.get("codigo"):
                raise ErroPacote(f"{e.get('nome')}: esquadria sem o ambiente ou sem o código")
            if e["ambiente"] not in elementos or elementos[e["ambiente"]].get("tipo") != "A":
                raise ErroPacote(f"{e.get('nome')}: o ambiente da esquadria não está no pacote")
            if esq.get("classe") not in CLASSES_DE_ESQUADRIA:
                raise ErroPacote(f"{e.get('nome')}: classe da esquadria tem que ser porta ou janela")
            reg["ambiente"] = e["ambiente"]
            reg["esquadria"] = {k: str(v) for k, v in esq.items() if k in CAMPOS_DA_ESQUADRIA and v not in (None, "")}
        elif e.get("ambiente") or e.get("esquadria"):
            raise ErroPacote(f"{e.get('nome')}: só esquadria tem ambiente e código de esquadria")
        if e.get("partes"):
            if e["tipo"] != "P":
                raise ErroPacote(f"{e.get('nome')}: só pilar tem consolo ou capitel")
            lista = []
            for pt in e["partes"]:
                if pt.get("tipo") not in TIPOS_DE_PARTE:
                    raise ErroPacote(f"{e.get('nome')}: parte desconhecida ({pt.get('tipo')})")
                if any(x["tipo"] == pt["tipo"] for x in lista):
                    raise ErroPacote(f"{e.get('nome')}: {pt['tipo']} repetido")
                polys = [[[round(float(x), 2), round(float(y), 2)] for x, y in q] for q in pt.get("polys") or []]
                if not polys or any(len(q) < 3 for q in polys):
                    raise ErroPacote(f"{e.get('nome')}: {pt['tipo']} sem contorno")
                item = {"tipo": pt["tipo"], "polys": polys}
                if pt.get("detalhe"):
                    if pt["detalhe"] not in dets_manifest:
                        raise ErroPacote(f"{e.get('nome')}: o {pt['tipo']} aponta para um detalhe que não está no pacote ({pt['detalhe']})")
                    item["detalhe"] = pt["detalhe"]
                lista.append(item)
            reg["partes"] = lista
        elem_manifest[eid] = reg

    barras_manifest: dict[str, dict] = {}
    for bid in sorted(barras or {}):
        b = barras[bid]
        if bid in elementos:
            raise ErroPacote(f"barra com o mesmo id de uma peça: {bid}")
        if b.get("camada") not in CAMADAS_DE_BARRAS:
            raise ErroPacote(f"barra {bid}: camada desconhecida ({b.get('camada')})")
        linha = [[round(float(x), 2), round(float(y), 2)] for x, y in b.get("linha") or []]
        if len(linha) < 2:
            raise ErroPacote(f"barra {bid}: precisa de pelo menos dois pontos")
        reg = {"camada": b["camada"], "linha": linha}
        reg.update({k: b[k] for k in CAMPOS_DA_BARRA if b.get(k) not in (None, "")})
        barras_manifest[bid] = reg

    pontos_manifest: dict[str, dict] = {}
    for pid in sorted(pontos or {}):
        p = pontos[pid]
        if pid in elementos or pid in barras_manifest:
            raise ErroPacote(f"ponto com o mesmo id de uma peça ou barra: {pid}")
        if p.get("disciplina") not in DISCIPLINAS_DE_PONTOS:
            raise ErroPacote(f"ponto {pid}: disciplina desconhecida ({p.get('disciplina')})")
        if p.get("tipo") not in TIPOS_DE_PONTO:
            raise ErroPacote(f"ponto {pid}: tipo desconhecido ({p.get('tipo')})")
        xy = p.get("ponto") or []
        if len(xy) != 2:
            raise ErroPacote(f"ponto {pid}: precisa de [x, y]")
        reg = {"disciplina": p["disciplina"], "tipo": p["tipo"], "ponto": [round(float(xy[0]), 2), round(float(xy[1]), 2)],
               "nome": str(p.get("nome") or "")}
        if p.get("modelo_id"):
            reg["modelo_id"] = str(p["modelo_id"])
        if p.get("ambiente"):  # 23/11 (5.1 a 5.3): o nome do ambiente da planta de ambientes onde o ponto cai
            reg["ambiente"] = str(p["ambiente"])
        if p.get("linha") is not None:
            linha = [[round(float(x), 2), round(float(y), 2)] for x, y in p["linha"]]
            if len(linha) < 2:
                raise ErroPacote(f"ponto {pid}: a linha precisa de pelo menos dois pontos")
            reg["linha"] = linha
        pontos_manifest[pid] = reg

    manifest = {
        "formato": FORMATO,
        **{k: cabecalho[k] for k in ("planta_id", "obra", "pavimento", "trecho", "prancha", "revisao") if k in cabecalho},
        "largura": float(cabecalho["largura"]),
        "altura": float(cabecalho["altura"]),
        "tile": int(cabecalho["tile"]),
        "niveis": [int(n) for n in cabecalho["niveis"]],
        "elementos": elem_manifest,
        "detalhes": dets_manifest,
        "pedacos": pedacos,
    }
    if barras_manifest:
        manifest["barras"] = barras_manifest
    if pontos_manifest:
        manifest["pontos"] = pontos_manifest
    if cabecalho.get("disciplina"):
        # planta de instalações (pipeline/fvs/instalacoes.py): a disciplina dos pontos dela
        # ou "furacao": a planta de furação (pipeline/fvs/furacao_fundo.py), só com os furos
        if cabecalho["disciplina"] not in (*DISCIPLINAS_DE_PONTOS, "furacao"):
            raise ErroPacote(f"disciplina de planta desconhecida: {cabecalho['disciplina']}")
        manifest["disciplina"] = cabecalho["disciplina"]
    if cabecalho.get("camadas_separadas"):
        # forma de pavimento com a armadura de laje em plantas próprias (pipeline/fvs/armadura_laje.py): as
        # barras ficam aqui para o item da área de laje, mas o app não mostra a aba Barras nesta planta
        manifest["camadas_separadas"] = True
    if cabecalho.get("fichas_da_grade") is not None:
        # planta de fundação com grade de escavação: só essas fichas valem nos quadrados (blocos.py, 24/11/2026)
        if not isinstance(cabecalho["fichas_da_grade"], list) or not all(isinstance(c, str) and c for c in cabecalho["fichas_da_grade"]):
            raise ErroPacote("\"fichas_da_grade\" tem que ser uma lista de códigos de ficha")
        manifest["fichas_da_grade"] = list(cabecalho["fichas_da_grade"])
    if cabecalho.get("furos_separados"):
        # forma de pavimento com os furos na planta de furação (pipeline/fvs/furacao_fundo.py): os furos
        # ficam aqui para o item de furação da viga, mas o app não os mostra nesta planta
        manifest["furos_separados"] = True
    if cabecalho.get("camada"):
        # planta de armadura de uma direção: leva todas as barras do pavimento (o item da área de laje é
        # calculado pelas quatro direções), mas o app só mostra e deixa tocar as desta camada
        manifest["camada"] = cabecalho["camada"]
    if cabecalho.get("furos_laje"):
        if cabecalho["furos_laje"] not in CAMADAS_DE_FURO:
            raise ErroPacote(f"camada de furos de laje desconhecida: {cabecalho['furos_laje']}")
        manifest["furos_laje"] = cabecalho["furos_laje"]
    if cabecalho.get("furos_laje_separados"):
        manifest["furos_laje_separados"] = True
    texto = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return texto, b"".join(partes)


def ler(manifest_bytes: bytes, pacote_bytes: bytes) -> tuple[dict, dict[str, bytes]]:
    """Inverso de montar (para os testes e para conferir antes de publicar)."""
    m = json.loads(manifest_bytes.decode("utf-8"))
    if m.get("formato") != FORMATO:
        raise ErroPacote(f"formato de pacote desconhecido: {m.get('formato')}")
    pedacos = {}
    for nome, (ini, tam) in m["pedacos"].items():
        if ini < 0 or tam < 0 or ini + tam > len(pacote_bytes):
            raise ErroPacote(f"pedaço fora do pacote: {nome}")
        pedacos[nome] = pacote_bytes[ini:ini + tam]
    return m, pedacos


def sha256(dados: bytes) -> str:
    return hashlib.sha256(dados).hexdigest()


def _ordem_tile(z_x_y: str):
    try:
        z, x, y = (int(v) for v in z_x_y.split("/"))
        return (z, y, x)
    except ValueError:
        return (0, 0, 0)
