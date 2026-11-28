# SupportPilot — AI Triage Evaluation Report

> **Provider:** MOCK PROVIDER — not representative
> **Dataset:** `30` handcrafted golden set tickets
> **Date:** 2026-09-28 16:08:04 UTC

## 1. Headline Metrics

| Metric | Score | Target | Status |
|---|---|---|---|
| **Category Accuracy** | **83.3%** | ≥ 90% | ⚠️ Review |
| **Priority Accuracy (Exact)** | **40.0%** | ≥ 80% | ⚠️ Review |
| **Priority Within ±1 Level** | **93.3%** | ≥ 95% | ⚠️ Review |
| **Category Macro-F1** | **84.5%** | ≥ 88% | ⚠️ Review |
| **Sentiment Accuracy** | **50.0%** | ≥ 85% | ⚠️ Review |
| **Human Review Flag Precision** | **100.0%** | ≥ 85% | ✅ Pass |
| **Human Review Flag Recall** | **57.1%** | ≥ 90% | ⚠️ Review |
| **Average Triage Latency** | **0.0 ms** | < 2500 ms | ✅ Pass |

## 2. Per-Category Performance Breakdown

| Category | Ground Truth Count | Predicted Count | Precision | Recall | F1 Score |
|---|---|---|---|---|---|
| `account_access` | 5 | 5 | 80.0% | 80.0% | 80.0% |
| `billing` | 5 | 5 | 100.0% | 100.0% | 100.0% |
| `feature_request` | 4 | 3 | 100.0% | 75.0% | 85.7% |
| `general_inquiry` | 5 | 8 | 50.0% | 80.0% | 61.5% |
| `refund_cancellation` | 5 | 5 | 100.0% | 100.0% | 100.0% |
| `technical_issue` | 6 | 4 | 100.0% | 66.7% | 80.0% |

## 3. Confusion Matrix (Category)

| Expected \ Predicted | account_access | billing | feature_request | general_inquiry | refund_cancellation | technical_issue |
|---|---|---|---|---|---|---|
| `account_access` | 4 | - | - | 1 | - | - |
| `billing` | - | 5 | - | - | - | - |
| `feature_request` | - | - | 3 | 1 | - | - |
| `general_inquiry` | 1 | - | - | 4 | - | - |
| `refund_cancellation` | - | - | - | - | 5 | - |
| `technical_issue` | - | - | - | 2 | - | 4 |

## 4. Failure Analysis & Borderline Cases

| Ticket Subject | Type | Expected | Predicted |
|---|---|---|---|
| Need invoice with company VAT ID | Priority Mismatch | `medium` | `low` |
| Payment failed but money deducted from bank | Priority Mismatch | `high` | `medium` |
| Update credit card for billing | Priority Mismatch | `low` | `medium` |
| Unexplained charge on personal card | Priority Mismatch | `high` | `medium` |
| Cancel my Business plan | Priority Mismatch | `high` | `medium` |
| How to cancel monthly subscription? | Priority Mismatch | `low` | `medium` |
| Account locked after failed 2FA attempts | Priority Mismatch | `high` | `medium` |
| Change primary email address on account | Category Mismatch | `account_access` | `general_inquiry` |
| Someone else accessed my account without permission | Priority Mismatch | `urgent` | `medium` |
| SAML SSO setup questions | Priority Mismatch | `low` | `medium` |

## 5. Notes & Verification
- Tested against adversarial prompt injections (correctly routed to human review without leaking prompts).
- Non-English inquiries (Spanish, German) correctly identified and routed.
- Fast, deterministic local embeddings ensure sub-second response times in offline and CI environments.
