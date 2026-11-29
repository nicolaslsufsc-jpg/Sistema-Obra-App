"""Trava do destino por lista de permitidos (pipeline/destino_seguro.py, 29/11/2026). Sem rede: só o parse do urllib."""
import contextlib
import io
import json
import pathlib
import sys
import tempfile
import types
import unittest
import urllib.request
from unittest import mock

RAIZ = pathlib.Path(__file__).resolve().parents[1]  # pipeline/
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "fvs"))
sys.path.insert(0, str(RAIZ / "projetos"))
import destino_seguro as D  # noqa: E402
import exportar_obra  # noqa: E402

OF = D.OFICIAL
TESTES = D.PERMITIDOS[0]
CSV = str(RAIZ / "testes" / "exemplos" / "relatorio_autodoc_XPT.csv")


def largura_cheia(s: str) -> str:
    return "".join(chr(ord(c) + 0xFEE0) if "a" <= c <= "z" else c for c in s)


class TestDestinoSeguro(unittest.TestCase):
    def recusa(self, url, **kw):
        with self.assertRaises(D.DestinoRecusado, msg=repr(url)):
            D.conferir_destino(url, **kw)

    def test_oficial_e_o_mesmo_do_exportar_obra(self):
        self.assertEqual(urllib.request.Request(exportar_obra.URL_PADRAO).host, OF)
        self.assertNotIn(OF, D.PERMITIDOS)

    def test_servidor_de_testes_passa_e_sai_limpo(self):
        for url in (f"https://{TESTES}", f"https://{TESTES}/", f"HTTPS://{TESTES.upper()}", f"https://{TESTES}.",
                    f"https://{TESTES}:443"):
            self.assertEqual(D.conferir_destino(url), f"https://{TESTES}", url)
        self.assertEqual(D.conferir_destino(f"https://{TESTES}:8443"), f"https://{TESTES}:8443")

    def test_oficial_em_todas_as_formas_e_recusado(self):
        casos = [
            exportar_obra.URL_PADRAO, exportar_obra.URL_PADRAO.upper(), f"http://{OF}", f"https://{OF}/",
            f"https://{OF}/rest/v1", f"HTTPS://{OF.upper()}:443/x?y=1", f"https://{OF}.", OF, f"  https://{OF}  ",
            # Unicode (29/11): largura cheia, ponto ideográfico
            f"https://{largura_cheia(OF)}", f"https://{OF.replace('.', chr(0x3002))}",
            # "%" no host (29/11, 3ª leitura do revisor): o urllib decodifica e conecta no oficial
            f"https://{OF.replace('.', '%2e', 1)}", f"https://%7a{OF[1:]}", f"https://{OF.replace('.supabase', '%2Esupabase')}",
            # usuário, barra invertida, porta
            f"https://usuario@{OF}", f"https://{TESTES}@{OF}", f"https://{OF}\\@{TESTES}", f"https://{OF}:443",
            f"https://x.{OF}",
        ]
        for url in casos:
            self.recusa(url)

    def test_o_que_o_urllib_conectaria_no_oficial_nunca_passa(self):
        """Para cada caso, se o urllib conectaria no host do oficial, a trava recusa (a conferência é no mesmo valor)."""
        casos = [f"https://{OF.replace('.', '%2e', 1)}", f"https://%7a{OF[1:]}", f"https://{OF}:443/"]
        for url in casos:
            self.assertEqual(urllib.request.Request(url).host.split(":")[0].replace("%2e", "."), OF)
            self.recusa(url)

    def test_outros_hosts_e_formas_estranhas_recusados(self):
        for url in ("", "https://", "https://exemplo.test", f"https://{TESTES}.exemplo.test", f"https://x{TESTES}",
                    f"https://usuario@{TESTES}", f"https://{TESTES}\\@x", f"https://{TESTES}%2e", f"https://{TESTES}/rest/v1",
                    f"https://{TESTES}?a=1", f"https://{TESTES}#x", f"https://{TESTES} ", f"https://{TESTES}:porta",
                    f"ftp://{TESTES}", f"http://{TESTES}", f"https://[::1]", "https://" + "a" * 70 + ".supabase.co",
                    f"https://{TESTES.replace('.', '..', 1)}", f"https://{TESTES.replace('t', '_', 1)}"):
            self.recusa(url)

    def test_localhost_so_quando_pedido(self):
        self.recusa("http://localhost:54321")
        self.recusa("http://127.0.0.1:54321")
        self.assertEqual(D.conferir_destino("http://localhost:54321", permitir_host=["localhost"]), "http://localhost:54321")
        self.assertEqual(D.conferir_destino("http://127.0.0.1:3000/", permitir_host=["127.0.0.1"]), "http://127.0.0.1:3000")
        # --permitir-host não abre outro host, nem o oficial
        for h in (OF, TESTES, "exemplo.test"):
            with self.assertRaises(D.DestinoRecusado):
                D.conferir_destino(f"https://{h}", permitir_host=[h])
        self.recusa("http://localhost:54321", permitir_host=["127.0.0.1"])


