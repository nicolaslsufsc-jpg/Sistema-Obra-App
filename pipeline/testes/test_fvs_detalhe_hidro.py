"""Detalhe hidrossanitário do cômodo (pipeline/fvs/detalhe_hidro.py, 29/11/2026): título da vista, ligação ao
cômodo (pelo nome, pela mão, pendência), recorte por grupo e a prancha inteira de uma obra fictícia EXE, montada
no teste (duas vistas por cômodo, coluna da direita com faixas escuras e carimbo, um detalhe sem cômodo)."""

from __future__ import annotations

import pathlib
import sys
import tempfile
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "pipeline" / "fvs"))

import detalhe_hidro as dh  # noqa: E402
import pacote  # noqa: E402
import exemplo_detalhe_hidro as ex  # noqa: E402


def _falta_para_ler_pdf():
    """No GitHub os scripts rodam sem numpy (e pode faltar o pymupdf): os testes que leem PDF pulam."""
    try:
        import numpy  # noqa: F401
        import PIL  # noqa: F401
        import pymupdf  # noqa: F401
    except ImportError as e:
        return e.name or str(e)
    return None


FALTA = _falta_para_ler_pdf()
LE_PDF = unittest.skipIf(FALTA, f"ler a prancha precisa de {FALTA}")


class TestTitulo(unittest.TestCase):
    def test_area_comum(self):
        t = dh.ler_titulo("ÁREA COMUM - TÉRREO - PNE 1 - H01")
        self.assertEqual((t["pavimento"], t["comodo"], t["codigo"], t["letra"], t["parte"]), ("TERREO", "PNE 1", "H01", "H", None))

    def test_outro_pavimento_sem_area_comum(self):
        t = dh.ler_titulo("TERREO COMERCIAL - GUARITA - S01")
        self.assertEqual((t["pavimento"], t["comodo"], t["letra"]), ("TERREO COMERCIAL", "GUARITA", "S"))

    def test_segundo_isometrico(self):
        t = dh.ler_titulo("ÁREA COMUM - MEZANINO - MASSAGEM - S01-02")
        self.assertEqual((t["comodo"], t["codigo"], t["parte"]), ("MASSAGEM", "S01", 2))

    def test_detalhe_sem_comodo(self):
        for txt in ("DETALHE CHUVEIRO AF", "DET. BOILER VERTICAL - SETOR E", "DETALHE - VENTILAÇÃO BWC"):
            self.assertIn("generico", dh.ler_titulo(txt), txt)

    def test_outro_texto(self):
        for txt in ("1 : 25", "LEGENDA", "PLANTA-CHAVE", "", "VS", "ÁREA COMUM - TÉRREO"):
            self.assertIsNone(dh.ler_titulo(txt), txt)

    def test_normalizar_e_chave(self):
        self.assertEqual(dh.normalizar(" Coz.gourmet "), "COZ GOURMET")
        self.assertEqual(dh.normalizar("Vestiário  1"), "VESTIARIO 1")
        ch = dh.chave("H", "TÉRREO", "Coz. gourmet", "iso", 2)
        self.assertEqual(ch, "H_TERREO_COZ_GOURMET_iso2")
        self.assertRegex(ch, pacote.CHAVE_SEGURA)


def vista(texto, vista="planta"):
    return {"titulo": dh.ler_titulo(texto), "vista": vista}


AMB = [{"nome": "AC-01", "comodo": "Coz.gourmet"}, {"nome": "AC-02", "comodo": "Wc"}, {"nome": "AC-03", "comodo": "Wc"},
       {"nome": "AC-04", "comodo": "Pne"}, {"nome": "AC-05", "comodo": "Sauna S"}, {"nome": "AC-06"}]


