# Escrow contract integration — not deployed

The current backend intentionally does not claim to hold or release USDT. The API only creates trade/dispute records. A production escrow must be a separately developed Solidity contract, tested and audited, deployed to BNB Smart Chain Testnet first, and integrated by confirmed transaction events.

Required contract properties:
- Use a verified USDT token contract address for the selected chain (never assume an address).
- Buyer/seller/arbiter roles and immutable trade identifiers.
- Exact amount and token decimals; safe transferFrom/transfer.
- Explicit deadlines and cancellation/refund rules.
- Dispute freeze and arbiter resolution with event emission.
- Reentrancy protection, access control, pause/emergency procedures.
- Tests for unauthorized release, replay, rounding, fee-on-transfer tokens, stuck funds and dispute edge cases.

Do not deploy a placeholder contract or use real USDT before independent security audit and legal/compliance review.
