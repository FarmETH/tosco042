import { expect } from "chai";
import { ethers, upgrades } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { deployFixture, USDC, DAY, Status } from "./fixture";

async function evilFixture() {
  const [admin, treasury, seller, buyer] = await ethers.getSigners();
  const evil = await ethers.deployContract("ReentrantToken");
  const asset = await ethers.deployContract("MockAsset");
  const registry = await ethers.deployContract("ComplianceRegistry", [admin.address]);
  const escrow: any = await upgrades.deployProxy(
    await ethers.getContractFactory("AssetEscrow"),
    [admin.address, await evil.getAddress(), await registry.getAddress(), treasury.address, 100],
    { kind: "uups" },
  );
  const ea = await escrow.getAddress();
  for (const s of [seller, buyer]) await registry.setAllowed(s.address, true);
  // the malicious token itself must be an allowlisted party for its re-entry to get past compliance
  await registry.setAllowed(await evil.getAddress(), true);
  await asset.mint(seller.address, 1);
  await asset.mint(seller.address, 2);
  await asset.connect(seller).setApprovalForAll(ea, true);
  await evil.mint(buyer.address, USDC(1_000));
  await evil.connect(buyer).approve(ea, ethers.MaxUint256);
  await escrow.connect(seller).list(await asset.getAddress(), 1, USDC(100), DAY);
  await escrow.connect(buyer).buy(1, USDC(100));
  return { escrow, evil, asset, seller, buyer, treasury, ea };
}

describe("Security: reentrancy via a malicious stablecoin", () => {
  for (const [label, mode] of [["settle", 1], ["refund", 2], ["cancel", 3]] as const) {
    it(`re-entering ${label} during settle payout is blocked`, async () => {
      const { escrow, evil, seller, buyer, asset, ea } = await loadFixture(evilFixture);
      await evil.arm(ea, 1, mode);
      await escrow.connect(seller).settle(1);
      expect(await evil.attempted()).to.equal(true);
      expect(await evil.reentrySucceeded()).to.equal(false);
      // the inner call failed with the guard's custom error
      const sel = escrow.interface.getError("ReentrancyGuardReentrantCall")!.selector;
      expect(await evil.lastRevert()).to.equal(sel);
      expect((await escrow.getDeal(1)).status).to.equal(Status.Settled);
      expect(await asset.ownerOf(1)).to.equal(buyer.address);
      expect(await evil.balanceOf(ea)).to.equal(0);
      expect(await escrow.escrowedFunds()).to.equal(0);
    });
  }

  it("re-entering during a refund payout is blocked; buyer paid once", async () => {
    const { escrow, evil, buyer, ea } = await loadFixture(evilFixture);
    await time.increaseTo((await escrow.getDeal(1)).deadline + 1n);
    await evil.arm(ea, 1, 2);
    await escrow.connect(buyer).refund(1);
    expect(await evil.reentrySucceeded()).to.equal(false);
    expect(await evil.balanceOf(buyer.address)).to.equal(USDC(1_000));
    expect(await evil.balanceOf(ea)).to.equal(0);
  });
});

describe("Security: fee-on-transfer token is rejected", () => {
  it("buy reverts with TransferAmountMismatch", async () => {
    const [admin, treasury, seller, buyer] = await ethers.getSigners();
    const tax = await ethers.deployContract("FeeOnTransferToken");
    const asset = await ethers.deployContract("MockAsset");
    const registry = await ethers.deployContract("ComplianceRegistry", [admin.address]);
    const escrow: any = await upgrades.deployProxy(
      await ethers.getContractFactory("AssetEscrow"),
      [admin.address, await tax.getAddress(), await registry.getAddress(), treasury.address, 100],
      { kind: "uups" },
    );
    const ea = await escrow.getAddress();
    for (const s of [seller, buyer]) await registry.setAllowed(s.address, true);
    await asset.mint(seller.address, 1);
    await asset.connect(seller).setApprovalForAll(ea, true);
    await tax.mint(buyer.address, 1_000_000n);
    await tax.connect(buyer).approve(ea, ethers.MaxUint256);
    await escrow.connect(seller).list(await asset.getAddress(), 1, 1000n, DAY);
    await expect(escrow.connect(buyer).buy(1, 1000n)).to.be.revertedWithCustomError(escrow, "TransferAmountMismatch").withArgs(1000n, 990n);
  });
});

