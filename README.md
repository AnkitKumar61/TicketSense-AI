# TicketSense AI

TicketSense routes customer requests to support teams with a trained text classifier. Agents can inspect the model's confidence, correct the proposed category and reply without leaving the inbox.

![Agent reviewing a duplicate charge in the split inbox](docs/inbox.png)

[Run the demo](#run-the-demo) · [API reference](docs/API.md) · [ML walkthrough](docs/ML_WORKFLOW.md) · [Evaluation report](ml-service/metrics.json)

## Run the demo

Tested with Node.js 24, npm 11 and Python 3.13. The disposable demo starts a local MongoDB process using `mongodb-memory-server`. Allow internet access for the first dependency install, MongoDB binary and Bitext download. No paid service, API key or existing database is needed.

From a fresh checkout in PowerShell, run the following commands.

```powershell
git clone https://github.com/AnkitKumar61/TicketSense-AI.git
cd TicketSense-AI
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r ml-service/requirements.txt
npm ci --prefix backend
npm ci --prefix frontend
python ml-service/train.py
npm run demo --prefix backend
```

On macOS or Linux, create the environment using `python3` and activate with `source .venv/bin/activate`. Keep it active when starting the demo. Training verifies a pinned CSV, prints validation scores and produces `ml-service/model.joblib` locally. Train once before running the app. Later starts only require the last command.

Open [TicketSense](http://127.0.0.1:5173). The launcher prints a temporary password for all three fictional accounts. Ctrl+C stops the demo and discards its database. Use [persistent mode](#persistent-mode) to retain changes.

| Account | Walkthrough |
| --- | --- |
| `agent@example.test` | Start with **Charged twice for my order**. Inspect the Order suggestion at 64.3%, select Payment and choose **Confirm & route**. The ticket moves to Billing. Send a reply and resolve it. |
| `customer@example.test` | Open the Resolved tab to see the reply. Respond to reopen the ticket or submit a new request. New registrations also receive the customer role. |
| `admin@example.test` | Explore workload, review counts, resolution rate and model metrics. Edit a user's role, change team membership or disable an account. Create departments and edit category mappings. |

Use separate browser profiles for simultaneous sessions. On mobile, open a ticket and choose **Details** to review the classification. Use the refresh button to fetch changes made by another user.

## Architecture

```mermaid
flowchart LR
    A["React + Vite"] -->|"/api with session cookie"| B["Express API"]
    B -->|Mongoose| C[("MongoDB")]
    B -->|"POST /predict and GET /metrics"| D["FastAPI"]
    D --> E["Joblib pipeline + evaluation report"]
    F["Pinned Bitext CSV"] --> G["Training and validation"]
    G --> E
```

| Directory | Responsibilities |
| --- | --- |
| [frontend](frontend) | React, Vite, Tailwind CSS, locally adapted shadcn/ui components, Radix dialogs, Recharts and Playwright |
| [backend](backend) | Express, MongoDB, Mongoose, Zod, JWT cookies, bcrypt, role and ticket authorization, rules and analytics |
| [ml-service](ml-service) | Python, FastAPI, pandas, NumPy, scikit-learn and Joblib |

## Routing and review

Express sends the subject and description to FastAPI. Predictions at or above **70%** route to the mapped department. Lower scores, missing mappings, invalid results, timeouts and service failures enter the manual review queue. Agents can claim unassigned tickets. Optimistic concurrency protects against competing claims.

| Default team | Bitext categories |
| --- | --- |
| Billing | Payment, Invoice, Refund, Cancel |
| Accounts | Account, Subscription |
| Fulfillment | Order, Delivery, Shipping |
| Customer care | Contact, Feedback |

Category changes preserve the original prediction and record the previous routing label, new label, reviewer and timestamp. Corrections are available for later curation. They never trigger automatic retraining. Department mapping changes apply to future routing decisions.

Priority uses case-insensitive whole words or phrases in descending order. The first matching tier wins.

| Priority | Trigger |
| --- | --- |
| Urgent | Fraud, fraudulent, unauthorized or unauthorised, hacked, account takeover, stolen |
| High | Charged twice, double charge or double charged, duplicate charge, payment failed or declined, locked out, urgent, overdue |
| Low | Feedback, suggestion, newsletter, review of |
| Normal | All remaining requests |

## Model results

Training uses the [Bitext customer support dataset](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset), published by Bitext under [CDLA-Sharing-1.0](https://cdla.dev/sharing-1-0/). Normalization removed 3,284 duplicates from 26,872 rows. The stratified split retained 16,511 training, 3,538 validation and 3,539 held-out test examples.

| Candidate | Validation macro F1 |
| --- | ---: |
| Multinomial Naive Bayes | 99.66% |
| Logistic regression | 99.76% |
| **Calibrated linear SVM** | **99.90%** |

Only the validation winner was evaluated on the test set after refitting. The SVM achieved **99.69% accuracy**, **99.66% macro precision**, **99.75% macro recall** and **99.71% macro F1**. These scores describe the Bitext split. Similar templates and short requests make it easier than many real support queues. See the [ML walkthrough](docs/ML_WORKFLOW.md) for leakage controls, errors and improvement ideas.

## Screenshots

The admin view aggregates live ticket data. Resolution rate is resolved tickets divided by all tickets. Workload counts unresolved tickets by department. Routing reviews count recorded confirmations and corrections.

![Operational analytics for a seeded support queue](docs/analytics.png)

The model view reads the evaluation data packaged with the loaded pipeline.

![Validation comparison and held-out confusion matrix](docs/model.png)

<details>
<summary>Mobile conversation</summary>

<img src="docs/mobile.png" width="320" alt="Mobile support conversation and reply composer">

</details>

## Persistent mode

Use this mode instead of the disposable launcher. Start your own MongoDB instance, then copy `backend/.env.example` to `backend/.env`. Set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters and a private `DEMO_PASSWORD` of 10–72 bytes for seeding. Generate a random secret locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep the environment file out of Git.

After installing dependencies and training, start these processes from the repository root in separate terminals.

| Service | Command | Default port |
| --- | --- | ---: |
| FastAPI | `python -m uvicorn app:app --app-dir ml-service --host 127.0.0.1 --port 8000` | 8000 |
| Express | `npm start --prefix backend` | 4000 |
| Vite | `npm run dev --prefix frontend -- --host 127.0.0.1` | 5173 |

Run `npm run seed --prefix backend` once with FastAPI ready and an empty users collection. It creates fictional users and sample tickets. Most are assigned historical labels for demonstration. The first ticket uses live routing. Seeding refuses production mode. If you change the API port, set `API_PORT` for Vite as well. Restart FastAPI after retraining.

## Verification

Run from the repository root with the Python environment active and the model trained.

```powershell
python -m unittest discover -s ml-service -v
npm test --prefix backend
npm run build --prefix frontend
cd frontend
npx playwright install chromium
cd ..
npm run test:e2e --prefix backend
```

The browser suite starts a temporary database, API, classifier and Vite on separate ports (4100, 8100 and 5273 for the HTTP services). To use installed Chrome instead of downloading Chromium, set `$env:BROWSER_CHANNEL='chrome'` in PowerShell. Set `$env:CAPTURE_DEMO='1'` to regenerate the screenshots from the isolated demo.

## Operational limits

This is a local portfolio application. The inbox loads authorized summaries and filters them in the browser. Large queues would benefit from server-side pagination and search. Messages and review histories are embedded in tickets. Before a public deployment, replace demo accounts, set up HTTPS and same-origin proxying, keep FastAPI private and establish a retention policy for customer text. Reassess the review threshold with representative data. No external LLM is used.
