// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AssetEscrow} from "../AssetEscrow.sol";

/// @notice Upgrade-test target: same layout, adds a view.
/// @custom:oz-upgrades-from AssetEscrow
contract AssetEscrowV2 is AssetEscrow {
    function version() external pure returns (string memory) {
        return "2";
    }
}