describe("Fee rounding at the edges", () => {
  it("quoteFee rounds down and never loses dust", async () => {
    const { escrow } = await loadFixture(deployFixture);
    const cases: [bigint, number, bigint][] = [
      [1n, 500, 0n], // 1 micro-USDC at the cap: fee rounds to 0
      [19n, 500, 0n], // 19*500/10000 = 0.95 -> 0
      [20n, 500, 1n], // exactly 1
      [99n, 100, 0n],
      [100n, 100, 1n],
      [9_999n, 1, 0n],
      [10_000n, 1, 1n],
      [ethers.MaxUint256 / 10_000n, 500, (ethers.MaxUint256 / 10_000n) * 500n / 10_000n],
    ];
    for (const [price, bps, fee] of cases) {
      const [f, p] = await escrow.quoteFee(price, bps);
      expect(f).to.equal(fee);
      expect(f + p).to.equal(price);
    }
  });

  it("1-unit deal at max fee settles with zero fee and full proceeds", async () => {
    const f = await deployFixture(500);
    await f.escrow.connect(f.seller).list(await f.asset.getAddress(), 1, 1n, DAY);
    await f.escrow.connect(f.buyer).buy(1, 1n);
    await expect(f.escrow.connect(f.seller).settle(1)).to.changeTokenBalances(f.usd, [f.seller, f.treasury], [1n, 0n]);
  });

  it("huge price near the overflow edge reverts cleanly instead of wrapping", async () => {
    const { escrow } = await loadFixture(deployFixture);
    await expect(escrow.quoteFee(ethers.MaxUint256, 500)).to.be.revertedWithPanic(0x11);
  });
});

// ----------------------------------------------------------------------------- property / invariant
// Deterministic PRNG so failures reproduce; seed printed on failure.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe("Property tests (randomised, seeded)", () => {
  it("fee + proceeds == price for 300 random (price, bps) pairs", async () => {
    const { escrow } = await loadFixture(deployFixture);
    const r = rng(42);
    for (let i = 0; i < 300; i++) {
      const price = BigInt(Math.floor(r() * 2 ** 48)) * BigInt(1 + Math.floor(r() * 1e6));
      const bps = Math.floor(r() * 501);
      const [fee, proceeds] = await escrow.quoteFee(price, bps);
      expect(fee + proceeds, `seed 42 i=${i}`).to.equal(price);
      expect(fee).to.equal((price * BigInt(bps)) / 10_000n);
      expect(fee * 10_000n <= price * 500n).to.equal(true); // never above the hard cap
    }
  });

  it("random deals: settlement pays exactly, deadlines enforced exactly", async () => {
    const r = rng(7);
    for (let round = 0; round < 12; round++) {
      const bps = Math.floor(r() * 501);
      const f = await deployFixture(bps);
      const price = 1n + BigInt(Math.floor(r() * 1e12));
      const window = 3600 + Math.floor(r() * (90 * DAY - 3600));
      await f.escrow.connect(f.seller).list(await f.asset.getAddress(), 1, price, window);
      await f.escrow.connect(f.buyer).buy(1, price);
      const d = await f.escrow.getDeal(1);
      const fee = (price * BigInt(bps)) / 10_000n;
      if (r() < 0.5) {
        await time.setNextBlockTimestamp(d.deadline); // last valid second
        await expect(f.escrow.connect(f.seller).settle(1)).to.changeTokenBalances(f.usd, [f.seller, f.treasury, f.escrowAddr], [price - fee, fee, -price]);
      } else {
        await time.setNextBlockTimestamp(d.deadline + 1n); // first refundable second
        await expect(f.escrow.connect(f.buyer).refund(1)).to.changeTokenBalances(f.usd, [f.buyer, f.escrowAddr], [price, -price]);
      }
    }
  });
});

