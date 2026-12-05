// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Registro de wallets acreditadas fuera de la cadena.
/// El identificador es opaco: no contiene carnet, nombre ni otro dato personal.
interface IVerifiedIdentityRegistry {
    function isActive(address wallet) external view returns (bool);

    function opaqueIdOf(address wallet) external view returns (bytes32);
}
