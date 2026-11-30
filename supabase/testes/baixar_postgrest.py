"""Baixa o executável do PostgREST (o servidor de API que o Supabase usa), sem Docker.

Duas fontes, para uma queda de rede não derrubar o teste:
- a imagem do Supabase no registro público da Amazon (public.ecr.aws/supabase/postgrest);
- o release do próprio PostgREST no GitHub (postgrest-<versão>-linux-static-x86-64.tar.xz).
No GitHub Actions o release vem primeiro (mesma rede); fora dele, o registro (o GitHub é bloqueado
nas sessões do Claude). Cada fonte tenta 3 vezes, com espera crescente (5 s, 15 s), antes da outra.

Versão fixa: PGRST_VERSAO (o workflow define, e a chave do cache usa a mesma), ou o argumento,
ou o padrão abaixo. Trocar a versão = mudar aqui (PADRAO e SHA256) e no .github/workflows/testes.yml.
O executável só é gravado e só roda se o sha256 bater com o fixado aqui (as duas fontes entregam o mesmo
arquivo; conferido em 30/11/2026). O do cache também é conferido antes de rodar.

Uso: python3 -I supabase/testes/baixar_postgrest.py [versão]
Imprime o caminho do executável (fica em ~/.cache/sistema-obra/postgrest-<versão>/postgrest; o
CI guarda essa pasta no cache do GitHub, então só baixa quando a versão muda).
"""
import io
import json
import os
import subprocess
import sys
import tarfile
import time
import hashlib

PADRAO = "v13.0.7"
# sha256 do executável linux x86-64 (bin/postgrest da imagem = postgrest do release linux-static)
SHA256 = {
    "v13.0.7": "036738687f9814a9db5f3d78afa6e614bcf20c66add04455e34ea494784db7b3",
}
VERSAO = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PGRST_VERSAO") or PADRAO
REPO = "supabase/postgrest"
DESTINO = os.path.expanduser(f"~/.cache/sistema-obra/postgrest-{VERSAO}")
BIN = os.path.join(DESTINO, "postgrest")
ESPERAS = (5, 15)  # entre as 3 tentativas de cada fonte
ACEITA = ",".join([
    "application/vnd.oci.image.index.v1+json",
    "application/vnd.docker.distribution.manifest.list.v2+json",
    "application/vnd.oci.image.manifest.v1+json",
    "application/vnd.docker.distribution.manifest.v2+json",
])


class FalhaDeDownload(Exception):
    pass


def baixar(url, cabecalhos=()):
    # curl respeita o proxy e os certificados do ambiente. A mensagem de erro leva só o endereço,
    # nunca os cabeçalhos (o token do registro).
    cmd = ["curl", "-fsSL", "--retry", "2", "--retry-delay", "3", "--retry-all-errors", "--max-time", "300"]
    for c in cabecalhos:
        cmd += ["-H", c]
    r = subprocess.run(cmd + [url], capture_output=True)
    if r.returncode != 0:
        msg = r.stderr.decode("utf-8", "replace").strip()
        raise FalhaDeDownload(f"curl saiu com {r.returncode} em {url.split('?')[0]}: {msg}")
    return r.stdout


def sha256(conteudo):
    return hashlib.sha256(conteudo).hexdigest()


def gravar(conteudo):
    # confere antes de gravar: arquivo trocado no caminho nunca vira executável aqui
    achado = sha256(conteudo)
    if achado != SHA256[VERSAO]:
        raise FalhaDeDownload(f"sha256 diferente do fixado ({achado}); o arquivo não foi gravado")
    with open(BIN, "wb") as f:
        f.write(conteudo)
    os.chmod(BIN, 0o755)


