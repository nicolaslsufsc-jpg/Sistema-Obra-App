"""Detalhe hidrossanitário do cômodo (29/11/2026, frente 20; desenho em docs/modulos/7_instalacoes_detalhe_hidro.md).

Pedido do Nicolas: "da mesma forma como abre o detalhe de um pilar na ficha, quando eu clicar no cômodo da ficha
do hidrossanitário, eu tenha o detalhe do banheiro em isométrico". As pranchas de detalhe de água (H) e de esgoto
(S) desenham, para cada cômodo, a planta ampliada (com "1 : 25" embaixo do título) e o isométrico, os dois com o
mesmo título ("ÁREA COMUM - PILOTIS - PNE 1 - H01"). Cada vista vira um recorte, que entra uma vez no pacote da
planta de ambientes e é posto em "projetos" de cada cômodo ligado a ele (o mesmo caminho da paginação de piso):
o app mostra o recorte só nas fichas listadas em "fichas".

Recorte por grupo: cada desenho (traço ou texto) da folha vai para o título logo abaixo dele (o título fica embaixo
e à esquerda da vista), e o recorte é a caixa do que ficou com aquele título, mais o título. A coluna da direita
(legenda, notas, legenda de alturas, planta-chave e carimbo) fica de fora. A arrumação muda de prancha para
prancha, então não há grade fixa.

Ligação ao cômodo (só dentro do pavimento do título; o título de outro pavimento é ignorado e contado):
1. pela mão, em "ligar" ({"WC 1": "AC-nn"} ou {"WC": ["AC-nn", "AC-mm"]}; nome do ambiente da planta);
2. pelo nome: o cômodo do título, sem acento, ponto nem maiúscula, igual ao "comodo" de um ambiente só;
3. o resto é pendência no relatório: nome repetido ("WC 1" com três "Wc"), cômodo que a planta não tem, e os
   detalhes sem cômodo ("DETALHE CHUVEIRO", "Sem escala"), que ficam só no relatório.

No pavimento.json, dentro de "ambientes":
  "detalhes_hidro": {
    "pranchas": ["../Detalhes/*.HI.*.pdf", "../Detalhes/*.SA.*.pdf"],
    "pavimento_no_titulo": ["PILOTIS"],          como o pavimento aparece no título (sem acento, qualquer caixa)
    "fichas": {"H": ["EXE-PVS-HID"], "S": ["EXE-PVS-ESG"]},   opcional: sem a lista, o recorte aparece em toda ficha
    "ligar": {"WC 1": "AC-nn"}                   opcional
  }
"""
from __future__ import annotations

import glob
import pathlib
import re
import unicodedata
import uuid

ESCALA_IMG = 2.4  # a mesma do detalhe do pilar e da modulação
QUALIDADE = 80
CORPO_TITULO = 22.0  # o título da vista tem corpo 24 nas pranchas lidas; a escala ("1 : 25") tem 16
CABECALHOS_DA_DIREITA = ("LEGENDA", "NOTAS", "PLANTA-CHAVE", "PLANTA CHAVE", "LEGENDA DE ALTURAS")
MARGEM_PT = 12.0
FOLGA = 0.06  # e mais 6% de cada lado: as paredes cinza da prancha são imagem e não entram na caixa do traço
LINHA = 230  # traço da moldura dos painéis
ESCURO = 140  # cinza da faixa dos cabeçalhos (0 preto, 255 branco)
BURACO_PT = 40.0  # fim do painel: o primeiro buraco maior que isso no conteúdo abaixo da faixa
BORDA_PT = 40.0  # marcas da moldura e de corte perto da borda da folha ficam de fora
DISTANCIA_MAXIMA_PT = 700.0  # desenho mais longe que isso de qualquer título não entra (moldura, carimbo solto)

NOMES = {"H": "Hidráulica", "S": "Esgoto"}
DISCIPLINA = {"H": "hidro", "S": "sanitario"}  # a do PontoPacote do app
# sigla -> tipo do ponto, só entre os tipos que o pacote já tem (a sigla vai no nome); o resto: TIPO_PADRAO
TIPO_DA_SIGLA = {"H": {"RG": "registro", "RP": "registro"}, "S": {}}
TIPO_PADRAO = {"H": "ponto_agua", "S": "ponto_esgoto"}
# no esgoto, ralo e caixa sifonada não estão na legenda de alturas: são escritos ao lado do símbolo ("CS100")
SIMBOLOS = {"S": {"CS": ("caixa_sifonada", "Caixa sifonada"), "RS": ("ralo", "Ralo sifonado"), "RALO": ("ralo", "Ralo")}}
RE_SIMBOLO = re.compile(r"^(CS|RS|RALO)\d*$")
# o "h = 295 cm" das plantas é a altura do tubo (no forro), não a do ponto: a altura do ponto vem só da legenda
# fixo: trocar muda o id de todo registro já feito nos detalhes
ESPACO_DOS_REGISTROS = uuid.UUID("6b1d6a52-8e0c-5d3e-9a57-0d7a3f2c9e41")
VISTAS = {"planta": "planta", "iso": "isométrico", "detalhe": "detalhe"}


