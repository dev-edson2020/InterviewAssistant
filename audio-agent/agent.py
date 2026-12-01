"""Process the signed-in user's audio queue using Microsoft Edge TTS."""

import argparse
import asyncio
import base64
from dataclasses import dataclass, replace
from getpass import getpass
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from xml.sax.saxutils import escape
import json
import os
import re
import socket
import sys
import time
import uuid
import aiohttp
import edge_tts

from windows_credentials import Credential, prompt_password


ROOT = Path(__file__).resolve().parent
PROJECT = "https://bvhoxbqroxqvslbibdvr.supabase.co"
DEFAULT_VOICE = "pt-BR-AntonioNeural"
VOICES = ("pf_dora", "pm_alex", "pm_santa")  # Used only by the retained legacy server.
MAX_BYTES = 2 * 1024 * 1024
SAMPLE = (
    "Minha experiência inclui APIs REST, Java e Angular. Eu acompanho a qualidade com testes automatizados.\n\n"
    "Em um projeto recente, reduzi o tempo de resposta de uma consulta ao PostgreSQL."
)


class RequestError(Exception):
    def __init__(self, status=0):
        self.status = status


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


HTTP = build_opener(ProxyHandler({}), NoRedirect())


def request(base, path, *, body=None, headers=None, timeout=10, limit=262_144, method=None):
    headers = dict(headers or {})
    if body is not None and not isinstance(body, bytes):
        headers["Content-Type"] = "application/json"
        body = json.dumps(body, ensure_ascii=False).encode()
    try:
        with HTTP.open(Request(base + path, body, headers, method=method), timeout=timeout) as response:
            data = response.read(limit + 1)
            if len(data) > limit:
                raise RequestError(413)
            return data
    except HTTPError as error:
        error.close()
        raise RequestError(error.code) from None
    except (URLError, OSError):
        raise RequestError() from None


def decode(data):
    return json.loads(data) if data else None


@dataclass(frozen=True)
class Settings:
    voice: str
    speed: float
    sentence_pause_ms: int
    paragraph_pause_ms: int
    poll_seconds: int
    auth_config: Path

    @classmethod
    def load(cls, config):
        settings = json.loads(config.read_text(encoding="utf-8-sig"))
        config_file = config.parent / settings["auth_config"]
        result = cls(DEFAULT_VOICE, 0.90, int(settings["sentence_pause_ms"]),
                     int(settings["paragraph_pause_ms"]), int(settings["poll_seconds"]), config_file)
        if (not 0.65 <= result.speed <= 1
                or not 0 <= result.sentence_pause_ms <= result.paragraph_pause_ms <= 1000
                or not 5 <= result.poll_seconds <= 15):
            raise ValueError("Configuração de voz, pausas ou intervalo inválida.")
        return result


