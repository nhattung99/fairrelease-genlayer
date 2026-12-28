"""
gltest suite for contracts/fair_release.py.

Run against a local GenLayer Studio (or studionet) with:

    pip install -r tests/requirements.txt
    gltest --contracts-dir contracts tests/

Test groups
-----------
1. Escrow lifecycle and access control (no LLM involved, fast and deterministic).
2. AI jury adjudication. These tests fetch real public web pages and use mocked LLM
   responses, so the validators run the full leader/validator path without depending
   on a live model. They need internet access from the Studio.
"""

import json

import pytest
from gltest import create_account, get_contract_factory
from gltest.assertions import tx_execution_failed, tx_execution_succeeded

# Stable public pages used as "evidence" sources.
LISTING_URL = "https://example.com/"
TRACKING_URL = "https://www.iana.org/help/example-domains"
POLICY_URL = "https://www.iana.org/"
UNREACHABLE_URL = "https://this-domain-does-not-exist.invalid/page"

ONE_GEN = 10**18
AMOUNT = 2 * ONE_GEN
TERMS = "Sealed keyboard, delivered within 7 days, matching the listing photos."

JURY_MARKER = "impartial juror in a commerce escrow dispute"


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------


def jury_mock(verdict: str, confidence: int, reason: str = "Evidence reviewed by the jury."):
    """Mock validators' LLM so every validator returns the same JSON for the jury prompt."""
    return {
        "response": {
            JURY_MARKER: json.dumps(
                {"verdict": verdict, "confidence": confidence, "reason": reason}
            )
        },
        "eq_principle_prompt_comparative": {},
        "eq_principle_prompt_non_comparative": {},
    }


@pytest.fixture(scope="module")
def parties():
    return {"buyer": create_account(), "seller": create_account(), "stranger": create_account()}


def deploy_contract():
    factory = get_contract_factory("Contract")
    return factory.deploy(args=[])


def as_user(contract, account):
    return contract.connect(account)


def create_escrow(contract, parties, *, policy_url=POLICY_URL, value=AMOUNT, listing_url=LISTING_URL):
    buyer = as_user(contract, parties["buyer"])
    return buyer.create_escrow(
        args=[parties["seller"].address, TERMS, listing_url, policy_url]
    ).transact(value=value)


def get_escrow(contract, escrow_id="1"):
    return contract.get_escrow(args=[escrow_id]).call()


def shipped_and_disputed(contract, parties, tracking_url=TRACKING_URL):
    seller = as_user(contract, parties["seller"])
    buyer = as_user(contract, parties["buyer"])
    assert tx_execution_succeeded(
        seller.submit_evidence(args=["1", tracking_url, "Shipped with tracking."]).transact()
    )
    assert tx_execution_succeeded(
        buyer.open_dispute(args=["1", "The item is not what the listing showed."]).transact()
    )


# ----------------------------------------------------------------------------
# 1. Lifecycle, access control and input validation
# ----------------------------------------------------------------------------


def test_create_escrow_locks_funds_and_returns_json_friendly_view(parties):
    contract = deploy_contract()
    result = create_escrow(contract, parties)
    assert tx_execution_succeeded(result)

    escrow = get_escrow(contract)
    assert escrow["status"] == "FUNDED"
    assert escrow["amount"] == str(AMOUNT)
    assert escrow["buyer"].lower() == parties["buyer"].address.lower()
    assert escrow["seller"].lower() == parties["seller"].address.lower()
    assert escrow["policy_url"] == POLICY_URL
    assert all(isinstance(k, str) for k in escrow)
    assert contract.get_escrow_count(args=[]).call() == 1


def test_happy_path_buyer_confirms_receipt_and_seller_is_paid(parties):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))

    seller = as_user(contract, parties["seller"])
    buyer = as_user(contract, parties["buyer"])

    assert tx_execution_succeeded(
        seller.submit_evidence(args=["1", TRACKING_URL, "On its way."]).transact()
    )
    assert get_escrow(contract)["status"] == "SHIPPED"

    assert tx_execution_succeeded(buyer.confirm_receipt(args=["1"]).transact())
    escrow = get_escrow(contract)
    assert escrow["status"] == "RELEASED"
    assert escrow["resolution"] == "BUYER_CONFIRMED"
    assert escrow["paid_to_seller"] == str(AMOUNT)
    assert escrow["paid_to_buyer"] == "0"


def test_list_views_return_escrows_for_both_parties(parties):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))
    assert tx_execution_succeeded(create_escrow(contract, parties))

    newest_first = contract.list_escrows(args=[0, 10]).call()
    assert [e["id"] for e in newest_first] == ["2", "1"]

    for who in ("buyer", "seller"):
        mine = contract.list_escrows_for(args=[parties[who].address]).call()
        assert len(mine) == 2
    assert contract.list_escrows_for(args=[parties["stranger"].address]).call() == []


def test_zero_value_escrow_is_rejected(parties):
    contract = deploy_contract()
    assert tx_execution_failed(create_escrow(contract, parties, value=0))