class ErroDetalheHidro(Exception):
    pass


# ---------------------------------------------------------------------------
# Parte pura (sem PDF)
# ---------------------------------------------------------------------------

def normalizar(texto: str) -> str:
    """"Coz.gourmet" -> "COZ GOURMET"; "Área  Comum" -> "AREA COMUM"."""
    s = "".join(c for c in unicodedata.normalize("NFD", texto or "") if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^A-Za-z0-9]+", " ", s).strip().upper()
    return re.sub(r"\s+", " ", s)


RE_CODIGO = re.compile(r"^([HS])(\d{2})(?:-(\d+))?$")


def ler_titulo(texto: str) -> dict | None:
    """Título de vista -> {"pavimento", "comodo", "codigo", "letra", "parte"}; detalhe sem cômodo ->
    {"generico": texto}; outro texto -> None.

    "ÁREA COMUM - PILOTIS - PNE 1 - H01"  -> pavimento PILOTIS, comodo PNE 1, codigo H01
    "TERREO COMERCIAL - GUARITA - S01"     -> pavimento TERREO COMERCIAL, comodo GUARITA
    "ÁREA COMUM - PILOTIS - WC - H01-2"    -> parte 2 (o segundo isométrico do mesmo cômodo)
    """
    t = re.sub(r"\s+", " ", (texto or "").strip())
    if not t:
        return None
    n = normalizar(t)
    if n.startswith("DET ") or n.startswith("DETALHE"):
        return {"generico": t}
    partes = [p.strip() for p in re.split(r"\s+-\s+", t) if p.strip()]
    if len(partes) < 3:
        return None
    m = RE_CODIGO.match(normalizar(partes[-1]).replace(" ", "-"))
    if not m:
        return None
    resto = partes[:-1]
    if normalizar(resto[0]) == "AREA COMUM":
        resto = resto[1:]
    if len(resto) < 2:
        return None
    return {"pavimento": normalizar(resto[0]), "comodo": " - ".join(resto[1:]), "letra": m.group(1),
            "codigo": f"{m.group(1)}{m.group(2)}", "parte": int(m.group(3)) if m.group(3) else None}


def chave(letra: str, pavimento: str, comodo: str, vista: str, n: int) -> str:
    """Nome seguro do recorte no pacote (pacote.CHAVE_SEGURA): "H_PILOTIS_PNE_1_planta1"."""
    base = f"{letra}_{normalizar(pavimento)}_{normalizar(comodo)}_{vista}{n}".replace(" ", "_")
    return re.sub(r"[^A-Za-z0-9_-]", "_", base)[:120]


def _comodo(texto: str) -> str:
    """O nome do cômodo para comparar: normalizado e sem zero à esquerda ("CASA 01" = "Casa 1")."""
    return re.sub(r"\b0+(\d)", r"\1", normalizar(texto))


