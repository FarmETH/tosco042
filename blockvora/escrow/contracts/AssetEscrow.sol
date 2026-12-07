// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

interface IComplianceRegistry {
    function isAllowed(address account) external view returns (bool);
}

/// @title AssetEscrow
/// @notice Escrow and settlement for tokenised real-world assets (ERC-721 claims) paid in one
///         ERC-20 stablecoin. The asset is custodied at listing, funds at purchase; settlement
///         moves both legs plus the protocol fee in a single transaction.
/// @dev UUPS upgradeable. OZ v5 parents use ERC-7201 namespaced storage; this contract's own
///      variables are sequential and followed by a __gap. Never reorder or remove variables;
///      only append and shrink the gap. ReentrancyGuardTransient uses EIP-1153 transient storage, so it takes no storage slot at all.
contract AssetEscrow is Initializable, UUPSUpgradeable, AccessControlUpgradeable, PausableUpgradeable, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------- constants
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant ARBITER_ROLE = keccak256("ARBITER_ROLE");
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 500; // hard cap: 5%
    uint32 public constant MIN_DELIVERY_WINDOW = 1 hours;
    uint32 public constant MAX_DELIVERY_WINDOW = 90 days;

    // ---------------------------------------------------------------- types
    enum Status {
        None, //      0 never existed
        Listed, //    1 asset in escrow, waiting for a buyer
        Funded, //    2 buyer paid, waiting for settlement
        Disputed, //  3 frozen until an ARBITER resolves
        Settled, //   4 terminal: asset -> buyer, funds -> seller + treasury
        Cancelled, // 5 terminal: seller withdrew before purchase
        Refunded //   6 terminal: funds -> buyer, asset -> seller
    }

    struct Deal {
        address seller; //        slot 0 (20) + feeBps (2) + deliveryWindow (4) + status (1)
        uint16 feeBps; //         fee snapshot at listing: admin cannot change it under a live deal
        uint32 deliveryWindow;
        Status status;
        address buyer; //         slot 1 (20) + deadline (8)
        uint64 deadline;
        address asset; //         slot 2
        uint256 tokenId; //       slot 3
        uint256 price; //         slot 4 (stablecoin units)
    }

    // ---------------------------------------------------------------- storage (append only)
    IERC20 public stablecoin;
    IComplianceRegistry public compliance;
    address public treasury;
    uint16 public feeBps;
    uint256 public nextDealId;
    /// @notice stablecoin held for Funded + Disputed deals. Invariant: equals the sum of their prices.
    uint256 public escrowedFunds;
    /// @notice lifetime stablecoin in / out. Invariant: totalIn == totalOut + escrowedFunds.
    uint256 public totalIn;
    uint256 public totalOut;
    mapping(uint256 dealId => Deal) private _deals;

    uint256[41] private __gap;

    // ---------------------------------------------------------------- errors
    error ZeroAddress();
    error NotAllowed(address account);
    error FeeTooHigh(uint256 feeBps);
    error InvalidPrice();
    error InvalidWindow(uint256 window);
    error InvalidStatus(uint256 dealId, Status current);
    error NotSeller(uint256 dealId);
    error NotBuyer(uint256 dealId);
    error NotParty(uint256 dealId);
    error SellerCannotBuy(uint256 dealId);
    error PriceMismatch(uint256 expected, uint256 actual);
    error DeadlineNotReached(uint256 deadline);
    error DeadlinePassed(uint256 deadline);
    error TransferAmountMismatch(uint256 expected, uint256 received);

    // ---------------------------------------------------------------- events
    event Listed(uint256 indexed dealId, address indexed seller, address indexed asset, uint256 tokenId, uint256 price, uint16 feeBps, uint32 deliveryWindow);
    event Funded(uint256 indexed dealId, address indexed buyer, uint256 price, uint64 deadline);
    event Settled(uint256 indexed dealId, address indexed seller, address indexed buyer, uint256 sellerProceeds, uint256 fee);
    event Cancelled(uint256 indexed dealId, address indexed seller);
    event Refunded(uint256 indexed dealId, address indexed buyer, uint256 amount);
    event DisputeRaised(uint256 indexed dealId, address indexed raisedBy);
    event DisputeResolved(uint256 indexed dealId, address indexed arbiter, bool indexed releasedToBuyer);
    event FeeUpdated(uint16 oldFeeBps, uint16 newFeeBps);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event ComplianceRegistryUpdated(address indexed oldRegistry, address indexed newRegistry);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, IERC20 stablecoin_, IComplianceRegistry compliance_, address treasury_, uint16 feeBps_)
        external
        initializer
    {
        if (admin == address(0) || address(stablecoin_) == address(0) || address(compliance_) == address(0) || treasury_ == address(0)) {
            revert ZeroAddress();
        }
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_);
        __AccessControl_init();
        __Pausable_init();

        _setRoleAdmin(ADMIN_ROLE, ADMIN_ROLE);
        _setRoleAdmin(ARBITER_ROLE, ADMIN_ROLE);
        _setRoleAdmin(COMPLIANCE_ROLE, ADMIN_ROLE);
        _grantRole(ADMIN_ROLE, admin);

        stablecoin = stablecoin_;
        compliance = compliance_;
        treasury = treasury_;
        feeBps = feeBps_;
        nextDealId = 1;
    }

    // ================================================================ market flow

    /// @notice List an ERC-721 asset. The asset moves into escrow custody now.
    function list(address asset, uint256 tokenId, uint256 price, uint32 deliveryWindow)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 dealId)
    {
        _requireAllowed(msg.sender);
        if (asset == address(0)) revert ZeroAddress();
        if (price == 0) revert InvalidPrice();
        if (deliveryWindow < MIN_DELIVERY_WINDOW || deliveryWindow > MAX_DELIVERY_WINDOW) revert InvalidWindow(deliveryWindow);

        dealId = nextDealId++;
        Deal storage d = _deals[dealId];
        d.seller = msg.sender;
        d.feeBps = feeBps;
        d.deliveryWindow = deliveryWindow;
        d.status = Status.Listed;
        d.asset = asset;
        d.tokenId = tokenId;
        d.price = price;

        emit Listed(dealId, msg.sender, asset, tokenId, price, d.feeBps, deliveryWindow);

        IERC721(asset).transferFrom(msg.sender, address(this), tokenId);
        if (IERC721(asset).ownerOf(tokenId) != address(this)) revert NotAllowed(asset);
    }

    /// @notice Pay for a listing. `expectedPrice` guards against buying a different deal than the one quoted.
    function buy(uint256 dealId, uint256 expectedPrice) external nonReentrant whenNotPaused {
        Deal storage d = _deals[dealId];
        if (d.status != Status.Listed) revert InvalidStatus(dealId, d.status);
        if (msg.sender == d.seller) revert SellerCannotBuy(dealId);
        _requireAllowed(msg.sender);
        uint256 price = d.price;
        if (price != expectedPrice) revert PriceMismatch(expectedPrice, price);

        uint64 deadline = uint64(block.timestamp) + d.deliveryWindow;
        d.buyer = msg.sender;
        d.deadline = deadline;
        d.status = Status.Funded;
        escrowedFunds += price;
        totalIn += price;

        emit Funded(dealId, msg.sender, price, deadline);

        // Fee-on-transfer / rebasing-down tokens are rejected: the escrow must receive exactly `price`.
        uint256 beforeBal = stablecoin.balanceOf(address(this));
        stablecoin.safeTransferFrom(msg.sender, address(this), price);
        uint256 received = stablecoin.balanceOf(address(this)) - beforeBal;
        if (received != price) revert TransferAmountMismatch(price, received);
    }

    /// @notice Atomic settlement: asset to buyer, price minus fee to seller, fee to treasury.
    /// @dev Seller calls it once off-chain delivery duties are done; buyer may call it to accept early.
    function settle(uint256 dealId) external nonReentrant whenNotPaused {
        Deal storage d = _deals[dealId];
        if (d.status != Status.Funded) revert InvalidStatus(dealId, d.status);
        if (msg.sender != d.seller && msg.sender != d.buyer) revert NotParty(dealId);
        if (block.timestamp > d.deadline) revert DeadlinePassed(d.deadline);
        _settle(dealId, d);
    }

    /// @notice Seller withdraws a listing nobody has paid for yet.
    function cancel(uint256 dealId) external nonReentrant {
        Deal storage d = _deals[dealId];
        if (d.status != Status.Listed) revert InvalidStatus(dealId, d.status);
        if (msg.sender != d.seller) revert NotSeller(dealId);
        d.status = Status.Cancelled;
        emit Cancelled(dealId, msg.sender);
        IERC721(d.asset).transferFrom(address(this), d.seller, d.tokenId);
    }

    /// @notice Buyer reclaims funds once the deadline passed without settlement. Works while paused,
    ///         so a pause can never trap user money.
    function refund(uint256 dealId) external nonReentrant {
        Deal storage d = _deals[dealId];
        if (d.status != Status.Funded) revert InvalidStatus(dealId, d.status);
        if (msg.sender != d.buyer) revert NotBuyer(dealId);
        if (block.timestamp <= d.deadline) revert DeadlineNotReached(d.deadline);
        _refund(dealId, d);
    }

    /// @notice Either party freezes a funded deal for arbitration (before the deadline).
    function raiseDispute(uint256 dealId) external whenNotPaused {
        Deal storage d = _deals[dealId];
        if (d.status != Status.Funded) revert InvalidStatus(dealId, d.status);
        if (msg.sender != d.seller && msg.sender != d.buyer) revert NotParty(dealId);
        if (block.timestamp > d.deadline) revert DeadlinePassed(d.deadline);
        d.status = Status.Disputed;
        emit DisputeRaised(dealId, msg.sender);
    }

    /// @notice ARBITER closes a dispute: settle to the buyer, or refund the buyer.
    function resolveDispute(uint256 dealId, bool releaseToBuyer) external nonReentrant onlyRole(ARBITER_ROLE) {
        Deal storage d = _deals[dealId];
        if (d.status != Status.Disputed) revert InvalidStatus(dealId, d.status);
        emit DisputeResolved(dealId, msg.sender, releaseToBuyer);
        if (releaseToBuyer) _settle(dealId, d);
        else _refund(dealId, d);
    }

    // ================================================================ admin

    function setFeeBps(uint16 newFeeBps) external onlyRole(ADMIN_ROLE) {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps);
        emit FeeUpdated(feeBps, newFeeBps);
        feeBps = newFeeBps;
    }

    function setTreasury(address newTreasury) external onlyRole(ADMIN_ROLE) {
        if (newTreasury == address(0)) revert ZeroAddress();
        emit TreasuryUpdated(treasury, newTreasury);
        treasury = newTreasury;
    }

    function setComplianceRegistry(IComplianceRegistry newRegistry) external onlyRole(COMPLIANCE_ROLE) {
        if (address(newRegistry) == address(0)) revert ZeroAddress();
        emit ComplianceRegistryUpdated(address(compliance), address(newRegistry));
        compliance = newRegistry;
    }

    function pause() external onlyRole(ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(ADMIN_ROLE) {
        _unpause();
    }

    // ================================================================ views

    function getDeal(uint256 dealId) external view returns (Deal memory) {
        return _deals[dealId];
    }

    function quoteFee(uint256 price, uint16 bps) public pure returns (uint256 fee, uint256 sellerProceeds) {
        fee = (price * bps) / BPS; // rounds down: dust always goes to the seller
        sellerProceeds = price - fee;
    }

    // ================================================================ internal

    function _settle(uint256 dealId, Deal storage d) private {
        (uint256 fee, uint256 proceeds) = quoteFee(d.price, d.feeBps);
        d.status = Status.Settled;
        escrowedFunds -= d.price;
        totalOut += d.price;
        emit Settled(dealId, d.seller, d.buyer, proceeds, fee);

        // Plain transferFrom (not safeTransferFrom): a buyer contract cannot block settlement via a callback.
        IERC721(d.asset).transferFrom(address(this), d.buyer, d.tokenId);
        stablecoin.safeTransfer(d.seller, proceeds);
        if (fee != 0) stablecoin.safeTransfer(treasury, fee);
    }

    function _refund(uint256 dealId, Deal storage d) private {
        d.status = Status.Refunded;
        escrowedFunds -= d.price;
        totalOut += d.price;
        emit Refunded(dealId, d.buyer, d.price);

        stablecoin.safeTransfer(d.buyer, d.price);
        IERC721(d.asset).transferFrom(address(this), d.seller, d.tokenId);
    }

    function _requireAllowed(address account) private view {
        if (!compliance.isAllowed(account)) revert NotAllowed(account);
    }

    function _authorizeUpgrade(address) internal override onlyRole(ADMIN_ROLE) {}
}
