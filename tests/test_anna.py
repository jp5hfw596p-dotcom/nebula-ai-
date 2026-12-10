import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import app as app_module
from fastapi.testclient import TestClient


class AnnaApiTests(unittest.TestCase):
    def setUp(self):
        self.tempdir = tempfile.TemporaryDirectory()
        self.original_db_path = app_module.DB_PATH
        app_module.DB_PATH = Path(self.tempdir.name) / "test.db"
        self.env_patch = patch.dict(os.environ, {
            "NEBULA_SETUP_KEY": "test-setup-key-long-enough",
            "OPENAI_API_KEY": "test-api-key",
            "OPENAI_MODEL": "test-model",
        })
        self.env_patch.start()
        self.client_context = TestClient(app_module.app)
        self.client = self.client_context.__enter__()
        response = self.client.post("/api/register", json={
            "email": "anna-test@example.com",
            "password": "test-password-123",
            "setup_key": "test-setup-key-long-enough",
        })
        self.assertEqual(response.status_code, 200, response.text)

    def tearDown(self):
        self.client_context.__exit__(None, None, None)
        self.env_patch.stop()
        app_module.DB_PATH = self.original_db_path
        self.tempdir.cleanup()

    def test_anna_page_and_health(self):
        page = self.client.get("/anna")
        self.assertEqual(page.status_code, 200)
        self.assertIn("ANNA", page.text)
        self.assertEqual(self.client.get("/api/health").json()["status"], "ok")

    def test_chat_requires_login(self):
        with TestClient(app_module.app) as anonymous:
            response = anonymous.post("/api/anna/chat", json={
                "messages": [{"role": "user", "content": "Ahoj"}]
            })
        self.assertEqual(response.status_code, 401)

    def test_chat_reports_missing_provider_key(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            response = self.client.post("/api/anna/chat", json={
                "messages": [{"role": "user", "content": "Ahoj"}]
            })
        self.assertEqual(response.status_code, 503)

    def test_authenticated_chat_calls_provider_and_returns_reply(self):
        completion = Mock()
        completion.choices = [Mock(message=Mock(content="Ahoj, som ANNA."))]
        provider = Mock()
        provider.chat.completions.create.return_value = completion
        with patch.object(app_module, "OpenAI", return_value=provider) as openai_class:
            response = self.client.post("/api/anna/chat", json={
                "messages": [{"role": "user", "content": "Ahoj"}]
            })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"reply": "Ahoj, som ANNA."})
        openai_class.assert_called_once_with(api_key="test-api-key")
        provider.chat.completions.create.assert_called_once()
        call = provider.chat.completions.create.call_args.kwargs
        self.assertEqual(call["model"], "test-model")
        self.assertEqual(call["messages"][-1], {"role": "user", "content": "Ahoj"})

    def test_invalid_empty_message_is_rejected(self):
        response = self.client.post("/api/anna/chat", json={
            "messages": [{"role": "user", "content": ""}]
        })
        self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main(verbosity=2)
