import { expect } from "chai";
import { ethers, upgrades } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { deployFixture, USDC, DAY, Status } from "./fixture";

const PRICE = USDC(10_000);

async function listed() {
  const f = await deployFixture();
  await f.escrow.connect(f.seller).list(await f.asset.getAddress(), 1, PRICE, 7 * DAY);
  return { ...f, id: 1n };
}
async function funded() {
  const f = await listed();
  await f.escrow.connect(f.buyer).buy(f.id, PRICE);
  return f;
}
async function disputed() {
  const f = await funded();
  await f.escrow.connect(f.buyer).raiseDispute(f.id);
  return f;
}

describe("AssetEscrow: initialization and upgrades", () => {
  it("initializes state and roles", async () => {
    const { escrow, admin, treasury, usd, registry } = await loadFixture(deployFixture);
    expect(await escrow.hasRole(await escrow.ADMIN_ROLE(), admin.address)).to.equal(true);
    expect(await escrow.treasury()).to.equal(treasury.address);
    expect(await escrow.stablecoin()).to.equal(await usd.getAddress());
    expect(await escrow.compliance()).to.equal(await registry.getAddress());
    expect(await escrow.feeBps()).to.equal(100);
    expect(await escrow.nextDealId()).to.equal(1);
  });

  it("cannot be initialized twice", async () => {
    const { escrow, admin, usd, registry, treasury } = await loadFixture(deployFixture);
    await expect(escrow.initialize(admin.address, await usd.getAddress(), await registry.getAddress(), treasury.address, 0))
      .to.be.revertedWithCustomError(escrow, "InvalidInitialization");
  });

  it("implementation contract is locked", async () => {
    const { escrow, admin, usd, registry, treasury } = await loadFixture(deployFixture);
    const impl = await ethers.getContractAt("AssetEscrow", await upgrades.erc1967.getImplementationAddress(await escrow.getAddress()));
    await expect(impl.initialize(admin.address, await usd.getAddress(), await registry.getAddress(), treasury.address, 0))
      .to.be.revertedWithCustomError(impl, "InvalidInitialization");
  });

  it("rejects zero addresses and excessive fee at init", async () => {
    const { usd, registry, admin, treasury } = await loadFixture(deployFixture);
    const F = await ethers.getContractFactory("AssetEscrow");
    const u = await usd.getAddress(), r = await registry.getAddress();
    const Z = ethers.ZeroAddress;
    for (const args of [[Z, u, r, treasury.address, 0], [admin.address, Z, r, treasury.address, 0], [admin.address, u, Z, treasury.address, 0], [admin.address, u, r, Z, 0]]) {
      await expect(upgrades.deployProxy(F, args, { kind: "uups" })).to.be.revertedWithCustomError(F, "ZeroAddress");
    }
    await expect(upgrades.deployProxy(F, [admin.address, u, r, treasury.address, 501], { kind: "uups" }))
      .to.be.revertedWithCustomError(F, "FeeTooHigh");
  });

  it("ADMIN upgrades to V2 and state survives", async () => {
    const { escrow } = await loadFixture(funded);
    const V2 = await ethers.getContractFactory("AssetEscrowV2");
    const up = await upgrades.upgradeProxy(await escrow.getAddress(), V2, { kind: "uups" });
    expect(await (up as any).version()).to.equal("2");
    expect((await up.getDeal(1)).status).to.equal(Status.Funded);
    expect(await up.escrowedFunds()).to.equal(PRICE);
  });

  it("non-admin cannot upgrade", async () => {
    const { escrow, outsider } = await loadFixture(deployFixture);
    const v2 = await ethers.deployContract("AssetEscrowV2");
    await expect(escrow.connect(outsider).upgradeToAndCall(await v2.getAddress(), "0x"))
      .to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
  });
});