def ligar(vistas: list[dict], ambientes: list[dict], pavimentos: list[str], manual: dict | None = None) -> dict:
    """Liga cada vista ao(s) ambiente(s). vistas: [{"titulo": ler_titulo(...), ...}]; ambientes: os "A" da planta
    ({"nome", "comodo"}). Devolve {"por_ambiente": {nome: [vista...]}, "pendencias": [...], "outro_pavimento": n,
    "genericos": [texto...], "ligadas": {comodo do título: [nomes]}}."""
    pavs = {normalizar(p) for p in pavimentos}
    manual = {_comodo(k): ([v] if isinstance(v, str) else list(v)) for k, v in (manual or {}).items()}
    nomes = {a["nome"] for a in ambientes}
    for k, alvos in manual.items():
        fora = [x for x in alvos if x not in nomes]
        if fora:
            raise ErroDetalheHidro(f"\"ligar\": {k} aponta para ambiente que a planta não tem ({', '.join(fora)})")
    por_comodo: dict[str, list[str]] = {}
    for a in ambientes:
        if a.get("comodo"):
            por_comodo.setdefault(_comodo(a["comodo"]), []).append(a["nome"])
    saida = {"por_ambiente": {}, "pendencias": [], "outro_pavimento": 0, "genericos": [], "ligadas": {}}
    vistos_pend = set()
    for v in vistas:
        t = v["titulo"]
        if "generico" in t:
            if t["generico"] not in saida["genericos"]:
                saida["genericos"].append(t["generico"])
            continue
        if t["pavimento"] not in pavs:
            saida["outro_pavimento"] += 1
            continue
        c = _comodo(t["comodo"])
        alvos = manual.get(c) or por_comodo.get(c) or []
        motivo = None
        if not alvos:
            # "WC 1", "WC SETOR B" -> "WC"; sem igual, os que começam com a mesma palavra ("VESTIARIO 1" ->
            # "Vestiário Masc.")
            base = re.sub(r"\s+(SETOR\s+\w+|\d+)$", "", c)
            iguais = por_comodo.get(base) or sorted(n for k, ns in por_comodo.items()
                                                    if k.split(" ")[0] == base.split(" ")[0] for n in ns)
            if len(iguais) == 1:
                motivo = f"o título não bate com a planta, que tem um só parecido: confirme {iguais[0]}"
            elif iguais:
                motivo = f"nome repetido na planta: escolha entre {', '.join(sorted(iguais))}"
            else:
                motivo = "a planta de ambientes não tem esse cômodo"
        elif len(alvos) > 1 and c not in manual:
            motivo = f"nome repetido na planta: escolha entre {', '.join(sorted(alvos))}"
        if motivo:
            if c not in vistos_pend:
                vistos_pend.add(c)
                saida["pendencias"].append({"comodo": t["comodo"], "motivo": motivo})
            continue
        saida["ligadas"].setdefault(t["comodo"], sorted(alvos))
        for nome in alvos:
            saida["por_ambiente"].setdefault(nome, []).append(v)
    return saida


def id_do_registro(obra: str, pavimento: str, ambiente: str, ponto: str) -> str:
    """O barra_id do registro de um ponto do detalhe num cômodo. O desenho é um só para os cômodos iguais, o
    registro é de cada um (o OK do ponto no WC 1 não marca o WC 2). Só o pipeline calcula, e grava no ambiente
    ("pontos_detalhe"). Sai do nome do ambiente e não do id dele: o --so-gerar (ids locais) e a publicação
    direta (ids do servidor) dão o mesmo id, e republicar não muda."""
    return str(uuid.uuid5(ESPACO_DOS_REGISTROS, f"{obra}|{pavimento}|{ambiente}|{ponto}"))


def pontos_do_ambiente(obra: str, pavimento: str, ambiente: str, detalhes: list[dict]) -> dict[str, str]:
    """{id do ponto no detalhe: barra_id} de todos os pontos dos detalhes do cômodo."""
    saida = {}
    for d in detalhes:
        for pid in (d.get("pontos") or {}):
            saida[pid] = id_do_registro(obra, pavimento, ambiente, pid)
    return saida


def linha_da_legenda(palavras: list[str]) -> tuple[str, str, int | None] | None:
    """Uma linha da legenda de alturas: ["LV", "LAVATÓRIO", "|", "JOELHO", "60", "cm"] -> ("LV", "Lavatório", 60).
    Sem altura em cm (só "PISO"): altura None."""
    if len(palavras) < 2 or not re.fullmatch(r"[A-Z]{2,4}", palavras[0]):
        return None
    sigla, resto = palavras[0], palavras[1:]
    nome = []
    for w in resto:
        if w.startswith("|"):
            break
        nome.append(w.rstrip("|"))
        if w.endswith("|"):
            break
    nome_txt = " ".join(x for x in nome if x).strip()
    nome_txt = re.sub(r"\s+\d+\s*cm$", "", nome_txt, flags=re.I)  # "Misturador monocomando 110 cm" (sem "|")
    if not nome_txt:
        return None
    altura = None
    if len(resto) >= 2 and resto[-1].lower().startswith("cm") and re.fullmatch(r"\d+", resto[-2]):
        altura = int(resto[-2])
    else:
        for i, w in enumerate(resto[:-1]):
            if re.fullmatch(r"\d+", w) and resto[i + 1].lower().startswith("cm"):
                altura = int(w)
                break
    return sigla, nome_txt[:1].upper() + nome_txt[1:].lower(), altura


