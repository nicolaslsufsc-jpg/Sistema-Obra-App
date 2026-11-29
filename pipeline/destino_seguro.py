"""Trava do destino dos scripts que gravam só no servidor de testes: lista de PERMITIDOS (29/11/2026).

Por quê: a trava antiga era uma lista de proibidos (o host do servidor da obra) e o revisor de segurança a furou
três vezes (28 e 29/11): maiúscula e caminho, depois Unicode (letra de largura cheia, ponto ideográfico) e por fim
"%2e" / "%7a" no host. Em todos os casos, o texto que a trava comparava não era o host em que a biblioteca
conectava. Agora:

1. O host comparado é o MESMO que o urllib usa para conectar: o de `urllib.request.Request(url).host` (que já
   decodifica o "%"), normalizado por IDNA, em minúsculas, sem porta e sem o ponto do fim.
2. Só passa host da lista de permitidos (o servidor de testes; localhost e 127.0.0.1 só quando pedido, para teste).
   O host do servidor da obra é recusado também de forma explícita, no mesmo valor (cinto e suspensório).
3. Recusa URL com usuário, "@", "%" no host, barra invertida, espaço, consulta, fragmento ou caminho, e host com
   caractere fora de [a-z0-9.-] depois de normalizado.
4. Devolve a URL refeita só com o esquema e o host conferido: é ela que o script usa para conectar.
"""
from __future__ import annotations

import argparse
import re
import urllib.parse
import urllib.request

# o servidor de testes (app de testes, ramo "trabalho"); nada mais grava por estes scripts
PERMITIDOS = ("tbscnqazrveiaoqgpgxs.supabase.co",)
# só para os testes do próprio PC (servidor de mentira); nunca entra sem --permitir-host
LOCAIS = ("localhost", "127.0.0.1")
# o servidor da obra (oficial): recusado sempre, mesmo que alguém o ponha na lista acima
OFICIAL = "zktsuwxgvvyufuihkndj.supabase.co"

_HOST = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)*$")


class DestinoRecusado(Exception):
    pass


def host_de_conexao(url: str) -> tuple[str, str, str]:
    """(esquema, host, porta) em que o urllib conectaria com esta URL, normalizados. Recusa o que é estranho."""
    if not isinstance(url, str) or not url:
        raise DestinoRecusado("endereço vazio")
    if any(ch.isspace() or ord(ch) < 32 for ch in url) or "\\" in url:
        raise DestinoRecusado("endereço com espaço, caractere de controle ou barra invertida")
    try:
        partes = urllib.parse.urlsplit(url)
        pedido = urllib.request.Request(url)
    except ValueError as e:
        raise DestinoRecusado(f"endereço que não dá para ler ({e})") from e
    if pedido.type not in ("https", "http"):
        raise DestinoRecusado("o endereço precisa começar com https://")
    if "@" in partes.netloc or partes.username or partes.password:
        raise DestinoRecusado("endereço com usuário ou \"@\"")
    if partes.query or partes.fragment or partes.path not in ("", "/"):
        raise DestinoRecusado("endereço com caminho, consulta ou fragmento: use só https://<servidor>")
    if "%" in partes.netloc:
        raise DestinoRecusado("endereço com \"%\" no servidor")
    h = pedido.host or ""
    if not h or any(c in h for c in "%@\\ ") or h.startswith("["):
        raise DestinoRecusado("servidor do endereço inválido")
    porta = ""
    if ":" in h:
        h, _, porta = h.rpartition(":")
        if not porta.isdigit() or ":" in h:
            raise DestinoRecusado("porta do endereço inválida")
    try:
        h = h.encode("idna").decode("ascii")
    except UnicodeError as e:
        raise DestinoRecusado(f"servidor do endereço inválido ({e})") from e
    h = h.lower()
    if h.endswith("."):
        h = h[:-1]
    if not _HOST.match(h):
        raise DestinoRecusado("servidor do endereço com caractere fora de a-z, 0-9, ponto e hífen")
    return pedido.type, h, porta


