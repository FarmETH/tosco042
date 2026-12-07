# Monitoring

`scripts/simulate.ts` is a tiny stand-in for an indexer: it reads every log from the proxy, decodes it with the ABI, prints a feed, raises alerts and reconciles balances. Output: `outputs/simulate-output.txt`.

## Events to index

| Event | Indexed | Use |
|---|---|---|
| `Listed(dealId, seller, asset, tokenId, price, feeBps, deliveryWindow)` | dealId, seller, asset | order book, seller history |
| `Funded(dealId, buyer, price, deadline)` | dealId, buyer | open-position book, deadline scheduler |
| `Settled(dealId, seller, buyer, sellerProceeds, fee)` | dealId, seller, buyer | volume, fee revenue, ownership |
| `Cancelled(dealId, seller)` | dealId, seller | listing churn |
| `Refunded(dealId, buyer, amount)` | dealId, buyer | failed-delivery rate per seller |
| `DisputeRaised(dealId, raisedBy)` | dealId, raisedBy | arbitration queue |
| `DisputeResolved(dealId, arbiter, releasedToBuyer)` | dealId, arbiter, outcome | arbiter audit trail |
| `FeeUpdated`, `TreasuryUpdated`, `ComplianceRegistryUpdated` | addresses | config change log |
| `RoleGranted`, `RoleRevoked`, `Paused`, `Unpaused`, `Upgraded` (OZ) | role, account, implementation | privileged-action log |
| `AllowlistUpdated(account, allowed, operator)` (registry) | all | KYC audit trail |

## Alerts

| Severity | Condition | Action |
|---|---|---|
| Critical | `Upgraded` not matching a scheduled change | freeze, page on-call, compare bytecode |
| Critical | `RoleGranted`/`RoleRevoked` not matching a change ticket | page, check multisig |
| Critical | reconciliation: `stablecoin.balanceOf(escrow) != escrowedFunds` or `totalIn != totalOut + escrowedFunds` | pause, investigate |
| High | `Paused` / `Unpaused` | notify ops and support |
| High | `TreasuryUpdated`, `FeeUpdated`, `ComplianceRegistryUpdated` | verify against change ticket |
| High | `DisputeRaised` | open arbitration ticket; SLA timer starts |
| Medium | dispute open more than N days | escalate to arbiter lead |
| Medium | `Funded` deal within 24h of deadline with no `Settled` | nudge seller |
| Medium | refunds per seller above threshold | compliance review of seller |
| Low | spikes in reverts (`NotAllowed`, `PriceMismatch`) from one address | possible probing or broken integration |

Reconciliation should run on every block for balances (cheap view calls) and per deal from events (sum of `Funded` minus `Settled`/`Refunded` amounts equals `escrowedFunds`).