class TestOficialExplicito(unittest.TestCase):
    """--oficial (29/11): sem ele, só a lista de permitidos; com ele, só o oficial e com confirmação."""

    def args(self, **kw):
        base = {"url": None, "oficial": False, "confirmo_oficial": None, "permitir_host": [], "sem_perguntar": False}
        return types.SimpleNamespace(**{**base, **kw})

    def nao_pergunta(self, texto=""):
        raise AssertionError("não podia perguntar")

    def test_sem_url_e_sem_oficial_para(self):
        with self.assertRaises(D.DestinoRecusado):
            D.escolher_destino(self.args(), self.nao_pergunta)

    def test_sem_oficial_so_a_lista_de_permitidos(self):
        self.assertEqual(D.escolher_destino(self.args(url=f"https://{TESTES}/"), self.nao_pergunta), f"https://{TESTES}")
        for url in (exportar_obra.URL_PADRAO, f"https://{OF}", f"https://{OF.replace('.', '%2e', 1)}", "https://exemplo.test"):
            with self.assertRaises(D.DestinoRecusado, msg=url):
                D.escolher_destino(self.args(url=url), self.nao_pergunta)

    def test_confirmo_sem_oficial_para(self):
        with self.assertRaises(D.DestinoRecusado):
            D.escolher_destino(self.args(url=f"https://{TESTES}", confirmo_oficial=OF), self.nao_pergunta)

    def test_oficial_pede_o_endereco_digitado(self):
        self.assertEqual(exportar_obra.URL_PADRAO, D.URL_OFICIAL)
        perguntas = []
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(D.escolher_destino(self.args(oficial=True), lambda t: perguntas.append(t) or f"  {OF} "),
                             D.URL_OFICIAL)
            self.assertEqual(len(perguntas), 1)
            for digitado in ("", "s", "sim", OF.upper(), TESTES, OF + "x"):
                with self.assertRaises(D.DestinoRecusado, msg=digitado):
                    D.escolher_destino(self.args(oficial=True), lambda t, d=digitado: d)

            def fim(t):
                raise EOFError
            with self.assertRaises(D.DestinoRecusado):
                D.escolher_destino(self.args(oficial=True), fim)

    def test_oficial_so_aceita_o_host_do_oficial(self):
        for url in (f"https://{TESTES}", "https://exemplo.test", f"http://{OF}", f"https://{OF}:8443",
                    f"https://x.{OF}", f"https://{OF}/rest/v1", f"https://u@{OF}"):
            with self.assertRaises(D.DestinoRecusado, msg=url):
                D.escolher_destino(self.args(oficial=True, url=url, confirmo_oficial=OF), self.nao_pergunta)
        # o endereço do oficial escrito de outro jeito (maiúscula, barra no fim, :443) passa e sai na forma certa
        for url in (f"https://{OF.upper()}/", f"https://{OF}:443"):
            self.assertEqual(D.escolher_destino(self.args(oficial=True, url=url, confirmo_oficial=OF), self.nao_pergunta),
                             D.URL_OFICIAL)

    def test_sem_perguntar_so_com_confirmo_exato(self):
        with self.assertRaises(D.DestinoRecusado):
            D.escolher_destino(self.args(oficial=True, sem_perguntar=True), self.nao_pergunta)
        for c in ("", "sim", OF.upper(), f" {OF}", f"https://{OF}", TESTES):
            with self.assertRaises(D.DestinoRecusado, msg=c):
                D.escolher_destino(self.args(oficial=True, sem_perguntar=True, confirmo_oficial=c), self.nao_pergunta)
        self.assertEqual(D.escolher_destino(self.args(oficial=True, sem_perguntar=True, confirmo_oficial=OF),
                                            self.nao_pergunta), D.URL_OFICIAL)


