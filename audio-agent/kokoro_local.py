"""Load the pinned Kokoro HTTP API with the interview voices only."""

from kokorotts import catalog

from agent import VOICES


def create_app():
    # Kokoro initializes every advertised language and voice when importing its API.
    # Scope the catalog before that import so Windows only needs the pt-BR backend.
    catalog.LANGUAGE_CHOICES = {"p": catalog.LANGUAGE_CHOICES["p"]}
    catalog.VOICE_CHOICES = {
        label: voice for label, voice in catalog.VOICE_CHOICES.items() if voice in VOICES
    }
    from kokorotts.api import api

    return api