def legenda_de_alturas(palavras) -> dict[str, dict]:
    """A legenda de alturas da prancha (as palavras de page.get_text("words")) -> {sigla: {"nome", "altura_cm"}}.
    Sigla que aparece duas vezes com alturas diferentes (registro alto e baixo) fica sem altura."""
    cab = [w for w in palavras if w[4].upper() == "ALTURAS"]
    if not cab:
        return {}
    c = cab[0]
    linhas: dict[int, list] = {}
    for w in palavras:
        if c[3] < w[1] < c[3] + 400 and c[0] - 300 < w[0] < c[2] + 400:
            linhas.setdefault(round((w[1] + w[3]) / 4), []).append(w)
    saida: dict[str, dict] = {}
    for k in sorted(linhas):
        lida = linha_da_legenda([w[4] for w in sorted(linhas[k], key=lambda w: w[0])])
        if not lida:
            continue
        sigla, nome, altura = lida
        if sigla in saida:
            if saida[sigla]["altura_cm"] != altura:
                saida[sigla]["altura_cm"] = None
            continue
        saida[sigla] = {"nome": nome, "altura_cm": altura}
    return saida


def pontos_da_vista(palavras, clip, escala: float, letra: str, legenda: dict[str, dict]) -> dict[str, dict]:
    """Os pontos da planta ampliada: cada sigla da legenda (e, no esgoto, cada ralo e caixa sifonada) escrita
    dentro do recorte, em pixels da imagem do recorte (a mesma escala do render). Formato do PontoPacote do app,
    mais "altura_cm" (só para mostrar, da legenda). O id do ponto sai da letra, da sigla e da posição na prancha
    (fixo enquanto o desenho não muda)."""
    x0, y0, x1, y1 = clip
    saida: dict[str, dict] = {}
    for w in palavras:
        txt = w[4].strip()
        cx, cy = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2
        if not (x0 <= cx <= x1 and y0 <= cy <= y1):
            continue
        if txt in legenda:
            sigla, tipo, nome = txt, TIPO_DA_SIGLA[letra].get(txt, TIPO_PADRAO[letra]), legenda[txt]["nome"]
            altura = legenda[txt]["altura_cm"]
        else:
            m = RE_SIMBOLO.match(txt)
            if not m or m.group(1) not in SIMBOLOS.get(letra, {}):
                continue
            sigla = m.group(1)
            tipo, nome = SIMBOLOS[letra][sigla]
            altura = None
        p = {"disciplina": DISCIPLINA[letra], "tipo": tipo, "nome": f"{sigla} · {nome}",
             "ponto": [round((cx - x0) * escala, 1), round((cy - y0) * escala, 1)]}
        if altura is not None:
            p["altura_cm"] = altura
        saida[f"{letra}-{sigla}-{int(cx)}-{int(cy)}"] = p
    return saida


# ---------------------------------------------------------------------------
# Recorte (PDF; precisa de pymupdf e pillow)
# ---------------------------------------------------------------------------

def _caixas_de_desenho(page, zonas):
    """Caixas (x0, y0, x1, y1) dos traços e das palavras da folha, fora das zonas da coluna da direita e da moldura."""
    w, h = page.rect.width, page.rect.height
    caixas = []
    for d in page.get_drawings():
        r = d.get("rect")
        if r is None or (r.width == 0 and r.height == 0):
            continue
        if r.width > 0.5 * w or r.height > 0.5 * h:  # moldura da folha, linhas de corte
            continue
        c = (r.x0, r.y0, r.x1, r.y1)
        if not _na_borda(c, w, h) and not em_zona(c, zonas):
            caixas.append(c)
    for x0, y0, x1, y1, *_ in page.get_text("words"):
        c = (x0, y0, x1, y1)
        if not _na_borda(c, w, h) and not em_zona(c, zonas):
            caixas.append(c)
    return caixas


def _na_borda(c, w: float, h: float) -> bool:
    return c[0] < BORDA_PT or c[1] < BORDA_PT or c[2] > w - BORDA_PT or c[3] > h - BORDA_PT


def em_zona(c, zonas) -> bool:
    """O centro da caixa cai numa das zonas excluídas."""
    cx, cy = (c[0] + c[2]) / 2, (c[1] + c[3]) / 2
    return any(z[0] <= cx <= z[2] and z[1] <= cy <= z[3] for z in zonas)


