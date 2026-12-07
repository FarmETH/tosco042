// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @notice Test-only tokenised asset (e.g. a property-share claim), open mint.
contract MockAsset is ERC721 {
    constructor() ERC721("Mock RWA Claim", "mRWA") {}

    function mint(address to, uint256 tokenId) external {
        _mint(to, tokenId);
    }
}
