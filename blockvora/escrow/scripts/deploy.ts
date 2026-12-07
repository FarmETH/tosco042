import { ethers, upgrades, network } from "hardhat";

// Local only: refuses to run on anything but the in-process Hardhat network.
export async function deploy() {
  if (network.name !== "hardhat") throw new Error(`Refusing to deploy to "${network.name}": local Hardhat network only.`);
  const [admin, arbiter, complianceOp, treasury] = await ethers.getSigners();

  const usd = await ethers.deployContract("MockStablecoin");
  const asset = await ethers.deployContract("MockAsset");
  const registry = await ethers.deployContract("ComplianceRegistry", [admin.address]);
  const escrow: any = await upgrades.deployProxy(
    await ethers.getContractFactory("AssetEscrow"),
    [admin.address, await usd.getAddress(), await registry.getAddress(), treasury.address, 100],
    { kind: "uups" },
  );
  await escrow.waitForDeployment();
  await (await escrow.grantRole(await escrow.ARBITER_ROLE(), arbiter.address)).wait();
  await (await escrow.grantRole(await escrow.COMPLIANCE_ROLE(), complianceOp.address)).wait();
  await (await registry.grantRole(await registry.COMPLIANCE_ROLE(), complianceOp.address)).wait();

  const proxy = await escrow.getAddress();
  const impl = await upgrades.erc1967.getImplementationAddress(proxy);
  return { escrow, usd, asset, registry, proxy, impl, admin, arbiter, complianceOp, treasury };
}

async function main() {
  const d = await deploy();
  console.log("network            ", network.name, "(in-process, chainId", (await ethers.provider.getNetwork()).chainId.toString() + ")");
  console.log("AssetEscrow proxy  ", d.proxy);
  console.log("AssetEscrow impl   ", d.impl);
  console.log("ComplianceRegistry ", await d.registry.getAddress());
  console.log("MockStablecoin     ", await d.usd.getAddress());
  console.log("MockAsset          ", await d.asset.getAddress());
  console.log("ADMIN      ", d.admin.address);
  console.log("ARBITER    ", d.arbiter.address, await d.escrow.hasRole(await d.escrow.ARBITER_ROLE(), d.arbiter.address));
  console.log("COMPLIANCE ", d.complianceOp.address, await d.escrow.hasRole(await d.escrow.COMPLIANCE_ROLE(), d.complianceOp.address));
  console.log("treasury   ", d.treasury.address, "fee bps", (await d.escrow.feeBps()).toString());
}

if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