class TestLigar(unittest.TestCase):
    def test_pelo_nome_so_quando_um_ambiente_casa(self):
        vs = [vista("ÁREA COMUM - TÉRREO - COZ GOURMET - H01"), vista("ÁREA COMUM - TÉRREO - COZ GOURMET - H01", "iso"),
              vista("ÁREA COMUM - TÉRREO - SAUNA S - S01")]
        r = dh.ligar(vs, AMB, ["Térreo"])
        self.assertEqual(sorted(r["por_ambiente"]), ["AC-01", "AC-05"])
        self.assertEqual(len(r["por_ambiente"]["AC-01"]), 2)
        self.assertEqual(r["pendencias"], [])

    def test_numerado_e_repetido_vira_pendencia(self):
        vs = [vista("ÁREA COMUM - TÉRREO - WC 1 - H01"), vista("ÁREA COMUM - TÉRREO - WC 1 - H01", "iso"),
              vista("ÁREA COMUM - TÉRREO - WC - H01"), vista("ÁREA COMUM - TÉRREO - PNE 1 - H01"),
              vista("ÁREA COMUM - TÉRREO - DML - H01")]
        r = dh.ligar(vs, AMB, ["TERREO"])
        self.assertEqual(r["por_ambiente"], {})
        motivos = {p["comodo"]: p["motivo"] for p in r["pendencias"]}
        self.assertIn("AC-02, AC-03", motivos["WC 1"])  # uma pendência por cômodo, não por vista
        self.assertIn("AC-02, AC-03", motivos["WC"])
        self.assertIn("não tem", motivos["DML"])
        # "PNE 1" com um "Pne" só na planta: o número não decide sozinho; fica para confirmar
        self.assertIn("confirme AC-04", motivos["PNE 1"])
        self.assertEqual(len(r["pendencias"]), 4)

    def test_pela_mao_um_desenho_para_varios_comodos(self):
        vs = [vista("ÁREA COMUM - TÉRREO - WC 1 - H01"), vista("ÁREA COMUM - TÉRREO - WC 1 - H01", "iso")]
        r = dh.ligar(vs, AMB, ["TERREO"], {"WC 1": ["AC-02", "AC-03"]})
        self.assertEqual(sorted(r["por_ambiente"]), ["AC-02", "AC-03"])
        self.assertIs(r["por_ambiente"]["AC-02"][0], r["por_ambiente"]["AC-03"][0])  # o mesmo recorte
        self.assertEqual(r["pendencias"], [])

    def test_pela_mao_para_ambiente_que_nao_existe(self):
        with self.assertRaises(dh.ErroDetalheHidro):
            dh.ligar([], AMB, ["TERREO"], {"WC 1": "AC-99"})

    def test_outro_pavimento_e_generico_ficam_de_fora(self):
        vs = [vista("TERREO COMERCIAL - GUARITA - S01"), vista("DETALHE CHUVEIRO AF", "detalhe"),
              vista("ÁREA COMUM - MEZANINO - COZ GOURMET - H01")]
        r = dh.ligar(vs, AMB, ["TERREO"])
        self.assertEqual(r["por_ambiente"], {})
        self.assertEqual(r["outro_pavimento"], 2)
        self.assertEqual(r["genericos"], ["DETALHE CHUVEIRO AF"])


class TestRecorte(unittest.TestCase):
    def test_separar_vizinhas_lado_a_lado(self):
        a, b = [0, 0, 110, 100], [100, 10, 200, 90]
        dh.separar_vizinhas([a, b])
        self.assertEqual((a[2], b[0]), (105, 105))

    def test_separar_vizinhas_uma_em_cima_da_outra(self):
        a, b = [0, 0, 100, 110], [10, 100, 90, 200]
        dh.separar_vizinhas([a, b])
        self.assertEqual((a[3], b[1]), (105, 105))

    def test_agrupar_vai_para_o_titulo_logo_abaixo(self):
        titulos = [{"caixa": (100, 300, 300, 320)}, {"caixa": (600, 300, 800, 320)}, {"caixa": (100, 700, 300, 720)}]
        caixas = [(120, 100, 250, 280),   # em cima do 1º
                  (620, 150, 780, 290),   # em cima do 2º
                  (110, 400, 260, 690),   # em cima do 3º (abaixo do 1º)
                  (900, 100, 950, 120)]   # longe de todos, à direita: vai para o 2º (o mais perto)
        g = dh.agrupar(caixas, titulos)
        self.assertEqual(g[0], [caixas[0]])
        self.assertEqual(g[1], [caixas[1], caixas[3]])
        self.assertEqual(g[2], [caixas[2]])


