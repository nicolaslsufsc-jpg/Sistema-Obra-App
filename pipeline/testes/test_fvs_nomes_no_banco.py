"""Os nomes dos elementos que o pipeline gera entram na tabela "elementos" do banco (28/11/2026).

A publicação no servidor de testes parou com HTTP 400 em "Escada 2": o check do núcleo não aceita espaço no nome.
Aqui a regra é lida da migração e rodada no Postgres portátil dos testes do banco (sem ele, em Python), contra os
nomes que a cadeia das instalações gera para a obra EXE (inventada): casas, recintos com nome e recinto sem nome."""
import importlib.util as _iu
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "fvs"))
import nomes_no_banco  # noqa: E402
import pacote  # noqa: E402

_FALTA = any(_iu.find_spec(m) is None for m in ("shapely", "numpy"))


class TestNomesNoBanco(unittest.TestCase):
    def test_regra_do_pacote_e_a_da_migracao(self):
        regra = nomes_no_banco.regra_do_nome()
        self.assertEqual(regra, "nome ~ '^\S+$'")
        self.assertEqual(pacote.RE_NOME_DO_ELEMENTO.pattern, regra.split("'")[1])

    def test_em_python(self):
        self.assertEqual(nomes_no_banco.recusados_em_python(["RC-01", "UN-01", "AC-01", "Escada 2", "V 46"]), ["Escada 2", "V 46"])

    @unittest.skipIf(_FALTA, "precisa de shapely e numpy")
    def test_nomes_da_cadeia_exe_no_postgres(self):
        """A cadeia (instalações -> ambientes_novos -> planta de ambientes) da EXE: todo nome entra no banco."""
        from unittest import mock

        from shapely.geometry import box

        import ambientes
        import instalacoes
        import publicar_planta

        T = {"pt_por_m": 10.0, "x0": 2.0, "y1": 50.0, "dx_pt": 100.0, "dy_pt": 40.0}

        def casado(c, com_imagem=False, grupo=None):
            if grupo:
                return {"UN-01": box(30, 0, 36, 8)}
            return {"geometrias": {"AC-01": box(0, 0, 4, 4)}, "t": T, "imagem": __import__("numpy").zeros((4, 4)), "k": 1.0, "textos": []}

        def nomear(recintos, pontos, textos, vizinhos=None, origem=None):
            origem.update({"Escada 2": "igual", "Anexo de Garagem": "vizinho", "Recinto sem nome 1": None})
            return {"Escada 2": box(10, 0, 13, 4), "Anexo de Garagem": box(15, 0, 17, 2), "Recinto sem nome 1": box(20, 0, 22, 3)}

        novos: list = []
        cfg = {"pacote": "EXE/Ambientes", "casas": {"pacote": "EXE-cima/Ambientes", "prancha": "x.pdf"}}
        with mock.patch.object(publicar_planta, "ambientes_do_pacote_casado", casado), \
                mock.patch.object(publicar_planta, "grupos_do_pacote", lambda pacote: {"UN-01": {"grupo": "Casa 1", "comodo": None}}), \
                mock.patch.object(instalacoes, "recintos_da_prancha", lambda *a, **k: {"shafts": [], "sem_ambiente": [box(10, 0, 13, 4)]}), \
                mock.patch.object(instalacoes, "nomear_recintos", nomear):
            publicar_planta.regra_dos_ambientes(cfg, {"hidro": [{"x": 1100.0, "y": 200.0}]}, novos)
        with tempfile.TemporaryDirectory() as d:
            arq = pathlib.Path(d) / "ambientes_novos.json"
            arq.write_text(json.dumps(novos), encoding="utf-8")
            pecas = ambientes.ler_ambientes_novos(str(arq), {"AC-01"})
        nomes = ["AC-01"] + [p["nome"] for p in pecas]
        self.assertEqual(nomes, ["AC-01", "UN-01", "RC-01", "RC-02", "RC-03"])
        # o pacote monta (a mesma regra do banco no PC)
        pacote.montar({"planta_id": "x", "trecho": "Ambientes", "prancha": "EXE", "revisao": "R00", "largura": 10, "altura": 10, "tile": 512, "niveis": [0]},
                      {}, {f"e{i}": {**p, "rotulo": [0, 0, 1, 1], "polys": []} for i, p in enumerate(pecas)}, {})
        fora, onde = nomes_no_banco.recusados(nomes + ["Escada 2"])
        self.assertEqual(fora, ["Escada 2"], onde)  # e o banco de verdade recusa o que o servidor recusou


if __name__ == "__main__":
    unittest.main()