def test_invalid_inputs_are_rejected(parties):
    contract = deploy_contract()
    buyer = as_user(contract, parties["buyer"])

    # buyer == seller
    assert tx_execution_failed(
        buyer.create_escrow(args=[parties["buyer"].address, TERMS, LISTING_URL, ""]).transact(value=AMOUNT)
    )
    # malformed seller
    assert tx_execution_failed(
        buyer.create_escrow(args=["not-an-address", TERMS, LISTING_URL, ""]).transact(value=AMOUNT)
    )
    # listing URL without a scheme
    assert tx_execution_failed(
        buyer.create_escrow(args=[parties["seller"].address, TERMS, "example.com/item", ""]).transact(value=AMOUNT)
    )
    # empty terms
    assert tx_execution_failed(
        buyer.create_escrow(args=[parties["seller"].address, "   ", LISTING_URL, ""]).transact(value=AMOUNT)
    )
    assert contract.get_escrow_count(args=[]).call() == 0


def test_unknown_escrow_is_rejected(parties):
    contract = deploy_contract()
    buyer = as_user(contract, parties["buyer"])
    assert tx_execution_failed(buyer.confirm_receipt(args=["999"]).transact())
    assert tx_execution_failed(buyer.open_dispute(args=["999", "Where is it?"]).transact())
    assert tx_execution_failed(buyer.adjudicate(args=["999"]).transact())


def test_only_the_seller_can_submit_evidence_and_url_is_required(parties):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))
    buyer = as_user(contract, parties["buyer"])
    seller = as_user(contract, parties["seller"])

    assert tx_execution_failed(buyer.submit_evidence(args=["1", TRACKING_URL, ""]).transact())
    assert tx_execution_failed(seller.submit_evidence(args=["1", "", "no link"]).transact())
    assert tx_execution_failed(seller.submit_evidence(args=["1", "ftp://files.example", ""]).transact())
    assert get_escrow(contract)["status"] == "FUNDED"


def test_only_the_buyer_can_confirm_receipt(parties):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))
    for who in ("seller", "stranger"):
        assert tx_execution_failed(as_user(contract, parties[who]).confirm_receipt(args=["1"]).transact())
    assert get_escrow(contract)["status"] == "FUNDED"


def test_double_claim_is_rejected_after_settlement(parties):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))
    buyer = as_user(contract, parties["buyer"])
    seller = as_user(contract, parties["seller"])

    assert tx_execution_succeeded(buyer.confirm_receipt(args=["1"]).transact())
    assert tx_execution_failed(buyer.confirm_receipt(args=["1"]).transact())
    assert tx_execution_failed(buyer.open_dispute(args=["1", "Changed my mind."]).transact())
    assert tx_execution_failed(seller.submit_evidence(args=["1", TRACKING_URL, ""]).transact())
    assert tx_execution_failed(buyer.adjudicate(args=["1"]).transact())


def test_dispute_access_and_adjudication_preconditions(parties):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))
    stranger = as_user(contract, parties["stranger"])
    buyer = as_user(contract, parties["buyer"])

    assert tx_execution_failed(stranger.open_dispute(args=["1", "Not my deal."]).transact())
    # Cannot adjudicate before a dispute exists.
    assert tx_execution_failed(buyer.adjudicate(args=["1"]).transact())
    # Empty claim is rejected.
    assert tx_execution_failed(buyer.open_dispute(args=["1", "  "]).transact())

    assert tx_execution_succeeded(buyer.open_dispute(args=["1", "Nothing arrived."]).transact())
    assert get_escrow(contract)["status"] == "DISPUTED"
    # A second dispute is rejected, and strangers cannot adjudicate.
    assert tx_execution_failed(buyer.open_dispute(args=["1", "Again."]).transact())
    assert tx_execution_failed(stranger.adjudicate(args=["1"]).transact())


# ----------------------------------------------------------------------------
# 2. AI jury adjudication (real web pages, mocked LLM)
# ----------------------------------------------------------------------------


def run_jury(parties, verdict, confidence, **kwargs):
    contract = deploy_contract()
    assert tx_execution_succeeded(create_escrow(contract, parties))
    shipped_and_disputed(contract, parties, **kwargs)
    return contract


