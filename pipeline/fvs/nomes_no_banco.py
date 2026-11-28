"""Confere, no PC, se os nomes dos elementos de um pacote entram na tabela "elementos" do servidor.

28/11/2026: a publicação no servidor de testes parou com HTTP 400 em "Escada 2" (o check do núcleo não aceita espaço
no nome do elemento: "V46", não "V 46"). O erro tinha de aparecer no PC, antes de pedir a janela com o vigia desligado.

A regra é lida da própria migração do núcleo (supabase/migrations/20261103120000_nucleo.sql), para não divergir.
Com o Postgres portátil dos testes do banco (o mesmo de supabase/testes/rodar_testes_windows.py) a regra roda no
Postgres de verdade; sem ele, roda a mesma expressão em Python.

Uso:  py pipeline/fvs/nomes_no_banco.py PASTA_DO_PACOTE [...]   (a pasta do --so-gerar; lê os manifest.json)
Saída 0 = todos os nomes entram; 1 = lista os que o banco recusaria.
"""
from __future__ import annotations

import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

RAIZ = pathlib.Path(__file__).resolve().parents[2]
MIGRACAO = RAIZ / "supabase" / "migrations" / "20261103120000_nucleo.sql"
BIN = pathlib.Path(os.environ.get("PGBIN") or pathlib.Path.home() / ".cache" / "sistema-obra" / "embedded-postgres" / "node_modules"
                   / "@embedded-postgres" / "windows-x64" / "native" / "bin")
PORTA = 54339  # outra que a dos testes do banco (54329), para rodar junto


def regra_do_nome(migracao: pathlib.Path = MIGRACAO) -> str:
    """A expressão do check de "nome" da tabela elementos, como está na migração (ex.: nome ~ '^\\S+$')."""
    sql = migracao.read_text(encoding="utf-8")
    bloco = re.search(r"create table public\.elementos \((.*?)\n\);", sql, re.S)
    if not bloco:
        raise RuntimeError(f"não achei a tabela elementos em {migracao.name}")
    m = re.search(r"^\s*nome\s+text not null check \((.+)\),", bloco.group(1), re.M)
    if not m:
        raise RuntimeError("não achei o check do nome da tabela elementos")
    return m.group(1).strip()


def recusados_em_python(nomes: list[str], regra: str | None = None) -> list[str]:
    """Os nomes que a regra recusa, sem Postgres (só a forma "nome ~ '<regex>'" da migração)."""
    regra = regra or regra_do_nome()
    m = re.fullmatch(r"nome ~ '(.+)'", regra)
    if not m:
        raise RuntimeError(f"regra do nome que não sei rodar sem Postgres: {regra}")
    # o \S do Postgres é o mesmo do Python para estes textos (espaço, tab, quebra de linha)
    padrao = re.compile(m.group(1).replace("''", "'"))
    return [n for n in nomes if not padrao.search(n)]


def tem_postgres() -> bool:
    return (BIN / ("initdb.exe" if os.name == "nt" else "initdb")).exists() and _tem_psycopg()


def _tem_psycopg() -> bool:
    try:
        import psycopg  # noqa: F401
    except ImportError:
        return False
    return True


def recusados_no_postgres(nomes: list[str], regra: str | None = None) -> list[str]:
    """Os nomes que o Postgres portátil recusa com o check da migração. Sobe um Postgres descartável e apaga no fim."""
    import psycopg

    regra = regra or regra_do_nome()
    ext = ".exe" if os.name == "nt" else ""
    tmp = tempfile.mkdtemp(prefix="nomes_no_banco_")
    dados = os.path.join(tmp, "dados")
    try:
        subprocess.run([str(BIN / f"initdb{ext}"), "-D", dados, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale"],
                       check=True, capture_output=True)
        subprocess.Popen([str(BIN / f"pg_ctl{ext}"), "-D", dados, "-l", os.path.join(tmp, "log"), "-o", f"-p {PORTA} -h 127.0.0.1",
                          "start"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        conn = None
        for _ in range(60):
            try:
                conn = psycopg.connect(f"host=127.0.0.1 port={PORTA} user=postgres dbname=postgres", autocommit=True)
                break
            except psycopg.OperationalError:
                time.sleep(0.5)
        if conn is None:
            raise RuntimeError("o Postgres portátil não subiu")
        with conn:
            conn.execute(f"create table elementos_nome (nome text not null check ({regra}))")
            fora = []
            for n in nomes:
                try:
                    conn.execute("insert into elementos_nome (nome) values (%s)", (n,))
                except psycopg.errors.CheckViolation:
                    fora.append(n)
            return fora
    finally:
        subprocess.run([str(BIN / f"pg_ctl{ext}"), "-D", dados, "-m", "immediate", "stop"], capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)


def recusados(nomes: list[str]) -> tuple[list[str], str]:
    """(nomes recusados, "postgres" ou "python")."""
    if tem_postgres():
        return recusados_no_postgres(nomes), "postgres"
    return recusados_em_python(nomes), "python"


def nomes_do_pacote(pasta: pathlib.Path) -> list[str]:
    """Os nomes dos elementos de todos os manifest.json da pasta do --so-gerar."""
    nomes = []
    for man in sorted(pathlib.Path(pasta).rglob("manifest.json")):
        m = json.loads(man.read_text(encoding="utf-8"))
        nomes += [e["nome"] for e in (m.get("elementos") or {}).values()]
    return nomes


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 2
    nomes = sorted({n for p in argv for n in nomes_do_pacote(pathlib.Path(p))})
    fora, onde = recusados(nomes)
    print(f"{len(nomes)} nomes de elementos; regra do banco: {regra_do_nome()} (rodada no {onde})")
    if fora:
        print(f"PROBLEMA: o banco recusaria {len(fora)}: {', '.join(fora[:20])}")
        return 1
    print("todos entram")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