describe("Invariant run (random action sequence, checked after every step)", () => {
  it("holds escrow == sum(open deals), in == out + escrowed, no double settlement", async function () {
    this.timeout(120_000);
    const f = await deployFixture(250);
    const { escrow, usd, asset, seller, buyer, other, arbiter, escrowAddr } = f;
    const r = rng(1337);
    const assetAddr = await asset.getAddress();
    let nextToken = 100;
    const ids: bigint[] = [];
    const terminalSeen = new Map<bigint, number>();
    const buyers = [buyer, other];
    let reverts = 0;

    const check = async (step: number) => {
      let open = 0n;
      for (const id of ids) {
        const d = await escrow.getDeal(id);
        if (d.status === BigInt(Status.Funded) || d.status === BigInt(Status.Disputed)) open += d.price;
        if (d.status >= BigInt(Status.Settled)) {
          const prev = terminalSeen.get(id);
          if (prev !== undefined) expect(Number(d.status), `deal ${id} changed after terminal`).to.equal(prev);
          terminalSeen.set(id, Number(d.status));
        }
        const owner = await asset.ownerOf(d.tokenId);
        if (d.status === BigInt(Status.Listed) || d.status === BigInt(Status.Funded) || d.status === BigInt(Status.Disputed)) expect(owner).to.equal(escrowAddr);
      }
      const bal = await usd.balanceOf(escrowAddr);
      expect(bal, `step ${step}: balance vs open deals`).to.equal(open);
      expect(await escrow.escrowedFunds()).to.equal(open);
      expect(await escrow.totalIn()).to.equal((await escrow.totalOut()) + open);
    };

    for (let step = 0; step < 150; step++) {
      const action = Math.floor(r() * 7);
      const pick = () => ids[Math.floor(r() * ids.length)];
      try {
        if (action === 0 || ids.length === 0) {
          const t = nextToken++;
          await asset.mint(seller.address, t);
          const tx = await escrow.connect(seller).list(assetAddr, t, 1n + BigInt(Math.floor(r() * 1e11)), 3600 + Math.floor(r() * 10 * DAY));
          await tx.wait();
          ids.push(await escrow.nextDealId() - 1n);
        } else if (action === 1) {
          const id = pick();
          const d = await escrow.getDeal(id);
          await escrow.connect(buyers[Math.floor(r() * 2)]).buy(id, d.price);
        } else if (action === 2) {
          await escrow.connect(r() < 0.5 ? seller : buyer).settle(pick());
        } else if (action === 3) {
          await escrow.connect(seller).cancel(pick());
        } else if (action === 4) {
          await time.increase(Math.floor(r() * 3 * DAY));
          const id = pick();
          const d = await escrow.getDeal(id);
          await escrow.connect(buyers.find((b) => b.address === d.buyer) ?? buyer).refund(id);
        } else if (action === 5) {
          await escrow.connect(r() < 0.5 ? seller : buyer).raiseDispute(pick());
        } else {
          await escrow.connect(arbiter).resolveDispute(pick(), r() < 0.5);
        }
      } catch {
        reverts++; // invalid transitions are expected to revert; state must still be consistent
      }
      await check(step);
    }
    // the run must have exercised real transitions, not just reverts
    const statuses = await Promise.all(ids.map(async (id) => Number((await escrow.getDeal(id)).status)));
    expect(statuses.filter((s) => s >= Status.Settled).length).to.be.greaterThan(5);
    expect(reverts).to.be.lessThan(150);
  });
});
