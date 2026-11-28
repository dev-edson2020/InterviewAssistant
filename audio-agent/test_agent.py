import unittest
import tempfile
from pathlib import Path
from unittest.mock import Mock, patch
from uuid import uuid4

from agent import RequestError, Settings, Supabase, mp3_duration, process, ssml, work


SETTINGS = Settings("pm_alex", 0.82, 280, 560, 10, Path("unused"))
JOB = {"job_id": "job", "claim_id": "claim", "content": "Texto salvo."}
# Synthetic MPEG-1 Layer III headers, 128 kbps at 44.1 kHz. No voice is encoded.
FRAME = bytes.fromhex("fffb9000") + bytes(413)


class AgentTest(unittest.TestCase):
    @patch('agent.voice_available', return_value=True)
    @patch('agent.request', return_value=b'{}')
    @patch('agent.time.sleep', side_effect=KeyboardInterrupt)
    def test_health_is_connected_only_after_successful_claim(self, _sleep, _request, _voice):
        with tempfile.TemporaryDirectory() as directory, patch('agent.ROOT', Path(directory)):
            cloud = Mock()
            cloud.rpc.return_value = []
            cloud.preferred_voice.return_value = 'pm_alex'
            with self.assertRaises(KeyboardInterrupt):
                work(cloud, SETTINGS)
            import json
            files = list((Path(directory) / '.cache').glob('agent-health-*.json'))
            self.assertEqual(len(files), 1)
            self.assertEqual(json.loads(files[0].read_text())['state'], 'connected')
            cloud.rpc.assert_called_with('claim', {'p_voice': 'pm_alex', 'p_speed': SETTINGS.speed})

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

    def test_preferred_voice_and_fallback(self):
        cloud = object.__new__(Supabase)
        cloud.call = Mock(return_value=b'[{"voice":"pf_dora"}]')
        self.assertEqual(cloud.preferred_voice('pm_alex'), 'pf_dora')
        cloud.call.side_effect = RequestError(503)
        self.assertEqual(cloud.preferred_voice('pm_alex'), 'pm_alex')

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
