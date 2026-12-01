import unittest
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from agent import RequestError, Settings, Supabase, mp3_duration, process, ssml, work, prepare_text, edge_render, edge_render_with_retry
import aiohttp


SETTINGS = Settings("pt-BR-AntonioNeural", 0.90, 280, 560, 10, Path("unused"))
JOB = {"job_id": "job", "claim_id": "claim", "content": "Texto salvo."}
# Synthetic MPEG-1 Layer III headers, 128 kbps at 44.1 kHz. No voice is encoded.
FRAME = bytes.fromhex("fffb9000") + bytes(413)


class AgentTest(unittest.TestCase):
    @patch('agent.catalog', return_value=[{'id': 'pt-BR-AntonioNeural'}])
    @patch('agent.time.sleep', side_effect=KeyboardInterrupt)
    def test_health_is_connected_only_after_successful_claim(self, _sleep, _catalog):
        with tempfile.TemporaryDirectory() as directory, patch('agent.ROOT', Path(directory)):
            cloud = Mock()
            cloud.rpc.return_value = []
            cloud.preferences.return_value = ('pt-BR-AntonioNeural', 0.9)
            with self.assertRaises(KeyboardInterrupt):
                work(cloud, SETTINGS)
            import json
            files = list((Path(directory) / '.cache').glob('agent-health-*.json'))
            self.assertEqual(len(files), 1)
            self.assertEqual(json.loads(files[0].read_text())['state'], 'connected')
            cloud.rpc.assert_called_with('claim', {'p_voice': 'pt-BR-AntonioNeural', 'p_speed': SETTINGS.speed})

    @patch('agent.prompt_password', return_value='secret')
    @patch('agent.request', return_value=b'{}')
    def test_gui_auth_prompts_only_without_saved_refresh_token(self, request, prompt):
        cloud = object.__new__(Supabase)
        cloud.email = 'person@example.test'
        cloud.gui_auth = True
        cloud.key = 'test'
        cloud.expires = 0
        cloud.refresh = 'stored-token'
        cloud.accept = Mock()
        cloud.authorize()
        prompt.assert_not_called()
        self.assertEqual(request.call_args.kwargs['body'], {'refresh_token': 'stored-token'})
        cloud.refresh = None
        cloud.authorize()
        prompt.assert_called_once_with(cloud.email)
        self.assertEqual(request.call_args.kwargs['body']['password'], 'secret')

    def test_resume_deletion_uses_storage_before_finishing(self):
        cloud = object.__new__(Supabase)
        cloud.call = Mock(side_effect=[b'[{"user_id":"owner"}]', b'[{"path":"owner/p/r/j/c/audio.mp3"}]',
                                       b'[{"name":"audio.mp3"}]', b'[]', b'true'])
        self.assertTrue(cloud.resume_deletion())
        self.assertEqual(cloud.call.call_args_list[2].kwargs['method'], 'DELETE')
        self.assertEqual(cloud.call.call_args_list[-1].args[0], '/rest/v1/rpc/interview_deletion_finish')

    def test_resume_deletion_does_not_finish_after_storage_failure(self):
        cloud = object.__new__(Supabase)
        cloud.call = Mock(side_effect=[b'[{"user_id":"owner"}]', b'[{"path":"owner/p/r/j/c/audio.mp3"}]', RequestError(503)])
        with self.assertRaises(RequestError):
            cloud.resume_deletion()
        self.assertEqual(cloud.call.call_count, 3)

    def test_preferences_do_not_silently_fallback_on_network_error(self):
        cloud = object.__new__(Supabase)
        cloud.call = Mock(return_value=b'[{"edge_voice":"pt-BR-FranciscaNeural","generation_speed":0.75}]')
        self.assertEqual(cloud.preferences(), ('pt-BR-FranciscaNeural', 0.75))
        cloud.call.side_effect = RequestError(503)
        with self.assertRaises(RequestError):
            cloud.preferences()

    def test_changed_content_requeues_latest_failed_job_only_once(self):
        cloud = object.__new__(Supabase)
        cloud._checked_changed = set()
        job, response_id = str(uuid4()), str(uuid4())
        failed = ('[{"id":"%s","response_id":"%s"}]' % (job, response_id)).encode()
        latest = ('[{"id":"%s"}]' % job).encode()
        cloud.call = Mock(side_effect=[failed, latest, failed])
        cloud.rpc = Mock()
        cloud.recover_changed()
        cloud.recover_changed()
        cloud.rpc.assert_called_once()
        self.assertEqual(cloud.rpc.call_args.args[0], 'enqueue')
        self.assertEqual(cloud.rpc.call_args.args[1]['p_response'], response_id)
        self.assertFalse(cloud.rpc.call_args.args[1]['p_replace'])

    def test_changed_content_does_not_requeue_superseded_job(self):
        cloud = object.__new__(Supabase)
        cloud._checked_changed = set()
        job, response_id = str(uuid4()), str(uuid4())
        cloud.call = Mock(side_effect=[('[{"id":"%s","response_id":"%s"}]' % (job, response_id)).encode(),
                                       ('[{"id":"%s"}]' % str(uuid4())).encode()])
        cloud.rpc = Mock()
        cloud.recover_changed()
        cloud.rpc.assert_not_called()
    def test_sentence_and_paragraph_pauses_escape_input(self):
        markup = ssml("A & B. Versão 2.0.\n\n<texto> com .NET.", SETTINGS)
        self.assertEqual(markup, '<speak>A &amp; B.<break time="280ms"/>Versão 2.0.'
                         '<break time="560ms"/>&lt;texto&gt; com .NET.</speak>')

    def test_text_preparation_keeps_original_unchanged(self):
        original = 'Trabalho com C# e .NET.'
        self.assertEqual(prepare_text(original), 'Trabalho com C sharp e dot net.')
        self.assertEqual(original, 'Trabalho com C# e .NET.')

    def test_technical_terms_receive_brazilian_portuguese_speech_aliases(self):
        original = (
            'APIs REST, API, RabbitMQ, Keycloak, Flyway, Docker, PostgreSQL, '
            'MySQL, SQL Server, SQL, Spring Boot, Angular, TypeScript, C# e .NET.'
        )
        expected = (
            'A, Pê, Is Rést, A, Pê, I, Rábit M Q, Quêi clôc, Flái uêi, '
            'Dóquer, Póst-gres Quê Éle, Mai Ésse Quê Éle, '
            'Ésse, Quê, Éle Sérver, Ésse, Quê, Éle, '
            'Spríng Bút, Ângular, Táip Script, C sharp e dot net.'
        )
        self.assertEqual(prepare_text(original), expected)
        self.assertEqual(original, (
            'APIs REST, API, RabbitMQ, Keycloak, Flyway, Docker, PostgreSQL, '
            'MySQL, SQL Server, SQL, Spring Boot, Angular, TypeScript, C# e .NET.'
        ))

    def test_interview_cards_terms_receive_speech_aliases(self):
        original = (
            'Back-end, front-end, Full Stack, Razor Components, TAG, RFID, '
            'Engineering, ITIX, container, realm, client, Controller, Service, '
            'Repository, List, Set, Map, GET, POST, PUT, PATCH, DELETE, '
            'INNER JOIN e LEFT JOIN.'
        )
        expected = (
            'Béqui end, Frânt end, Fúl Sték, Rêizer Compônents, Tégui, '
            'Érre, Éfe, I, Dê, Ênginíring, Ítics, Contêiner, Rélm, Cláient, '
            'Contrôler, Sêrvis, Repózitori, Líst, Sét, Mépi, Guét, Pôust, '
            'Pút, Pétch, Dilít, Íner Djôin e Léft Djôin.'
        )
        self.assertEqual(prepare_text(original), expected)
        self.assertEqual(original, (
            'Back-end, front-end, Full Stack, Razor Components, TAG, RFID, '
            'Engineering, ITIX, container, realm, client, Controller, Service, '
            'Repository, List, Set, Map, GET, POST, PUT, PATCH, DELETE, '
            'INNER JOIN e LEFT JOIN.'
        ))

    def test_pronunciation_rules_do_not_change_part_of_long_identifiers(self):
        original = (
            'Dockerfile RabbitMQClient KeycloakProvider '
            'BackendService FrontendComponent MySQLClient TAGReader'
        )
        self.assertEqual(prepare_text(original), original)

    def test_user_approved_company_and_tool_pronunciations(self):
        original = (
            'Angular, RabbitMQ, Keycloak, Flyway, Azure DevOps, Pull Requests, '
            'pipelines, Blazor and SignalR.'
        )
        expected = (
            'Ângular, Rábit M Q, Quêi clôc, Flái uêi, Éjur Dev Óps, '
            'Púl Riquésts, Páip láins, Blêizor and Signal er.'
        )
        self.assertEqual(prepare_text(original), expected)
        self.assertEqual(original, (
            'Angular, RabbitMQ, Keycloak, Flyway, Azure DevOps, Pull Requests, '
            'pipelines, Blazor and SignalR.'
        ))

    def test_pronunciation_rules_do_not_change_part_of_long_identifiers(self):
        original = 'Dockerfile RabbitMQClient KeycloakProvider'
        self.assertEqual(prepare_text(original), original)

    @patch('agent.render', side_effect=TimeoutError())
    def test_edge_timeout_retries_without_upload(self, _render):
        cloud = Mock()
        process(cloud, JOB, SETTINGS)
        cloud.upload.assert_not_called()
        cloud.rpc.assert_called_once_with('fail', {'p_job': 'job', 'p_claim': 'claim',
                                                   'p_error': 'processing_failed', 'p_retry': True})

    @patch('agent.render', side_effect=aiohttp.ClientResponseError(None, (), status=403))
    def test_permanent_edge_rejection_does_not_requeue(self, _render):
        cloud = Mock()
        process(cloud, JOB, SETTINGS)
        cloud.upload.assert_not_called()
        cloud.rpc.assert_called_once_with('fail', {'p_job': 'job', 'p_claim': 'claim',
                                                   'p_error': 'processing_failed', 'p_retry': False})

    @patch('agent.render', return_value=FRAME * 4)
    def test_selected_voice_reaches_synthesis(self, render):
        cloud = Mock()
        cloud.rpc.return_value = True
        settings = Settings('pt-BR-FranciscaNeural', 0.75, 280, 560, 10, Path('unused'))
        process(cloud, JOB, settings)
        render.assert_called_once_with(JOB['content'], 'pt-BR-FranciscaNeural', settings)

    @patch('agent.asyncio.sleep', new_callable=AsyncMock)
    @patch('agent.edge_render', new_callable=AsyncMock)
    def test_reconnection_uploads_and_finishes_once(self, render, _sleep):
        render.side_effect = [ConnectionResetError(), FRAME * 4]
        cloud = Mock()
        cloud.rpc.return_value = True
        process(cloud, JOB, SETTINGS)
        self.assertEqual(render.await_count, 2)
        cloud.upload.assert_called_once_with(JOB, FRAME * 4)
        cloud.rpc.assert_called_once_with('finish', {'p_job': 'job', 'p_claim': 'claim', 'p_duration': 0.104})

    def test_mp3_validation_detects_truncation_and_reads_multiple_frames(self):
        self.assertAlmostEqual(mp3_duration(FRAME * 4), 0.104, places=3)
        with self.assertRaises(ValueError):
            mp3_duration(FRAME * 2 + FRAME[:100])
        with self.assertRaises(ValueError):
            mp3_duration(b'{"error":"not audio"}')

    def test_upload_rejects_path_of_a_different_claim(self):
        cloud = object.__new__(Supabase)
        cloud.call = Mock()
        owner, preparation, response, job, claim, foreign_claim = [str(uuid4()) for _ in range(6)]
        with self.assertRaises(ValueError):
            cloud.upload({"job_id": job, "claim_id": claim,
                          "object_path": f"{owner}/{preparation}/{response}/{job}/{foreign_claim}/audio.mp3"}, FRAME)
        cloud.call.assert_not_called()

    @patch("agent.render", return_value=FRAME * 4)
    def test_lost_upload_response_checks_existing_file_without_uploading_again(self, _render):
        cloud = Mock()
        cloud.upload.side_effect = RequestError()
        cloud.rpc.return_value = True
        process(cloud, JOB, SETTINGS)
        cloud.upload.assert_called_once()
        cloud.rpc.assert_called_once_with("finish", {"p_job": "job", "p_claim": "claim", "p_duration": 0.104})

    @patch("agent.render", return_value=b"invalid")
    def test_invalid_mp3_never_reaches_storage(self, _render):
        cloud = Mock()
        process(cloud, JOB, SETTINGS)
        cloud.upload.assert_not_called()
        cloud.rpc.assert_called_once_with("fail", {"p_job": "job", "p_claim": "claim",
                                                   "p_error": "invalid_mp3", "p_retry": False})

    @patch("agent.time.sleep")
    @patch("agent.render", return_value=FRAME * 4)
    def test_network_error_at_completion_retries_same_claim(self, _render, _sleep):
        cloud = Mock()
        cloud.rpc.side_effect = [RequestError(503), True]
        process(cloud, JOB, SETTINGS)
        cloud.upload.assert_called_once()
        self.assertEqual(cloud.rpc.call_count, 2)
        self.assertEqual(cloud.rpc.call_args_list[0], cloud.rpc.call_args_list[1])


