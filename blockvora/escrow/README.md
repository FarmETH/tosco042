# AssetEscrow: RWA escrow and settlement (sample)

A small, complete escrow for tokenised real-world assets. A seller lists an ERC-721 claim (the asset moves into escrow custody), an allowlisted buyer pays in a 6-decimal stablecoin, and settlement moves the asset to the buyer, the price minus a protocol fee to the seller, and the fee to the treasury in one transaction. Unpaid listings can be cancelled; unsettled purchases refund to the buyer after a deadline; either party can freeze a deal for an ARBITER.

UUPS upgradeable, role-based (ADMIN / ARBITER / COMPLIANCE), pausable (exit paths stay open), reentrancy-guarded, custom errors, indexed events for every transition.

**Status: rough draft, not audited. Local Hardhat network only.**

## Run it (3 commands)

```bash
npm install
npx hardhat test                       # 59 tests: unit, property, invariant, attack
npx hardhat run scripts/simulate.ts    # deploy + 3 deal lifecycles + decoded event feed
```

Also: `npx hardhat coverage`, `REPORT_GAS=true npx hardhat test`, `npx hardhat run scripts/deploy.ts`.

## Layout

| Path | What |
|---|---|
| `contracts/AssetEscrow.sol` | the protocol |
| `contracts/ComplianceRegistry.sol` | KYC-style allowlist |
| `contracts/mocks/` | MockStablecoin (6 dp), MockAsset (ERC-721), attack tokens, V2 upgrade target |
| `test/` | unit, security, property and invariant tests |
| `scripts/` | `deploy.ts` (proxy + roles), `simulate.ts` (lifecycle + event feed) |
| `outputs/` | saved test, coverage, gas, deploy and simulate output |
| `DESIGN.md` | state machine, roles, invariants, threat model, limitations |
| `GAS.md`, `MONITORING.md` | gas table; events to index and alerts |