def _faixa_do_cabecalho(cinza, z: float, bb) -> tuple[float, float, float, float] | None:
    """A faixa escura atrás de um cabeçalho, medida na imagem da folha (nas pranchas lidas a faixa é imagem, não
    traço): a partir das bordas do texto, anda para fora enquanto o pixel é escuro."""
    alt, larg = cinza.shape
    yc = int((bb[1] + bb[3]) / 2 * z)
    if not 0 <= yc < alt:
        return None

    def escuro(x, y):
        return 0 <= x < larg and 0 <= y < alt and cinza[y, x] < ESCURO

    xa, xb = int(bb[0] * z) - 2, int(bb[2] * z) + 2
    if not (escuro(xa, yc) and escuro(xb, yc)):
        return None
    while escuro(xa - 1, yc):
        xa -= 1
    while escuro(xb + 1, yc):
        xb += 1
    ya = yb = yc
    while escuro(int(bb[0] * z) - 2, ya - 1):
        ya -= 1
    while escuro(int(bb[0] * z) - 2, yb + 1):
        yb += 1
    # duas faixas encostadas (planta-chave e legenda) viram uma: o texto é centrado na faixa, então ela vai até
    # a mesma distância dos dois lados do centro do texto
    cx = (bb[0] + bb[2]) / 2 * z
    meia = min(cx - xa, xb + 1 - cx)
    return ((cx - meia) / z, ya / z, (cx + meia) / z, (yb + 1) / z)


def _fundo_do_painel(cinza, z: float, f) -> tuple[float, float] | None:
    """(fundo, direita) do painel pela moldura dele (traço cinza na imagem): a linha vertical da esquerda desce
    da faixa até o canto de baixo, e a linha de baixo vai até o canto da direita."""
    alt, larg = cinza.shape
    xa, y = int(f[0] * z), int(f[3] * z) + 1
    melhor = None
    for x in range(max(xa - 2, 0), min(xa + 4, larg)):
        yy = y
        while yy < alt and cinza[yy, x] < LINHA:
            yy += 1
        if melhor is None or yy > melhor[1]:
            melhor = (x, yy)
    if melhor is None or melhor[1] - y < 20:
        return None
    x, yf = melhor
    linha = max(range(max(yf - 3, 0), yf), key=lambda r: sum(1 for k in range(x, min(x + 200, larg)) if cinza[r, k] < LINHA))
    xd = x
    while xd + 1 < larg and cinza[linha, xd + 1] < LINHA:
        xd += 1
    return yf / z, (xd + 1) / z


def zonas_excluidas(page) -> list[tuple[float, float, float, float]]:
    """O que não é vista: a coluna da direita inteira (legenda, notas, legenda de alturas e, embaixo, o carimbo)
    e cada painel fora dela (a planta-chave e as notas ficam, em algumas pranchas, mais para o meio da folha).

    Cada cabeçalho tem uma faixa escura atrás, da largura do painel. A coluna é a da faixa mais à direita: dali
    até a borda, a folha toda (o carimbo fica embaixo dela). Os outros painéis vão da faixa até onde o conteúdo
    dele (texto e traço logo abaixo, sem buraco grande) termina."""
    import numpy as np
    import pymupdf as fitz

    w, h = page.rect.width, page.rect.height
    cabecalhos = []
    for b in page.get_text("dict")["blocks"]:
        for ln in b.get("lines", []):
            txt = " ".join(s["text"] for s in ln["spans"]).strip().upper()
            if any(txt == c or txt.startswith(c + " ") for c in CABECALHOS_DA_DIREITA):
                cabecalhos.append(tuple(ln["bbox"]))
    if not cabecalhos:
        return []
    z = 0.5
    pix = page.get_pixmap(matrix=fitz.Matrix(z, z), colorspace=fitz.csGRAY, alpha=False, annots=False)
    cinza = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
    faixas = []
    for bb in set(cabecalhos):
        f = _faixa_do_cabecalho(cinza, z, bb)
        faixas.append(f if f and f[2] - f[0] > bb[2] - bb[0] else (bb[0] - 200, bb[1] - 4, bb[2] + 200, bb[3] + 4))
    direita = max(f[2] for f in faixas)
    x_coluna = max(f[0] for f in faixas if f[2] >= direita - 20)
    zonas = [(x_coluna - 5, 0.0, w, h)]
    conteudo = [(x0, y0, x1, y1) for x0, y0, x1, y1, *_ in page.get_text("words")]
    conteudo += [(d["rect"].x0, d["rect"].y0, d["rect"].x1, d["rect"].y1) for d in page.get_drawings()
                 if d.get("rect") is not None and d["rect"].width < 0.5 * w and d["rect"].height < 0.5 * h]
    for f in faixas:
        if f[0] >= x_coluna - 50:
            continue  # já dentro da coluna
        moldura = _fundo_do_painel(cinza, z, f)
        if moldura:
            fundo, direita_painel = moldura
            zonas.append((f[0] - 5, f[1] - 5, max(f[2], direita_painel) + 5, fundo + 5))
            continue
        fundo = max(f[3], f[1] + 0.6 * (f[2] - f[0]))  # sem moldura: o conteúdo logo abaixo, sem buraco grande
        abaixo = sorted((c for c in conteudo if f[0] <= (c[0] + c[2]) / 2 <= f[2] and c[1] >= f[3] - 2), key=lambda c: c[1])
        for c in abaixo:
            if c[1] - fundo > BURACO_PT:
                break
            fundo = max(fundo, c[3])
        zonas.append((f[0] - 5, f[1] - 5, f[2] + 5, fundo + 10))
    return zonas


