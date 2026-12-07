import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { deploy } from "./deploy";

// Stand-in for an indexer/monitor: run deals, decode every escrow event, print a feed + alerts.
async function main() {
  const d = await deploy();
  const [, , complianceOp, , seller, buyer, buyer2] = await ethers.getSigners();
  const { escrow, usd, asset, registry, arbiter } = d;
  const ea = d.proxy;
  const U = (n: number) => BigInt(n) * 10n ** 6n;

  for (const a of [seller, buyer, buyer2]) await registry.connect(complianceOp).setAllowed(a.address, true);
  for (const id of [1, 2, 3]) await asset.mint(seller.address, id);
  await asset.connect(seller).setApprovalForAll(ea, true);
  for (const b of [buyer, buyer2]) { await usd.mint(b.address, U(500_000)); await usd.connect(b).approve(ea, ethers.MaxUint256); }

  const A = await asset.getAddress();
  // Deal 1: happy path
  await escrow.connect(seller).list(A, 1, U(250_000), 7 * 86400);
  await escrow.connect(buyer).buy(1, U(250_000));
  await escrow.connect(seller).settle(1);
  // Deal 2: dispute, arbiter refunds
  await escrow.connect(seller).list(A, 2, U(120_000), 3 * 86400);
  await escrow.connect(buyer2).buy(2, U(120_000));
  await escrow.connect(buyer2).raiseDispute(2);
  await escrow.connect(arbiter).resolveDispute(2, false);
  // Deal 3: seller never delivers, buyer refunds after the deadline
  await escrow.connect(seller).list(A, 3, U(80_000), 86400);
  await escrow.connect(buyer).buy(3, U(80_000));
  await time.increase(86400 + 1);
  await escrow.connect(buyer).refund(3);

  const logs = await ethers.provider.getLogs({ address: ea, fromBlock: 0, toBlock: "latest" });
  const fmt = (v: unknown) => (typeof v === "bigint" ? v.toString() : String(v));
  console.log("block  event               args");
  for (const l of logs) {
    const p = escrow.interface.parseLog(l);
    if (!p) continue;
    const args = p.fragment.inputs.map((i: any, k: number) => `${i.name}=${fmt(p.args[k])}`).join(" ");
    console.log(String(l.blockNumber).padEnd(6), p.name.padEnd(20), args);
    if (p.name === "DisputeRaised") console.log("       ALERT  dispute opened on deal", fmt(p.args[0]), "-> page arbiter");
    if (p.name === "Refunded") console.log("       WATCH  refund on deal", fmt(p.args[0]), "-> check seller delivery SLA");
    if (p.name === "RoleGranted") console.log("       ALERT  role change -> verify against change ticket");
  }
  const [inn, out, esc, bal] = [await escrow.totalIn(), await escrow.totalOut(), await escrow.escrowedFunds(), await usd.balanceOf(ea)];
  console.log(`\nreconciliation  totalIn=${inn} totalOut=${out} escrowed=${esc} balance=${bal}  ${inn === out + esc && esc === bal ? "OK" : "MISMATCH -> ALERT"}`);
  console.log(`treasury fees   ${await usd.balanceOf(d.treasury.address)}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
