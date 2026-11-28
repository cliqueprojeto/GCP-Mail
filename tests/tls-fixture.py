import base64
import io
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
import socketserver
import ssl
import subprocess
import sys
import tempfile
import threading
from email import policy
from email.parser import BytesParser

MAIL = (b"From: Someone <someone@example.org>\r\n"
        b"Subject: Test message\r\n"
        b"Date: Wed, 01 Jan 2025 10:00:00 +0000\r\n"
        b"Content-Type: text/plain; charset=UTF-8\r\n\r\nHello, fixture.\r\n")


class MailServer(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def __init__(self, context, protocol):
        super().__init__(("127.0.0.1", 0), MailHandler)
        self.context = context
        self.protocol = protocol
        self.error = None

    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(7)
        return connection, address

    def handle_error(self, request, client_address):
        self.error = sys.exc_info()[1]


class MailHandler(socketserver.BaseRequestHandler):
    def handle(self):
        self.stream = None
        try:
            if self.server.protocol != "starttls":
                self.request = self.server.context.wrap_socket(self.request, server_side=True)
            self.stream = self.request.makefile("rb")
            self.run_protocol()
        except ssl.SSLError as exc:
            if "ALERT" not in str(exc) and not isinstance(exc, ssl.SSLEOFError):
                raise
        finally:
            if self.stream:
                self.stream.close()
            self.request.close()

    def write(self, response):
        self.request.sendall(response)

    def read(self):
        return self.stream.readline()

    def expect(self, command):
        actual = self.read()
        assert actual == command + b"\r\n", (actual, command)

    def imap(self, command, response=b""):
        tag, actual = self.read().rstrip(b"\r\n").split(b" ", 1)
        assert actual == command, (actual, command)
        self.write(response + tag + b" OK\r\n")

    def smtp(self):
        self.write(b"220 fixture ESMTP\r\n")
        self.expect(b"EHLO localhost")
        if self.server.protocol == "starttls":
            self.write(b"250-fixture\r\n250 STARTTLS\r\n")
            self.expect(b"STARTTLS")
            self.write(b"220 TLS ready\r\n")
            self.stream.close()
            self.request = self.server.context.wrap_socket(self.request, server_side=True)
            self.stream = self.request.makefile("rb")
            self.expect(b"EHLO localhost")

        self.write(b"250-fixture\r\n250 AUTH PLAIN\r\n")
        self.expect(b"AUTH PLAIN " + base64.b64encode(b"\0person@example.org\0test-secret"))
        self.write(b"235 authenticated\r\n")
        self.expect(b"MAIL FROM:<person@example.org>")
        self.write(b"250 OK\r\n")
        self.expect(b"RCPT TO:<test@example.org>")
        self.write(b"250 OK\r\n")
        self.expect(b"DATA")
        self.write(b"354 send data\r\n")
        data = io.BytesIO()
        while (line := self.read()) not in (b".\r\n", b""):
            assert len(line) <= 998
            data.write(line)
        assert line == b".\r\n"
        message = BytesParser(policy=policy.default).parsebytes(data.getvalue())
        assert message["Subject"] == "Olá"
        assert message.get_body(preferencelist=("plain",)).get_content().replace("\r\n", "\n") == "Hello.\n.second"
        assert "max-width:660px" in message.get_body(preferencelist=("html",)).get_content()
        self.write(b"250 queued\r\n")

    def run_protocol(self):
        if self.server.protocol == "imap":
            self.write(b"* OK IMAP fixture\r\n")
            self.imap(b'LOGIN "person@example.org" "test-secret"')
            self.imap(b"EXAMINE INBOX", b"* 1 EXISTS\r\n* OK [UIDVALIDITY 42] test\r\n")
            self.imap(b"FETCH 1:1 (UID RFC822.SIZE FLAGS)",
                      b"* 1 FETCH (UID 7 RFC822.SIZE %d FLAGS ())\r\n" % len(MAIL))
            self.imap(b"UID FETCH 7 (BODY.PEEK[])",
                      b"* 1 FETCH (UID 7 BODY[] {%d}\r\n" % len(MAIL) + MAIL + b")\r\n")
            assert self.read() == b""
        elif self.server.protocol == "pop":
            self.write(b"+OK fixture\r\n")
            entries = ((b"USER person@example.org", b"+OK user\r\n"),
                       (b"PASS test-secret", b"+OK authentication\r\n"),
                       (b"STAT", b"+OK 1 %d\r\n" % len(MAIL)),
                       (b"UIDL 1", b"+OK 1 sample-1\r\n"),
                       (b"LIST 1", b"+OK 1 %d\r\n" % len(MAIL)),
                       (b"RETR 1", b"+OK message\r\n" + MAIL + b".\r\n"))
            for command, answer in entries:
                self.expect(command)
                self.write(answer)
            assert self.read() == b""
        else:
            self.smtp()


class ModelHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        assert self.path == "/v1/chat/completions"
        assert self.headers["Authorization"] == "Bearer fixture-model-key"
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert data["model"] == "fixture-model"
        prompt = data["messages"][-1]["content"]
        instructions = data["messages"][0]["content"]
        if "<selected-text>" in prompt:
            assert "original chosen" in prompt
            assert "<email>" not in prompt
            answer = "Revisão selecionada"
        elif "actionable tasks" in instructions:
            assert "<email>" in prompt
            answer = "- Confirmar prazo"
        elif "hashtags" in instructions:
            assert "<email>" in prompt
            answer = "#Produção #prazo"
        else:
            answer = "Histórico de teste"
        response = json.dumps({"choices": [{"message": {"content": answer}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def log_message(self, format, *args):
        pass


def main():
    with tempfile.TemporaryDirectory() as directory:
        cert = os.path.join(directory, "cert.pem")
        key = os.path.join(directory, "key.pem")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost",
                        "-keyout", key, "-out", cert], check=True, capture_output=True)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        servers = [MailServer(context, name) for name in ("imap", "pop", "smtp", "starttls")]
        environment = dict(os.environ, GCP_TEST_CERT=cert, QT_FORCE_STDERR_LOGGING="1",
                           QT_QPA_PLATFORM="offscreen", QT_QUICK_BACKEND="software")
        for server in servers:
            environment[f"GCP_TEST_{server.protocol.upper()}"] = str(server.server_address[1])
            threading.Thread(target=server.serve_forever, daemon=True).start()

        model = ThreadingHTTPServer(("127.0.0.1", 0), ModelHandler)
        environment["GCP_TEST_MODEL"] = str(model.server_address[1])
        threading.Thread(target=model.serve_forever, daemon=True).start()
        try:
            result = subprocess.run(sys.argv[1:], env=environment, timeout=70)
            for server in servers:
                if server.error is not None:
                    raise RuntimeError(f"TLS fixture {server.protocol}") from server.error
            return result.returncode
        finally:
            model.shutdown()
            model.server_close()
            for server in servers:
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    sys.exit(main())
