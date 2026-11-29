"""enviar_pacote: o pacote do --so-gerar sobe sem gerar de novo, só o que mudou (28/11/2026). Obra EXE, inventada;
servidor de mentira na memória."""
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "fvs"))
import enviar_pacote as E  # noqa: E402
import pacote  # noqa: E402
import publicar_planta as P  # noqa: E402

OBRA, PAV = "EXE", "Mezanino"


class SrvFalso:
    def __init__(self):
        self.t = {"elementos": [], "plantas": [], "arquivos": [], "setores": []}
        self.storage = {}
        self.n = 0

    def _base(self, obra_id):
        self.n += 1
        return {"obra_id": obra_id, "criado_em_dispositivo": f"2026-11-28T00:00:{self.n:02d}"}

    def obra(self, codigo):
        return {"id": "obra-1", "codigo": codigo}

    def pavimento(self, obra_id, nome):
        return {"id": "pav-1", "nome": nome}

    def obter(self, tabela, filtros):
        return [dict(x) for x in self.t[tabela]]

    def inserir(self, tabela, linhas):
        self.t[tabela] += [dict(x) for x in linhas]
        return [dict(x) for x in linhas]

    def setor(self, obra_id, pav_id, trecho, disciplina):
        for s in self.t["setores"]:
            if s["nome_projeto"] == trecho and s["disciplina"] == disciplina:
                return s
        return self.inserir("setores", [{"id": f"setor-{len(self.t['setores'])}", "nome_projeto": trecho, "disciplina": disciplina}])[0]

    def enviar_arquivo(self, obra_id, caminho, dados, tipo, nome):
        self.storage[caminho] = dados
        aid = f"arq-{len(self.t['arquivos'])}"
        self.t["arquivos"].append({"id": aid, "hash": pacote.sha256(dados)})
        return aid


CAB = {"obra": OBRA, "pavimento": PAV, "prancha": "EXE.AR.001", "revisao": "R00", "largura": 100.0, "altura": 100.0,
       "tile": 512, "niveis": [0]}


def gerar(pasta: pathlib.Path, recintos=("RC-01",), ponto_no="RC-01"):
    """Como o --so-gerar: ids locais, relatorio.json com os hashes; uma planta de ambientes e uma de água."""
    lid = lambda t, n: P.id_local(OBRA, PAV, t, n)  # noqa: E731
    els = {lid("A", "AC-01"): {"tipo": "A", "nome": "AC-01", "secao": "10,0 m²", "grupo": "Área comum", "comodo": "Infra",
                               "rotulo": [0, 0, 1, 1], "polys": [[[0, 0], [10, 0], [10, 10]]]}}
    for r in recintos:
        els[lid("A", r)] = {"tipo": "A", "nome": r, "secao": "5,0 m²", "grupo": "Área comum", "comodo": "Escada",
                            "rotulo": [0, 0, 1, 1], "polys": [[[20, 0], [30, 0], [30, 10]]]}
    pts = {"p1": {"disciplina": "hidro", "tipo": "registro", "ponto": [25.0, 5.0], "nome": "Registro", "ambiente": lid("A", ponto_no)},
           "p2": {"disciplina": "hidro", "tipo": "registro", "ponto": [5.0, 5.0], "nome": "Registro", "ambiente": lid("A", "AC-01")}}
    trechos = []
    for nome, disc, kw in (("Ambientes", "arquitetura", {"elementos": els}), ("Água fria e quente", "hidro", {"elementos": {}, "pontos": pts})):
        cab = {**CAB, "planta_id": P.id_local(OBRA, PAV, "planta", nome), "trecho": nome}
        if disc != "arquitetura":
            cab["disciplina"] = disc
        man, binario = pacote.montar(cab, {"0/0/0": b"tile"}, kw["elementos"], {}, None, kw.get("pontos"))
        d = pasta / nome.replace(" ", "_")
        d.mkdir(parents=True, exist_ok=True)
        (d / "manifest.json").write_bytes(man)
        (d / "pacote.bin").write_bytes(binario)
        trechos.append({"trecho": nome, "disciplina": disc, "pasta": d.name,
                        "manifest": {"sha256": pacote.sha256(man)}, "pacote": {"sha256": pacote.sha256(binario)}})
    (pasta / "relatorio.json").write_text(json.dumps({"obra": OBRA, "pavimento": PAV, "trechos": trechos}), encoding="utf-8")


