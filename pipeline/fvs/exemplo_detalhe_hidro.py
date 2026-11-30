"""Pacote de exemplo do detalhe hidrossanitário (Obra Exemplo, EXE, fictício; 29/11/2026, frente 20).

Para os testes de tela da FVS (planta de ambientes com o recorte do banheiro e os pontos clicáveis). Monta duas
pranchas fictícias (água H e esgoto S), lê com detalhe_hidro.ler, como na obra, e grava a planta de ambientes de
três cômodos: AC-01 (Coz. Gourmet) e AC-02 e AC-03 (dois "Wc" com o mesmo desenho, "WC 1" ligado à mão aos dois).
O formato está em docs/modulos/7_instalacoes_detalhe_hidro.md ("Formato no pacote").

    py pipeline/fvs/exemplo_detalhe_hidro.py [pasta]
       padrão: pipeline/testes/exemplos/detalhe_hidro_exe  (grava Ambientes/manifest.json e Ambientes/pacote.bin)

As fichas de exemplo com o item dos pontos ("pontos": "hidro" / "sanitario") ficam em
pipeline/fvs/fichas_detalhe_hidro.exemplo.json.
"""
from __future__ import annotations

import io
import pathlib
import sys
import tempfile
import uuid

AQUI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
sys.path.insert(0, str(AQUI.parent))

import detalhe_hidro  # noqa: E402

PASTA_PADRAO = AQUI.parent / "testes" / "exemplos" / "detalhe_hidro_exe"
ESPACO = uuid.UUID("0b7f1d2e-4c3a-5e6f-8a9b-1c2d3e4f5a6b")  # só do exemplo
OBRA, PAVIMENTO = "EXE", "Térreo"
FICHAS = {"H": ["EXE-PVS-HID"], "S": ["EXE-PVS-ESG"]}

LEGENDA_DE_ALTURAS = {
    "H": ["PEÇA ALTURA", "LV LAVATÓRIO | JOELHO 60 cm", "RG REGISTRO DE GAVETA | ALTO 180 cm",
          "RG REGISTRO DE GAVETA | BAIXO 40 cm", "VS VASO SANITÁRIO PISO"],
    "S": ["PEÇA ALTURA", "LV LAVATÓRIO | 50 cm", "PIA PIA DA COZINHA | 50 cm", "VS VASO SANITÁRIO PISO"],
}
SIGLAS = {"H": ("LV", "RG"), "S": ("LV", "CS100")}


def prancha_exe(caminho, letra: str = "H") -> None:
    """Prancha de detalhe de exemplo (EXE), 2000 x 800 pt: dois cômodos com planta (1 : 25) e isométrico, um
    detalhe sem cômodo, a coluna da direita (faixas escuras com LEGENDA, LEGENDA DE ALTURAS e PLANTA-CHAVE) e o
    carimbo. Em cada vista, um tubo com duas siglas da legenda (água: LV e RG; esgoto: LV e a caixa sifonada)."""
    import pymupdf

    doc = pymupdf.open()
    pg = doc.new_page(width=2000, height=800)
    azul = (0, 0.6, 0.9)
    s1, s2 = SIGLAS[letra]

    def vista_(x, y, titulo, escala=True):
        # o desenho fica em cima do título: uma caixa (parede) e um "tubo" com a sigla da peça
        pg.draw_rect(pymupdf.Rect(x, y - 200, x + 220, y - 30), color=(0.5, 0.5, 0.5), width=1)
        pg.draw_line(pymupdf.Point(x + 20, y - 60), pymupdf.Point(x + 200, y - 180), color=azul, width=2)
        pg.insert_text(pymupdf.Point(x + 205, y - 182), s1, fontsize=6)
        pg.insert_text(pymupdf.Point(x + 30, y - 100), s2, fontsize=6)
        pg.insert_text(pymupdf.Point(x, y), titulo, fontsize=24)
        if escala:
            pg.insert_text(pymupdf.Point(x, y + 20), "1 : 25", fontsize=12)

    c = f"{letra}01"
    vista_(60, 300, f"ÁREA COMUM - TÉRREO - COZ GOURMET - {c}")
    vista_(60, 650, f"ÁREA COMUM - TÉRREO - COZ GOURMET - {c}", escala=False)
    vista_(800, 300, f"ÁREA COMUM - TÉRREO - WC 1 - {c}")
    vista_(800, 650, f"ÁREA COMUM - TÉRREO - WC 1 - {c}", escala=False)
    pg.draw_rect(pymupdf.Rect(1300, 560, 1400, 720), color=(0.5, 0.5, 0.5), width=1)
    pg.insert_text(pymupdf.Point(1300, 750), "DETALHE CHUVEIRO AF", fontsize=24)
    # coluna da direita: faixa escura atrás de cada cabeçalho, texto miúdo embaixo, carimbo no pé
    for y, txt in ((50, "LEGENDA"), (250, "LEGENDA DE ALTURAS"), (450, "PLANTA-CHAVE")):
        pg.draw_rect(pymupdf.Rect(1700, y, 1900, y + 24), color=None, fill=(0.3, 0.3, 0.3))
        larg = pymupdf.get_text_length(txt, fontsize=12)  # o cabeçalho é centrado na faixa, como nas pranchas
        pg.insert_text(pymupdf.Point(1800 - larg / 2, y + 17), txt, fontsize=12, color=(1, 1, 1))
        linhas = LEGENDA_DE_ALTURAS[letra] if "ALTURAS" in txt else ["TUBULAÇÃO ÁGUA FRIA"] * 5
        for k, linha in enumerate(linhas):
            pg.insert_text(pymupdf.Point(1705, y + 40 + 14 * k), linha, fontsize=7)
    pg.insert_text(pymupdf.Point(1705, 740), "CONSTRUTORA EXEMPLO", fontsize=14)
    doc.save(caminho)


