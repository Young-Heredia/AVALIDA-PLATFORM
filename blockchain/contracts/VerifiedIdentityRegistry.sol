// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Registro de identidad verificada
/// @notice Acredita que una wallet superó Ciudadanía Digital. No custodia ETH.
/// @dev El rol REGISTRAR es un oráculo de identidad. No puede mover garantías:
///      este contrato no recibe ni transfiere Ether.
contract VerifiedIdentityRegistry is AccessControl {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    struct IdentityRecord {
        bytes32 opaqueId;
        bool active;
        uint64 registeredAt;
        uint64 revokedAt;
    }

    mapping(address => IdentityRecord) private _byWallet;
    mapping(bytes32 => address) private _walletOfOpaque;

    event IdentityRegistered(address indexed wallet, bytes32 indexed opaqueId);
    event IdentityRevoked(address indexed wallet, bytes32 indexed opaqueId);
    event WalletLinked(address indexed wallet, bytes32 indexed opaqueId);

    error IdentidadYaRegistrada();
    error OpaqueIdEnUso();
    error IdentidadInexistente();
    error IdentificadorInvalido();
    error WalletInvalida();

    constructor(address admin) {
        if (admin == address(0)) revert WalletInvalida();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REGISTRAR_ROLE, admin);
    }

    function register(address wallet, bytes32 opaqueId) external onlyRole(REGISTRAR_ROLE) {
        if (wallet == address(0)) revert WalletInvalida();
        if (opaqueId == bytes32(0)) revert IdentificadorInvalido();

        IdentityRecord storage current = _byWallet[wallet];
        if (current.active) revert IdentidadYaRegistrada();

        address existing = _walletOfOpaque[opaqueId];
        if (existing != address(0) && existing != wallet && _byWallet[existing].active) {
            revert OpaqueIdEnUso();
        }

        if (existing != address(0) && existing != wallet) {
            _byWallet[existing].active = false;
            _byWallet[existing].revokedAt = uint64(block.timestamp);
            emit IdentityRevoked(existing, opaqueId);
        }

        _byWallet[wallet] = IdentityRecord({
            opaqueId: opaqueId,
            active: true,
            registeredAt: uint64(block.timestamp),
            revokedAt: 0
        });
        _walletOfOpaque[opaqueId] = wallet;

        emit IdentityRegistered(wallet, opaqueId);
        emit WalletLinked(wallet, opaqueId);
    }

    function revoke(address wallet) external onlyRole(REGISTRAR_ROLE) {
        IdentityRecord storage current = _byWallet[wallet];
        if (!current.active) revert IdentidadInexistente();
        current.active = false;
        current.revokedAt = uint64(block.timestamp);
        if (_walletOfOpaque[current.opaqueId] == wallet) {
            _walletOfOpaque[current.opaqueId] = address(0);
        }
        emit IdentityRevoked(wallet, current.opaqueId);
    }

    function isActive(address wallet) external view returns (bool) {
        return _byWallet[wallet].active;
    }

    function opaqueIdOf(address wallet) external view returns (bytes32) {
        return _byWallet[wallet].opaqueId;
    }

    function walletOf(bytes32 opaqueId) external view returns (address) {
        return _walletOfOpaque[opaqueId];
    }
}
