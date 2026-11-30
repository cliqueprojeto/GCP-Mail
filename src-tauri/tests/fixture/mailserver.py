#!/usr/bin/env python3
"""Servidor IMAP/SMTP/POP3 com TLS para testes do GCP-Mail.

Uso: mailserver.py <diretório-de-trabalho>
Gera uma CA e um certificado para localhost, abre portas aleatórias e imprime
uma linha JSON com {"imap":p,"smtp":p,"pop3":p,"ca":"caminho"}.
Mensagens recebidas por SMTP são gravadas em <dir>/smtp-N.eml.
"""
import json
import os
import re
import socketserver
import ssl
import subprocess
import sys
import threading
from email import message_from_bytes
from email.utils import format_datetime
from datetime import datetime, timezone

USER = "ana@localhost"
PASS = "senha-certa"

WORK = sys.argv[1]
os.makedirs(WORK, exist_ok=True)


def sh(*args):
    subprocess.run(args, check=True, cwd=WORK, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def make_certs():
    sh("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.pem",
       "-days", "2", "-subj", "/CN=GCP Test CA", "-addext", "basicConstraints=critical,CA:TRUE",
       "-addext", "keyUsage=critical,keyCertSign,cRLSign")
    sh("openssl", "req", "-newkey", "rsa:2048", "-nodes", "-keyout", "srv.key", "-out", "srv.csr", "-subj", "/CN=localhost")
    with open(os.path.join(WORK, "ext.cnf"), "w") as f:
        f.write("subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n")
    sh("openssl", "x509", "-req", "-in", "srv.csr", "-CA", "ca.pem", "-CAkey", "ca.key", "-CAcreateserial",
       "-out", "srv.pem", "-days", "2", "-extfile", "ext.cnf")


make_certs()
CTX = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
CTX.load_cert_chain(os.path.join(WORK, "srv.pem"), os.path.join(WORK, "srv.key"))


def mk(uid, subject, frm, body, flags=(), extra=b"", date="Wed, 01 Jan 2025 10:00:00 +0000"):
    raw = (f"From: {frm}\r\nTo: Ana <ana@localhost>\r\nSubject: {subject}\r\nDate: {date}\r\n"
           f"Message-ID: <m{uid}@fixture>\r\nMIME-Version: 1.0\r\n").encode() + extra + body
    return {"uid": uid, "flags": set(flags), "raw": raw}


PLAIN = b"Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n"
MIXED = (b"Content-Type: multipart/mixed; boundary=\"bb\"\r\n\r\n--bb\r\nContent-Type: multipart/alternative; boundary=\"aa\"\r\n\r\n"
         b"--aa\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nSegue o or\xc3\xa7amento.\r\n"
         b"--aa\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n<p>Segue o <b>or\xc3\xa7amento</b>.</p>\r\n--aa--\r\n"
         b"--bb\r\nContent-Type: application/pdf; name=\"orcamento.pdf\"\r\nContent-Disposition: attachment; filename=\"orcamento.pdf\"\r\n"
         b"Content-Transfer-Encoding: base64\r\n\r\nJVBERi0xLjQKJcOkw7zDtsOfCg==\r\n--bb--\r\n")

LOCK = threading.Lock()
BOXES = {
    "INBOX": {"validity": 7, "next": 4, "msgs": [
        mk(1, "Reunião do projeto", "Maria <maria@exemplo.com.br>", PLAIN + "Olá Ana, vamos falar amanhã?\r\n".encode()),
        mk(2, "Orçamento do festival", "João <joao@exemplo.com.br>", MIXED, flags=["\\Seen"]),
        mk(3, "Black Friday: 70% off", "Loja <news@mail.loja.com>", PLAIN + b"Ofertas!\r\n", extra=b"List-Unsubscribe: <mailto:sair@loja.com>\r\n"),
    ]},
    "Sent": {"validity": 7, "next": 1, "msgs": []},
    "Trash": {"validity": 7, "next": 1, "msgs": []},
    "Archive": {"validity": 7, "next": 1, "msgs": []},
}
SPECIAL = {"Sent": "\\Sent", "Trash": "\\Trash", "Archive": "\\Archive"}


def q(s):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def bodystructure(msg):
    if msg.is_multipart():
        parts = "".join(bodystructure(p) for p in msg.get_payload())
        return f'({parts} {q(msg.get_content_subtype().upper())} ("BOUNDARY" {q(msg.get_boundary() or "x")}) NIL NIL NIL)'
    maintype = msg.get_content_maintype().upper()
    sub = msg.get_content_subtype().upper()
    params = []
    for k, v in msg.get_params()[1:]:
        params += [q(k.upper()), q(v)]
    plist = "(" + " ".join(params) + ")" if params else "NIL"
    payload = msg.get_payload(decode=False) or ""
    size = len(payload.encode() if isinstance(payload, str) else payload)
    enc = q((msg.get("Content-Transfer-Encoding") or "7BIT").upper())
    disp = msg.get_content_disposition()
    dispo = "NIL"
    if disp:
        fn = msg.get_filename()
        dispo = f'({q(disp.upper())} ("FILENAME" {q(fn)}))' if fn else f'({q(disp.upper())} NIL)'
    if maintype == "TEXT":
        return f'({q(maintype)} {q(sub)} {plist} NIL NIL {enc} {size} {payload.count(chr(10)) + 1} NIL {dispo} NIL NIL)'
    return f'({q(maintype)} {q(sub)} {plist} NIL NIL {enc} {size} NIL {dispo} NIL NIL)'


def parse_set(spec, maxval):
    out = set()
    for part in spec.split(","):
        if ":" in part:
            a, b = part.split(":")
            a = maxval if a == "*" else int(a)
            b = maxval if b == "*" else int(b)
            lo, hi = min(a, b), max(a, b)
            out.update(range(lo, hi + 1))
        else:
            out.add(maxval if part == "*" else int(part))
    return out


class Base(socketserver.BaseRequestHandler):
    STARTTLS = False

    def setup(self):
        self.request.settimeout(15)
        if self.STARTTLS:
            self.conn = self.request
        else:
            self.conn = CTX.wrap_socket(self.request, server_side=True)
        self.rf = self.conn.makefile("rb")

    def upgrade(self):
        self.rf.close()
        self.conn = CTX.wrap_socket(self.request, server_side=True)
        self.rf = self.conn.makefile("rb")

    def send(self, data):
        if isinstance(data, str):
            data = data.encode()
        self.conn.sendall(data)

    def readline(self):
        return self.rf.readline()


class Imap(Base):
    def handle(self):
        self.box = None
        self.send("* OK [CAPABILITY IMAP4rev1 MOVE UIDPLUS SPECIAL-USE] GCP fixture\r\n")
        while True:
            line = self.readline()
            if not line:
                return
            line = line.decode().rstrip("\r\n")
            tag, _, rest = line.partition(" ")
            cmd, _, args = rest.partition(" ")
            cmd = cmd.upper()
            try:
                if not self.dispatch(tag, cmd, args):
                    return
            except Exception as e:  # noqa
                self.send(f"{tag} BAD {e}\r\n")

    def msgs(self):
        return BOXES[self.box]["msgs"]

    def fetch_line(self, seq, m, items):
        parts = []
        it = items.upper()
        parts.append(f"UID {m['uid']}")
        if "FLAGS" in it:
            parts.append("FLAGS (" + " ".join(sorted(m["flags"])) + ")")
        if "INTERNALDATE" in it:
            parts.append('INTERNALDATE "01-Jan-2025 10:00:00 +0000"')
        if "RFC822.SIZE" in it:
            parts.append(f"RFC822.SIZE {len(m['raw'])}")
        if "BODYSTRUCTURE" in it:
            parts.append("BODYSTRUCTURE " + bodystructure(message_from_bytes(m["raw"])))
        out = f"* {seq} FETCH (" + " ".join(parts)
        data = b""
        mm = re.search(r"BODY\.PEEK\[\]<(\d+)\.(\d+)>", it)
        if mm:
            start, ln = int(mm.group(1)), int(mm.group(2))
            chunk = m["raw"][start:start + ln]
            data = f" BODY[]<{start}> {{{len(chunk)}}}\r\n".encode() + chunk
        elif "BODY.PEEK[]" in it or "BODY[]" in it:
            data = f" BODY[] {{{len(m['raw'])}}}\r\n".encode() + m["raw"]
        self.send(out.encode() + data + b")\r\n")

    def dispatch(self, tag, cmd, args):
        if cmd == "STARTTLS":
            self.send(f"{tag} OK Begin TLS\r\n")
            self.upgrade()
        elif cmd == "LOGIN" and self.STARTTLS and not isinstance(self.conn, ssl.SSLSocket):
            self.send(f"{tag} NO [PRIVACYREQUIRED] TLS required\r\n")
        elif cmd == "CAPABILITY":
            self.send("* CAPABILITY IMAP4rev1 MOVE UIDPLUS SPECIAL-USE\r\n" + f"{tag} OK\r\n")
        elif cmd == "LOGIN":
            m = re.match(r'"((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"', args) or re.match(r"(\S+) (\S+)", args)
            u, p = m.group(1), m.group(2).replace('\\"', '"').replace("\\\\", "\\")
            if u == USER and p == PASS:
                self.send(f"{tag} OK LOGIN completed\r\n")
            else:
                self.send(f"{tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n")
        elif cmd == "LIST":
            for name in BOXES:
                attr = "\\HasNoChildren" + (" " + SPECIAL[name] if name in SPECIAL else "")
                self.send(f'* LIST ({attr}) "/" {q(name)}\r\n')
            self.send(f"{tag} OK LIST completed\r\n")
        elif cmd in ("SELECT", "EXAMINE"):
            name = args.strip().strip('"')
            if name not in BOXES:
                self.send(f"{tag} NO no such mailbox\r\n")
                return True
            self.box = name
            b = BOXES[name]
            self.send(f"* {len(b['msgs'])} EXISTS\r\n* 0 RECENT\r\n* FLAGS (\\Seen \\Flagged \\Answered \\Deleted \\Draft)\r\n"
                      f"* OK [UIDVALIDITY {b['validity']}] ok\r\n* OK [UIDNEXT {b['next']}] ok\r\n")
            self.send(f"{tag} OK [{'READ-ONLY' if cmd == 'EXAMINE' else 'READ-WRITE'}] done\r\n")
        elif cmd == "FETCH":
            seqs, items = args.split(" ", 1)
            with LOCK:
                ms = self.msgs()
                for s in sorted(parse_set(seqs, len(ms))):
                    if 1 <= s <= len(ms):
                        self.fetch_line(s, ms[s - 1], items)
            self.send(f"{tag} OK FETCH completed\r\n")
        elif cmd == "NOOP":
            self.send(f"{tag} OK NOOP\r\n")
        elif cmd == "LOGOUT":
            self.send(f"* BYE bye\r\n{tag} OK LOGOUT\r\n")
            return False
        elif cmd == "UID":
            sub, _, rest = args.partition(" ")
            sub = sub.upper()
            with LOCK:
                ms = self.msgs()
                maxuid = max([m["uid"] for m in ms], default=0)
                if sub == "FETCH":
                    uset, items = rest.split(" ", 1)
                    wanted = parse_set(uset, maxuid)
                    for i, m in enumerate(ms):
                        if m["uid"] in wanted:
                            self.fetch_line(i + 1, m, items)
                elif sub == "STORE":
                    uset, op, flags = rest.split(" ", 2)
                    fl = set(flags.strip("()").split())
                    for i, m in enumerate(ms):
                        if m["uid"] in parse_set(uset, maxuid):
                            if op.startswith("+"):
                                m["flags"] |= fl
                            else:
                                m["flags"] -= fl
                            if ".SILENT" not in op.upper():
                                self.send(f"* {i+1} FETCH (UID {m['uid']} FLAGS ({' '.join(sorted(m['flags']))}))\r\n")
                elif sub == "MOVE":
                    uset, target = rest.split(" ", 1)
                    target = target.strip('"')
                    moving = [m for m in ms if m["uid"] in parse_set(uset, maxuid)]
                    for m in moving:
                        idx = ms.index(m)
                        ms.remove(m)
                        t = BOXES[target]
                        nm = dict(m, uid=t["next"], flags=set(m["flags"]))
                        t["next"] += 1
                        t["msgs"].append(nm)
                        self.send(f"* {idx+1} EXPUNGE\r\n")
                elif sub == "SEARCH" and re.search(r'UID (\d+):(\d+)', rest):
                    a, z = map(int, re.search(r'UID (\d+):(\d+)', rest).groups())
                    self.send("* SEARCH " + " ".join(str(x["uid"]) for x in ms if a <= x["uid"] <= z) + "\r\n")
                elif sub == "SEARCH":
                    m = re.search(r'TEXT "([^"]*)"', rest)
                    needle = (m.group(1) if m else "").lower()
                    hits = [str(x["uid"]) for x in ms if needle in x["raw"].decode("utf-8", "replace").lower()]
                    self.send("* SEARCH " + " ".join(hits) + "\r\n")
            self.send(f"{tag} OK UID {sub} completed\r\n")
        elif cmd == "APPEND":
            m = re.match(r'"?([^" ]+)"? (\([^)]*\) )?\{(\d+)\}', args)
            name, flags, n = m.group(1), m.group(2) or "", int(m.group(3))
            self.send("+ Ready\r\n")
            data = self.rf.read(n)
            self.readline()
            with LOCK:
                b = BOXES[name]
                b["msgs"].append({"uid": b["next"], "flags": set(flags.strip(" ()").split()), "raw": data})
                b["next"] += 1
            self.send(f"{tag} OK APPEND completed\r\n")
        else:
            self.send(f"{tag} BAD unknown {cmd}\r\n")
        return True


SMTP_COUNT = [0]


class Smtp(Base):
    def handle(self):
        import base64
        self.send("220 fixture ESMTP\r\n")
        authed = False
        rcpts = []
        while True:
            line = self.readline()
            if not line:
                return
            c = line.decode().rstrip("\r\n")
            u = c.upper()
            if (u.startswith("EHLO") or u.startswith("HELO")) and self.STARTTLS and not isinstance(self.conn, ssl.SSLSocket):
                self.send("250-fixture\r\n250 STARTTLS\r\n")
            elif u == "STARTTLS":
                self.send("220 go ahead\r\n")
                self.upgrade()
            elif u.startswith("EHLO") or u.startswith("HELO"):
                self.send("250-fixture\r\n250-AUTH PLAIN LOGIN\r\n250-8BITMIME\r\n250 SMTPUTF8\r\n")
            elif u.startswith("AUTH PLAIN"):
                parts = c.split(" ")
                cred = parts[2] if len(parts) > 2 else None
                if cred is None:
                    self.send("334 \r\n")
                    cred = self.readline().decode().strip()
                _, user, pw = base64.b64decode(cred).decode().split("\x00")
                if user == USER and pw == PASS:
                    authed = True
                    self.send("235 2.7.0 Authentication successful\r\n")
                else:
                    self.send("535 5.7.8 Authentication credentials invalid\r\n")
            elif u.startswith("MAIL FROM"):
                if not authed:
                    self.send("530 5.7.0 Authentication required\r\n")
                else:
                    rcpts = []
                    self.send("250 OK\r\n")
            elif u.startswith("RCPT TO"):
                rcpts.append(c)
                self.send("250 OK\r\n")
            elif u == "DATA":
                self.send("354 go\r\n")
                buf = b""
                while True:
                    l = self.readline()
                    if l in (b".\r\n", b".\n") or not l:
                        break
                    if l.startswith(b".."):
                        l = l[1:]
                    buf += l
                with LOCK:
                    SMTP_COUNT[0] += 1
                    with open(os.path.join(WORK, f"smtp-{SMTP_COUNT[0]}.eml"), "wb") as f:
                        f.write(buf)
                    with open(os.path.join(WORK, f"smtp-{SMTP_COUNT[0]}.rcpt"), "w") as f:
                        f.write("\n".join(rcpts))
                self.send("250 queued\r\n")
            elif u in ("NOOP", "RSET"):
                self.send("250 OK\r\n")
            elif u == "QUIT":
                self.send("221 bye\r\n")
                return
            else:
                self.send("502 unknown\r\n")


POP = [b"From: Pop <pop@exemplo.com>\r\nSubject: Mensagem POP\r\nDate: Thu, 02 Jan 2025 10:00:00 +0000\r\nMessage-ID: <p1@fixture>\r\n\r\nCorpo POP 1\r\n",
       b"From: Pop2 <pop2@exemplo.com>\r\nSubject: Segunda POP\r\nDate: Fri, 03 Jan 2025 10:00:00 +0000\r\nMessage-ID: <p2@fixture>\r\n\r\nCorpo POP 2\r\n.linha com ponto\r\n"]


class Pop(Base):
    def handle(self):
        self.send("+OK POP3 fixture\r\n")
        user = None
        ok = False
        while True:
            line = self.readline()
            if not line:
                return
            c = line.decode().rstrip("\r\n")
            cmd, _, arg = c.partition(" ")
            cmd = cmd.upper()

            def multi(data):
                body = b"\r\n".join((b"." + l if l.startswith(b".") else l) for l in data.split(b"\r\n"))
                if not body.endswith(b"\r\n"):
                    body += b"\r\n"
                self.send(b"+OK\r\n" + body + b".\r\n")
            if cmd == "USER":
                user = arg
                self.send("+OK\r\n")
            elif cmd == "PASS":
                ok = user == USER and arg == PASS
                self.send("+OK logged in\r\n" if ok else "-ERR [AUTH] invalid\r\n")
            elif cmd == "UIDL" and ok:
                multi("\r\n".join(f"{i+1} uidl-{i+1}" for i in range(len(POP))).encode())
            elif cmd == "TOP" and ok:
                n = int(arg.split()[0])
                multi(POP[n - 1].split(b"\r\n\r\n")[0] + b"\r\n\r\n")
            elif cmd == "RETR" and ok:
                multi(POP[int(arg) - 1])
            elif cmd == "QUIT":
                self.send("+OK bye\r\n")
                return
            elif cmd == "DELE":
                self.send("-ERR DELE is forbidden in this fixture\r\n")
                raise SystemExit("client used DELE")
            else:
                self.send("-ERR\r\n")


class Server(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


servers = {}
class ImapStart(Imap):
    STARTTLS = True


class SmtpStart(Smtp):
    STARTTLS = True


for name, h in (("imap", Imap), ("smtp", Smtp), ("pop3", Pop), ("imap_starttls", ImapStart), ("smtp_starttls", SmtpStart)):
    s = Server(("127.0.0.1", 0), h)
    servers[name] = s
    threading.Thread(target=s.serve_forever, daemon=True).start()

print(json.dumps({k: v.server_address[1] for k, v in servers.items()} | {"ca": os.path.join(WORK, "ca.pem")}), flush=True)
try:
    sys.stdin.read()  # encerra quando o teste fecha o stdin
except KeyboardInterrupt:
    pass