prancha_exe = ex.prancha_exe  # a prancha fictícia é a do pacote de exemplo (um lugar só)
LEGENDA_DE_ALTURAS = ex.LEGENDA_DE_ALTURAS["H"]


def prancha_exe_deitada(caminho, origem):
    """A mesma prancha como vêm as de esgoto das casas: o desenho deitado numa folha em pé, com "/Rotate 90"."""
    import pymupdf

    src = pymupdf.open(origem)
    doc = pymupdf.open()
    pg = doc.new_page(width=src[0].rect.height, height=src[0].rect.width)
    pg.show_pdf_page(pg.rect, src, 0, rotate=90)
    pg.set_rotation(90)
    doc.save(caminho)


class TestLegendaEPontos(unittest.TestCase):
    def test_linha_da_legenda(self):
        self.assertEqual(dh.linha_da_legenda("LV LAVATÓRIO | JOELHO 60 cm".split()), ("LV", "Lavatório", 60))
        self.assertEqual(dh.linha_da_legenda("MM MISTURADOR MONOCOMANDO 110 cm".split()), ("MM", "Misturador monocomando", 110))
        self.assertEqual(dh.linha_da_legenda("VS VASO SANITÁRIO PISO".split()), ("VS", "Vaso sanitário piso", None))
        for ruim in ("PEÇA ALTURA", "Ø25 TUBO", "LV", ""):
            self.assertIsNone(dh.linha_da_legenda(ruim.split()), ruim)

    def test_legenda_registro_alto_e_baixo_fica_sem_altura(self):
        palavras = [(100, 10, 160, 20, "ALTURAS")]
        for k, linha in enumerate(LEGENDA_DE_ALTURAS[1:]):
            x = 100
            for w in linha.split():
                palavras.append((x, 30 + 14 * k, x + 20, 38 + 14 * k, w))
                x += 25
        leg = dh.legenda_de_alturas(palavras)
        self.assertEqual(leg["LV"], {"nome": "Lavatório", "altura_cm": 60})
        self.assertEqual(leg["RG"], {"nome": "Registro de gaveta", "altura_cm": None})
        self.assertEqual(dh.legenda_de_alturas([(0, 0, 1, 1, "LEGENDA")]), {})

    def test_pontos_em_pixels_do_recorte(self):
        leg = {"LV": {"nome": "Lavatório", "altura_cm": 60}, "RG": {"nome": "Registro de gaveta", "altura_cm": None}}
        palavras = [(110, 210, 120, 220, "LV"), (130, 250, 140, 260, "RG"), (500, 500, 510, 510, "LV"),  # fora do recorte
                    (150, 230, 160, 240, "Ø25")]
        pts = dh.pontos_da_vista(palavras, (100, 200, 300, 400), 2.0, "H", leg)
        self.assertEqual(pts["H-LV-115-215"], {"disciplina": "hidro", "tipo": "ponto_agua", "nome": "LV · Lavatório",
                                               "ponto": [30.0, 30.0], "altura_cm": 60})
        self.assertEqual(pts["H-RG-135-255"]["tipo"], "registro")
        self.assertNotIn("altura_cm", pts["H-RG-135-255"])  # alto ou baixo: a legenda não decide
        self.assertEqual(len(pts), 2)

    def test_esgoto_ralo_e_caixa_sifonada_sem_estar_na_legenda(self):
        leg = {"PIA": {"nome": "Pia da cozinha", "altura_cm": 50}}
        palavras = [(10, 10, 20, 20, "PIA"), (30, 30, 40, 40, "CS100"), (50, 50, 60, 60, "RALO"), (70, 70, 80, 80, "RS"),
                    (90, 90, 95, 95, "RG")]
        pts = dh.pontos_da_vista(palavras, (0, 0, 100, 100), 1.0, "S", leg)
        self.assertEqual(sorted((p["disciplina"], p["tipo"], p["nome"]) for p in pts.values()),
                         [("sanitario", "caixa_sifonada", "CS · Caixa sifonada"), ("sanitario", "ponto_esgoto", "PIA · Pia da cozinha"),
                          ("sanitario", "ralo", "RALO · Ralo"), ("sanitario", "ralo", "RS · Ralo sifonado")])
        # na água, CS e RALO não são pontos
        self.assertEqual(dh.pontos_da_vista(palavras, (0, 0, 100, 100), 1.0, "H", {}), {})

    def test_id_do_registro_um_por_comodo_e_fixo(self):
        a = dh.id_do_registro("EXE", "Térreo", "AC-02", "H-LV-1-2")
        self.assertEqual(a, dh.id_do_registro("EXE", "Térreo", "AC-02", "H-LV-1-2"))  # republicar não muda
        self.assertNotEqual(a, dh.id_do_registro("EXE", "Térreo", "AC-03", "H-LV-1-2"))  # o WC 2 é outro registro
        self.assertNotEqual(a, dh.id_do_registro("EXE", "Térreo", "AC-02", "H-RG-1-2"))
        self.assertNotEqual(a, dh.id_do_registro("EXE", "1º Pavimento", "AC-02", "H-LV-1-2"))
        import uuid
        self.assertEqual(uuid.UUID(a).version, 5)
        dets = [{"pontos": {"H-LV-1-2": {}}}, {"pontos": {}}, {}]
        self.assertEqual(dh.pontos_do_ambiente("EXE", "Térreo", "AC-02", dets), {"H-LV-1-2": a})

    def test_ligar_casa_com_zero_e_parecido(self):
        amb = [{"nome": "UN-01", "comodo": "Casa 1"}, {"nome": "AC-07", "comodo": "Vestiário Masc."},
               {"nome": "AC-08", "comodo": "Wc"}]
        vs = [vista("MEZANINO - CASA 01 - H01"), vista("ÁREA COMUM - MEZANINO - VESTIÁRIO 1 - H01"),
              vista("ÁREA COMUM - MEZANINO - WC SETOR B - H01")]
        r = dh.ligar(vs, amb, ["MEZANINO"])
        self.assertEqual(list(r["por_ambiente"]), ["UN-01"])
        motivos = {p["comodo"]: p["motivo"] for p in r["pendencias"]}
        self.assertIn("confirme AC-07", motivos["VESTIÁRIO 1"])
        self.assertIn("confirme AC-08", motivos["WC SETOR B"])