def do_registro():
    token = json.loads(baixar(f"https://public.ecr.aws/token/?scope=repository:{REPO}:pull"))["token"]
    base = f"https://public.ecr.aws/v2/{REPO}"
    auth = f"Authorization: Bearer {token}"
    indice = json.loads(baixar(f"{base}/manifests/{VERSAO}", [auth, f"Accept: {ACEITA}"]))
    if "manifests" in indice:
        digest = next(
            m["digest"] for m in indice["manifests"]
            if m.get("platform", {}).get("os") == "linux" and m.get("platform", {}).get("architecture") == "amd64"
        )
        manifesto = json.loads(baixar(f"{base}/manifests/{digest}", [auth, f"Accept: {ACEITA}"]))
    else:
        manifesto = indice
    for camada in manifesto["layers"]:
        with tarfile.open(fileobj=io.BytesIO(baixar(f"{base}/blobs/{camada['digest']}", [auth]))) as t:
            for membro in t.getmembers():
                if membro.isfile() and membro.name.lstrip("./") == "bin/postgrest":
                    gravar(t.extractfile(membro).read())
                    return
    raise FalhaDeDownload(f"não achei bin/postgrest na imagem {REPO}:{VERSAO}")


def do_github():
    nome = f"postgrest-{VERSAO}-linux-static-x86-64.tar.xz"
    url = f"https://github.com/PostgREST/postgrest/releases/download/{VERSAO}/{nome}"
    with tarfile.open(fileobj=io.BytesIO(baixar(url)), mode="r:xz") as t:
        for membro in t.getmembers():
            if membro.isfile() and os.path.basename(membro.name) == "postgrest":
                gravar(t.extractfile(membro).read())
                return
    raise FalhaDeDownload(f"não achei o executável postgrest em {nome}")


def funciona():
    """O executável existe, tem o sha256 fixado e roda (um cache ou download estragado não passa)."""
    if not os.access(BIN, os.X_OK):
        return False
    with open(BIN, "rb") as f:
        if sha256(f.read()) != SHA256[VERSAO]:
            print("[baixar_postgrest] o executável guardado não tem o sha256 fixado: baixa de novo", file=sys.stderr)
            return False
    try:
        r = subprocess.run([BIN, "--version"], capture_output=True, timeout=30)
    except (OSError, subprocess.TimeoutExpired):
        return False
    if r.returncode != 0:
        return False
    saida = (r.stdout + r.stderr).decode("utf-8", "replace").strip()
    if VERSAO.lstrip("v") not in saida:
        print(f"[baixar_postgrest] aviso: pedi {VERSAO}, o executável diz {saida!r}", file=sys.stderr)
    return True


def main():
    if VERSAO not in SHA256:
        sys.exit(f"PostgREST {VERSAO}: sem sha256 fixado em supabase/testes/baixar_postgrest.py (SHA256). "
                 "Confira o arquivo das duas fontes e acrescente o sha256 antes de usar outra versão.")
    if funciona():
        print(BIN)
        return
    os.makedirs(DESTINO, exist_ok=True)
    fontes = [("registro da Amazon", do_registro), ("release do GitHub", do_github)]
    if os.environ.get("GITHUB_ACTIONS") == "true":
        fontes.reverse()
    erros = []
    for nome, fonte in fontes:
        for tentativa in range(len(ESPERAS) + 1):
            try:
                fonte()
                if funciona():
                    print(BIN)
                    return
                raise FalhaDeDownload("o arquivo baixado não roda")
            except (FalhaDeDownload, OSError, ValueError, KeyError, StopIteration, tarfile.TarError) as e:
                erros.append(f"{nome}, tentativa {tentativa + 1}: {e}")
                print(f"[baixar_postgrest] {erros[-1]}", file=sys.stderr)
                if tentativa < len(ESPERAS):
                    time.sleep(ESPERAS[tentativa])
    if os.path.exists(BIN):
        os.remove(BIN)
    titulo = f"FALHA DE DOWNLOAD do PostgREST {VERSAO}, não é do código: as duas fontes falharam. Rode o teste de novo."
    if os.environ.get("GITHUB_ACTIONS") == "true":
        print(f"::error title=Falha de download (não é do código)::{titulo}", file=sys.stderr)
    sys.exit(titulo + "\n" + "\n".join(erros))


main()
