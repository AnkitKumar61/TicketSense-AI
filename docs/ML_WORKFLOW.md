# How TicketSense learns where to send a ticket

## What the model predicts

The input is the customer's text. The output is one of 11 Bitext categories. Express maps that category to a team, applies separate rules for priority and decides whether an agent needs to review the ticket. Keeping these decisions separate lets an administrator reorganize teams without retraining the classifier.

[Training code](../ml-service/train.py) · [Normalization](../ml-service/preprocessing.py) · [Full report](../ml-service/metrics.json) · [Routing rules](../backend/src/routing.js)

## Data audit

The [Bitext customer support dataset](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset) contains English support requests, generated responses and annotations. The trainer pins revision `430d1a89bd93bd1fa23c16f29dd53e73f0087443` and checks the CSV's SHA-256. Only the instruction and target category enter the training table. Feeding the model the response, flags or intent could expose information unavailable when a ticket arrives.

| Check | Result |
| --- | ---: |
| Raw instructions | 26,872 |
| Missing or empty after normalization | 0 |
| Rows in conflicting label groups | 0 |
| Repeated normalized instructions removed | 3,284 |
| Unique instructions | 23,588 |
| Median length after cleaning | 9 words |
| Longest after cleaning | 16 words |

| Category | Raw | Retained |
| --- | ---: | ---: |
| Account | 5,986 | 5,068 |
| Order | 3,988 | 2,982 |
| Refund | 2,992 | 2,554 |
| Feedback | 1,997 | 1,989 |
| Payment | 1,998 | 1,980 |
| Shipping | 1,970 | 1,948 |
| Contact | 1,999 | 1,944 |
| Delivery | 1,994 | 1,618 |
| Invoice | 1,999 | 1,594 |
| Subscription | 999 | 982 |
| Cancel | 950 | 929 |

Account has over five times as many examples as Cancel. Macro F1 gives each category equal weight when selecting a model. Accuracy alone would give frequent categories more influence.

## How the experiment works

1. Normalize Unicode and case, strip template placeholders and tokens containing digits, then keep English letter sequences. Group equivalent instructions before splitting. Drop conflicting groups and keep one copy of each remaining key. This rule is deterministic and learns no vocabulary from the corpus.
2. Stratify twice with seed 42 to create 16,511 training, 3,538 validation and 3,539 test examples. Each partition contains all 11 classes. Tests check for overlapping normalized keys.
3. Fit TF-IDF inside each pipeline. Unigrams capture terms such as *refund*. Bigrams preserve short phrases such as *shipping address*. Sublinear term frequency reduces the effect of repetition. A feature must occur in at least two training documents.
4. Compare Multinomial Naive Bayes, logistic regression and a linear support vector machine. Naive Bayes is a fast baseline. Logistic regression learns a discriminative linear decision rule. A linear SVM maximizes separation in the sparse feature space.
5. Convert SVM margins to probabilities with sigmoid calibration using three stratified folds. The calibrator wraps the **whole** pipeline, so the vectorizer is refitted inside each fold. With `ensemble=False`, out-of-fold margins train the calibrator and a single estimator fits all available training examples.
6. Choose the highest validation macro F1. Refit that configuration on training plus validation, then evaluate once on the reserved test partition. Joblib stores the fitted pipeline and matching report together. The JSON report also contains all four confusion matrices.

## Measured results

| Validation candidate | Accuracy | Macro precision | Macro recall | Macro F1 |
| --- | ---: | ---: | ---: | ---: |
| Multinomial NB | 99.66% | 99.65% | 99.67% | 99.66% |
| Logistic regression | 99.75% | 99.82% | 99.70% | 99.76% |
| Calibrated linear SVM | 99.92% | 99.90% | 99.89% | 99.90% |

The winning SVM classified **3,528 of 3,539** held-out requests correctly. Test accuracy was **99.69%**, macro precision **99.66%**, macro recall **99.75%** and macro F1 **99.71%**. In the confusion matrices, rows are true labels and columns are predictions. Three Account tickets went to Payment, and two Refund tickets went to Cancel. Those five mistakes account for nearly half of the 11 errors.

## What would happen in production?

Short, template-like examples share language even after exact normalized duplicates are removed. Closely related paraphrases may appear in different splits. Longer customer messages, typos, mixed requests and unrelated problems may behave differently. The normalizer also discards non-English characters and product identifiers. A probability is an estimate under this training distribution. A confident mistake remains possible.

The first demo ticket mentions an order several times but asks for a duplicate charge to be reversed. The SVM predicts Order at about 64.3%. The 70% review rule lets a person route it to Payment. This threshold is an initial business choice. Before deploying it, measure the cost of errors versus the size of the review queue on a representative validation set. Inspect calibration curves and error rates per team. A future test split grouped by paraphrase family or arrival date would better measure performance on unfamiliar messages.

Each routing decision keeps the original prediction, final category, reviewer ID and timestamp in MongoDB. A review can confirm the original suggestion. For retraining, remove identifying information, reconcile repeated reviews, sample automatically routed tickets too, and reserve a later time period for evaluation. Reviewed examples alone overrepresent difficult cases. No live ticket is automatically copied into training.

## Reproduce

From the repository root with the Python environment active, run the following commands.

```sh
cd ml-service
python train.py
python -m unittest -v
python -m uvicorn app:app --port 8000
```

Restart FastAPI after training. It reads the artifact once at startup. Load only artifacts produced by trusted code. The raw CSV and Joblib file are excluded from Git. See the [setup guide](../README.md) for installing dependencies and running all services.
