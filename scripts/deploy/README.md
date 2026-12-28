# Deploying FairRelease to GenLayer studionet

FairRelease is deployed to GenLayer studionet via GenLayer Studio. Nothing in this repository deploys the contract for you, and no private key is ever needed here.

## Steps

1. Open GenLayer Studio at https://studio.genlayer.com.
2. In the **Accounts** panel, pick the account you will deploy from and any accounts you will use as buyer and seller. Fund each one with GEN from the Studio faucet / account controls. The same wallets must hold GEN on studionet when used from the frontend.
3. In **Contracts**, create a new file named `fair_release.py` and paste the contents of [`contracts/fair_release.py`](../../contracts/fair_release.py). Keep the version header at the top of the file.
4. Open the **Run and Debug** view, make sure validators are set up (the Studio default set is fine), and press **Deploy**. The constructor takes no arguments.
5. Wait for the deploy transaction to be accepted and copy the **contract address** that Studio shows.
6. Record the address:
   - paste it into [`deployed-address.txt`](./deployed-address.txt),
   - set `VITE_CONTRACT_ADDRESS=<address>` in `frontend/.env` (and in the Vercel project environment variables when you host the frontend),
   - fill in the contract address placeholder in the root `README.md`.
7. Restart the frontend dev server so Vite picks up the new environment variable.

## Quick smoke test in Studio

After deploying, you can exercise the contract directly in Studio before using the frontend:

1. `create_escrow` from the buyer account with a value of at least 1 GEN, `seller` set to a second account, a short `terms` string, a public `listing_url`, and optionally a `policy_url`.
2. `submit_evidence` from the seller with a public `tracking_url`.
3. `open_dispute` from the buyer, then `adjudicate`. The transaction stays in consensus until validators finish reading the pages and voting.
4. `get_escrow("1")` returns the verdict, confidence and reason.

## Notes

- URLs given to the contract must be publicly readable pages (no login). The validators fetch them directly.
- `confirm_receipt` is the happy path and uses no AI at all.
- Payouts use the contract's `emit_transfer`, so recipients receive GEN when the transaction finalizes on studionet.