@pytest.mark.parametrize(
    "verdict,status,seller_share,buyer_share",
    [
        ("RELEASE", "RELEASED", AMOUNT, 0),
        ("REFUND", "REFUNDED", 0, AMOUNT),
        ("PARTIAL", "SPLIT", AMOUNT // 2, AMOUNT // 2),
    ],
)
def test_jury_verdicts_pay_out_correctly(parties, setup_validators, verdict, status, seller_share, buyer_share):
    setup_validators(mock_response=jury_mock(verdict, 88, "The pages support this outcome."))
    contract = run_jury(parties, verdict, 88)

    result = as_user(contract, parties["buyer"]).adjudicate(args=["1"]).transact()
    assert tx_execution_succeeded(result)

    escrow = get_escrow(contract)
    assert escrow["status"] == status
    assert escrow["verdict"] == verdict
    assert escrow["confidence"] == 88
    assert escrow["reason"] == "The pages support this outcome."
    assert escrow["paid_to_seller"] == str(seller_share)
    assert escrow["paid_to_buyer"] == str(buyer_share)

    # A closed escrow cannot be adjudicated again.
    again = as_user(contract, parties["seller"]).adjudicate(args=["1"]).transact()
    assert tx_execution_failed(again)


def test_low_confidence_escalates_keeps_funds_locked_and_allows_one_resubmission(parties, setup_validators):
    setup_validators(mock_response=jury_mock("REFUND", 35, "The evidence is too thin to decide."))
    contract = run_jury(parties, "REFUND", 35)
    buyer = as_user(contract, parties["buyer"])
    seller = as_user(contract, parties["seller"])

    assert tx_execution_succeeded(buyer.adjudicate(args=["1"]).transact())
    escrow = get_escrow(contract)
    assert escrow["status"] == "ESCALATED"
    assert escrow["verdict"] == "ESCALATE"
    assert escrow["confidence"] == 35
    assert escrow["reason"] == "The evidence is too thin to decide."
    assert escrow["paid_to_seller"] == "0" and escrow["paid_to_buyer"] == "0"

    # Re-adjudicating without new evidence is refused.
    assert tx_execution_failed(buyer.adjudicate(args=["1"]).transact())

    # Exactly one resubmission is allowed.
    assert tx_execution_succeeded(seller.submit_evidence(args=["1", POLICY_URL, "Courier receipt."]).transact())
    assert get_escrow(contract)["resubmitted"] is True
    assert tx_execution_failed(seller.submit_evidence(args=["1", POLICY_URL, "Another try."]).transact())


def test_second_low_confidence_round_splits_instead_of_locking_funds_forever(parties, setup_validators):
    setup_validators(mock_response=jury_mock("RELEASE", 40, "Still not sure."))
    contract = run_jury(parties, "RELEASE", 40)
    buyer = as_user(contract, parties["buyer"])
    seller = as_user(contract, parties["seller"])

    assert tx_execution_succeeded(buyer.adjudicate(args=["1"]).transact())
    assert tx_execution_succeeded(seller.submit_evidence(args=["1", POLICY_URL, "More proof."]).transact())
    assert tx_execution_succeeded(buyer.adjudicate(args=["1"]).transact())

    escrow = get_escrow(contract)
    assert escrow["status"] == "SPLIT"
    assert escrow["resolution"] == "AI_FALLBACK_PARTIAL"
    assert int(escrow["paid_to_seller"]) + int(escrow["paid_to_buyer"]) == AMOUNT


def test_code_fenced_json_from_the_llm_is_accepted(parties, setup_validators):
    fenced = '```json\n{"verdict": "refund", "confidence": 91, "reason": "Photos do not match."}\n```'
    setup_validators(
        mock_response={
            "response": {JURY_MARKER: fenced},
            "eq_principle_prompt_comparative": {},
            "eq_principle_prompt_non_comparative": {},
        }
    )
    contract = run_jury(parties, "REFUND", 91)
    assert tx_execution_succeeded(as_user(contract, parties["buyer"]).adjudicate(args=["1"]).transact())
    escrow = get_escrow(contract)
    assert escrow["verdict"] == "REFUND"
    assert escrow["status"] == "REFUNDED"


@pytest.mark.parametrize(
    "bad_response",
    [
        "I think the buyer is right.",  # not JSON at all
        json.dumps({"verdict": "MAYBE", "confidence": 80, "reason": "x"}),  # bad enum
        json.dumps({"verdict": "REFUND", "confidence": 180, "reason": "x"}),  # out of range
        json.dumps({"verdict": "REFUND", "reason": "missing confidence"}),  # missing key
    ],
)
def test_malformed_llm_output_never_moves_money(parties, setup_validators, bad_response):
    setup_validators(
        mock_response={
            "response": {JURY_MARKER: bad_response},
            "eq_principle_prompt_comparative": {},
            "eq_principle_prompt_non_comparative": {},
        }
    )
    contract = run_jury(parties, "REFUND", 0)
    result = as_user(contract, parties["buyer"]).adjudicate(args=["1"]).transact()
    assert tx_execution_failed(result)
    escrow = get_escrow(contract)
    assert escrow["status"] == "DISPUTED"
    assert escrow["paid_to_seller"] == "0" and escrow["paid_to_buyer"] == "0"


def test_adjudication_fails_clearly_when_no_source_can_be_fetched(parties, setup_validators):
    setup_validators(mock_response=jury_mock("RELEASE", 90))
    contract = deploy_contract()
    buyer = as_user(contract, parties["buyer"])
    assert tx_execution_succeeded(
        buyer.create_escrow(
            args=[parties["seller"].address, TERMS, UNREACHABLE_URL, ""]
        ).transact(value=AMOUNT)
    )
    assert tx_execution_succeeded(buyer.open_dispute(args=["1", "Nothing arrived."]).transact())

    result = buyer.adjudicate(args=["1"]).transact()
    assert tx_execution_failed(result)
    assert get_escrow(contract)["status"] == "DISPUTED"
