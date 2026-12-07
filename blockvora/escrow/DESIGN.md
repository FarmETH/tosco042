# Design

## State machine

```mermaid
stateDiagram-v2
    [*] --> Listed: list() (asset into custody)
    Listed --> Cancelled: cancel() by seller
    Listed --> Funded: buy() by allowlisted buyer
    Funded --> Settled: settle() by seller or buyer, until deadline
    Funded --> Refunded: refund() by buyer, after deadline
    Funded --> Disputed: raiseDispute() by a party, until deadline
    Disputed --> Settled: resolveDispute(true) by ARBITER
    Disputed --> Refunded: resolveDispute(false) by ARBITER
    Settled --> [*]
    Cancelled --> [*]
    Refunded --> [*]
```

Settlement is atomic: asset to buyer, `price - fee` to seller, `fee` to treasury, in one transaction. `fee = price * feeBps / 10000`, rounded down (dust goes to the seller), `feeBps <= 500` hard cap, and the fee is snapshotted at listing.

## Roles

| Role | Can | Cannot |
|---|---|---|
| ADMIN | pause/unpause, set fee (<= 5%), set treasury, upgrade, grant/revoke all roles | move escrowed funds or assets directly |
| ARBITER | resolve a disputed deal one way or the other | touch non-disputed deals, change config |
| COMPLIANCE | swap the compliance registry | anything else |
| Registry COMPLIANCE | allowlist / de-list accounts | anything in the escrow |

No role has a "sweep" or "rescue" function. The only way stablecoin leaves is through settle/refund of a specific deal.

## Invariants (all tested)

1. `stablecoin.balanceOf(escrow) == escrowedFunds == sum(price of Funded + Disputed deals)` (invariant run, 150 random steps, checked after every step).
2. `totalIn == totalOut + escrowedFunds`.
3. A deal reaches at most one terminal state and never leaves it (no double settlement).
4. While a deal is Listed, Funded or Disputed the asset is owned by the escrow.
5. `fee + sellerProceeds == price` and `fee <= price * 5%` (300 random pairs plus edge cases).

## Upgrade path

UUPS (`_authorizeUpgrade` restricted to ADMIN). The implementation constructor calls `_disableInitializers()`. OpenZeppelin v5 parents use ERC-7201 namespaced storage, so they cannot collide with this contract's variables. The contract's own variables are sequential: `stablecoin, compliance, treasury+feeBps, nextDealId, escrowedFunds, totalIn, totalOut, _deals` then `uint256[41] __gap`. Rules: append only, never reorder or change types, shrink the gap by the slots you add. Reentrancy uses `ReentrancyGuardTransient` (EIP-1153), which takes no storage slot. The OpenZeppelin upgrades plugin validates layout on every `upgradeProxy` (tested with `AssetEscrowV2`).

## Threat model

| Threat | Mitigation | Residual risk |
|---|---|---|
| Reentrancy (malicious token or asset callback) | `nonReentrant` on every state-changing entry point; checks-effects-interactions (status and counters updated before any external call); asset delivered with `transferFrom`, not `safeTransferFrom`, so no receiver callback. Tested with a token that re-enters settle/refund/cancel. | Read-only reentrancy on view functions during a transfer (views show post-state already, by CEI). |
| Fee-on-transfer and rebasing tokens | One stablecoin, fixed at initialization. `buy` checks the received balance delta equals the price, else `TransferAmountMismatch` (tested). | A token that rebases *down* later would break invariant 1; reconciliation alert catches it. Choose a non-rebasing stablecoin. |
| Front-running a listing | Price cannot be changed after listing (no update function); `buy` takes `expectedPrice` and reverts on mismatch; fee is snapshotted at listing so ADMIN cannot raise it under a live deal. | Two buyers racing for one listing: first wins, second reverts harmlessly. No private-buyer listings yet. |
| Admin key risk | Roles split (ADMIN / ARBITER / COMPLIANCE); fee hard-capped at 5%; no sweep function; pause cannot block cancel, refund or dispute resolution. Production: ADMIN behind a multisig plus timelock. | ADMIN can upgrade, which can change anything. That is the real trust assumption. |
| Upgrade risk | `_authorizeUpgrade` ADMIN-only; implementation locked; storage gap; plugin layout check; V2 upgrade tested with live state. | Malicious or buggy upgrade. Mitigate with timelock, published diff, and the `Upgraded` alert. |
| Griefing via disputes | Only the two parties can dispute, only while Funded and before the deadline; ARBITER resolves either way, ignoring the deadline and pause. | A party can still delay a deal until the arbiter acts. Production: dispute bond and arbiter SLA. |
| Compliance bypass | Allowlist checked at `list` and `buy`. | De-listing an account does not freeze its open deals (by design, so exits stay possible). |
| Malicious asset contract | `list` checks `ownerOf(tokenId) == escrow` after the transfer (tested with a fake asset). | An ERC-721 that later moves the token out of escrow by itself. Production: allowlist asset contracts. |
| Overflow on huge prices | Solidity 0.8 checked math; `quoteFee` reverts rather than wrapping (tested). | None known. |

## Known limitations

- Single stablecoin per deployment; ERC-721 only (no ERC-1155 fractions yet).
- Asset contracts are not allowlisted; only participants are.
- No dispute bond, no arbiter deadline, no partial settlement.
- No timelock in this repo; ADMIN is a single key in the scripts.
- Fuzzing is seeded randomised loops in Hardhat (Foundry was deliberately not installed for this sample). A Foundry or Echidna invariant suite would go further.
- Not audited.
