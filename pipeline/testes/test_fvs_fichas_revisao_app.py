"""Publicador de fichas (pipeline/fvs/publicar_fichas.py) e a revisão feita no app (29/11/2026): a revisão do
app vale; o script nunca passa por cima dela em silêncio; --por-cima-do-app grava com o próximo nome livre,
origem "legado" e o motivo. Sem servidor: um servidor de mentira na memória. Fichas da obra fictícia EXE."""

from __future__ import annotations

import io
import pathlib
import sys
import unittest
from contextlib import redirect_stdout

RAIZ = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "pipeline" / "fvs"))

import publicar_fichas as pf  # noqa: E402

ITENS = [{"n": 1, "etapa": "MARCAÇÃO", "titulo": "Primeira fiada"}, {"n": 2, "etapa": "ELEVAÇÃO", "titulo": "Prumo"}]


def ficha(revisao: str, codigo: str = "EXE-PVS-ALV", itens=None) -> dict:
    return {"codigo": codigo, "titulo": "Alvenaria", "revisao": revisao, "tipo_modelo": "AMBIENTE", "aplica_a": ["A"],
            "itens": list(itens or ITENS), "origem": "legado"}


def linha(revisao: str, origem: str | None, codigo: str = "EXE-PVS-ALV", motivo: str | None = None, apagado=False) -> dict:
    return {"id": f"id-{codigo}-{revisao}", "codigo": codigo, "revisao": revisao, "origem": origem, "motivo": motivo,
            "itens": list(ITENS), "apagado": apagado, "usuario_id": "00000000-0000-0000-0000-0000000000b1",
            "criado_em_dispositivo": "2026-11-29T15:30:00+00:00"}


class ServidorDeMentira:
    def __init__(self, linhas):
        self.linhas = linhas
        self.inseridas: list[dict] = []
        self.patches: list[str] = []
        self.sb = self

    def obter(self, tabela, filtros):
        if tabela == "perfis":
            return [{"id": "00000000-0000-0000-0000-0000000000b1", "nome": "Engenheira Exemplo"}]
        return list(self.linhas)

    def inserir(self, tabela, linhas):
        self.inseridas += linhas
        return linhas

    def _base(self, obra_id):
        return {"obra_id": obra_id, "usuario_id": "u", "dispositivo_id": "d", "criado_em_dispositivo": "x"}

    def json(self, metodo, caminho, corpo, cab):
        self.patches.append(caminho)


OBRA = {"id": "11111111-1111-1111-1111-111111111111"}


