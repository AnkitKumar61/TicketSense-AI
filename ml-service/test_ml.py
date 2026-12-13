import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from app import app
from preprocessing import normalize
from train import load_data, split


class ClassifierTests(unittest.TestCase):
    client = TestClient(app)

    def test_split_integrity(self):
        data, eda = load_data()
        parts = split(data)
        self.assertEqual(len(set().union(*(set(p.key) for p in parts))), eda["retained"])
        self.assertEqual(sum(map(len, parts)), eda["retained"])
        for part in parts:
            self.assertEqual(set(part.category), set(data.category))
        self.assertEqual(normalize("Order #123!"), normalize("order {{Order Number}}"))

    def test_real_predictions(self):
        for text, expected in [("I want a refund", "REFUND"), ("send my invoice", "INVOICE")]:
            response = self.client.post("/predict", json={"text": text})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["category"], expected)
            self.assertTrue(0 < response.json()["confidence"] <= 1)

    def test_metrics(self):
        report = self.client.get("/metrics").json()
        self.assertEqual(sum(map(sum, report["test"]["confusion"])), report["sizes"]["test"])
        self.assertEqual(report["winner"], max(report["validation"],
                         key=lambda k: report["validation"][k]["f1"]))

    def test_invalid_and_unavailable(self):
        self.assertEqual(self.client.post("/predict", json={"text": " "}).status_code, 422)
        with patch("app.bundle", None):
            self.assertEqual(self.client.post("/predict", json={"text": "hi"}).status_code, 503)