class Supabase:
    def __init__(self, settings, email, gui_auth=False):
        config = json.loads(settings.auth_config.read_text(encoding="utf-8-sig"))
        self.key = config["publishableKey"]
        if config["supabaseUrl"].rstrip("/") != PROJECT or not re.fullmatch(r"sb_publishable_[\w-]+", self.key):
            raise ValueError("Use a URL do InterviewAssistant e uma Publishable Key.")
        self.email = email
        self.gui_auth = gui_auth
        self.credential = Credential(f"InterviewAssistant/audio/{email}")
        self.token = ""
        self.user_id = ""
        self.refresh = self.credential.read()
        self.expires = 0
        self._checked_changed = set()

    def authorize(self):
        if time.monotonic() < self.expires:
            return
        headers = {"apikey": self.key}
        if self.refresh:
            try:
                session = decode(request(PROJECT, "/auth/v1/token?grant_type=refresh_token",
                                         headers=headers, body={"refresh_token": self.refresh}))
                self.accept(session)
                return
            except RequestError as error:
                if error.status not in (400, 401, 403):
                    raise
                self.credential.delete()
                self.refresh = None
        if self.gui_auth:
            password = prompt_password(self.email)
        elif not sys.stdin.isatty():
            raise ValueError("Abra um terminal interativo para autenticar.")
        else:
            password = getpass("Senha da sua conta (não será armazenada): ")
        session = decode(request(PROJECT, "/auth/v1/token?grant_type=password",
                                 headers=headers, body={"email": self.email, "password": password}))
        self.accept(session)

    def accept(self, session):
        if session["user"]["email"].casefold() != self.email:
            self.credential.delete()
            raise ValueError("A sessão retornada pertence a outra conta.")
        self.token = session["access_token"]
        self.user_id = str(uuid.UUID(session["user"]["id"]))
        self.refresh = session["refresh_token"]
        self.expires = time.monotonic() + max(1, int(session["expires_in"]) - 60)
        if not self.credential.write(self.refresh) and not getattr(self, "_warned", False):
            self._warned = True
            print("O cofre do Windows não está disponível. O token fica só na memória.")

    def call(self, path, body=None, headers=None, method=None):
        self.authorize()
        try:
            return request(PROJECT, path, body=body, method=method,
                           headers={"apikey": self.key, "Authorization": f"Bearer {self.token}", **(headers or {})})
        except RequestError as error:
            if error.status == 401:
                self.expires = 0
            raise

    def rpc(self, name, body):
        return decode(self.call(f"/rest/v1/rpc/interview_audio_{name}", body))

    def preferences(self):
        rows = decode(self.call('/rest/v1/interview_user_preferences?select=edge_voice,generation_speed&limit=1'))
        if not rows:
            return DEFAULT_VOICE, 0.90
        voice, speed = rows[0]['edge_voice'], float(rows[0]['generation_speed'])
        if not re.fullmatch(r'pt-BR-[A-Za-z0-9]+Neural', voice) or not 0.65 <= speed <= 1:
            raise ValueError('Preferência de voz inválida.')
        return voice, speed

    def publish_catalog(self, voices):
        self.call('/rest/v1/interview_edge_voice_catalog?on_conflict=user_id',
                  {'user_id': self.user_id, 'voices': voices},
                  {'Prefer': 'resolution=merge-duplicates,return=minimal'})

    def recover_changed(self):
        """Replace the latest obsolete job once, without reserving audio twice."""
        rows = decode(self.call('/rest/v1/interview_audio_jobs?select=id,response_id&status=eq.failed'
                                '&error_message=eq.response_changed&order=created_at.desc,id.desc&limit=100')) or []
        for item in rows:
            job_id = str(uuid.UUID(item['id']))
            response_id = str(uuid.UUID(item['response_id']))
            if job_id in self._checked_changed:
                continue
            latest = decode(self.call('/rest/v1/interview_audio_jobs?select=id&response_id=eq.' + response_id +
                                      '&order=created_at.desc,id.desc&limit=1')) or []
            if not latest or latest[0]['id'] != job_id:
                self._checked_changed.add(job_id)
                continue
            try:
                self.rpc('enqueue', {'p_response': response_id,
                                     'p_job': str(uuid.uuid5(uuid.UUID(job_id), 'latest-response')),
                                     'p_replace': False})
            except RequestError as error:
                if error.status not in (400, 403, 404, 409, 422):
                    raise
                print('Não foi possível solicitar o áudio atualizado; tente novamente no aplicativo.', flush=True)
            self._checked_changed.add(job_id)

    def resume_deletion(self):
        try:
            pending = decode(self.call('/rest/v1/interview_deletions?select=user_id&limit=1'))
        except RequestError as error:
            if error.status == 404:
                return False  # Compatibility until the deletion migration is installed.
            raise
        if not pending:
            return False
        while True:
            paths = [item['path'] for item in decode(self.call('/rest/v1/rpc/interview_deletion_paths', {}))]
            if not paths:
                if decode(self.call('/rest/v1/rpc/interview_deletion_finish', {})):
                    return True
                continue
            result = decode(self.call('/storage/v1/object/interview-audios', {'prefixes': paths}, method='DELETE'))
            if not isinstance(result, list) or len(result) != len(paths):
                raise RequestError(503)

    def upload(self, job, data):
        path = job["object_path"]
        pieces = path.split("/")
        if (len(pieces) != 6 or pieces[-1] != "audio.mp3"
                or any(str(uuid.UUID(piece)) != piece for piece in pieces[:-1])
                or pieces[3] != job["job_id"] or pieces[4] != job["claim_id"]):
            raise ValueError("Caminho inesperado para o áudio.")
        self.call("/storage/v1/object/interview-audios/" + quote(path, safe="/"), data,
                  {"Content-Type": "audio/mpeg", "x-upsert": "false"})


