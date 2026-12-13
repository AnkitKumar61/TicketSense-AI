from pathlib import Path

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from preprocessing import normalize

app = FastAPI(title="TicketSense classifier")
path = Path(__file__).with_name("model.joblib")
bundle = joblib.load(path) if path.is_file() else None


class Ticket(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=5200)


def trained():
    if bundle is None:
        raise HTTPException(503, "Run train.py and restart the classifier")
    return bundle


@app.get("/metrics")
def metrics():
    return trained()["report"]


@app.post("/predict")
def predict(ticket: Ticket):
    model = trained()["model"]
    if not normalize(ticket.text):
        return {"category": None, "confidence": 0}
    probabilities = model.predict_proba([ticket.text])[0]
    index = np.argmax(probabilities)
    return {"category": str(model.classes_[index]), "confidence": float(probabilities[index])}