class EdgeRetryTest(unittest.IsolatedAsyncioTestCase):
    async def test_incomplete_stream_is_not_accepted_as_valid_audio(self):
        class InterruptedSpeech:
            def __init__(self, *args, **kwargs):
                self.state = {'cumulative_audio_bytes': 0, 'chunk_audio_bytes': len(FRAME * 4)}

            async def stream(self):
                yield {'type': 'audio', 'data': FRAME * 4}

        with patch('agent.edge_tts.Communicate', InterruptedSpeech):
            with self.assertRaises(ConnectionError):
                await edge_render('Uma resposta longa.', SETTINGS.voice, SETTINGS.speed)

    async def test_complete_stream_returns_all_audio(self):
        class CompletedSpeech:
            def __init__(self, *args, **kwargs):
                self.state = {'cumulative_audio_bytes': 0, 'chunk_audio_bytes': 0}

            async def stream(self):
                yield {'type': 'audio', 'data': FRAME * 4}
                self.state['cumulative_audio_bytes'] = len(FRAME * 4)

        with patch('agent.edge_tts.Communicate', CompletedSpeech):
            self.assertEqual(await edge_render('Texto completo.', SETTINGS.voice, SETTINGS.speed), FRAME * 4)

    @patch('agent.time.sleep')
    @patch('agent.asyncio.sleep', new_callable=AsyncMock)
    def test_incomplete_stream_never_uploads_or_finishes(self, _sleep, _sync_sleep):
        class InterruptedSpeech:
            def __init__(self, *args, **kwargs):
                self.state = {'cumulative_audio_bytes': 0, 'chunk_audio_bytes': len(FRAME * 4)}

            async def stream(self):
                yield {'type': 'audio', 'data': FRAME * 4}

        cloud = Mock()
        with patch('agent.edge_tts.Communicate', InterruptedSpeech):
            process(cloud, JOB, SETTINGS)
        cloud.upload.assert_not_called()
        cloud.rpc.assert_called_once_with('fail', {'p_job': 'job', 'p_claim': 'claim',
                                                   'p_error': 'processing_failed', 'p_retry': True})

    @patch('agent.asyncio.sleep', new_callable=AsyncMock)
    @patch('agent.edge_render', new_callable=AsyncMock)
    async def test_reconnect_uses_same_voice_and_discards_failed_attempt(self, render, sleep):
        render.side_effect = [ConnectionResetError(), FRAME * 4]
        result = await edge_render_with_retry('Texto salvo.', 'pt-BR-AntonioNeural', 0.9)
        self.assertEqual(result, FRAME * 4)
        self.assertEqual(render.call_count, 2)
        self.assertEqual(render.call_args_list[0].args, render.call_args_list[1].args)
        self.assertFalse(render.call_args_list[0].kwargs['force_ipv4'])
        self.assertTrue(render.call_args_list[1].kwargs['force_ipv4'])
        sleep.assert_awaited_once_with(2)

    @patch('agent.asyncio.sleep', new_callable=AsyncMock)
    @patch('agent.edge_render', new_callable=AsyncMock, side_effect=ConnectionResetError())
    async def test_reconnect_is_limited(self, render, _sleep):
        with self.assertRaises(ConnectionResetError):
            await edge_render_with_retry('Texto salvo.', 'pt-BR-AntonioNeural', 0.9)
        self.assertEqual(render.call_count, 2)

    @patch('agent.asyncio.sleep', new_callable=AsyncMock)
    @patch('agent.edge_render', new_callable=AsyncMock)
    async def test_rejection_is_not_retried(self, render, sleep):
        render.side_effect = aiohttp.ClientResponseError(None, (), status=403)
        with self.assertRaises(aiohttp.ClientResponseError):
            await edge_render_with_retry('Texto salvo.', 'pt-BR-AntonioNeural', 0.9)
        render.assert_awaited_once()
        sleep.assert_not_awaited()