def conferir_destino(url: str, permitir_host: tuple[str, ...] | list[str] = ()) -> str:
    """A URL refeita (esquema + host conferido) se o host está na lista de permitidos; senão DestinoRecusado.
    permitir_host: só localhost / 127.0.0.1, para os testes do PC."""
    extras = {str(x).strip().lower() for x in permitir_host or ()}
    fora = extras - set(LOCAIS)
    if fora:
        raise DestinoRecusado(f"--permitir-host só aceita {', '.join(LOCAIS)} (recusei {', '.join(sorted(fora))})")
    esquema, h, porta = host_de_conexao(url)
    if h == OFICIAL or h.endswith("." + OFICIAL):
        raise DestinoRecusado("esse é o servidor da obra (oficial): este script só grava no servidor de testes, "
                              "até o Nicolas aprovar")
    if h in PERMITIDOS:
        if esquema != "https":
            raise DestinoRecusado("o servidor de testes só por https://")
        canonica = f"https://{h}" + (f":{porta}" if porta and porta != "443" else "")
    elif h in extras:
        canonica = f"{esquema}://{h}" + (f":{porta}" if porta else "")
    else:
        raise DestinoRecusado(f"servidor fora da lista de permitidos ({h}); só o servidor de testes "
                              f"({', '.join(PERMITIDOS)})")
    # a URL refeita conecta no mesmo host que foi conferido
    if host_de_conexao(canonica)[1] != h:
        raise DestinoRecusado("o endereço refeito não bate com o conferido")
    return canonica


# ---------------------------------------------------------------------------
# Scripts que podem gravar no servidor da obra (29/11/2026, aprovado pelo Professor): publicar_planta,
# publicar_fichas, publicar_historico, projetos/importar_lista e fvs/publicar_demo. Antes, sem --url, eles iam
# para o servidor da obra sem perguntar nada. Agora:
#   - sem --oficial: só a lista de permitidos (o servidor de testes), como os scripts acima; sem --url, para;
#   - com --oficial: só o host do servidor da obra, e pede que se digite o endereço dele para confirmar;
#   - rodada sem ninguém para digitar (o vigia, com --sem-perguntar): --confirmo-oficial <host>, exatamente o host
#     do servidor da obra. Sem isso, para sem conectar.
# ---------------------------------------------------------------------------

URL_OFICIAL = f"https://{OFICIAL}"


def acrescentar_opcoes(ap) -> None:
    """--url, --oficial, --confirmo-oficial e --permitir-host num argparse."""
    ap.add_argument("--url", default=None, help="servidor de testes (https://...); para o servidor da obra, --oficial")
    ap.add_argument("--oficial", action="store_true",
                    help="grava no servidor da obra (oficial): só com a aprovação do Nicolas; pede para digitar o endereço")
    ap.add_argument("--confirmo-oficial", metavar="HOST", default=None,
                    help=f"com --oficial, sem pergunta (rodadas agendadas): exatamente {OFICIAL}")
    ap.add_argument("--permitir-host", action="append", default=[], help=argparse.SUPPRESS)


def conferir_oficial(url: str, confirmo: str | None = None, perguntar=None, sem_perguntar: bool = False) -> str:
    """A URL do servidor da obra, se a URL é ele (no host em que o urllib conecta) e a confirmação bate."""
    esquema, h, porta = host_de_conexao(url)
    if h != OFICIAL or esquema != "https" or porta not in ("", "443"):
        raise DestinoRecusado(f"com --oficial, só o servidor da obra (https://{OFICIAL}); recusei {h}")
    if confirmo is not None:
        if confirmo != OFICIAL:
            raise DestinoRecusado(f"--confirmo-oficial tem de ser exatamente {OFICIAL}")
        return URL_OFICIAL
    if sem_perguntar:
        raise DestinoRecusado(f"--oficial sem ninguém para confirmar: passe --confirmo-oficial {OFICIAL}")
    print(f"ATENÇÃO: isto grava no SERVIDOR DA OBRA (oficial), {OFICIAL}.")
    perguntar = perguntar or (lambda texto: input(texto))  # o input da hora (os testes o trocam)
    try:
        digitado = perguntar("Para confirmar, digite o endereço do servidor (ou Enter para parar): ")
    except (EOFError, KeyboardInterrupt) as e:
        raise DestinoRecusado("sem confirmação: nada foi feito") from e
    if (digitado or "").strip() != OFICIAL:
        raise DestinoRecusado("a confirmação não bate com o servidor da obra: nada foi feito")
    return URL_OFICIAL


def escolher_destino(args, perguntar=None) -> str:
    """A URL em que o script vai conectar, conforme --url / --oficial / --confirmo-oficial. Recusa com
    DestinoRecusado antes de qualquer conexão."""
    url = getattr(args, "url", None)
    confirmo = getattr(args, "confirmo_oficial", None)
    if getattr(args, "oficial", False):
        return conferir_oficial(url or URL_OFICIAL, confirmo, perguntar, bool(getattr(args, "sem_perguntar", False)))
    if confirmo is not None:
        raise DestinoRecusado("--confirmo-oficial só vale junto com --oficial")
    if not url:
        raise DestinoRecusado("diga o servidor: --url <servidor de testes>, ou --oficial para o servidor da obra")
    return conferir_destino(url, getattr(args, "permitir_host", None) or ())
