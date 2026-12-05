// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IVerifiedIdentityRegistry} from "../interfaces/IVerifiedIdentityRegistry.sol";
import {GuaranteeMath} from "../libraries/GuaranteeMath.sol";

/// @title Plataforma de certificación profesional y custodia de garantías
/// @notice Fuente de verdad de hashes, avales, escrow, contratación, controversias y liquidación.
/// @dev Las reglas económicas viven solo aquí. El administrador no puede retirar garantías.
///      Los pagos al usuario usan pull payment. Las recompensas dobles salen de una reserva
///      financiada por adelantado y aislada del capital de otros procesos.
contract ProfessionalCertificationPlatform is AccessControl, ReentrancyGuard, EIP712 {
    using GuaranteeMath for uint256;

    bytes32 public constant ARBITRATOR_ROLE = keccak256("ARBITRATOR_ROLE");

    bytes32 private constant DECLARACION_TYPEHASH = keccak256(
        "DeclaracionGarante(uint256 procesoId,bytes32 hashDocumento,bytes32 postulanteOpaqueId,address garante,bytes32 competenciasHash,uint256 nonce,uint256 deadline,uint256 chainId,address contrato)"
    );

    uint64 public constant DURACION_MAXIMA = 180 days;

    enum EstadoHojaVida {
        Registrada,
        GarantiaDepositada,
        PendienteAvales,
        Certificada,
        Contratada,
        EnEvaluacion,
        EnControversia,
        Aprobada,
        NoApta,
        Fraudulenta,
        Liquidada,
        Cancelada
    }

    enum ResultadoEvaluacion {
        Satisfactoria,
        NoAptaSinFraude,
        FraudePresunto
    }

    enum ResolucionControversia {
        Aprobada,
        NoApta,
        Fraudulenta,
        Cancelada
    }

    struct Proceso {
        address postulante;
        bytes32 hashDocumento;
        bytes32 postulanteOpaqueId;
        uint256 depositoX;
        EstadoHojaVida estado;
        address contratante;
        address[3] garantes;
        bytes32[3] garanteOpaqueIds;
        uint8 garantesRegistrados;
        uint8 firmas;
        uint8 depositos;
        uint8 responsabilidades;
        uint64 evaluacionDeadline;
        uint64 impugnacionDeadline;
        bool liquidado;
        uint256 version;
        uint256 recompensaReservada;
    }

    struct Hecho {
        uint64 marcaTiempo;
        uint8 estado;
        bytes32 referencia;
    }

    struct VistaProceso {
        address postulante;
        bytes32 hashDocumento;
        uint256 depositoX;
        EstadoHojaVida estado;
        address contratante;
        address garante1;
        address garante2;
        address garante3;
        uint8 firmas;
        uint8 depositos;
        uint8 responsabilidades;
        uint64 evaluacionDeadline;
        bool liquidado;
        uint256 version;
        uint256 capital;
        uint256 recompensaReservada;
    }

    IVerifiedIdentityRegistry public immutable identidades;
    address public immutable beneficiarioFondo;
    uint64 public immutable ventanaImpugnacion;

    uint256 public contador;
    mapping(uint256 => Proceso) private procesos;
    mapping(uint256 => Hecho[]) private historial;
    mapping(uint256 => mapping(address => uint256)) public depositoDe;
    mapping(uint256 => uint256) public capitalProceso;
    mapping(address => uint256) public saldosRetirables;
    mapping(address => mapping(uint256 => bool)) public nonceUsado;
    mapping(address => uint256) public versiones;

    uint256 public capitalCustodiado;
    uint256 public pendienteRetiro;
    uint256 public fondoCompensacion;
    uint256 public recompensasDisponibles;
    uint256 public recompensasReservadas;

    event HojaVidaRegistrada(uint256 indexed id, address indexed postulante, bytes32 hashDocumento);
    event AvalRegistrado(uint256 indexed id, address indexed garante, uint256 monto);
    event ProfesionalContratado(uint256 indexed id, address indexed contratante);
    event GarantiaLiberada(uint256 indexed id, address indexed beneficiario, uint256 monto);
    event PenalizacionEjecutada(uint256 indexed id, address indexed participante, uint256 monto);

    event DepositoGarantia(uint256 indexed id, address indexed postulante, uint256 monto);
    event GuarantorInvited(uint256 indexed id, address indexed garante);
    event CompetenciesCertified(uint256 indexed id, address indexed garante, bytes32 competenciasHash);
    event CertificationCompleted(uint256 indexed id, bytes32 hashDocumento);
    event HiringStarted(uint256 indexed id, address indexed contratante, uint64 evaluacionDeadline);
    event EvaluationSubmitted(uint256 indexed id, ResultadoEvaluacion resultado, bytes32 evidenciaHash);
    event EvaluationChallenged(uint256 indexed id, address indexed participante, bytes32 motivoHash);
    event DisputeResolved(uint256 indexed id, ResolucionControversia resolucion, uint8 responsabilidades, bytes32 resolucionHash);
    event SettlementCompleted(uint256 indexed id, EstadoHojaVida estado);
    event RewardFunded(address indexed financiador, uint256 monto);
    event RewardReserved(uint256 indexed id, uint256 monto);
    event FundsWithdrawn(address indexed beneficiario, uint256 monto);
    event ProcessExpired(uint256 indexed id);
    event ProcesoCancelado(uint256 indexed id, address indexed actor);
    event CompensationWithdrawn(address indexed beneficiario, uint256 monto);

    error ProcesoInexistente();
    error IdentidadNoVerificada(address cuenta);
    error TransicionInvalida(EstadoHojaVida actual, EstadoHojaVida destino);
    error NoEsPostulante();
    error NoEsGarante();
    error NoEsContratante();
    error NoAutorizado();
    error GaranteDuplicado();
    error AutoAvalProhibido();
    error CupoGarantesCompleto();
    error AvalDuplicado();
    error DepositoDuplicado();
    error DepositoSinFirma();
    error MontoIncorrecto(uint256 esperado, uint256 recibido);
    error CertificacionIncompleta();
    error YaLiquidado();
    error RetiroNoAutorizado();
    error SaldoInsuficiente();
    error RecompensaNoFinanciada(uint256 requerido, uint256 disponible);
    error ConflictoDeInteres();
    error PlazoNoVencido();
    error PlazoVencido();
    error FirmaInvalida();
    error NonceInvalido();
    error DeclaracionExpirada();
    error CadenaIncorrecta();
    error ContratoIncorrecto();
    error HashNoCoincide();
    error PenalizacionNoAutorizada();
    error ResponsabilidadInvalida();
    error DuracionInvalida();
    error ETHDirectoNoPermitido();
    error FondoSinSaldo();
    error TransferenciaFallida();

    constructor(address registry, address admin, address beneficiarioFondo_, uint64 ventanaImpugnacion_)
        EIP712("ProfessionalCertificationPlatform", "1")
    {
        if (registry == address(0) || admin == address(0) || beneficiarioFondo_ == address(0)) {
            revert NoAutorizado();
        }
        identidades = IVerifiedIdentityRegistry(registry);
        beneficiarioFondo = beneficiarioFondo_;
        ventanaImpugnacion = ventanaImpugnacion_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    receive() external payable {
        revert ETHDirectoNoPermitido();
    }

    fallback() external payable {
        revert ETHDirectoNoPermitido();
    }

    // ---------------------------------------------------------------------
    // Hoja de vida y garantías
    // ---------------------------------------------------------------------

    function registrarHojaVida(bytes32 hashDocumento, uint256 depositoX) external returns (uint256 id) {
        _exigirIdentidad(msg.sender);
        if (hashDocumento == bytes32(0)) revert HashNoCoincide();
        depositoX.validarDepositoX();

        id = ++contador;
        versiones[msg.sender] += 1;

        Proceso storage p = procesos[id];
        p.postulante = msg.sender;
        p.hashDocumento = hashDocumento;
        p.postulanteOpaqueId = identidades.opaqueIdOf(msg.sender);
        p.depositoX = depositoX;
        p.estado = EstadoHojaVida.Registrada;
        p.version = versiones[msg.sender];

        historial[id].push(Hecho(uint64(block.timestamp), uint8(EstadoHojaVida.Registrada), hashDocumento));
        emit HojaVidaRegistrada(id, msg.sender, hashDocumento);
    }

    function depositarGarantia(uint256 id) external payable {
        Proceso storage p = _cargar(id);
        if (msg.sender != p.postulante) revert NoEsPostulante();
        if (msg.value != p.depositoX) revert MontoIncorrecto(p.depositoX, msg.value);

        _transicionar(p, id, EstadoHojaVida.GarantiaDepositada, bytes32(0));
        depositoDe[id][msg.sender] = msg.value;
        capitalProceso[id] = msg.value;
        capitalCustodiado += msg.value;

        emit DepositoGarantia(id, msg.sender, msg.value);
    }

    function invitarGarante(uint256 id, address garante) external {
        Proceso storage p = _cargar(id);
        if (msg.sender != p.postulante) revert NoEsPostulante();
        _exigirIdentidad(msg.sender);
        _exigirIdentidad(garante);
        if (garante == p.postulante) revert AutoAvalProhibido();

        bytes32 opaqueGarante = identidades.opaqueIdOf(garante);
        if (opaqueGarante == p.postulanteOpaqueId) revert AutoAvalProhibido();
        if (p.garantesRegistrados == 3) revert CupoGarantesCompleto();

        uint8 total = p.garantesRegistrados;
        for (uint8 i = 0; i < total; i++) {
            if (p.garantes[i] == garante || p.garanteOpaqueIds[i] == opaqueGarante) revert GaranteDuplicado();
        }

        if (p.estado == EstadoHojaVida.GarantiaDepositada) {
            _transicionar(p, id, EstadoHojaVida.PendienteAvales, bytes32(uint256(uint160(garante))));
        } else if (p.estado != EstadoHojaVida.PendienteAvales) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.PendienteAvales);
        }

        p.garantes[total] = garante;
        p.garanteOpaqueIds[total] = opaqueGarante;
        p.garantesRegistrados = total + 1;
        emit GuarantorInvited(id, garante);
    }

    function certificarCompetencias(
        uint256 id,
        bytes32 competenciasHash,
        uint256 nonce,
        uint256 deadline,
        bytes calldata signature
    ) external {
        Proceso storage p = _cargar(id);
        if (p.estado != EstadoHojaVida.PendienteAvales) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.PendienteAvales);
        }
        if (competenciasHash == bytes32(0)) revert HashNoCoincide();
        if (deadline < block.timestamp) revert DeclaracionExpirada();
        if (nonceUsado[msg.sender][nonce]) revert NonceInvalido();

        uint8 indice = _indiceGarante(p, msg.sender);
        if ((p.firmas & uint8(1 << indice)) != 0) revert AvalDuplicado();

        bytes32 structHash = keccak256(
            abi.encode(
                DECLARACION_TYPEHASH,
                id,
                p.hashDocumento,
                p.postulanteOpaqueId,
                msg.sender,
                competenciasHash,
                nonce,
                deadline,
                block.chainid,
                address(this)
            )
        );
        address firmante = ECDSA.recover(_hashTypedDataV4(structHash), signature);
        if (firmante != msg.sender) revert FirmaInvalida();

        nonceUsado[msg.sender][nonce] = true;
        p.firmas = p.firmas | uint8(1 << indice);
        emit CompetenciesCertified(id, msg.sender, competenciasHash);
    }

    function depositarAval(uint256 id) external payable {
        Proceso storage p = _cargar(id);
        if (p.estado != EstadoHojaVida.PendienteAvales) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.PendienteAvales);
        }
        uint8 indice = _indiceGarante(p, msg.sender);
        if ((p.firmas & uint8(1 << indice)) == 0) revert DepositoSinFirma();
        if ((p.depositos & uint8(1 << indice)) != 0) revert DepositoDuplicado();

        uint256 esperado = p.depositoX / 3;
        if (msg.value != esperado) revert MontoIncorrecto(esperado, msg.value);

        p.depositos = p.depositos | uint8(1 << indice);
        depositoDe[id][msg.sender] = msg.value;
        capitalProceso[id] += msg.value;
        capitalCustodiado += msg.value;
        emit AvalRegistrado(id, msg.sender, msg.value);
    }

    function validarCertificacion(uint256 id) external {
        Proceso storage p = _cargar(id);
        if (p.estado != EstadoHojaVida.PendienteAvales) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.Certificada);
        }
        if (p.garantesRegistrados != 3 || p.firmas != 7 || p.depositos != 7) revert CertificacionIncompleta();
        if (capitalProceso[id] != p.depositoX * 2) revert CertificacionIncompleta();

        _transicionar(p, id, EstadoHojaVida.Certificada, p.hashDocumento);
        emit CertificationCompleted(id, p.hashDocumento);
    }

    // ---------------------------------------------------------------------
    // Contratación, evaluación y controversia
    // ---------------------------------------------------------------------

    function contratarProfesional(uint256 id, uint64 duracionSegundos) external {
        Proceso storage p = _cargar(id);
        _exigirIdentidad(msg.sender);
        if (duracionSegundos == 0 || duracionSegundos > DURACION_MAXIMA) revert DuracionInvalida();
        if (_esParticipante(p, msg.sender)) revert ConflictoDeInteres();

        _transicionar(p, id, EstadoHojaVida.Contratada, bytes32(uint256(duracionSegundos)));
        p.contratante = msg.sender;
        p.evaluacionDeadline = uint64(block.timestamp) + duracionSegundos;
        emit ProfesionalContratado(id, msg.sender);

        _transicionar(p, id, EstadoHojaVida.EnEvaluacion, bytes32(uint256(p.evaluacionDeadline)));
        emit HiringStarted(id, msg.sender, p.evaluacionDeadline);
    }

    function evaluarProfesional(uint256 id, ResultadoEvaluacion resultado, bytes32 evidenciaHash) external {
        Proceso storage p = _cargar(id);
        if (msg.sender != p.contratante) revert NoEsContratante();
        if (block.timestamp > p.evaluacionDeadline) revert PlazoVencido();

        if (resultado == ResultadoEvaluacion.Satisfactoria) {
            _transicionar(p, id, EstadoHojaVida.Aprobada, evidenciaHash);
            p.impugnacionDeadline = uint64(block.timestamp) + ventanaImpugnacion;
        } else if (resultado == ResultadoEvaluacion.NoAptaSinFraude) {
            _transicionar(p, id, EstadoHojaVida.NoApta, evidenciaHash);
            p.impugnacionDeadline = uint64(block.timestamp) + ventanaImpugnacion;
        } else {
            // El contratante no declara fraude definitivo ni recibe los fondos.
            _transicionar(p, id, EstadoHojaVida.EnControversia, evidenciaHash);
        }
        emit EvaluationSubmitted(id, resultado, evidenciaHash);
    }

    function impugnarEvaluacion(uint256 id, bytes32 motivoHash) external {
        Proceso storage p = _cargar(id);
        if (msg.sender != p.postulante && !_esGarante(p, msg.sender)) revert NoAutorizado();
        if (p.estado != EstadoHojaVida.Aprobada && p.estado != EstadoHojaVida.NoApta) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.EnControversia);
        }
        if (block.timestamp > p.impugnacionDeadline) revert PlazoVencido();
        _transicionar(p, id, EstadoHojaVida.EnControversia, motivoHash);
        emit EvaluationChallenged(id, msg.sender, motivoHash);
    }

    function resolverControversia(
        uint256 id,
        ResolucionControversia resolucion,
        uint8 responsabilidades,
        bytes32 resolucionHash
    ) external onlyRole(ARBITRATOR_ROLE) {
        Proceso storage p = _cargar(id);
        _exigirIdentidad(msg.sender);
        if (_esParticipante(p, msg.sender) || msg.sender == p.contratante) revert ConflictoDeInteres();
        if (responsabilidades > 15) revert ResponsabilidadInvalida();

        bool fraudulenta = resolucion == ResolucionControversia.Fraudulenta;
        if (fraudulenta && responsabilidades == 0) revert PenalizacionNoAutorizada();
        if (!fraudulenta && responsabilidades != 0) revert PenalizacionNoAutorizada();
        if (fraudulenta && !_responsabilidadesValidas(p, responsabilidades)) revert ResponsabilidadInvalida();

        p.responsabilidades = responsabilidades;
        EstadoHojaVida destino = EstadoHojaVida.Aprobada;
        if (resolucion == ResolucionControversia.NoApta) destino = EstadoHojaVida.NoApta;
        else if (resolucion == ResolucionControversia.Fraudulenta) destino = EstadoHojaVida.Fraudulenta;
        else if (resolucion == ResolucionControversia.Cancelada) destino = EstadoHojaVida.Cancelada;

        _transicionar(p, id, destino, resolucionHash);
        emit DisputeResolved(id, resolucion, responsabilidades, resolucionHash);
    }

    function liberarGarantias(uint256 id) external nonReentrant {
        Proceso storage p = _cargar(id);
        EstadoHojaVida estado = p.estado;
        if (estado != EstadoHojaVida.Aprobada && estado != EstadoHojaVida.NoApta && estado != EstadoHojaVida.Cancelada) {
            revert TransicionInvalida(estado, EstadoHojaVida.Liquidada);
        }
        if (estado != EstadoHojaVida.Cancelada && block.timestamp <= p.impugnacionDeadline) revert PlazoNoVencido();
        _devolverDepositos(p, id);
        _transicionar(p, id, EstadoHojaVida.Liquidada, bytes32("DEVOLUCION"));
        emit SettlementCompleted(id, EstadoHojaVida.Liquidada);
    }

    /// @notice Aplica la responsabilidad ya resuelta. El monto no es un parámetro:
    ///         solo puede penalizarse el depósito del responsable, nunca más.
    function ejecutarPenalizacion(uint256 id) external nonReentrant {
        Proceso storage p = _cargar(id);
        if (p.estado != EstadoHojaVida.Fraudulenta) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.Liquidada);
        }
        if (p.liquidado) revert YaLiquidado();
        p.liquidado = true;

        uint256 capital = capitalProceso[id];
        uint256 distribuido = 0;

        distribuido += _liquidarParte(id, p.postulante, 0, p.responsabilidades);
        for (uint8 i = 0; i < p.garantesRegistrados; i++) {
            distribuido += _liquidarParte(id, p.garantes[i], i + 1, p.responsabilidades);
        }
        if (distribuido != capital) revert ResponsabilidadInvalida();

        capitalProceso[id] = 0;
        capitalCustodiado -= capital;
        _liberarReservaNoUsada(p, id);

        _transicionar(p, id, EstadoHojaVida.Liquidada, bytes32("PENALIZACION"));
        emit SettlementCompleted(id, EstadoHojaVida.Liquidada);
    }

    function liquidarPorVencimiento(uint256 id) external nonReentrant {
        Proceso storage p = _cargar(id);
        if (p.estado != EstadoHojaVida.EnEvaluacion) {
            revert TransicionInvalida(p.estado, EstadoHojaVida.Cancelada);
        }
        if (block.timestamp <= p.evaluacionDeadline) revert PlazoNoVencido();

        _transicionar(p, id, EstadoHojaVida.Cancelada, bytes32("VENCIMIENTO"));
        _devolverDepositos(p, id);
        _transicionar(p, id, EstadoHojaVida.Liquidada, bytes32("VENCIMIENTO"));
        emit ProcessExpired(id);
        emit SettlementCompleted(id, EstadoHojaVida.Liquidada);
    }

    function cancelarProceso(uint256 id) external {
        Proceso storage p = _cargar(id);
        bool autorizado = msg.sender == p.postulante || (p.contratante != address(0) && msg.sender == p.contratante);
        if (!autorizado) revert NoAutorizado();
        _transicionar(p, id, EstadoHojaVida.Cancelada, bytes32("CANCELACION"));
        emit ProcesoCancelado(id, msg.sender);
    }

    // ---------------------------------------------------------------------
    // Recompensas previamente financiadas
    // ---------------------------------------------------------------------

    function financiarRecompensas() external payable {
        if (msg.value == 0) revert MontoIncorrecto(1, 0);
        recompensasDisponibles += msg.value;
        emit RewardFunded(msg.sender, msg.value);
    }

    function reservarRecompensa(uint256 id, uint256 monto) external {
        Proceso storage p = _cargar(id);
        if (p.liquidado || p.estado == EstadoHojaVida.Liquidada || p.estado == EstadoHojaVida.Fraudulenta) {
            revert YaLiquidado();
        }
        if (monto == 0) revert MontoIncorrecto(1, 0);
        if (monto > recompensasDisponibles) revert RecompensaNoFinanciada(monto, recompensasDisponibles);

        recompensasDisponibles -= monto;
        recompensasReservadas += monto;
        p.recompensaReservada += monto;
        emit RewardReserved(id, monto);
    }

    /// @notice Devolución del doble. Requiere reserva de este proceso igual al capital depositado.
    ///         No toma capital ni reservas de otros procesos.
    function liberarConRecompensa(uint256 id) external nonReentrant {
        Proceso storage p = _cargar(id);
        if (p.estado != EstadoHojaVida.Aprobada) revert TransicionInvalida(p.estado, EstadoHojaVida.Liquidada);
        if (msg.sender != p.postulante && msg.sender != p.contratante) revert NoAutorizado();
        if (block.timestamp <= p.impugnacionDeadline) revert PlazoNoVencido();

        uint256 capital = capitalProceso[id];
        if (p.recompensaReservada < capital) revert RecompensaNoFinanciada(capital, p.recompensaReservada);

        p.liquidado = true;
        p.recompensaReservada -= capital;
        recompensasReservadas -= capital;

        _acreditar(id, p.postulante, depositoDe[id][p.postulante] * 2);
        depositoDe[id][p.postulante] = 0;
        for (uint8 i = 0; i < p.garantesRegistrados; i++) {
            address garante = p.garantes[i];
            _acreditar(id, garante, depositoDe[id][garante] * 2);
            depositoDe[id][garante] = 0;
        }

        capitalProceso[id] = 0;
        capitalCustodiado -= capital;
        _liberarReservaNoUsada(p, id);

        _transicionar(p, id, EstadoHojaVida.Liquidada, bytes32("RECOMPENSA"));
        emit SettlementCompleted(id, EstadoHojaVida.Liquidada);
    }

    function retirarFondos() external nonReentrant {
        uint256 monto = saldosRetirables[msg.sender];
        if (monto == 0) revert RetiroNoAutorizado();
        saldosRetirables[msg.sender] = 0;
        pendienteRetiro -= monto;
        emit FundsWithdrawn(msg.sender, monto);
        _enviar(msg.sender, monto);
    }

    function retirarFondoCompensacion() external nonReentrant {
        if (msg.sender != beneficiarioFondo) revert RetiroNoAutorizado();
        uint256 monto = fondoCompensacion;
        if (monto == 0) revert FondoSinSaldo();
        fondoCompensacion = 0;
        emit CompensationWithdrawn(msg.sender, monto);
        _enviar(msg.sender, monto);
    }

    // ---------------------------------------------------------------------
    // Consultas
    // ---------------------------------------------------------------------

    function consultarHistorial(uint256 id) external view returns (Hecho[] memory) {
        _existe(id);
        return historial[id];
    }

    function consultarProceso(uint256 id) external view returns (VistaProceso memory vista) {
        Proceso storage p = _cargar(id);
        vista.postulante = p.postulante;
        vista.hashDocumento = p.hashDocumento;
        vista.depositoX = p.depositoX;
        vista.estado = p.estado;
        vista.contratante = p.contratante;
        vista.garante1 = p.garantes[0];
        vista.garante2 = p.garantes[1];
        vista.garante3 = p.garantes[2];
        vista.firmas = p.firmas;
        vista.depositos = p.depositos;
        vista.responsabilidades = p.responsabilidades;
        vista.evaluacionDeadline = p.evaluacionDeadline;
        vista.liquidado = p.liquidado;
        vista.version = p.version;
        vista.capital = capitalProceso[id];
        vista.recompensaReservada = p.recompensaReservada;
    }

    function obligaciones() public view returns (uint256) {
        return capitalCustodiado + pendienteRetiro + fondoCompensacion + recompensasDisponibles + recompensasReservadas;
    }

    function solvencia() external view returns (bool solvente, uint256 obligacion, uint256 balance) {
        obligacion = obligaciones();
        balance = address(this).balance;
        solvente = obligacion == balance;
    }

    // ---------------------------------------------------------------------
    // Internas
    // ---------------------------------------------------------------------

    function _devolverDepositos(Proceso storage p, uint256 id) internal {
        if (p.liquidado) revert YaLiquidado();
        p.liquidado = true;

        uint256 capital = capitalProceso[id];
        uint256 distribuido = 0;

        uint256 depositoPostulante = depositoDe[id][p.postulante];
        if (depositoPostulante > 0) {
            _acreditar(id, p.postulante, depositoPostulante);
            depositoDe[id][p.postulante] = 0;
            distribuido += depositoPostulante;
        }
        for (uint8 i = 0; i < p.garantesRegistrados; i++) {
            address garante = p.garantes[i];
            uint256 deposito = depositoDe[id][garante];
            if (deposito > 0) {
                _acreditar(id, garante, deposito);
                depositoDe[id][garante] = 0;
                distribuido += deposito;
            }
        }
        if (distribuido != capital) revert ResponsabilidadInvalida();

        capitalProceso[id] = 0;
        capitalCustodiado -= capital;
        _liberarReservaNoUsada(p, id);
    }

    function _liquidarParte(uint256 id, address cuenta, uint8 bit, uint8 responsabilidades)
        internal
        returns (uint256 monto)
    {
        monto = depositoDe[id][cuenta];
        if (monto == 0) revert ResponsabilidadInvalida();
        depositoDe[id][cuenta] = 0;
        if ((responsabilidades & uint8(1 << bit)) != 0) {
            fondoCompensacion += monto;
            emit PenalizacionEjecutada(id, cuenta, monto);
        } else {
            _acreditar(id, cuenta, monto);
        }
    }

    function _acreditar(uint256 id, address cuenta, uint256 monto) internal {
        saldosRetirables[cuenta] += monto;
        pendienteRetiro += monto;
        emit GarantiaLiberada(id, cuenta, monto);
    }

    function _liberarReservaNoUsada(Proceso storage p, uint256 id) internal {
        uint256 sobrante = p.recompensaReservada;
        if (sobrante == 0) return;
        p.recompensaReservada = 0;
        recompensasReservadas -= sobrante;
        recompensasDisponibles += sobrante;
        emit RewardReserved(id, 0);
    }

    function _enviar(address destino, uint256 monto) internal {
        (bool ok,) = destino.call{value: monto}("");
        if (!ok) revert TransferenciaFallida();
    }

    function _exigirIdentidad(address cuenta) internal view {
        if (!identidades.isActive(cuenta)) revert IdentidadNoVerificada(cuenta);
    }

    function _existe(uint256 id) internal view {
        if (id == 0 || id > contador || procesos[id].postulante == address(0)) revert ProcesoInexistente();
    }

    function _cargar(uint256 id) internal view returns (Proceso storage p) {
        _existe(id);
        p = procesos[id];
    }

    function _indiceGarante(Proceso storage p, address garante) internal view returns (uint8) {
        uint8 total = p.garantesRegistrados;
        for (uint8 i = 0; i < total; i++) {
            if (p.garantes[i] == garante) {
                if (identidades.opaqueIdOf(garante) != p.garanteOpaqueIds[i]) revert NoEsGarante();
                _exigirIdentidad(garante);
                return i;
            }
        }
        revert NoEsGarante();
    }

    function _esGarante(Proceso storage p, address cuenta) internal view returns (bool) {
        uint8 total = p.garantesRegistrados;
        for (uint8 i = 0; i < total; i++) {
            if (p.garantes[i] == cuenta) return true;
        }
        return false;
    }

    function _esParticipante(Proceso storage p, address cuenta) internal view returns (bool) {
        return cuenta == p.postulante || _esGarante(p, cuenta);
    }

    function _responsabilidadesValidas(Proceso storage p, uint8 responsabilidades) internal view returns (bool) {
        if (p.garantesRegistrados != 3) return false;
        return responsabilidades <= 15;
    }

    function _transicionar(Proceso storage p, uint256 id, EstadoHojaVida destino, bytes32 referencia) internal {
        if (!_permitida(p.estado, destino)) revert TransicionInvalida(p.estado, destino);
        p.estado = destino;
        historial[id].push(Hecho(uint64(block.timestamp), uint8(destino), referencia));
    }

    function _permitida(EstadoHojaVida desde, EstadoHojaVida hacia) internal pure returns (bool) {
        if (desde == EstadoHojaVida.Registrada && hacia == EstadoHojaVida.GarantiaDepositada) return true;
        if (desde == EstadoHojaVida.Registrada && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.GarantiaDepositada && hacia == EstadoHojaVida.PendienteAvales) return true;
        if (desde == EstadoHojaVida.GarantiaDepositada && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.PendienteAvales && hacia == EstadoHojaVida.Certificada) return true;
        if (desde == EstadoHojaVida.PendienteAvales && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.Certificada && hacia == EstadoHojaVida.Contratada) return true;
        if (desde == EstadoHojaVida.Certificada && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.Contratada && hacia == EstadoHojaVida.EnEvaluacion) return true;
        if (desde == EstadoHojaVida.Contratada && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.EnEvaluacion && hacia == EstadoHojaVida.Aprobada) return true;
        if (desde == EstadoHojaVida.EnEvaluacion && hacia == EstadoHojaVida.NoApta) return true;
        if (desde == EstadoHojaVida.EnEvaluacion && hacia == EstadoHojaVida.EnControversia) return true;
        if (desde == EstadoHojaVida.EnEvaluacion && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.Aprobada && hacia == EstadoHojaVida.EnControversia) return true;
        if (desde == EstadoHojaVida.Aprobada && hacia == EstadoHojaVida.Liquidada) return true;
        if (desde == EstadoHojaVida.NoApta && hacia == EstadoHojaVida.EnControversia) return true;
        if (desde == EstadoHojaVida.NoApta && hacia == EstadoHojaVida.Liquidada) return true;
        if (desde == EstadoHojaVida.EnControversia && hacia == EstadoHojaVida.Aprobada) return true;
        if (desde == EstadoHojaVida.EnControversia && hacia == EstadoHojaVida.NoApta) return true;
        if (desde == EstadoHojaVida.EnControversia && hacia == EstadoHojaVida.Fraudulenta) return true;
        if (desde == EstadoHojaVida.EnControversia && hacia == EstadoHojaVida.Cancelada) return true;
        if (desde == EstadoHojaVida.Fraudulenta && hacia == EstadoHojaVida.Liquidada) return true;
        if (desde == EstadoHojaVida.Cancelada && hacia == EstadoHojaVida.Liquidada) return true;
        return false;
    }
}
