// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Aritmética entera de las garantías. No usa punto flotante.
library GuaranteeMath {
    error XNoDivisiblePorTres();

    /// @dev X debe ser positivo y divisible exactamente entre 3 wei.
    ///      Así el aval de cada garante es X/3 y el total custodiado es 2X.
    function validarDepositoX(uint256 depositoX) internal pure returns (uint256 aval) {
        if (depositoX == 0 || depositoX % 3 != 0) revert XNoDivisiblePorTres();
        aval = depositoX / 3;
    }
}