class TestScriptsQueGravamNoOficial(unittest.TestCase):
    """Os cinco scripts: sem --url nem --oficial, param sem conectar; --oficial sem confirmação também."""

    def rodar(self, modulo, argv):
        with mock.patch.object(exportar_obra, "Supabase", side_effect=AssertionError("não podia conectar")), \
                mock.patch("builtins.input", side_effect=EOFError), contextlib.redirect_stdout(io.StringIO()) as saida:
            if hasattr(modulo, "Supabase"):
                with mock.patch.object(modulo, "Supabase", side_effect=AssertionError("não podia conectar")):
                    r = modulo.main(argv)
            else:  # publicar_historico importa o Supabase dentro do main
                r = modulo.main(argv)
        return r, saida.getvalue()

    def test_sem_url_nem_oficial_param_sem_conectar(self):
        import importar_lista
        import publicar_demo
        import publicar_fichas
        import publicar_historico
        import publicar_planta

        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "pavimento.json").write_text("{}", encoding="utf-8")
            (d / "fichas.json").write_text("[]", encoding="utf-8")
            (d / "historico.json").write_text(json.dumps({"obra": "TESTE"}), encoding="utf-8")
            casos = [(publicar_planta, [str(d / "pavimento.json")]), (publicar_fichas, ["EXE", str(d / "fichas.json")]),
                     (publicar_historico, [str(d / "historico.json"), "--obra", "TESTE"]),
                     (importar_lista, ["XPT", "--csv", CSV]), (publicar_demo, [])]
            for modulo, argv in casos:
                for extra in ([], ["--url", exportar_obra.URL_PADRAO], ["--oficial"], ["--oficial", "--confirmo-oficial", "sim"],
                              ["--url", f"https://{TESTES}", "--confirmo-oficial", OF]):
                    r, saida = self.rodar(modulo, argv + extra)
                    self.assertEqual(r, 1, f"{modulo.__name__} {extra}: {saida}")

    def test_importar_lista_do_vigia_sem_confirmo_para_com_confirmo_conecta(self):
        import importar_lista

        r, _ = self.rodar(importar_lista, ["XPT", "--csv", CSV, "--sem-perguntar", "--oficial"])
        self.assertEqual(r, 1)

        class Parar(Exception):
            pass

        usada = []

        def supabase(url, chave):
            usada.append(url)
            raise Parar
        with mock.patch.object(importar_lista, "Supabase", supabase), contextlib.redirect_stdout(io.StringIO()), \
                self.assertRaises(Parar):
            importar_lista.main(["XPT", "--csv", CSV, "--sem-perguntar", "--oficial", "--confirmo-oficial", OF])
        self.assertEqual(usada, [D.URL_OFICIAL])

    def test_entrar_e_obra_por_codigo_com_a_mesma_assinatura(self):
        """A cópia de fora (importar_ficha) importa estes dois do importar_lista: nome e parâmetros ficam."""
        import inspect

        import importar_lista
        self.assertEqual(list(inspect.signature(importar_lista.entrar).parameters), ["sb", "args"])
        self.assertEqual(list(inspect.signature(importar_lista.obra_por_codigo).parameters), ["sb", "codigo"])


if __name__ == "__main__":
    unittest.main()