class TestFichasDeExemplo(unittest.TestCase):
    def test_fichas_com_o_item_dos_pontos(self):
        import json

        import publicar_fichas
        dados = json.loads((RAIZ / "pipeline" / "fvs" / "fichas_detalhe_hidro.exemplo.json").read_text(encoding="utf-8"))
        fichas = publicar_fichas.normalizar(dados)
        pontos = {f["codigo"]: [i["pontos"] for i in f["itens"] if i.get("pontos")] for f in fichas}
        self.assertEqual(pontos, {"EXE-PVS-HID": ["hidro"], "EXE-PVS-ESG": ["sanitario"]})
        self.assertEqual(sorted(c for cs in ex.FICHAS.values() for c in cs), sorted(pontos))  # as do pacote de exemplo


class TestPacoteComPontos(unittest.TestCase):
    CAB = {"planta_id": "p", "obra": "EXE", "pavimento": "Térreo", "trecho": "Ambientes", "prancha": "X-R00",
           "revisao": "R00", "largura": 10, "altura": 10, "tile": 512, "niveis": [0]}
    PONTO = {"disciplina": "hidro", "tipo": "ponto_agua", "nome": "LV · Lavatório", "ponto": [30, 40], "altura_cm": 60}

    def det(self, **kw):
        return {"H_X_planta1": {"titulo": "Hidráulica · Wc · planta", "prancha": "X", "img": b"I", "aco": None,
                                "tamanho": [100, 80], "pontos": {"H-LV-1-2": dict(self.PONTO)}, **kw}}

    def el(self, **kw):
        return {"e1": {"tipo": "A", "nome": "AC-02", "secao": "", "rotulo": [0, 0, 1, 1], "polys": [],
                       "projetos": ["H_X_planta1"], "pontos_detalhe": {"H-LV-1-2": "b-1"}, **kw}}

    def test_tamanho_pontos_e_registro_do_comodo(self):
        man, binario = pacote.montar(self.CAB, {}, self.el(), self.det())
        m = pacote.ler(man, binario)[0]
        d = m["detalhes"]["H_X_planta1"]
        self.assertEqual(d["tamanho"], [100, 80])
        self.assertEqual(d["pontos"]["H-LV-1-2"], {**self.PONTO, "ponto": [30.0, 40.0]})
        self.assertEqual(m["elementos"]["e1"]["pontos_detalhe"], {"H-LV-1-2": "b-1"})

    def test_pacote_recusa(self):
        ruins = [
            (self.el(), self.det(tamanho=[100])),
            (self.el(), self.det(tamanho=[0, 10])),
            (self.el(), self.det(pontos={"H-LV-1-2": {**self.PONTO, "ponto": [130, 40]}})),  # fora da imagem
            (self.el(), self.det(pontos={"H-LV-1-2": {**self.PONTO, "tipo": "torneira"}})),
            (self.el(), self.det(pontos={"H-LV-1-2": {**self.PONTO, "disciplina": "gas"}})),
            (self.el(), self.det(pontos={"H LV": dict(self.PONTO)})),
            (self.el(), self.det(pontos={"H-LV-1-2": {**self.PONTO, "altura_cm": "60"}})),
            (self.el(pontos_detalhe={"H-RG-9-9": "b-1"}), self.det()),  # ponto que não está nos detalhes do cômodo
            (self.el(pontos_detalhe={"H-LV-1-2": ""}), self.det()),
            (self.el(tipo="P", projetos=None), self.det()),
        ]
        for el, det in ruins:
            with self.assertRaises(pacote.ErroPacote, msg=(el, det)):
                pacote.montar(self.CAB, {}, el, det)

    def test_montar_trecho_calcula_o_registro_de_cada_comodo(self):
        import publicar_planta

        def a(nome, x0):
            return {"tipo": "A", "nome": nome, "secao": "", "grupo": "Área comum", "rotulo": [x0, 0, x0 + 1, 1],
                    "polys": [[[x0, 0], [x0 + 5, 0], [x0 + 5, 5], [x0, 5]]]}

        fm = {"prancha": "EXE.AR.EX.003-R00", "revisao": "R00", "largura": 100, "altura": 100, "tile": 512, "niveis": [0],
              "tiles": {"0/0/0": b"T"}, "trecho": "Ambientes", "disciplina": "arquitetura",
              "pecas": [a("AC-02", 0), a("AC-03", 10), a("AC-04", 20)]}
        d = {"chave": "H_X_planta1", **self.det()["H_X_planta1"], "fichas": ["EXE-PVS-HID"]}
        detalhes = {"A_projetos": {"AC-02": [d], "AC-03": [d]}}
        ids = {(p["tipo"], p["nome"]): f"id-{p['nome']}" for p in fm["pecas"]}
        cab = {"planta_id": "p", "obra": "EXE", "pavimento": "Térreo", "trecho": "Ambientes"}
        man, binario, _ = publicar_planta.montar_trecho(fm, detalhes, ids, cab)
        m, pedacos = pacote.ler(man, binario)
        e2, e3 = m["elementos"]["id-AC-02"], m["elementos"]["id-AC-03"]
        self.assertEqual(e2["projetos"], e3["projetos"])  # o mesmo desenho
        self.assertEqual(e2["pontos_detalhe"], {"H-LV-1-2": dh.id_do_registro("EXE", "Térreo", "AC-02", "H-LV-1-2")})
        self.assertNotEqual(e2["pontos_detalhe"]["H-LV-1-2"], e3["pontos_detalhe"]["H-LV-1-2"])  # o registro não
        self.assertNotIn("pontos_detalhe", m["elementos"]["id-AC-04"])
        self.assertEqual(m["detalhes"]["H_X_planta1"]["tamanho"], [100, 80])
        self.assertEqual(m["detalhes"]["H_X_planta1"]["fichas"], ["EXE-PVS-HID"])
        self.assertEqual(sum(1 for k in pedacos if k.startswith("d:")), 1)  # uma imagem para os dois cômodos