def titulos_da_pagina(page, zonas) -> list[dict]:
    """Os títulos de vista da folha, com a caixa e a vista (planta, iso ou detalhe)."""
    spans = []
    for b in page.get_text("dict")["blocks"]:
        for ln in b.get("lines", []):
            for s in ln["spans"]:
                if s["text"].strip():
                    spans.append((s["size"], tuple(s["bbox"]), s["text"].strip()))
    saida = []
    for corpo, bb, txt in spans:
        if corpo < CORPO_TITULO or em_zona(bb, zonas):
            continue
        t = ler_titulo(txt)
        if not t:
            continue
        # a escala logo abaixo do título diz a vista
        vista = "iso"
        for c2, bb2, txt2 in spans:
            if c2 < CORPO_TITULO and -5 <= bb2[1] - bb[3] < 30 and abs(bb2[0] - bb[0]) < 40:
                n2 = normalizar(txt2)
                if re.fullmatch(r"1 \d+", n2):
                    vista = "planta"
                elif n2 == "SEM ESCALA":
                    vista = "detalhe"
        if "generico" in t:
            vista = "detalhe"
        saida.append({"titulo": t, "texto": txt, "caixa": bb, "vista": vista})
    return saida


def agrupar(caixas, titulos: list[dict]) -> list[list[tuple]]:
    """Cada caixa vai para o título logo abaixo dela: o título tem de estar abaixo (o topo dele abaixo do fundo
    da caixa, com folga) e, entre os candidatos, ganha o de menor custo: a distância vertical somada à
    horizontal até a faixa do título (o desenho fica em cima e um pouco à direita do título)."""
    grupos = [[] for _ in titulos]
    for c in caixas:
        cx = (c[0] + c[2]) / 2
        melhor, custo_min = None, None
        for i, t in enumerate(titulos):
            x0, y0, x1, y1 = t["caixa"]
            if c[1] >= y0 - 2 and c[3] <= y1 + 2:  # o próprio título (ou texto na mesma linha)
                dy = 0.0
            elif c[3] <= y0 + 4:
                dy = y0 - c[3]
            else:
                continue
            # faixa da vista: do começo do título até um pouco além do fim dele
            ini, fim = x0 - 120, max(x1, x0 + 300) + 120
            dx = 0.0 if ini <= cx <= fim else min(abs(cx - ini), abs(cx - fim))
            custo = dy + 3 * dx
            if custo_min is None or custo < custo_min:
                melhor, custo_min = i, custo
        if melhor is not None and custo_min <= DISTANCIA_MAXIMA_PT:
            grupos[melhor].append(c)
    # entre dois títulos, um em cima do outro, o de baixo não pode pegar o que está acima do de cima
    for i, t in enumerate(titulos):
        acima = [u["caixa"][3] for j, u in enumerate(titulos) if j != i and u["caixa"][3] < t["caixa"][1]
                 and not (u["caixa"][0] > t["caixa"][0] + 400 or u["caixa"][0] + 400 < t["caixa"][0])]
        if acima:
            teto = max(acima) + 20  # a linha da escala do título de cima
            grupos[i] = [c for c in grupos[i] if c[1] >= teto]
    return grupos


