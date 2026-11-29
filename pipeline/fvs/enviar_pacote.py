"""Envia ao servidor o pacote que o --so-gerar já gravou no PC, sem ler as pranchas de novo (28/11/2026).

Por quê: o publicar_planta lê as pranchas e gera tudo de novo antes de enviar (20 a 30 min por pavimento), e a
publicação pede a janela com o vigia do Autodoc desligado. Assim a geração e o teste ficam com o vigia ligado, e
a janela é só para o envio.

O que faz, para cada planta da pasta (o relatorio.json do --so-gerar diz quais):
1. Confere o sha256 do manifest.json e do pacote.bin com o do relatorio.json: o que sobe é o que foi testado.
2. Confere os nomes dos elementos com a regra do banco (nomes_no_banco).
3. Troca os ids locais (id_local, calculados do nome) pelos ids do servidor: o pacote.bin só tem imagens e
   não muda; no manifest mudam as chaves dos elementos, o "ambiente" dos pontos e o "planta_id".
4. Compara por hash com a planta vigente do servidor: o manifest montado com o id da vigente e o pacote.bin com
   os hashes da tabela "arquivos". Igual: não envia (nada se repete). Diferente: envia e a nova substitui a vigente.
Só plantas de ambientes (arquitetura) e de instalações; elementos só A (ambiente) e E (esquadria).

Uso (na pasta pipeline):
    py fvs/enviar_pacote.py PASTA [PASTA ...] --url https://<servidor>.supabase.co --chave <publishable> [--so-ver]
PASTA: a pasta do --so-gerar (com relatorio.json). Mande a planta de ambientes antes das instalações do mesmo
pavimento: o ponto acha o ambiente pelo elemento que ela cria. --so-ver: diz o que subiria, sem gravar nada.
O servidor da obra fica de fora: este envio é só para o de testes, até o Nicolas aprovar.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
import urllib.parse
import uuid

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import nomes_no_banco  # noqa: E402
import pacote  # noqa: E402
import publicar_planta as P  # noqa: E402

DISCIPLINAS = ("arquitetura", "hidro", "sanitario", "eletrico", "preventivo", "spda")
TIPOS = ("A", "E")


class ErroEnvio(Exception):
    pass


def host(url: str) -> str:
    """O host da URL em minúsculas, sem ponto no fim; sem esquema ("zktsuw...supabase.co") também vale.

    Normalizado como a rede faz (IDNA: letra de largura cheia vira a comum, o ponto ideográfico vira ponto), para
    a trava não ser furada com Unicode (29/11/2026, achado do revisor de segurança). Host que não se normaliza ou
    que não fica só em ASCII volta vazio, e o envio recusa."""
    url = url.strip()
    if "//" not in url:
        url = "//" + url
    try:
        bruto = urllib.parse.urlsplit(url).hostname or ""
        h = bruto.encode("idna").decode("ascii") if bruto else ""
    except (UnicodeError, ValueError):
        return ""
    h = h.rstrip(".").lower()
    return h if h.isascii() else ""


def e_servidor_da_obra(url: str) -> bool:
    """A trava do servidor da obra compara o host, não o texto da URL (28/11/2026, achado do revisor de segurança:
    com maiúscula, http:// ou caminho a mais, a comparação do texto não pegava)."""
    return host(url) == host(P.URL_PADRAO)


def ler_pasta(pasta: pathlib.Path) -> tuple[dict, list[dict]]:
    """(relatorio, [trecho com "dir", "man", "bin"]) das plantas de ambientes e instalações, com os hashes conferidos."""
    rel = json.loads((pasta / "relatorio.json").read_text(encoding="utf-8"))
    saida = []
    for t in rel["trechos"]:
        if t.get("disciplina") not in DISCIPLINAS:
            continue
        d = pasta / t["pasta"]
        man, binario = (d / "manifest.json").read_bytes(), (d / "pacote.bin").read_bytes()
        if pacote.sha256(man) != t["manifest"]["sha256"] or pacote.sha256(binario) != t["pacote"]["sha256"]:
            raise ErroEnvio(f"{d}: o pacote mudou depois de gerado (hash diferente do relatorio.json); gere de novo")
        saida.append({**t, "dir": d, "man": man, "bin": binario})
    return rel, saida


def mapa_de_ids(obra: str, pavimento: str, existentes: list[dict]) -> dict[str, str]:
    """{id local (id_local do --so-gerar): id no servidor}, pelo tipo e nome de cada elemento do pavimento."""
    return {P.id_local(obra, pavimento, e["tipo"], e["nome"]): e["id"] for e in existentes if not e.get("apagado")}


def remontar(man: dict, mapa: dict[str, str], planta_id: str, pavimento: str) -> tuple[bytes, int]:
    """O manifest com os ids do servidor, na mesma ordem que o pacote.montar grava (chaves ordenadas).
    Devolve (bytes, pontos que perderam o ambiente porque ele não está no servidor)."""
    m = dict(man)
    m["planta_id"] = planta_id
    m["pavimento"] = pavimento
    els = {}
    for eid, e in (man.get("elementos") or {}).items():
        if e.get("tipo") not in TIPOS:
            raise ErroEnvio(f"elemento {e.get('nome')} de tipo {e.get('tipo')}: este envio só leva ambientes e esquadrias")
        if eid not in mapa:
            raise ErroEnvio(f"o elemento {e.get('nome')} não está no servidor")
        e = dict(e)
        if e.get("ambiente"):
            if e["ambiente"] not in mapa:
                raise ErroEnvio(f"a esquadria {e.get('nome')} aponta para um ambiente que não está no servidor")
            e["ambiente"] = mapa[e["ambiente"]]
        els[mapa[eid]] = e
    m["elementos"] = {k: els[k] for k in sorted(els)}
    perdidos = 0
    if man.get("pontos"):
        pts = {}
        for pid in sorted(man["pontos"]):
            p = dict(man["pontos"][pid])
            if p.get("ambiente"):
                if p["ambiente"] in mapa:
                    p["ambiente"] = mapa[p["ambiente"]]
                else:  # como no publicar_planta (ambiente_pelo_id): sem o ambiente no servidor, vai sem o campo
                    p.pop("ambiente")
                    perdidos += 1
            pts[pid] = p
        m["pontos"] = pts
    return json.dumps(m, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), perdidos


def enviar(srv, pasta: pathlib.Path, so_ver: bool = False, aceita_ambientes: bool = False) -> list[dict]:
    rel, trechos = ler_pasta(pasta)
    nomes = sorted({e["nome"] for t in trechos for e in (json.loads(t["man"]).get("elementos") or {}).values()})
    fora = nomes_no_banco.recusados_em_python(nomes)
    if fora:
        raise ErroEnvio(f"nomes que o banco recusa: {', '.join(fora[:10])}")
    obra = srv.obra(rel["obra"])
    pav = srv.pavimento(obra["id"], rel["pavimento"])
    existentes = srv.obter("elementos", {"obra_id": f"eq.{obra['id']}", "pavimento_id": f"eq.{pav['id']}"})
    lidas = [(e["tipo"], e["nome"], e.get("secao") or "") for t in trechos for e in (json.loads(t["man"]).get("elementos") or {}).values()]
    novas = P.pecas_a_criar(existentes, lidas)
    if novas and not aceita_ambientes:
        raise ErroEnvio(f"{len(novas)} ambientes novos em elementos: use --aceita-ambientes (a migração do núcleo já está no servidor?)")
    if novas and not so_ver:
        print(f"  criando {len(novas)} elementos: {', '.join(n for _, n, _ in novas[:12])}{' ...' if len(novas) > 12 else ''}")
        existentes += srv.inserir("elementos", [
            {**srv._base(obra["id"]), "id": str(uuid.uuid4()), "pavimento_id": pav["id"], "tipo": t, "nome": n, "secao": s or None}
            for t, n, s in novas])
    mapa = mapa_de_ids(rel["obra"], rel["pavimento"], existentes)
    if so_ver:  # os que seriam criados, com um id de mentira, só para comparar
        mapa |= {P.id_local(rel["obra"], rel["pavimento"], t, n): f"(novo) {n}" for t, n, _ in novas}
    plantas = srv.obter("plantas", {"obra_id": f"eq.{obra['id']}", "pavimento_id": f"eq.{pav['id']}"})
    arqs = {a["id"]: a for a in srv.obter("arquivos", {"obra_id": f"eq.{obra['id']}", "select": "id,hash"})}
    saida = []
    for t in trechos:
        man = json.loads(t["man"])
        setores = [s for s in srv.obter("setores", {"obra_id": f"eq.{obra['id']}", "pavimento_id": f"eq.{pav['id']}"})
                   if not s.get("apagado") and s["nome_projeto"].strip().lower() == t["trecho"].lower() and s["disciplina"] == t["disciplina"]]
        vigente = P.planta_vigente(plantas, setores[0]["id"]) if setores else None
        r = {"pavimento": pav["nome"], "trecho": t["trecho"], "disciplina": t["disciplina"], "substitui": vigente,
             "mb": round((len(t["bin"]) + len(t["man"])) / 1e6, 2)}
        if vigente:
            v = next(p for p in plantas if p["id"] == vigente)
            igual, _ = remontar(man, mapa, vigente, pav["nome"])
            if pacote.sha256(igual) == (arqs.get(v["manifest_id"]) or {}).get("hash") \
                    and pacote.sha256(t["bin"]) == (arqs.get(v["pacote_id"]) or {}).get("hash"):
                saida.append({**r, "acao": "igual"})
                continue
        planta_id = str(uuid.uuid4())
        novo, perdidos = remontar(man, mapa, planta_id, pav["nome"])
        r.update({"acao": "enviaria" if so_ver else "enviou", "pontos_sem_ambiente_no_servidor": perdidos,
                  "locais": len(man.get("pontos") or {}) if t["disciplina"] != "arquitetura" else len(man.get("elementos") or {})})
        if not so_ver:
            setor = srv.setor(obra["id"], pav["id"], t["trecho"], t["disciplina"])
            base = f"{obra['id']}/fvs/plantas/{planta_id}"
            man_id = srv.enviar_arquivo(obra["id"], f"{base}/manifest.json", novo, "application/json", "manifest.json")
            pac_id = srv.enviar_arquivo(obra["id"], f"{base}/pacote.bin", t["bin"], "application/octet-stream", "pacote.bin")
            srv.inserir("plantas", [{**srv._base(obra["id"]), "id": planta_id, "pavimento_id": pav["id"], "setor_id": setor["id"],
                                     "prancha": man["prancha"], "revisao": man["revisao"], "largura": man["largura"],
                                     "altura": man["altura"], "manifest_id": man_id, "pacote_id": pac_id,
                                     "elementos": r["locais"], "substitui_id": vigente}])
            r["planta_id"] = planta_id
        saida.append(r)
    return saida


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Envia o pacote já gerado (--so-gerar) ao servidor, sem gerar de novo.")
    ap.add_argument("pastas", nargs="+", help="pastas do --so-gerar, na ordem: ambientes antes das instalações")
    ap.add_argument("--url", required=True)
    ap.add_argument("--chave", required=True)
    ap.add_argument("--so-ver", action="store_true", help="diz o que subiria, sem gravar nada")
    ap.add_argument("--aceita-ambientes", action="store_true")
    ap.add_argument("--email")
    args = ap.parse_args(argv)
    if e_servidor_da_obra(args.url) or not host(args.url):
        print("PROBLEMA: o servidor da obra fica de fora deste envio (só o de testes, até o Nicolas aprovar)")
        return 1
    try:
        sb = P.Supabase(args.url, args.chave)
        P.entrar(sb, args.email)
        import sessao_local

        srv = P.Servidor(sb, sessao_local.dispositivo_id())
        total = 0.0
        for pasta in args.pastas:
            print(f"== {pasta}")
            for r in enviar(srv, pathlib.Path(pasta), args.so_ver, args.aceita_ambientes):
                extra = f", {r['pontos_sem_ambiente_no_servidor']} pontos sem o ambiente no servidor" if r.get("pontos_sem_ambiente_no_servidor") else ""
                print(f"  {r['pavimento']} · {r['trecho']} ({r['disciplina']}): {r['acao']}"
                      + ("" if r["acao"] == "igual" else f", {r['mb']} MB, {r['locais']} locais{extra}"))
                total += 0 if r["acao"] == "igual" else r["mb"]
        print(f"Total {'a enviar' if args.so_ver else 'enviado'}: {round(total, 2)} MB")
    except (ErroEnvio, P.ErroPublicacao, P.ErroExportacao, pacote.ErroPacote) as e:
        print(f"PROBLEMA: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
