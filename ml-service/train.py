"""Reproduce the classifier and aggregate evaluation report from Bitext."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import joblib
import pandas as pd
from sklearn.base import clone
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline
from sklearn.svm import LinearSVC

from preprocessing import normalize

ROOT = Path(__file__).parent
REV = "430d1a89bd93bd1fa23c16f29dd53e73f0087443"
URL = ("https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset/"
       f"resolve/{REV}/Bitext_Sample_Customer_Support_Training_Dataset_27K_responses-v11.csv?download=true")
SHA = "6f81102b0100b97b8468eb04368033a23206bf1fde9d53500d5806ec1001a434"
SEED = 42


def load_data():
    path = ROOT / "data.csv"
    if not path.exists():
        with urlopen(URL, timeout=120) as response:
            content = response.read()
        if hashlib.sha256(content).hexdigest() != SHA:
            raise ValueError("Unexpected Bitext download. Check the dataset revision.")
        path.write_bytes(content)
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError("CSV integrity check failed")
    raw = pd.read_csv(path, usecols=["instruction", "category"])
    data = raw.dropna().copy()
    data["key"] = data.instruction.map(normalize)
    data = data[data.key != ""]
    ambiguous = data.groupby("key").category.transform("nunique") > 1
    clean = data[~ambiguous].drop_duplicates("key")
    eda = dict(rows=len(raw), missing=int(raw.isna().any(axis=1).sum()),
               blank=len(raw.dropna()) - len(data), conflictingRows=int(ambiguous.sum()),
               duplicates=len(data[~ambiguous]) - len(clean), retained=len(clean),
               before=raw.category.value_counts().to_dict(),
               after=clean.category.value_counts().to_dict(),
               words=clean.key.str.split().str.len().describe().round(2).to_dict())
    return clean, eda


def split(data):
    train, rest = train_test_split(data, test_size=.3, stratify=data.category, random_state=SEED)
    val, test = train_test_split(rest, test_size=.5, stratify=rest.category, random_state=SEED)
    return train, val, test


def pipeline(classifier):
    return make_pipeline(TfidfVectorizer(preprocessor=normalize, ngram_range=(1, 2),
                                         sublinear_tf=True, min_df=2), classifier)


def evaluate(model, data, labels):
    actual = data.category
    pred = model.predict(data.instruction)
    precision, recall, f1, _ = precision_recall_fscore_support(
        actual, pred, average="macro", zero_division=0)
    return dict(accuracy=accuracy_score(actual, pred), precision=precision, recall=recall,
                f1=f1, confusion=confusion_matrix(actual, pred, labels=labels).tolist())


def main():
    data, eda = load_data()
    train, val, test = split(data)
    labels = sorted(data.category.unique().tolist())
    candidates = {
        "Multinomial NB": pipeline(MultinomialNB(alpha=.1)),
        "Logistic regression": pipeline(LogisticRegression(solver="saga", C=5, random_state=SEED)),
        # Calibrate the entire pipeline so each fold learns its own vocabulary.
        "Linear SVM": CalibratedClassifierCV(
            pipeline(LinearSVC(random_state=SEED)), method="sigmoid", cv=3, ensemble=False),
    }
    validation = {}
    for name, model in candidates.items():
        model.fit(train.instruction, train.category)
        validation[name] = evaluate(model, val, labels)
        print(name, "validation macro F1", validation[name]["f1"], flush=True)

    winner = max(validation, key=lambda k: validation[k]["f1"])
    combined = pd.concat([train, val])
    best = clone(candidates[winner]).fit(combined.instruction, combined.category)
    scores = evaluate(best, test, labels)
    report = dict(revision=REV, seed=SEED, eda=eda, labels=labels, winner=winner,
                  sizes=dict(train=len(train), validation=len(val), test=len(test)),
                  validation=validation, test=scores)
    print(winner, {k: v for k, v in scores.items() if k != "confusion"})
    joblib.dump({"model": best, "report": report}, ROOT / "model.joblib", compress=3)
    (ROOT / "metrics.json").write_text(json.dumps(report, indent=2, default=float) + "\n",
                                       encoding="utf8")


if __name__ == "__main__":
    main()