def caixa_do_grupo(grupo, titulo_caixa) -> tuple[float, float, float, float] | None:
    if not grupo:
        return None
    x0 = min(min(c[0] for c in grupo), titulo_caixa[0])
    y0 = min(c[1] for c in grupo)
    x1 = max(max(c[2] for c in grupo), titulo_caixa[2])
    y1 = max(max(c[3] for c in grupo), titulo_caixa[3])
    fx, fy = FOLGA * (x1 - x0), FOLGA * (y1 - y0)
    return (x0 - MARGEM_PT - fx, y0 - MARGEM_PT - fy, x1 + MARGEM_PT + fx, y1 + MARGEM_PT)


def separar_vizinhas(clips: list[list[float]]) -> None:
    """Duas caixas que se sobrepõem (a cota de uma vista chega na vizinha) são cortadas no meio da sobreposição,
    na direção em que as duas estão lado a lado. Muda a lista no lugar."""
    for _ in range(3):
        mudou = False
        for i in range(len(clips)):
            for j in range(i + 1, len(clips)):
                a, b = clips[i], clips[j]
                sx = min(a[2], b[2]) - max(a[0], b[0])
                sy = min(a[3], b[3]) - max(a[1], b[1])
                if sx <= 0 or sy <= 0:
                    continue
                cax, cay, cbx, cby = (a[0] + a[2]) / 2, (a[1] + a[3]) / 2, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                if abs(cax - cbx) >= abs(cay - cby):
                    esq, dir_ = (a, b) if cax < cbx else (b, a)
                    meio = (max(a[0], b[0]) + min(a[2], b[2])) / 2
                    esq[2], dir_[0] = meio, meio
                else:
                    cima, baixo = (a, b) if cay < cby else (b, a)
                    meio = (max(a[1], b[1]) + min(a[3], b[3])) / 2
                    cima[3], baixo[1] = meio, meio
                mudou = True
        if not mudou:
            return


def abrir(caminho: str):
    """(doc, página) em pé. As pranchas de esgoto das casas vêm com o desenho deitado e "/Rotate 90": o texto e os
    traços saem deitados e a coluna da direita vira a de cima. Então a página é redesenhada já girada numa folha
    nova (só na memória), e tudo (títulos, grupos, recorte) fica nas coordenadas da folha em pé."""
    import pymupdf as fitz

    doc = fitz.open(caminho)
    page = doc[0]
    if not page.rotation:
        return doc, page
    giro = page.rotation
    w, h = page.rect.width, page.rect.height
    page.set_rotation(0)
    novo = fitz.open()
    folha = novo.new_page(width=w, height=h)
    folha.show_pdf_page(folha.rect, doc, 0, rotate=-giro)
    doc.close()
    return novo, folha


def ler_prancha(caminho: str) -> list[dict]:
    """As vistas de uma prancha: [{"titulo", "texto", "vista", "clip", "prancha", "siglas"}]."""
    import pymupdf as fitz

    doc, page = abrir(caminho)
    zonas = zonas_excluidas(page)
    titulos = titulos_da_pagina(page, zonas)
    caixas = _caixas_de_desenho(page, zonas)
    grupos = agrupar(caixas, titulos)
    pares = [(t, caixa_do_grupo(g, t["caixa"])) for t, g in zip(titulos, grupos)]
    pares = [(t, [max(c[0], 0), max(c[1], 0), min(c[2], page.rect.width), min(c[3], page.rect.height)]) for t, c in pares if c]
    separar_vizinhas([c for _, c in pares] + [list(z) for z in zonas])
    vistas = []
    for t, clip in pares:
        if (clip[2] - clip[0]) < 50 or (clip[3] - clip[1]) < 50:
            continue
        vistas.append({**t, "clip": tuple(clip), "prancha": pathlib.Path(caminho).stem, "arquivo": caminho})
    palavras = page.get_text("words")
    legenda = legenda_de_alturas(palavras)
    for v in vistas:
        c = v["clip"]
        v["legenda"] = legenda
        v["palavras"] = [w[:5] for w in palavras if c[0] <= w[0] <= c[2] and c[1] <= w[1] <= c[3]]
    doc.close()
    return vistas


def render(caminho: str, clip, escala: float = ESCALA_IMG, qualidade: int = QUALIDADE) -> bytes:
    import pymupdf as fitz

    from modulacao import render_cor

    doc, page = abrir(caminho)
    try:
        return render_cor(page, fitz.Rect(*clip), escala, qualidade)
    finally:
        doc.close()


