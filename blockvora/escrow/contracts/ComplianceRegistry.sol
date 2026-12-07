// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title ComplianceRegistry
/// @notice KYC-style allowlist. An off-chain compliance process decides who is verified;
///         this contract only records the result so the escrow can enforce it on-chain.
contract ComplianceRegistry is AccessControl {
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");

    mapping(address account => bool) private _allowed;

    error ZeroAddress();

    event AllowlistUpdated(address indexed account, bool indexed allowed, address indexed operator);

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(COMPLIANCE_ROLE, admin);
    }

    function setAllowed(address account, bool allowed) external onlyRole(COMPLIANCE_ROLE) {
        if (account == address(0)) revert ZeroAddress();
        _allowed[account] = allowed;
        emit AllowlistUpdated(account, allowed, msg.sender);
    }

    function isAllowed(address account) external view returns (bool) {
        return _allowed[account];
    }
}
