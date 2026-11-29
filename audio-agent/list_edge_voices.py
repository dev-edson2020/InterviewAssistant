"""List the Brazilian Portuguese voices returned by the Edge TTS service."""

import asyncio

import edge_tts


async def main():
    voices = [voice for voice in await edge_tts.list_voices() if voice.get("Locale") == "pt-BR"]
    voices.sort(key=lambda voice: (voice["ShortName"] != "pt-BR-AntonioNeural",
                                   voice.get("Gender", ""), voice["ShortName"]))
    if not voices:
        raise RuntimeError("Nenhuma voz pt-BR foi retornada pelo serviço.")
    for voice in voices:
        print(f'{voice["ShortName"]}\t{voice.get("Gender", "não informado")}')


if __name__ == "__main__":
    asyncio.run(main())