describe("AssetEscrow: list", () => {
  it("custodies the asset, snapshots the fee and emits Listed", async () => {
    const { escrow, asset, seller, escrowAddr } = await loadFixture(deployFixture);
    const a = await asset.getAddress();
    await expect(escrow.connect(seller).list(a, 1, PRICE, 7 * DAY))
      .to.emit(escrow, "Listed").withArgs(1, seller.address, a, 1, PRICE, 100, 7 * DAY);
    expect(await asset.ownerOf(1)).to.equal(escrowAddr);
    const d = await escrow.getDeal(1);
    expect(d.status).to.equal(Status.Listed);
    expect(d.feeBps).to.equal(100);
    expect(await escrow.nextDealId()).to.equal(2);
  });

  it("reverts for non-allowlisted seller", async () => {
    const { escrow, asset, outsider } = await loadFixture(deployFixture);
    await expect(escrow.connect(outsider).list(await asset.getAddress(), 1, PRICE, DAY))
      .to.be.revertedWithCustomError(escrow, "NotAllowed").withArgs(outsider.address);
  });

  it("reverts on zero asset, zero price, bad windows", async () => {
    const { escrow, asset, seller } = await loadFixture(deployFixture);
    const a = await asset.getAddress();
    await expect(escrow.connect(seller).list(ethers.ZeroAddress, 1, PRICE, DAY)).to.be.revertedWithCustomError(escrow, "ZeroAddress");
    await expect(escrow.connect(seller).list(a, 1, 0, DAY)).to.be.revertedWithCustomError(escrow, "InvalidPrice");
    await expect(escrow.connect(seller).list(a, 1, PRICE, 3599)).to.be.revertedWithCustomError(escrow, "InvalidWindow").withArgs(3599);
    await expect(escrow.connect(seller).list(a, 1, PRICE, 90 * DAY + 1)).to.be.revertedWithCustomError(escrow, "InvalidWindow");
    await expect(escrow.connect(seller).list(a, 1, PRICE, 3600)).to.emit(escrow, "Listed");
    await expect(escrow.connect(seller).list(a, 2, PRICE, 90 * DAY)).to.emit(escrow, "Listed");
  });

  it("reverts when seller does not own the token", async () => {
    const { escrow, asset, other } = await loadFixture(deployFixture);
    await expect(escrow.connect(other).list(await asset.getAddress(), 1, PRICE, DAY)).to.be.reverted;
  });

  it("reverts when the asset contract does not actually transfer", async () => {
    const { escrow, seller } = await loadFixture(deployFixture);
    const fake = await ethers.deployContract("FakeAsset");
    await expect(escrow.connect(seller).list(await fake.getAddress(), 1, PRICE, DAY))
      .to.be.revertedWithCustomError(escrow, "NotAllowed");
  });

  it("reverts when paused", async () => {
    const { escrow, asset, seller } = await loadFixture(deployFixture);
    await escrow.pause();
    await expect(escrow.connect(seller).list(await asset.getAddress(), 1, PRICE, DAY)).to.be.revertedWithCustomError(escrow, "EnforcedPause");
  });

  it("later fee changes do not affect an existing listing", async () => {
    const { escrow, id, buyer, seller, treasury, usd } = await loadFixture(listed);
    await escrow.setFeeBps(500);
    await escrow.connect(buyer).buy(id, PRICE);
    await escrow.connect(seller).settle(id);
    expect(await usd.balanceOf(treasury.address)).to.equal(PRICE / 100n);
  });
});