def tamanho_da_imagem(img: bytes) -> list[int]:
    import io

    from PIL import Image

    with Image.open(io.BytesIO(img)) as im:
        return [im.width, im.height]


def _arquivos(pranchas, raiz: pathlib.Path | None = None) -> list[str]:
    if isinstance(pranchas, str):
        pranchas = [pranchas]
    saida = []
    for p in pranchas or []:
        achados = sorted(glob.glob(str((raiz / p) if raiz and not pathlib.Path(p).is_absolute() else p)))
        saida.extend(achados or ([p] if pathlib.Path(p).exists() else []))
    return saida


def ler(cfg: dict, ambientes: list[dict], nome_da_prancha=lambda p: p) -> tuple[dict[str, list[dict]], dict]:
    """(projetos_a, relatório): projetos_a no formato de ambientes.ler_planta (nome do ambiente -> [detalhe]),
    com os recortes compartilhados entre os cômodos iguais (mesma chave, uma imagem no pacote)."""
    if not isinstance(cfg, dict):
        raise ErroDetalheHidro("\"detalhes_hidro\" tem que ser um objeto")
    arquivos = _arquivos(cfg.get("pranchas"))
    if not arquivos:
        raise ErroDetalheHidro("\"detalhes_hidro\" sem prancha nenhuma (confira \"pranchas\")")
    pavs = cfg.get("pavimento_no_titulo")
    if isinstance(pavs, str):
        pavs = [pavs]
    if not pavs:
        raise ErroDetalheHidro("\"detalhes_hidro\": diga \"pavimento_no_titulo\" (como o pavimento aparece no título)")
    fichas = cfg.get("fichas") or {}
    if not isinstance(fichas, dict) or not all(k in NOMES and isinstance(v, list) for k, v in fichas.items()):
        raise ErroDetalheHidro("\"detalhes_hidro\": \"fichas\" é {\"H\": [códigos], \"S\": [códigos]}")
    escala = float(cfg.get("escala_img") or ESCALA_IMG)
    # o isométrico é só para ver: pode ir em resolução menor que a planta ampliada (onde se clica)
    escala_iso = float(cfg.get("escala_iso") or escala)
    vistas = []
    for a in arquivos:
        vistas.extend(ler_prancha(a))
    lig = ligar(vistas, ambientes, pavs, cfg.get("ligar"))
    # numera as vistas de cada cômodo (planta1, iso1, iso2...) e recorta cada uma uma vez só
    chaves: dict[int, str] = {}
    contagem: dict[tuple, int] = {}
    imagens: dict[str, dict] = {}
    for vs in lig["por_ambiente"].values():
        for v in vs:
            if id(v) in chaves:
                continue
            t = v["titulo"]
            k = (t["letra"], t["pavimento"], normalizar(t["comodo"]), v["vista"])
            contagem[k] = contagem.get(k, 0) + 1
            ch = chave(t["letra"], t["pavimento"], t["comodo"], v["vista"], contagem[k])
            chaves[id(v)] = ch
            esc = escala if v["vista"] == "planta" else escala_iso
            img = render(v["arquivo"], v["clip"], esc)
            nome_vista = VISTAS[v["vista"]] + (f" {contagem[k]}" if contagem[k] > 1 else "")
            d = {"chave": ch, "titulo": f"{NOMES[t['letra']]} · {t['comodo'].title()} · {nome_vista}",
                 "prancha": nome_da_prancha(v["prancha"]), "img": img, "aco": None,
                 "tamanho": tamanho_da_imagem(img)}
            if v["vista"] == "planta":
                pts = pontos_da_vista(v.get("palavras") or [], v["clip"], esc, t["letra"], v.get("legenda") or {})
                if pts:
                    d["pontos"] = pts
            if fichas.get(t["letra"]):
                d["fichas"] = list(fichas[t["letra"]])
            imagens[ch] = d
    projetos_a = {nome: [imagens[chaves[id(v)]] for v in vs] for nome, vs in lig["por_ambiente"].items()}
    kb = round(sum(len(d["img"]) for d in imagens.values()) / 1024)
    rel = {"pranchas": len(arquivos), "vistas": len(vistas), "recortes": len(imagens), "kb": kb,
           "pontos": sum(len(d.get("pontos") or {}) for d in imagens.values()),
           "ambientes_com_detalhe": len(projetos_a), "ligadas": lig["ligadas"], "pendencias": lig["pendencias"],
           "outro_pavimento": lig["outro_pavimento"], "genericos": lig["genericos"]}
    return projetos_a, rel
