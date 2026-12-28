# FairRelease

Commerce escrow with an AI jury, built on GenLayer. Deployed to GenLayer studionet via GenLayer Studio.

Built with [Arc Studio](https://studio.arc.io)

| | |
| --- | --- |
| Live app | https://fairrelease-genlayer.vercel.app |
| GitHub | https://github.com/nhattung99/fairrelease-genlayer |
| Demo video | `<VIDEO URL: add after recording>` |
| Contract address (studionet) | `0x1B3d1Ab60Fd77C213ec50F724B994B51E8aDD113` |

## The problem

Strangers buying and selling online do not trust each other. The buyer fears paying for goods that do not match the listing. The seller fears shipping and then facing an unfair refund. A centralized platform that holds the money is slow, and its decisions can be biased.

## What FairRelease does

The buyer locks GEN in an Intelligent Contract. The seller ships and posts tracking evidence. If the buyer is happy, one click releases the funds. If not, either side opens a dispute and GenLayer's validators act as a jury: each validator reads the listing page, the seller's tracking page and a policy page straight from the web, reasons about them with an LLM, and the network reaches consensus on a verdict.

Why GenLayer: "did the goods match the listing and arrive as agreed" is a subjective question that depends on unstructured web pages. A Solidity contract cannot read or reason about that, and an off-chain AI would force one side to trust the other side's server. Here the reading, the reasoning and the payout all happen inside the contract.

## Architecture

```
contracts/fair_release.py   GenLayer Intelligent Contract (Python)
frontend/                   Vite + React + TypeScript app using genlayer-js and MetaMask
tests/                      gltest suite for the contract
scripts/deploy/             Deploy notes and the deployed-address placeholder
```

### Escrow lifecycle

`FUNDED` -> `SHIPPED` -> (`DISPUTED` -> `ESCALATED` ->) `RELEASED` | `REFUNDED` | `SPLIT`

| Method | Who | What it does |
| --- | --- | --- |
| `create_escrow(seller, terms, listing_url, policy_url)` | buyer, payable in GEN | Locks the funds and records the deal |
| `submit_evidence(escrow_id, tracking_url, note)` | seller | Posts the tracking or delivery proof |
| `confirm_receipt(escrow_id)` | buyer | Releases the funds to the seller |
| `open_dispute(escrow_id, claim)` | buyer or seller | Freezes the deal and records the claim |
| `adjudicate(escrow_id)` | buyer or seller | Runs the AI jury and pays out |
| `get_escrow`, `list_escrows`, `list_escrows_for`, `get_escrow_count` | anyone | Read-only views with JSON-friendly data |

### How the AI jury works

1. `adjudicate` reads the escrow from storage first.
2. The leader function fetches up to three sources with `gl.nondet.web.render` (listing, tracking evidence, policy) and asks the LLM for JSON only: `{"verdict": "RELEASE" | "REFUND" | "PARTIAL", "confidence": 0-100, "reason": "..."}`.
3. `gl.vm.run_nondet(leader_fn, validator_fn)` has every validator repeat the fetch and the LLM call independently. A validator agrees only when the leader's result is valid and its own **verdict** is identical. Wording of the reason and the exact confidence are ignored on purpose, because honest validators phrase things differently.
4. The result is applied deterministically: `RELEASE` pays the seller, `REFUND` pays the buyer, `PARTIAL` splits 50/50.
5. If confidence is below 60 the verdict becomes `ESCALATE`. Funds stay locked, the reason is stored, and the seller gets one evidence resubmission before the jury runs again. If the second round is still below 60, the funds are split 50/50 so they can never be locked forever.

Errors are explicit: zero value, unknown escrow, wrong caller, double claim, adjudicating a closed escrow, missing or invalid evidence URL, malformed LLM JSON (code fences are stripped, keys and the verdict are validated) and web fetch failure.

Known limits: the jury only sees public web pages (no logins), and if the seller never posts evidence the jury decides with the listing, policy and claim alone.

## Deployed contract

Deployed to GenLayer studionet via GenLayer Studio.

- Contract address: `0x1B3d1Ab60Fd77C213ec50F724B994B51E8aDD113`
- Explorer: https://explorer-studio.genlayer.com/address/0x1B3d1Ab60Fd77C213ec50F724B994B51E8aDD113
- Deploy transaction: `0xfb251c33fa5d932f0f843506870fba4e7f2b552aad1dc32cf452cd71f0d2eab5` ([view](https://explorer-studio.genlayer.com/tx/0xfb251c33fa5d932f0f843506870fba4e7f2b552aad1dc32cf452cd71f0d2eab5))

## Deploy it yourself on GenLayer studionet

To deploy your own copy, use GenLayer Studio. Full notes are in [`scripts/deploy/README.md`](scripts/deploy/README.md).

1. Open https://studio.genlayer.com and fund your buyer and seller accounts with GEN from the Accounts panel.
2. Create `fair_release.py` in Studio and paste the contents of `contracts/fair_release.py`.
3. Deploy it (no constructor arguments) and copy the contract address.
4. Put the address in `scripts/deploy/deployed-address.txt`, in `frontend/.env` as `VITE_CONTRACT_ADDRESS`, and in the README.

## Run the frontend

Prerequisites: Node 18+ (or Bun), MetaMask, and a wallet that already holds GEN on studionet.

```bash
cd frontend
cp .env.example .env        # then set VITE_CONTRACT_ADDRESS=0x...
bun install                 # or: npm install
bun run dev                 # or: npm run dev
```

Open the app and press **Connect wallet**. The app adds or switches MetaMask to GenLayer studionet (RPC `https://studio.genlayer.com/api`, symbol GEN, explorer `https://explorer-studio.genlayer.com`). Your wallet must already hold GEN on studionet, funded from the GenLayer Studio Accounts panel. Until `VITE_CONTRACT_ADDRESS` is set the app shows a "contract not configured yet" state.

Environment variables:

| Name | Purpose |
| --- | --- |
| `VITE_CONTRACT_ADDRESS` | Address of the deployed FairRelease contract. Public, not a secret. |

Build for production with `bun run build` (output in `frontend/dist`). For Vercel, set the project root to `frontend` and add `VITE_CONTRACT_ADDRESS` as an environment variable.

There are no private keys anywhere in the app. MetaMask signs every transaction.

## Run the tests

```bash
pip install -r tests/requirements.txt
gltest --contracts-dir contracts tests/
```

The tests need a running GenLayer Studio (see `gltest.config.yaml`). Lifecycle and access-control tests are deterministic. The jury tests fetch real public web pages and use mocked LLM answers so the full leader and validator path runs.