class TestEnviarPacote(unittest.TestCase):
    def test_envia_troca_ids_e_nao_repete(self):
        srv = SrvFalso()
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d)
            gerar(pasta)
            ver = E.enviar(srv, pasta, so_ver=True, aceita_ambientes=True)
            self.assertEqual([r["acao"] for r in ver], ["enviaria", "enviaria"])
            self.assertEqual(srv.t["elementos"] + srv.t["plantas"], [])  # só ver: nada gravado
            rs = E.enviar(srv, pasta, aceita_ambientes=True)
            self.assertEqual([r["acao"] for r in rs], ["enviou", "enviou"])
            ids = {e["nome"]: e["id"] for e in srv.t["elementos"]}
            self.assertEqual(sorted(ids), ["AC-01", "RC-01"])
            agua = json.loads(srv.storage[next(k for k in srv.storage if k.endswith(f"{rs[1]['planta_id']}/manifest.json"))])
            self.assertEqual(agua["pontos"]["p1"]["ambiente"], ids["RC-01"])  # o id do servidor, não o local
            self.assertEqual(agua["planta_id"], rs[1]["planta_id"])
            amb = json.loads(srv.storage[next(k for k in srv.storage if k.endswith(f"{rs[0]['planta_id']}/manifest.json"))])
            self.assertEqual(sorted(amb["elementos"]), sorted(ids.values()))
            self.assertEqual(rs[1]["locais"], 2)
            # de novo, sem mudança: nada sobe (o hash bate com a vigente)
            self.assertEqual([r["acao"] for r in E.enviar(srv, pasta, aceita_ambientes=True)], ["igual", "igual"])
            self.assertEqual(len(srv.t["plantas"]), 2)
            # um recinto novo: sobem as duas, e cada uma substitui a sua vigente
            gerar(pasta, recintos=("RC-01", "RC-02"), ponto_no="RC-02")
            rs2 = E.enviar(srv, pasta, aceita_ambientes=True)
            self.assertEqual([r["acao"] for r in rs2], ["enviou", "enviou"])
            self.assertEqual([r["substitui"] for r in rs2], [rs[0]["planta_id"], rs[1]["planta_id"]])

    def test_pacote_mexido_depois_de_gerado_nao_sobe(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d)
            gerar(pasta)
            (pasta / "Ambientes" / "pacote.bin").write_bytes(b"outro")
            with self.assertRaises(E.ErroEnvio):
                E.enviar(SrvFalso(), pasta, aceita_ambientes=True)

    def test_sem_aceita_ambientes_nao_cria(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d)
            gerar(pasta)
            srv = SrvFalso()
            with self.assertRaises(E.ErroEnvio):
                E.enviar(srv, pasta)
            self.assertEqual(srv.t["elementos"], [])

    def test_servidor_da_obra_fica_de_fora(self):
        self.assertEqual(E.main(["x", "--url", P.URL_PADRAO, "--chave", "k"]), 1)
        h = E.host(P.URL_PADRAO)
        variacoes = [P.URL_PADRAO, P.URL_PADRAO.upper(), f"http://{h}", f"https://{h}/", f"https://{h}/rest/v1",
                     f"HTTPS://{h.upper()}:443/x?y=1", f"https://{h}.", h, f"  https://{h}  "]
        for url in variacoes:
            self.assertTrue(E.e_servidor_da_obra(url), url)
            self.assertEqual(E.main(["x", "--url", url, "--chave", "k"]), 1, url)
        self.assertEqual(E.main(["x", "--url", "", "--chave", "k"]), 1)  # sem host: recusa
        # Unicode (29/11, revisor): letra de largura cheia e ponto ideográfico chegam no mesmo host pela rede
        largura_cheia = "".join(chr(ord(ch) + 0xFEE0) if "a" <= ch <= "z" else ch for ch in h)
        for url in (f"https://{largura_cheia}", f"https://{h.replace('.', chr(0x3002))}", f"https://{largura_cheia.replace('.', chr(0x3002))}/"):
            self.assertEqual(E.host(url), h, url)
            self.assertTrue(E.e_servidor_da_obra(url), url)
            self.assertEqual(E.main(["x", "--url", url, "--chave", "k"]), 1, url)
        # host que não se normaliza (rótulo longo demais): vazio, e o envio recusa
        self.assertEqual(E.host("https://" + "a" * 70 + ".supabase.co"), "")
        self.assertEqual(E.main(["x", "--url", "https://" + "a" * 70 + ".supabase.co", "--chave", "k"]), 1)

    def test_servidor_de_testes_passa_pela_trava(self):
        for url in ("https://tbscnqazrveiaoqgpgxs.supabase.co", "HTTPS://TBSCNQAZRVEIAOQGPGXS.supabase.co/"):
            self.assertFalse(E.e_servidor_da_obra(url), url)
        # parecido com o da obra, mas outro host: não é o da obra
        self.assertFalse(E.e_servidor_da_obra(f"https://{E.host(P.URL_PADRAO)}.exemplo.test"))


if __name__ == "__main__":
    unittest.main()