@LE_PDF
class TestPranchaExe(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.pdf = str(pathlib.Path(self.dir.name) / "EXE.HI.LO.200.DETARCOMUM-R00.pdf")
        prancha_exe(self.pdf)

    def tearDown(self):
        self.dir.cleanup()

    def test_vistas_recortadas_sem_a_coluna_da_direita(self):
        vs = dh.ler_prancha(self.pdf)
        resumo = sorted((v["titulo"].get("comodo") or "", v["vista"]) for v in vs if "generico" not in v["titulo"])
        self.assertEqual(resumo, [("COZ GOURMET", "iso"), ("COZ GOURMET", "planta"), ("WC 1", "iso"), ("WC 1", "planta")])
        for v in vs:
            x0, y0, x1, y1 = v["clip"]
            self.assertLess(x1, 1700, v["texto"])  # nada da coluna da direita nem do carimbo
        # cada recorte pega o desenho dele e não o do vizinho
        planta_coz = next(v for v in vs if v["vista"] == "planta" and v["titulo"].get("comodo") == "COZ GOURMET")
        self.assertLess(planta_coz["clip"][2], 800)
        self.assertLess(planta_coz["clip"][1], 100)

    def test_ler_compartilha_o_recorte_e_poe_as_fichas(self):
        amb = [{"nome": "AC-01", "comodo": "Coz. Gourmet"}, {"nome": "AC-02", "comodo": "Wc"}, {"nome": "AC-03", "comodo": "Wc"}]
        cfg = {"pranchas": [self.pdf], "pavimento_no_titulo": "Térreo", "fichas": {"H": ["EXE-PVS-HID"]},
               "ligar": {"WC 1": ["AC-02", "AC-03"]}}
        proj, rel = dh.ler(cfg, amb)
        self.assertEqual(sorted(proj), ["AC-01", "AC-02", "AC-03"])
        self.assertEqual([d["chave"] for d in proj["AC-02"]], [d["chave"] for d in proj["AC-03"]])
        self.assertEqual(rel["recortes"], 4)
        self.assertEqual(rel["genericos"], ["DETALHE CHUVEIRO AF"])
        d = proj["AC-01"][0]
        self.assertEqual(d["fichas"], ["EXE-PVS-HID"])
        self.assertTrue(d["titulo"].startswith("Hidráulica · Coz Gourmet"))
        self.assertEqual(d["img"][:4], b"RIFF")  # WebP
        # tamanho da imagem e pontos nos pixels dela (planta); o isométrico não tem pontos
        from PIL import Image
        import io
        with Image.open(io.BytesIO(d["img"])) as im:
            self.assertEqual(d["tamanho"], [im.width, im.height])
        planta = next(x for x in proj["AC-01"] if x["chave"].endswith("planta1"))
        iso = next(x for x in proj["AC-01"] if x["chave"].endswith("iso1"))
        self.assertEqual(sorted(p["nome"] for p in planta["pontos"].values()), ["LV · Lavatório", "RG · Registro de gaveta"])
        for p in planta["pontos"].values():
            self.assertTrue(0 <= p["ponto"][0] <= planta["tamanho"][0] and 0 <= p["ponto"][1] <= planta["tamanho"][1])
        self.assertEqual(next(p for p in planta["pontos"].values() if p["tipo"] == "ponto_agua")["altura_cm"], 60)
        self.assertNotIn("pontos", iso)
        self.assertEqual(rel["pontos"], 4)  # duas plantas, dois pontos cada
        for ds in proj.values():
            for d in ds:
                self.assertRegex(d["chave"], pacote.CHAVE_SEGURA)

    def test_isometrico_em_resolucao_menor(self):
        amb = [{"nome": "AC-01", "comodo": "Coz. Gourmet"}]
        cheio = {d["chave"]: d["tamanho"] for d in dh.ler({"pranchas": [self.pdf], "pavimento_no_titulo": "Térreo"}, amb)[0]["AC-01"]}
        menor = {d["chave"]: d["tamanho"] for d in dh.ler({"pranchas": [self.pdf], "pavimento_no_titulo": "Térreo",
                                                           "escala_iso": 1.2}, amb)[0]["AC-01"]}
        k_iso = next(k for k in cheio if "iso" in k)
        k_planta = next(k for k in cheio if "planta" in k)
        self.assertEqual(menor[k_planta], cheio[k_planta])  # a planta (onde se clica) fica igual
        self.assertAlmostEqual(menor[k_iso][0] / cheio[k_iso][0], 0.5, delta=0.02)

    def test_prancha_deitada_como_as_das_casas(self):
        deitada = str(pathlib.Path(self.dir.name) / "EXE.SA.LO.600.DETCASA001-R00.pdf")
        prancha_exe_deitada(deitada, self.pdf)
        em_pe = sorted((v["texto"], v["vista"], tuple(round(c) for c in v["clip"])) for v in dh.ler_prancha(self.pdf))
        girada = sorted((v["texto"], v["vista"], tuple(round(c) for c in v["clip"])) for v in dh.ler_prancha(deitada))
        self.assertEqual(girada, em_pe)

    def test_pacote_de_exemplo_do_repositorio_em_dia(self):
        """O pacote de pipeline/testes/exemplos/detalhe_hidro_exe é o que o exemplo_detalhe_hidro.py gera hoje (os
        testes de tela usam o do repositório: se o formato mudar, rode o script de novo)."""
        import json
        man, binario, rel = ex.montar()
        guardado = json.loads((ex.PASTA_PADRAO / "Ambientes" / "manifest.json").read_text(encoding="utf-8"))
        novo = json.loads(man)
        for m in (guardado, novo):
            m.pop("pedacos")  # o tamanho do WebP muda com a versão do Pillow
        self.assertEqual(novo, guardado)
        self.assertEqual(rel["pontos"], 8)
        e = {v["nome"]: v for v in novo["elementos"].values()}
        self.assertEqual(e["AC-02"]["projetos"], e["AC-03"]["projetos"])
        self.assertEqual(set(e["AC-02"]["pontos_detalhe"]), set(e["AC-03"]["pontos_detalhe"]))
        self.assertFalse(set(e["AC-02"]["pontos_detalhe"].values()) & set(e["AC-03"]["pontos_detalhe"].values()))
        tipos = {p["tipo"] for d in novo["detalhes"].values() for p in (d.get("pontos") or {}).values()}
        self.assertEqual(tipos, {"ponto_agua", "registro", "ponto_esgoto", "caixa_sifonada"})

    def test_config_errada(self):
        for cfg in ({}, {"pranchas": [self.pdf]}, {"pranchas": [self.pdf], "pavimento_no_titulo": "X", "fichas": {"Z": []}}):
            with self.assertRaises(dh.ErroDetalheHidro, msg=cfg):
                dh.ler(cfg, [])


if __name__ == "__main__":
    unittest.main()
