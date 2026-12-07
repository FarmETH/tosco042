# Gas

Source: `outputs/gas-report.txt` (hardhat-gas-reporter, solc 0.8.24, optimizer 200 runs, evm cancun). Calls go through the UUPS proxy, so each includes the delegatecall overhead (~2-3k). Numbers are from the test suite, so min/max include edge cases (first-ever write vs warm slots, zero-fee settle, dispute paths).

| Method | Min | Max | Avg | Calls |
|---|---:|---:|---:|---:|
| list | 164,330 | 181,454 | 175,020 | 54 |
| buy | 101,787 | 155,367 | 150,947 | 31 |
| settle | 126,208 | 197,800 | 160,189 | 34 |
| cancel | 57,219 | 62,019 | 59,619 | 12 |
| refund | 97,916 | 132,150 | 98,894 | 35 |
| raiseDispute | 37,765 | 37,902 | 37,811 | 3 |
| resolveDispute | 102,119 | 165,208 | 144,178 | 6 |
| setFeeBps | | | 35,477 | 3 |
| pause | | | 52,129 | 9 |
| upgradeToAndCall | | | 37,991 | 1 |

| Deployment | Gas |
|---|---:|
| AssetEscrow (implementation) | 2,482,656 |

## Where the gas goes, and what I would try next

- `list` writes five storage slots for the Deal struct (seller/fee/window/status are packed into one) plus the ERC-721 custody transfer.
- `buy` measures the balance before and after the transfer (fee-on-transfer guard): two extra `balanceOf` calls, ~5k. Kept on purpose.
- Accounting counters (`escrowedFunds`, `totalIn`, `totalOut`) cost ~3 warm SSTOREs per transition. They make on-chain reconciliation possible; an indexer could derive them instead if gas matters more than self-checking.
- Possible savings: pack `price` into `uint128` with `asset` in one slot, or store a hash of the deal and pass it in calldata.