def ssml(content, settings):
    # Keep sentence separators out of decimal numbers and programming identifiers.
    segments = re.split(r"(\n\s*\n|(?<=[.!?])[^\S\n]+)", content.strip().replace("\r\n", "\n"))
    output = ["<speak>"]
    budget = 29_000
    for index, segment in enumerate(segments):
        if index % 2:
            pause = settings.paragraph_pause_ms if "\n" in segment else settings.sentence_pause_ms
            if budget >= pause and len(output) < 400:
                output.append(f'<break time="{pause}ms"/>')
                budget -= pause
            else:
                output.append(" ")
        else:
            output.append(escape(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", segment)))
    return "".join(output) + "</speak>"


def mp3_duration(data):
    position = 0
    if data[:3] == b"ID3" and len(data) >= 10:
        size = 0
        for byte in data[6:10]:
            if byte >= 128:
                raise ValueError("ID3 inválido")
            size = (size << 7) | byte
        position = 10 + size + (10 if data[3] == 4 and data[5] & 16 else 0)
    seconds = 0.0
    frames = 0
    while position + 4 <= len(data):
        if len(data) - position == 128 and data[position:position + 3] == b"TAG":
            position = len(data)
            break
        header = int.from_bytes(data[position:position + 4], "big")
        version, layer = (header >> 19) & 3, (header >> 17) & 3
        bitrate, sample = (header >> 12) & 15, (header >> 10) & 3
        if header >> 21 != 0x7ff or version == 1 or layer != 1 or not 1 <= bitrate <= 14 or sample == 3:
            raise ValueError("Quadro MPEG inválido")
        if version == 3:
            bits = (32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)[bitrate - 1]
            rate = (44100, 48000, 32000)[sample]
            samples = 1152
        else:
            bits = (8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)[bitrate - 1]
            rate = (22050, 24000, 16000)[sample] // (2 if version == 0 else 1)
            samples = 576
        position += samples * bits * 125 // rate + ((header >> 9) & 1)
        frames += 1
        seconds += samples / rate
    if position != len(data) or frames < 2 or not 0 < seconds <= 600:
        raise ValueError("MP3 incompleto ou duração inválida")
    return round(seconds, 3)


def _spell_api(match):
    # Keep the plural ending audible without letting Edge TTS read "APIs" as "ápis".
    return "A, Pê, Is" if match.group(0).casefold() == "apis" else "A, Pê, I"


# Portuguese aliases are used only in the text sent to Edge TTS.
# Keep this list ordered from the most specific expression to the most general.
AUDIO_PRONUNCIATION_RULES = (
    # Expressões completas primeiro, para não serem divididas em regras menores.
    (r"\bAzure\s+DevOps\b", "Éjur Dev Óps"),
    (r"\bPull Requests\b", "Púl Riquésts"),
    (r"\bPull Request\b", "Púl Riquést"),
    (r"\bRazor\s+Components\b", "Rêizer Compônents"),
    (r"\bINNER\s+JOIN\b", "Íner Djôin"),
    (r"\bLEFT\s+JOIN\b", "Léft Djôin"),
    (r"\bSQL\s+Server\b", "Ésse, Quê, Éle Sérver"),
    (r"\bSpring\s+Boot\b", "Spríng Bút"),
    (r"\bFull\s+Stack\b", "Fúl Sték"),
    (r"\bBack[-\s]?end\b", "Béqui end"),
    (r"\bFront[-\s]?end\b", "Frânt end"),
    (r"\bPostgreSQL\b", "Póst-gres Quê Éle"),
    (r"\bMySQL\b", "Mai Ésse Quê Éle"),
    (r"\bOracle\b", "Óracle"),
    (r"\bPostgres\b", "Póst-gres"),
    (r"\bMudBlazor\b", "Mâd Blêizor"),
    (r"\bTypeScript\b", "Táip Script"),
    (r"\bSignalR\b", "Sígnal Érre"),
    (r"\bRabbitMQ\b", "Rábit M Q"),
    (r"\bKeycloak\b", "Quêi clôc"),
    (r"\bFlyway\b", "Flái uêi"),
    (r"\bEngineering\b", "Ênginíring"),
    (r"\bITIX\b", "Ítics"),
    (r"\bController\b", "Contrôler"),
    (r"\bRepository\b", "Repózitori"),
    (r"\bService\b", "Sêrvis"),
    (r"\bContainer\b", "Contêiner"),
    (r"\bRealm\b", "Rélm"),
    (r"\bClient\b", "Cláient"),
    (r"\bKubernetes\b", "Kubernétis"),
    (r"\bKafka\b", "Cáfka"),
    (r"\bSaaS\b", "Sáss"),
    (r"\bAzure\b", "Éjur"),
    (r"\bDevOps\b", "Dev Óps"),
    (r"\bPipelines\b", "Páip láins"),
    (r"\bPipeline\b", "Páip láin"),
    (r"\bBlazor\b", "Blêizor"),
    (r"\bRazor\b", "Rêizer"),
    (r"\bAngular\b", "Ângular"),
    (r"\bDocker\b", "Dóquer"),
    (r"\bGET\b", "Guét"),
    (r"\bPOST\b", "Pôust"),
    (r"\bPUT\b", "Pút"),
    (r"\bPATCH\b", "Pétch"),
    (r"\bDELETE\b", "Dilít"),
    (r"\bJOIN\b", "Djôin"),
    (r"\bList\b", "Líst"),
    (r"\bSet\b", "Sét"),
    (r"\bMap\b", "Mépi"),
    (r"\bTAG\b", "Tégui"),
    (r"\bREST\b", "Rést"),
    (r"\bHTTPS\b", "Agá, Tê, Tê, Pê, Ésse"),
    (r"\bHTTP\b", "Agá, Tê, Tê, Pê"),
    (r"\bJWT\b", "Jota, Dáblio, Tê"),
    (r"\bJSON\b", "Jêisson"),
    (r"\bURL\b", "U, Érre, Éle"),
    (r"\bRFID\b", "Érre, Éfe, I, Dê"),
    (r"\bERP\b", "Ê, Érre, Pê"),
    (r"\bSQL\b", "Ésse, Quê, Éle"),
)


def prepare_text(content):
    """Prepare a speech-only copy; never modify the answer stored in Supabase."""
    text = re.sub(r'(?<!\w)C#(?!\w)', 'C sharp', content)
    text = re.sub(r'(?<!\w)\.NET\b', 'dot net', text, flags=re.IGNORECASE)
    text = re.sub(r'\bAPIs?\b', _spell_api, text, flags=re.IGNORECASE)
    for pattern, alias in AUDIO_PRONUNCIATION_RULES:
        text = re.sub(pattern, alias, text, flags=re.IGNORECASE)
    return text

async def edge_render(content, voice, speed, *, force_ipv4=False):
    rate = f'{round((speed - 1) * 100):+d}%'
    audio = bytearray()
    connector = aiohttp.TCPConnector(family=socket.AF_INET) if force_ipv4 else None
    speech = edge_tts.Communicate(prepare_text(content), voice, rate=rate, pitch='-1Hz', connector=connector)
    async for part in speech.stream():
        if part['type'] == 'audio':
            audio.extend(part['data'])
            if len(audio) > MAX_BYTES:
                raise ValueError('Áudio excede o limite permitido.')
    # edge-tts 7.3.1 can return after an early WebSocket close as long as it
    # received some audio. Its completed-byte counter advances only on turn.end.
    # A valid sequence of MP3 frames alone cannot prove the speech is complete.
    if speech.state.get('cumulative_audio_bytes') != len(audio) or speech.state.get('chunk_audio_bytes') != 0:
        raise ConnectionError('Síntese interrompida antes da conclusão.')
    return bytes(audio)


def retryable_edge_error(error):
    if isinstance(error, aiohttp.ClientResponseError):
        return error.status in (408, 429) or error.status >= 500
    return isinstance(error, (TimeoutError, OSError, aiohttp.ClientError))


async def edge_render_with_retry(content, voice, speed):
    # Two independent connections fit within the queue's three-minute lease.
    # Partial audio stays in memory and is discarded when an attempt fails.
    for attempt in range(2):
        try:
            return await asyncio.wait_for(edge_render(content, voice, speed, force_ipv4=attempt > 0), timeout=55)
        except (TimeoutError, OSError, aiohttp.ClientError) as error:
            if attempt == 1 or not retryable_edge_error(error):
                raise
            print('Conexão Edge TTS interrompida; tentando novamente uma vez.', flush=True)
            await asyncio.sleep(2)


def catalog():
    async def fetch():
        items = [item for item in await edge_tts.list_voices() if item.get('Locale') == 'pt-BR']
        items.sort(key=lambda item: (item['ShortName'] != DEFAULT_VOICE, item.get('Gender', ''), item['ShortName']))
        result = []
        for item in items:
            voice = item['ShortName']
            if not re.fullmatch(r'pt-BR-[A-Za-z0-9]+Neural', voice):
                continue
            sample = await edge_render_with_retry('Olá! Esta é uma amostra da minha voz.', voice, 0.90)
            mp3_duration(sample)
            result.append({'id': voice, 'gender': item.get('Gender', ''),
                           'sample': base64.b64encode(sample).decode('ascii')})
        if not result:
            raise ValueError('Nenhuma voz brasileira disponível.')
        return result
    return asyncio.run(asyncio.wait_for(fetch(), timeout=120))


def render(content, voice, settings):
    return asyncio.run(edge_render_with_retry(content, voice, settings.speed))


def process(cloud, job, settings):
    identifiers = {"p_job": job["job_id"], "p_claim": job["claim_id"]}
    error_code, retry = "processing_failed", True
    try:
        print(f"Iniciando geração: voz={settings.voice}, velocidade={settings.speed:.2f}", flush=True)
        audio = render(job["content"], settings.voice, settings)
        error_code, retry = "invalid_mp3", False
        duration = mp3_duration(audio)
        error_code, retry = "upload_failed", True
        try:
            cloud.upload(job, audio)
        except RequestError as error:
            # A timeout can hide a successful upload. Verify via the idempotent finish RPC.
            if error.status not in (0, 409, 500, 502, 503, 504):
                raise
        error_code = "finish_failed"
        for attempt in range(3):
            try:
                if cloud.rpc("finish", {**identifiers, "p_duration": duration}):
                    print(f"Áudio concluído: {job['job_id']}", flush=True)
                    return
            except RequestError as error:
                if error.status not in (0, 401, 429, 500, 502, 503, 504):
                    raise
            if attempt < 2:
                time.sleep(2 ** attempt)
    except RequestError as error:
        if error.status in (400, 413, 422):
            retry = False
    except (TimeoutError, OSError, aiohttp.ClientError) as error:
        retry = retryable_edge_error(error)
        print('Falha temporária de conexão com Edge TTS.' if retry else 'Edge TTS recusou a solicitação.', flush=True)
    except edge_tts.exceptions.EdgeTTSException:
        retry = False
        print('O Edge TTS não conseguiu gerar o áudio com a configuração selecionada.', flush=True)
    except ValueError:
        retry = False
    print(f"Tentativa interrompida: {job['job_id']} ({error_code})", flush=True)
    try:
        cloud.rpc("fail", {**identifiers, "p_error": error_code, "p_retry": retry})
    except RequestError:
        print("A fila retomará o pedido depois que a reserva expirar.", flush=True)


def work(cloud, settings):
    health_path = ROOT / '.cache' / f'agent-health-{os.getpid()}.json'
    def health(state):
        try:
            health_path.parent.mkdir(exist_ok=True)
            temporary = health_path.with_suffix('.tmp')
            temporary.write_text(json.dumps({'pid': os.getpid(), 'state': state, 'time': time.time()}), encoding='utf-8')
            os.replace(temporary, health_path)
        except OSError:
            pass
    health('connecting')
    cloud.authorize()
    voices = set()
    catalog_due = 0
    delay = settings.poll_seconds
    print("Agente iniciado. Deixe esta janela aberta.", flush=True)
    while True:
        try:
            cloud.resume_deletion()
            if time.monotonic() >= catalog_due:
                items = catalog()
                cloud.publish_catalog(items)
                voices = {item['id'] for item in items}
                catalog_due = time.monotonic() + 86400
            voice, speed = cloud.preferences()
            if voice not in voices:
                print(f'Voz selecionada indisponível: {voice}. Atualize a preferência.', flush=True)
                health('offline')
                catalog_due = 0
                time.sleep(60)
                continue
            current_settings = replace(settings, voice=voice, speed=speed)
            jobs = cloud.rpc("claim", {"p_voice": voice, "p_speed": speed})
            cloud.recover_changed()
            health('connected')
            if jobs:
                health('processing')
                process(cloud, jobs[0], current_settings)
                health('connected')
            delay = settings.poll_seconds
        except RequestError as error:
            health('offline')
            if error.status in (400, 401, 403, 404):
                raise
            if delay == settings.poll_seconds:
                print("Conexão temporariamente indisponível. O agente tentará novamente.", flush=True)
            delay = min(delay * 2, 60)
        except (TimeoutError, OSError, aiohttp.ClientError, edge_tts.exceptions.EdgeTTSException):
            health('offline')
            print('Conexão com Edge TTS indisponível; tentando novamente.', flush=True)
            delay = min(delay * 2, 60)
        time.sleep(delay)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=ROOT / "config.local.json")
    parser.add_argument("--samples", action="store_true")
    parser.add_argument("--forget-session", action="store_true")
    parser.add_argument("--email")
    parser.add_argument("--gui-auth", action="store_true")
    args = parser.parse_args()
    if args.forget_session:
        email = input("E-mail: ").strip().casefold()
        Credential(f"InterviewAssistant/audio/{email}").delete()
        print("Sessão removida deste computador.")
        return
    settings = Settings.load(args.config.resolve())
    if args.samples:
        directory = ROOT / "samples"
        directory.mkdir(exist_ok=True)
        for item in catalog():
            voice = item['id']
            audio = render(SAMPLE, voice, settings)
            duration = mp3_duration(audio)
            path = directory / f"{voice}.mp3"
            if path.exists():
                print(f"{path.name} já existe; amostra preservada.")
                continue
            path.write_bytes(audio)
            print(f"{path.name}: {duration:.2f}s")
        return
    email = (args.email or input("E-mail da conta InterviewAssistant: ")).strip().casefold()
    if not email or "@" not in email:
        raise ValueError("Informe o e-mail da sua conta.")
    work(Supabase(settings, email, gui_auth=args.gui_auth), settings)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nAgente encerrado.")
    except RequestError as error:
        raise SystemExit(f"Serviço indisponível ou acesso recusado (HTTP {error.status}).") from None
    except (ValueError, KeyError, OSError):
        raise SystemExit("Confira a configuração local, a voz instalada e a sessão da conta.") from None
