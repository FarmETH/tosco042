// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface IEscrowLike {
    function settle(uint256 dealId) external;
    function refund(uint256 dealId) external;
    function cancel(uint256 dealId) external;
}

/// @notice ERC-20 that tries to re-enter the escrow on every outgoing transfer from it.
contract ReentrantToken is ERC20 {
    IEscrowLike public target;
    uint256 public targetDeal;
    uint8 public mode; // 0 off, 1 settle, 2 refund, 3 cancel
    bool public attempted;
    bool public reentrySucceeded;
    bytes public lastRevert;

    constructor() ERC20("Evil USD", "eUSD") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function arm(IEscrowLike target_, uint256 dealId, uint8 mode_) external {
        target = target_;
        targetDeal = dealId;
        mode = mode_;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (mode != 0 && from == address(target) && !attempted) {
            attempted = true;
            bytes memory data;
            if (mode == 1) data = abi.encodeCall(IEscrowLike.settle, (targetDeal));
            else if (mode == 2) data = abi.encodeCall(IEscrowLike.refund, (targetDeal));
            else data = abi.encodeCall(IEscrowLike.cancel, (targetDeal));
            (bool ok, bytes memory ret) = address(target).call(data);
            reentrySucceeded = ok;
            lastRevert = ret;
        }
    }
}

/// @notice ERC-20 that skims 1% on every transfer (fee-on-transfer).
contract FeeOnTransferToken is ERC20 {
    constructor() ERC20("Taxed USD", "tUSD") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 tax = value / 100;
            super._update(from, address(0xdead), tax);
            super._update(from, to, value - tax);
        } else {
            super._update(from, to, value);
        }
    }
}

/// @notice ERC-721 that lies: transferFrom does nothing.
contract FakeAsset {
    function transferFrom(address, address, uint256) external {}

    function ownerOf(uint256) external pure returns (address) {
        return address(0xbeef);
    }
}
