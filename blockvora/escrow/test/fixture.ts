import { ethers, upgrades } from "hardhat";

export const USDC = (n: number | bigint) => BigInt(n) * 10n ** 6n;
export const DAY = 24 * 60 * 60;
export const Status = { None: 0, Listed: 1, Funded: 2, Disputed: 3, Settled: 4, Cancelled: 5, Refunded: 6 };

export async function deployFixture(feeBps = 100) {
  const [admin, arbiter, complianceOp, treasury, seller, buyer, outsider, other] = await ethers.getSigners();
  const usd = await ethers.deployContract("MockStablecoin");
  const asset = await ethers.deployContract("MockAsset");
  const registry = await ethers.deployContract("ComplianceRegistry", [admin.address]);
  const Escrow = await ethers.getContractFactory("AssetEscrow");
  const escrow = await upgrades.deployProxy(
    Escrow,
    [admin.address, await usd.getAddress(), await registry.getAddress(), treasury.address, feeBps],
    { kind: "uups" },
  );
  await escrow.grantRole(await escrow.ARBITER_ROLE(), arbiter.address);
  await escrow.grantRole(await escrow.COMPLIANCE_ROLE(), complianceOp.address);
  for (const s of [seller, buyer, other]) await registry.setAllowed(s.address, true);

  const escrowAddr = await escrow.getAddress();
  for (let i = 1; i <= 5; i++) await asset.mint(seller.address, i);
  await asset.connect(seller).setApprovalForAll(escrowAddr, true);
  await usd.mint(buyer.address, USDC(1_000_000));
  await usd.connect(buyer).approve(escrowAddr, ethers.MaxUint256);
  await usd.mint(other.address, USDC(1_000_000));
  await usd.connect(other).approve(escrowAddr, ethers.MaxUint256);

  return { escrow: escrow as any, usd, asset, registry, admin, arbiter, complianceOp, treasury, seller, buyer, outsider, other, escrowAddr };
}