class TestRevisaoDoApp(unittest.TestCase):
    def test_sem_revisao_do_app_continua_como_antes(self):
        entram, avisos, barradas = pf.separar([ficha("0"), ficha("1")], [linha("0", "legado")])
        self.assertEqual([f["revisao"] for f in entram], ["1"])
        self.assertEqual((avisos, barradas), ([], []))
        self.assertEqual(entram[0]["origem"], "legado")
        self.assertNotIn("motivo", entram[0])

    def test_mesma_revisao_do_app_fica_a_do_app_com_aviso(self):
        existentes = [linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")]
        entram, avisos, barradas = pf.separar([ficha("1")], existentes, nomes={"00000000-0000-0000-0000-0000000000b1": "Engenheira Exemplo"})
        self.assertEqual((entram, barradas), ([], []))
        self.assertEqual(len(avisos), 1)
        self.assertIn("feita no app por Engenheira Exemplo em 2026-11-29 15:30", avisos[0])
        self.assertIn('"Incluir espaçadores"', avisos[0])

    def test_arquivo_mais_velho_que_o_app_nao_entra(self):
        # o app fez a rev. 2; o arquivo traz a 1, que não está na obra (apagada)
        existentes = [linha("0", "legado"), linha("1", "legado", apagado=True), linha("2", "app", motivo="Mudou a ordem")]
        entram, avisos, barradas = pf.separar([ficha("1")], existentes)
        self.assertEqual((entram, barradas), ([], []))
        self.assertIn("o app já tem a rev. 2", avisos[0])

    def test_arquivo_mais_novo_que_o_app_e_barrado_sem_a_opcao(self):
        existentes = [linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")]
        entram, avisos, barradas = pf.separar([ficha("2"), ficha("0", codigo="EXE-PVS-REB")], existentes)
        self.assertEqual([f["codigo"] for f in entram], ["EXE-PVS-REB"])  # a outra ficha segue normal
        self.assertEqual(avisos, [])
        self.assertEqual(len(barradas), 1)
        self.assertIn("--por-cima-do-app", barradas[0])

    def test_por_cima_do_app_grava_com_o_proximo_nome_livre(self):
        existentes = [linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")]
        entram, avisos, barradas = pf.separar([ficha("2")], existentes, por_cima=True)
        self.assertEqual(barradas, [])
        self.assertEqual((entram[0]["revisao"], entram[0]["origem"], entram[0]["motivo"]), ("2", "legado", pf.MOTIVO_POR_CIMA))
        self.assertIn("publicada como rev. 2", avisos[0])
        # o nome do arquivo já está atrás de outra revisão da obra: vai o próximo livre
        existentes.append(linha("3", "legado"))
        entram, _, _ = pf.separar([ficha("2")], existentes, por_cima=True)
        self.assertEqual(entram[0]["revisao"], "4")

    def test_conta_das_revisoes_igual_a_do_app(self):
        self.assertEqual(pf.proxima_revisao([]), "0")
        self.assertEqual(pf.proxima_revisao(["0", "1"]), "2")
        self.assertEqual(pf.proxima_revisao(["R03", "R01"]), "R04")
        self.assertEqual(pf.proxima_revisao(["A"]), "A.1")
        self.assertLess(pf.comparar_revisao("2", "10"), 0)
        self.assertGreater(pf.comparar_revisao("R04", "R03"), 0)

    def test_publicar_grava_o_motivo_so_por_cima(self):
        srv = ServidorDeMentira([linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")])
        n, avisos, barradas = pf.publicar(srv, OBRA, [ficha("1"), ficha("0", codigo="EXE-PVS-REB")])
        self.assertEqual((n, barradas), (1, []))
        self.assertNotIn("motivo", srv.inseridas[0])
        self.assertIn("Engenheira Exemplo", avisos[0])
        srv = ServidorDeMentira([linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")])
        n, _, _ = pf.publicar(srv, OBRA, [ficha("2")], por_cima=True)
        self.assertEqual((n, srv.inseridas[0]["motivo"], srv.inseridas[0]["origem"]), (1, pf.MOTIVO_POR_CIMA, "legado"))

    def test_trocar_itens_nao_mexe_na_revisao_do_app(self):
        srv = ServidorDeMentira([linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")])
        novos = [dict(i, descricao="nova") for i in ITENS]
        with redirect_stdout(io.StringIO()) as saida:
            trocadas = pf.trocar_itens(srv, OBRA, [ficha("0", itens=novos), ficha("1", itens=novos)])
        self.assertEqual(trocadas, 1)
        self.assertEqual(srv.patches, ["/rest/v1/fichas_modelo?id=eq.id-EXE-PVS-ALV-0"])
        self.assertIn("revisão feita no app", saida.getvalue())

    def test_main_termina_com_problema_quando_o_app_esta_na_frente(self):
        import json
        import tempfile
        import types

        srv = ServidorDeMentira([linha("0", "legado"), linha("1", "app", motivo="Incluir espaçadores")])
        falsos = {
            "sessao_local": types.SimpleNamespace(dispositivo_id=lambda: "d"),
            "publicar_planta": types.SimpleNamespace(Servidor=lambda sb, d: types.SimpleNamespace(
                obra=lambda c: OBRA, obter=srv.obter, inserir=srv.inserir, _base=srv._base, sb=srv), entrar=lambda sb, e: None),
        }
        with tempfile.TemporaryDirectory() as d:
            arq = pathlib.Path(d) / "fichas.json"
            arq.write_text(json.dumps([ficha("2")]), encoding="utf-8")
            antigos = {k: sys.modules.get(k) for k in falsos}
            sys.modules.update(falsos)
            escolher, sup = pf.destino_seguro.escolher_destino, pf.Supabase
            pf.destino_seguro.escolher_destino = lambda a: "http://127.0.0.1:1"
            pf.Supabase = lambda url, chave: object()
            try:
                with redirect_stdout(io.StringIO()) as saida:
                    rc = pf.main(["EXE", str(arq)])
                self.assertEqual(rc, 1)
                self.assertIn("a revisão do app está na frente", saida.getvalue())
                self.assertEqual(srv.inseridas, [])
                with redirect_stdout(io.StringIO()):
                    rc = pf.main(["EXE", str(arq), "--por-cima-do-app"])
                self.assertEqual(rc, 0)
                self.assertEqual(srv.inseridas[0]["revisao"], "2")
            finally:
                pf.destino_seguro.escolher_destino, pf.Supabase = escolher, sup
                for k, v in antigos.items():
                    if v is None:
                        sys.modules.pop(k, None)
                    else:
                        sys.modules[k] = v


if __name__ == "__main__":
    unittest.main()
