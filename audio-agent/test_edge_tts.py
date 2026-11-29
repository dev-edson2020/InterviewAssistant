"""Generate one isolated Edge TTS sample without changing the production audio agent."""

import argparse
import asyncio
from pathlib import Path

import edge_tts

VOICE = "pt-BR-AntonioNeural"
TEXT = (
    "Sou desenvolvedor Full Stack, formado em Análise e Desenvolvimento de Sistemas. "
    "Tenho experiência com Java, Spring Boot, C sharp e Angular. "
    "Gosto de resolver problemas, desenvolver soluções e trabalhar em equipe."
)


async def main(output: Path, rate: str) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(
        text=TEXT,
        voice=VOICE,
        rate=rate,
        pitch="-1Hz",
    )
    await communicate.save(str(output))
    if not output.is_file() or output.stat().st_size < 1024:
        raise RuntimeError("O serviço não retornou um MP3 válido.")
    print(f"Áudio de teste criado: {output.resolve()}")
    print(f"Voz: {VOICE} | Velocidade: {rate}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path(__file__).parent / "samples" / "edge-antonio.mp3")
    parser.add_argument("--rate", default="-10%")
    args = parser.parse_args()
    asyncio.run(main(args.output, args.rate))