def _id(texto: str) -> str:
    return str(uuid.uuid5(ESPACO, texto))


def _tile_branco() -> bytes:
    from PIL import Image

    saida = io.BytesIO()
    Image.new("RGB", (512, 512), "white").save(saida, "WEBP", quality=60)
    return saida.getvalue()


def montar() -> tuple[bytes, bytes, dict]:
    """(manifest, pacote.bin, relatório do detalhe_hidro.ler)."""
    import pacote
    import publicar_planta

    with tempfile.TemporaryDirectory() as d:
        pranchas = []
        for letra, numero in (("H", "200"), ("S", "400")):
            sigla = "HI" if letra == "H" else "SA"
            caminho = str(pathlib.Path(d) / f"EXE.{sigla}.LO.{numero}.DETARCOMUM-R00.pdf")
            prancha_exe(caminho, letra)
            pranchas.append(caminho)
        ambs = [{"nome": "AC-01", "comodo": "Coz. Gourmet"}, {"nome": "AC-02", "comodo": "Wc"},
                {"nome": "AC-03", "comodo": "Wc"}]
        cfg = {"pranchas": pranchas, "pavimento_no_titulo": PAVIMENTO, "fichas": FICHAS, "escala_img": 1.5,
               "escala_iso": 1.0, "ligar": {"WC 1": ["AC-02", "AC-03"]}}
        proj, rel = detalhe_hidro.ler(cfg, ambs)

    def a(amb, x0):
        return {"tipo": "A", "nome": amb["nome"], "secao": "4,0 m²", "grupo": "Área comum", "comodo": amb["comodo"],
                "rotulo": [x0 + 20, 40, x0 + 80, 60], "polys": [[[x0, 0], [x0 + 100, 0], [x0 + 100, 100], [x0, 100]]]}

    forma = {"prancha": "EXE.AR.EX.003-R00", "revisao": "R00", "largura": 300, "altura": 100, "tile": 512, "niveis": [0],
             "tiles": {"0/0/0": _tile_branco()}, "trecho": "Ambientes", "disciplina": "arquitetura",
             "pecas": [a(amb, 100 * k) for k, amb in enumerate(ambs)]}
    ids = {(p["tipo"], p["nome"]): _id(f"elemento|{p['nome']}") for p in forma["pecas"]}
    cab = {"planta_id": _id("planta|Ambientes"), "obra": OBRA, "pavimento": PAVIMENTO, "trecho": "Ambientes"}
    man, binario, _ = publicar_planta.montar_trecho(forma, {"A_projetos": proj}, ids, cab)
    pacote.ler(man, binario)  # confere
    return man, binario, rel


def gravar(pasta: pathlib.Path) -> pathlib.Path:
    man, binario, _ = montar()
    destino = pathlib.Path(pasta) / "Ambientes"
    destino.mkdir(parents=True, exist_ok=True)
    (destino / "manifest.json").write_bytes(man)
    (destino / "pacote.bin").write_bytes(binario)
    return destino


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    destino = gravar(pathlib.Path(argv[0]) if argv else PASTA_PADRAO)
    print(f"Pacote de exemplo em {destino}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