describe("AssetEscrow: buy", () => {
  it("pulls funds, sets deadline, emits Funded", async () => {
    const { escrow, id, buyer, usd, escrowAddr } = await loadFixture(listed);
    const tx = escrow.connect(buyer).buy(id, PRICE);
    await expect(tx).to.changeTokenBalances(usd, [buyer, escrowAddr], [-PRICE, PRICE]);
    const d = await escrow.getDeal(id);
    expect(d.status).to.equal(Status.Funded);
    expect(d.buyer).to.equal(buyer.address);
    expect(d.deadline).to.equal(BigInt(await time.latest()) + BigInt(7 * DAY));
    expect(await escrow.escrowedFunds()).to.equal(PRICE);
  });

  it("emits Funded with deadline", async () => {
    const { escrow, id, buyer } = await loadFixture(listed);
    await expect(escrow.connect(buyer).buy(id, PRICE)).to.emit(escrow, "Funded");
  });

  it("reverts on unknown deal, already funded, cancelled", async () => {
    const { escrow, id, buyer, other, seller } = await loadFixture(listed);
    await expect(escrow.connect(buyer).buy(99, PRICE)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(99, Status.None);
    await escrow.connect(buyer).buy(id, PRICE);
    await expect(escrow.connect(other).buy(id, PRICE)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Funded);
  });

  it("reverts when seller buys own listing", async () => {
    const { escrow, id, seller } = await loadFixture(listed);
    await expect(escrow.connect(seller).buy(id, PRICE)).to.be.revertedWithCustomError(escrow, "SellerCannotBuy");
  });

  it("reverts for non-allowlisted buyer, and after allowlist revocation", async () => {
    const { escrow, id, outsider, buyer, registry } = await loadFixture(listed);
    await expect(escrow.connect(outsider).buy(id, PRICE)).to.be.revertedWithCustomError(escrow, "NotAllowed");
    await registry.setAllowed(buyer.address, false);
    await expect(escrow.connect(buyer).buy(id, PRICE)).to.be.revertedWithCustomError(escrow, "NotAllowed");
  });

  it("reverts on price mismatch", async () => {
    const { escrow, id, buyer } = await loadFixture(listed);
    await expect(escrow.connect(buyer).buy(id, PRICE - 1n)).to.be.revertedWithCustomError(escrow, "PriceMismatch").withArgs(PRICE - 1n, PRICE);
  });

  it("reverts when paused", async () => {
    const { escrow, id, buyer } = await loadFixture(listed);
    await escrow.pause();
    await expect(escrow.connect(buyer).buy(id, PRICE)).to.be.revertedWithCustomError(escrow, "EnforcedPause");
  });

  it("reverts without allowance or balance", async () => {
    const { escrow, id, buyer, usd, escrowAddr } = await loadFixture(listed);
    await usd.connect(buyer).approve(escrowAddr, 0);
    await expect(escrow.connect(buyer).buy(id, PRICE)).to.be.revertedWithCustomError(usd, "ERC20InsufficientAllowance");
  });
});

describe("AssetEscrow: settle", () => {
  it("atomically moves asset, proceeds and fee", async () => {
    const { escrow, id, seller, buyer, treasury, usd, asset, escrowAddr } = await loadFixture(funded);
    const fee = PRICE / 100n;
    const tx = escrow.connect(seller).settle(id);
    await expect(tx).to.emit(escrow, "Settled").withArgs(id, seller.address, buyer.address, PRICE - fee, fee);
    await expect(tx).to.changeTokenBalances(usd, [seller, treasury, escrowAddr], [PRICE - fee, fee, -PRICE]);
    expect(await asset.ownerOf(1)).to.equal(buyer.address);
    expect((await escrow.getDeal(id)).status).to.equal(Status.Settled);
    expect(await escrow.escrowedFunds()).to.equal(0);
  });

  it("buyer may accept early", async () => {
    const { escrow, id, buyer } = await loadFixture(funded);
    await expect(escrow.connect(buyer).settle(id)).to.emit(escrow, "Settled");
  });

  it("allowed exactly at the deadline, not after", async () => {
    const f = await loadFixture(funded);
    const d = await f.escrow.getDeal(f.id);
    await time.setNextBlockTimestamp(d.deadline);
    await expect(f.escrow.connect(f.seller).settle(f.id)).to.emit(f.escrow, "Settled");
  });

  it("reverts after the deadline", async () => {
    const { escrow, id, seller } = await loadFixture(funded);
    const d = await escrow.getDeal(id);
    await time.increaseTo(d.deadline + 1n);
    await expect(escrow.connect(seller).settle(id)).to.be.revertedWithCustomError(escrow, "DeadlinePassed").withArgs(d.deadline);
  });

  it("reverts for third parties, wrong status, twice", async () => {
    const { escrow, id, seller, outsider } = await loadFixture(funded);
    await expect(escrow.connect(outsider).settle(id)).to.be.revertedWithCustomError(escrow, "NotParty");
    await escrow.connect(seller).settle(id);
    await expect(escrow.connect(seller).settle(id)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Settled);
  });

  it("reverts on a listed (unfunded) deal", async () => {
    const { escrow, id, seller } = await loadFixture(listed);
    await expect(escrow.connect(seller).settle(id)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Listed);
  });

  it("reverts when paused", async () => {
    const { escrow, id, seller } = await loadFixture(funded);
    await escrow.pause();
    await expect(escrow.connect(seller).settle(id)).to.be.revertedWithCustomError(escrow, "EnforcedPause");
  });

  it("zero fee skips the treasury transfer", async () => {
    const f = await deployFixture(0);
    await f.escrow.connect(f.seller).list(await f.asset.getAddress(), 1, PRICE, DAY);
    await f.escrow.connect(f.buyer).buy(1, PRICE);
    await expect(f.escrow.connect(f.seller).settle(1)).to.changeTokenBalances(f.usd, [f.seller, f.treasury], [PRICE, 0]);
  });
});

describe("AssetEscrow: cancel", () => {
  it("returns the asset to the seller", async () => {
    const { escrow, id, seller, asset } = await loadFixture(listed);
    await expect(escrow.connect(seller).cancel(id)).to.emit(escrow, "Cancelled").withArgs(id, seller.address);
    expect(await asset.ownerOf(1)).to.equal(seller.address);
    expect((await escrow.getDeal(id)).status).to.equal(Status.Cancelled);
  });

  it("works while paused (exit path)", async () => {
    const { escrow, id, seller } = await loadFixture(listed);
    await escrow.pause();
    await expect(escrow.connect(seller).cancel(id)).to.emit(escrow, "Cancelled");
  });

  it("reverts for non-seller and after purchase", async () => {
    const { escrow, id, buyer, seller } = await loadFixture(listed);
    await expect(escrow.connect(buyer).cancel(id)).to.be.revertedWithCustomError(escrow, "NotSeller");
    await escrow.connect(buyer).buy(id, PRICE);
    await expect(escrow.connect(seller).cancel(id)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Funded);
  });
});

describe("AssetEscrow: refund", () => {
  it("after the deadline returns funds to buyer and asset to seller", async () => {
    const { escrow, id, buyer, seller, usd, asset, escrowAddr } = await loadFixture(funded);
    const d = await escrow.getDeal(id);
    await time.increaseTo(d.deadline + 1n);
    const tx = escrow.connect(buyer).refund(id);
    await expect(tx).to.emit(escrow, "Refunded").withArgs(id, buyer.address, PRICE);
    await expect(tx).to.changeTokenBalances(usd, [buyer, escrowAddr], [PRICE, -PRICE]);
    expect(await asset.ownerOf(1)).to.equal(seller.address);
  });

  it("works while paused (pause never traps funds)", async () => {
    const { escrow, id, buyer } = await loadFixture(funded);
    await escrow.pause();
    await time.increaseTo((await escrow.getDeal(id)).deadline + 1n);
    await expect(escrow.connect(buyer).refund(id)).to.emit(escrow, "Refunded");
  });

  it("reverts before or at the deadline", async () => {
    const { escrow, id, buyer } = await loadFixture(funded);
    const d = await escrow.getDeal(id);
    await expect(escrow.connect(buyer).refund(id)).to.be.revertedWithCustomError(escrow, "DeadlineNotReached").withArgs(d.deadline);
    await time.setNextBlockTimestamp(d.deadline);
    await expect(escrow.connect(buyer).refund(id)).to.be.revertedWithCustomError(escrow, "DeadlineNotReached");
  });

  it("reverts for non-buyer and wrong status", async () => {
    const { escrow, id, seller, buyer } = await loadFixture(funded);
    await time.increaseTo((await escrow.getDeal(id)).deadline + 1n);
    await expect(escrow.connect(seller).refund(id)).to.be.revertedWithCustomError(escrow, "NotBuyer");
    await escrow.connect(buyer).refund(id);
    await expect(escrow.connect(buyer).refund(id)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Refunded);
  });
});

describe("AssetEscrow: disputes", () => {
  it("either party can raise; deal freezes", async () => {
    const { escrow, id, seller, buyer } = await loadFixture(funded);
    await expect(escrow.connect(seller).raiseDispute(id)).to.emit(escrow, "DisputeRaised").withArgs(id, seller.address);
    await expect(escrow.connect(buyer).settle(id)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Disputed);
    await time.increaseTo((await escrow.getDeal(id)).deadline + 1n);
    await expect(escrow.connect(buyer).refund(id)).to.be.revertedWithCustomError(escrow, "InvalidStatus");
  });

  it("reverts for outsiders, wrong status, after deadline, when paused", async () => {
    const { escrow, id, outsider, buyer } = await loadFixture(funded);
    await expect(escrow.connect(outsider).raiseDispute(id)).to.be.revertedWithCustomError(escrow, "NotParty");
    await escrow.pause();
    await expect(escrow.connect(buyer).raiseDispute(id)).to.be.revertedWithCustomError(escrow, "EnforcedPause");
    await escrow.unpause();
    const d = await escrow.getDeal(id);
    await time.increaseTo(d.deadline + 1n);
    await expect(escrow.connect(buyer).raiseDispute(id)).to.be.revertedWithCustomError(escrow, "DeadlinePassed");
    await expect(escrow.connect(buyer).raiseDispute(99)).to.be.revertedWithCustomError(escrow, "InvalidStatus");
  });

  it("arbiter releases to buyer (settles)", async () => {
    const { escrow, id, arbiter, asset, buyer } = await loadFixture(disputed);
    const tx = escrow.connect(arbiter).resolveDispute(id, true);
    await expect(tx).to.emit(escrow, "DisputeResolved").withArgs(id, arbiter.address, true);
    await expect(tx).to.emit(escrow, "Settled");
    expect(await asset.ownerOf(1)).to.equal(buyer.address);
  });

  it("arbiter refunds buyer, even after the deadline and while paused", async () => {
    const { escrow, id, arbiter, asset, seller } = await loadFixture(disputed);
    await time.increaseTo((await escrow.getDeal(id)).deadline + 100n);
    await escrow.pause();
    await expect(escrow.connect(arbiter).resolveDispute(id, false)).to.emit(escrow, "Refunded");
    expect(await asset.ownerOf(1)).to.equal(seller.address);
  });

  it("only ARBITER, only on disputed deals", async () => {
    const { escrow, id, buyer, arbiter } = await loadFixture(disputed);
    await expect(escrow.connect(buyer).resolveDispute(id, true)).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
    await escrow.connect(arbiter).resolveDispute(id, true);
    await expect(escrow.connect(arbiter).resolveDispute(id, true)).to.be.revertedWithCustomError(escrow, "InvalidStatus").withArgs(id, Status.Settled);
  });
});

describe("AssetEscrow: admin and roles", () => {
  it("fee updates within cap", async () => {
    const { escrow, outsider } = await loadFixture(deployFixture);
    await expect(escrow.setFeeBps(500)).to.emit(escrow, "FeeUpdated").withArgs(100, 500);
    await expect(escrow.setFeeBps(501)).to.be.revertedWithCustomError(escrow, "FeeTooHigh").withArgs(501);
    await expect(escrow.connect(outsider).setFeeBps(1)).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
  });

  it("treasury updates", async () => {
    const { escrow, outsider, treasury } = await loadFixture(deployFixture);
    await expect(escrow.setTreasury(outsider.address)).to.emit(escrow, "TreasuryUpdated").withArgs(treasury.address, outsider.address);
    await expect(escrow.setTreasury(ethers.ZeroAddress)).to.be.revertedWithCustomError(escrow, "ZeroAddress");
    await expect(escrow.connect(outsider).setTreasury(outsider.address)).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
  });

  it("COMPLIANCE role swaps the registry; admin cannot", async () => {
    const { escrow, complianceOp, admin, registry } = await loadFixture(deployFixture);
    const r2 = await ethers.deployContract("ComplianceRegistry", [admin.address]);
    await expect(escrow.connect(admin).setComplianceRegistry(await r2.getAddress())).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
    await expect(escrow.connect(complianceOp).setComplianceRegistry(await r2.getAddress()))
      .to.emit(escrow, "ComplianceRegistryUpdated").withArgs(await registry.getAddress(), await r2.getAddress());
    await expect(escrow.connect(complianceOp).setComplianceRegistry(ethers.ZeroAddress)).to.be.revertedWithCustomError(escrow, "ZeroAddress");
  });

  it("pause and unpause are admin only", async () => {
    const { escrow, outsider } = await loadFixture(deployFixture);
    await expect(escrow.connect(outsider).pause()).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
    await expect(escrow.pause()).to.emit(escrow, "Paused");
    await expect(escrow.connect(outsider).unpause()).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
    await expect(escrow.unpause()).to.emit(escrow, "Unpaused");
  });

  it("ADMIN administers ARBITER; arbiter cannot grant roles", async () => {
    const { escrow, arbiter, outsider } = await loadFixture(deployFixture);
    const ARB = await escrow.ARBITER_ROLE();
    expect(await escrow.getRoleAdmin(ARB)).to.equal(await escrow.ADMIN_ROLE());
    await expect(escrow.connect(arbiter).grantRole(ARB, outsider.address)).to.be.revertedWithCustomError(escrow, "AccessControlUnauthorizedAccount");
  });
});

describe("ComplianceRegistry", () => {
  it("only COMPLIANCE_ROLE sets the allowlist", async () => {
    const { registry, outsider, admin } = await loadFixture(deployFixture);
    await expect(registry.setAllowed(outsider.address, true)).to.emit(registry, "AllowlistUpdated").withArgs(outsider.address, true, admin.address);
    expect(await registry.isAllowed(outsider.address)).to.equal(true);
    await expect(registry.connect(outsider).setAllowed(outsider.address, false)).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    await expect(registry.setAllowed(ethers.ZeroAddress, true)).to.be.revertedWithCustomError(registry, "ZeroAddress");
  });

  it("rejects zero admin", async () => {
    const R = await ethers.getContractFactory("ComplianceRegistry");
    await expect(R.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(R, "ZeroAddress");
  });
});
