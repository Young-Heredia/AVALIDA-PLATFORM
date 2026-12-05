import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ProfessionalCertificationPlatform, VerifiedIdentityRegistry } from "../typechain-types";

const X = ethers.parseEther("0.3");
const AVAL = ethers.parseEther("0.1");
const WINDOW = 60 * 60;
let nextNonce = 1n;

const Estado = {
  Registrada: 0n,
  GarantiaDepositada: 1n,
  PendienteAvales: 2n,
  Certificada: 3n,
  Contratada: 4n,
  EnEvaluacion: 5n,
  EnControversia: 6n,
  Aprobada: 7n,
  NoApta: 8n,
  Fraudulenta: 9n,
  Liquidada: 10n,
  Cancelada: 11n,
} as const;

interface World {
  admin: HardhatEthersSigner;
  postulante: HardhatEthersSigner;
  g1: HardhatEthersSigner;
  g2: HardhatEthersSigner;
  g3: HardhatEthersSigner;
  empleador: HardhatEthersSigner;
  arbitro: HardhatEthersSigner;
  atacante: HardhatEthersSigner;
  fondo: HardhatEthersSigner;
  registry: VerifiedIdentityRegistry;
  platform: ProfessionalCertificationPlatform;
}

async function deploy(): Promise<World> {
  const [admin, postulante, g1, g2, g3, empleador, arbitro, atacante, fondo] = await ethers.getSigners();
  const registry = await ethers.deployContract("VerifiedIdentityRegistry", [admin.address]);
  const platform = await ethers.deployContract("ProfessionalCertificationPlatform", [
    await registry.getAddress(),
    admin.address,
    fondo.address,
    WINDOW,
  ]);
  await platform.grantRole(await platform.ARBITRATOR_ROLE(), arbitro.address);

  const people: Array<[HardhatEthersSigner, string]> = [
    [postulante, "postulante"],
    [g1, "g1"],
    [g2, "g2"],
    [g3, "g3"],
    [empleador, "empleador"],
    [arbitro, "arbitro"],
  ];
  for (const [signer, label] of people) {
    await registry.register(signer.address, ethers.keccak256(ethers.toUtf8Bytes(label)));
  }

  return { admin, postulante, g1, g2, g3, empleador, arbitro, atacante, fondo, registry, platform };
}

async function expectSolvent(platform: ProfessionalCertificationPlatform) {
  const [ok, obligacion, balance] = await platform.solvencia();
  expect(ok).to.equal(true);
  expect(obligacion).to.equal(balance);
}

async function firmar(
  world: World,
  garante: HardhatEthersSigner,
  id: bigint,
  hashDocumento: string,
  nonce: bigint,
) {
  const chain = await ethers.provider.getNetwork();
  const platformAddress = await world.platform.getAddress();
  const deadline = BigInt((await time.latest()) + 7 * 24 * 60 * 60);
  const competenciasHash = ethers.keccak256(ethers.toUtf8Bytes(`competencias-${nonce.toString()}`));
  const signature = await garante.signTypedData(
    {
      name: "ProfessionalCertificationPlatform",
      version: "1",
      chainId: chain.chainId,
      verifyingContract: platformAddress,
    },
    {
      DeclaracionGarante: [
        { name: "procesoId", type: "uint256" },
        { name: "hashDocumento", type: "bytes32" },
        { name: "postulanteOpaqueId", type: "bytes32" },
        { name: "garante", type: "address" },
        { name: "competenciasHash", type: "bytes32" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
        { name: "chainId", type: "uint256" },
        { name: "contrato", type: "address" },
      ],
    },
    {
      procesoId: id,
      hashDocumento,
      postulanteOpaqueId: await world.registry.opaqueIdOf(world.postulante.address),
      garante: garante.address,
      competenciasHash,
      nonce,
      deadline,
      chainId: chain.chainId,
      contrato: platformAddress,
    },
  );
  return { signature, competenciasHash, deadline, nonce };
}

async function certificar(world: World, etiqueta: string) {
  const hash = ethers.keccak256(ethers.toUtf8Bytes(etiqueta));
  const id = await world.platform.connect(world.postulante).registrarHojaVida.staticCall(hash, X);
  await world.platform.connect(world.postulante).registrarHojaVida(hash, X);
  await world.platform.connect(world.postulante).depositarGarantia(id, { value: X });
  const garantes = [world.g1, world.g2, world.g3];
  for (const garante of garantes) {
    await world.platform.connect(world.postulante).invitarGarante(id, garante.address);
  }
  for (let index = 0; index < garantes.length; index++) {
    const garante = garantes[index];
    const declaracion = await firmar(world, garante, id, hash, nextNonce++);
    await world.platform
      .connect(garante)
      .certificarCompetencias(id, declaracion.competenciasHash, declaracion.nonce, declaracion.deadline, declaracion.signature);
    await world.platform.connect(garante).depositarAval(id, { value: AVAL });
  }
  await world.platform.validarCertificacion(id);
  return { id, hash };
}

async function pasarVentana() {
  await time.increase(WINDOW + 1);
}

describe("VerifiedIdentityRegistry", () => {
  it("impide acreditar dos wallets con la misma identidad opaca", async () => {
    const world = await deploy();
    const opaque = ethers.keccak256(ethers.toUtf8Bytes("unica"));
    await world.registry.register(world.atacante.address, opaque);
    await expect(world.registry.register(world.fondo.address, opaque)).to.be.revertedWithCustomError(
      world.registry,
      "OpaqueIdEnUso",
    );
  });

  it("rechaza el registro hecho por quien no es el registrador", async () => {
    const world = await deploy();
    await expect(
      world.registry.connect(world.atacante).register(world.atacante.address, ethers.keccak256(ethers.toUtf8Bytes("x"))),
    ).to.be.reverted;
  });
});

describe("ProfessionalCertificationPlatform", () => {
  it("escenario 3: el depósito inicial queda custodiado y la contabilidad cuadra", async () => {
    const world = await deploy();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("cv-deposito"));
    const id = await world.platform.connect(world.postulante).registrarHojaVida.staticCall(hash, X);
    await expect(world.platform.connect(world.postulante).registrarHojaVida(hash, X))
      .to.emit(world.platform, "HojaVidaRegistrada")
      .withArgs(id, world.postulante.address, hash);

    await expect(
      world.platform.connect(world.postulante).depositarGarantia(id, { value: X }),
    ).to.emit(world.platform, "DepositoGarantia");

    const vista = await world.platform.consultarProceso(id);
    expect(vista.estado).to.equal(Estado.GarantiaDepositada);
    expect(vista.capital).to.equal(X);
    expect(await world.platform.capitalCustodiado()).to.equal(X);
    await expectSolvent(world.platform);
  });

  it("rechaza un depósito X que no es divisible entre 3 wei", async () => {
    const world = await deploy();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("indivisible"));
    await expect(
      world.platform.connect(world.postulante).registrarHojaVida(hash, ethers.parseEther("0.1")),
    ).to.be.revertedWithCustomError(world.platform, "XNoDivisiblePorTres");
  });

  it("escenario 2: una wallet ajena no deposita, no se acredita sola y no firma por otro", async () => {
    const world = await deploy();
    const { id, hash } = await prepararSinAvales(world);
    await expect(
      world.platform.connect(world.atacante).depositarGarantia(id, { value: X }),
    ).to.be.revertedWithCustomError(world.platform, "NoEsPostulante");

    await world.platform.connect(world.postulante).depositarGarantia(id, { value: X });
    await world.platform.connect(world.postulante).invitarGarante(id, world.g1.address);
    const declaracion = await firmar(world, world.g1, id, hash, 41n);
    await expect(
      world.platform
        .connect(world.atacante)
        .certificarCompetencias(id, declaracion.competenciasHash, declaracion.nonce, declaracion.deadline, declaracion.signature),
    ).to.be.revertedWithCustomError(world.platform, "NoEsGarante");
  });

  it("escenario 5: con dos garantes la certificación permanece bloqueada", async () => {
    const world = await deploy();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("dos-garantes"));
    const id = await world.platform.connect(world.postulante).registrarHojaVida.staticCall(hash, X);
    await world.platform.connect(world.postulante).registrarHojaVida(hash, X);
    await world.platform.connect(world.postulante).depositarGarantia(id, { value: X });
    await world.platform.connect(world.postulante).invitarGarante(id, world.g1.address);
    await world.platform.connect(world.postulante).invitarGarante(id, world.g2.address);

    for (const [garante, nonce] of [
      [world.g1, 11n],
      [world.g2, 12n],
    ] as const) {
      const declaracion = await firmar(world, garante, id, hash, nonce);
      await world.platform
        .connect(garante)
        .certificarCompetencias(id, declaracion.competenciasHash, declaracion.nonce, declaracion.deadline, declaracion.signature);
      await world.platform.connect(garante).depositarAval(id, { value: AVAL });
    }

    await expect(world.platform.validarCertificacion(id)).to.be.revertedWithCustomError(
      world.platform,
      "CertificacionIncompleta",
    );
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.PendienteAvales);
  });

  it("escenario 6: el mismo garante no puede ser invitado ni avalar dos veces", async () => {
    const world = await deploy();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("duplicado"));
    const id = await world.platform.connect(world.postulante).registrarHojaVida.staticCall(hash, X);
    await world.platform.connect(world.postulante).registrarHojaVida(hash, X);
    await world.platform.connect(world.postulante).depositarGarantia(id, { value: X });
    await world.platform.connect(world.postulante).invitarGarante(id, world.g1.address);
    await expect(world.platform.connect(world.postulante).invitarGarante(id, world.g1.address)).to.be.revertedWithCustomError(
      world.platform,
      "GaranteDuplicado",
    );
    await expect(
      world.platform.connect(world.postulante).invitarGarante(id, world.postulante.address),
    ).to.be.revertedWithCustomError(world.platform, "AutoAvalProhibido");

    const declaracion = await firmar(world, world.g1, id, hash, 21n);
    await world.platform
      .connect(world.g1)
      .certificarCompetencias(id, declaracion.competenciasHash, declaracion.nonce, declaracion.deadline, declaracion.signature);
    await expect(
      world.platform
        .connect(world.g1)
        .certificarCompetencias(id, declaracion.competenciasHash, 22n, declaracion.deadline, declaracion.signature),
    ).to.be.reverted;
    await world.platform.connect(world.g1).depositarAval(id, { value: AVAL });
    await expect(world.platform.connect(world.g1).depositarAval(id, { value: AVAL })).to.be.revertedWithCustomError(
      world.platform,
      "DepositoDuplicado",
    );
  });

  it("escenario 4 y 7: tres avales certifican y una versión nueva no hereda esos avales", async () => {
    const world = await deploy();
    const primero = await certificar(world, "version-1");
    expect((await world.platform.consultarProceso(primero.id)).estado).to.equal(Estado.Certificada);
    expect(await world.platform.capitalCustodiado()).to.equal(X + AVAL * 3n);

    const segundo = ethers.keccak256(ethers.toUtf8Bytes("version-2"));
    const id2 = await world.platform.connect(world.postulante).registrarHojaVida.staticCall(segundo, X);
    await world.platform.connect(world.postulante).registrarHojaVida(segundo, X);
    const vista2 = await world.platform.consultarProceso(id2);
    expect(vista2.estado).to.equal(Estado.Registrada);
    expect(vista2.garante1).to.equal(ethers.ZeroAddress);
    expect(vista2.version).to.equal(2n);

    await world.platform.connect(world.postulante).depositarGarantia(id2, { value: X });
    await world.platform.connect(world.postulante).invitarGarante(id2, world.g1.address);
    const declaracionVieja = await firmar(world, world.g1, primero.id, primero.hash, 31n);
    await expect(
      world.platform
        .connect(world.g1)
        .certificarCompetencias(
          id2,
          declaracionVieja.competenciasHash,
          declaracionVieja.nonce,
          declaracionVieja.deadline,
          declaracionVieja.signature,
        ),
    ).to.be.revertedWithCustomError(world.platform, "FirmaInvalida");
    expect((await world.platform.consultarProceso(primero.id)).estado).to.equal(Estado.Certificada);
    await expectSolvent(world.platform);
  });

  it("escenario 8: una contratación satisfactoria devuelve el depósito de cada participante", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "satisfactoria");
    await world.platform.connect(world.empleador).contratarProfesional(id, 7 * 24 * 60 * 60);
    const hechos = await world.platform.consultarHistorial(id);
    const estados = hechos.map((hecho) => hecho.estado);
    expect(estados).to.include(Estado.Contratada);
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.EnEvaluacion);

    await world.platform.connect(world.empleador).evaluarProfesional(id, 0, ethers.keccak256(ethers.toUtf8Bytes("ok")));
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.Aprobada);
    await expect(world.platform.liberarGarantias(id)).to.be.revertedWithCustomError(world.platform, "PlazoNoVencido");

    await pasarVentana();
    await world.platform.liberarGarantias(id);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(X);
    expect(await world.platform.saldosRetirables(world.g1.address)).to.equal(AVAL);
    expect(await world.platform.saldosRetirables(world.empleador.address)).to.equal(0n);

    await world.platform.connect(world.postulante).retirarFondos();
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(0n);
    await expectSolvent(world.platform);
  });

  it("escenario 9: una evaluación negativa sin fraude devuelve los depósitos", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "no-apta");
    await world.platform.connect(world.empleador).contratarProfesional(id, 3 * 24 * 60 * 60);
    await world.platform
      .connect(world.empleador)
      .evaluarProfesional(id, 1, ethers.keccak256(ethers.toUtf8Bytes("no-apta")));
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.NoApta);
    await pasarVentana();
    await world.platform.liberarGarantias(id);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(X);
    expect(await world.platform.fondoCompensacion()).to.equal(0n);
    await expectSolvent(world.platform);
  });

  it("escenario 10: el fraude demostrado penaliza solo a los responsables y no paga al contratante", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "fraude");
    await world.platform.connect(world.empleador).contratarProfesional(id, 3 * 24 * 60 * 60);
    await world.platform
      .connect(world.empleador)
      .evaluarProfesional(id, 2, ethers.keccak256(ethers.toUtf8Bytes("sospecha")));
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.EnControversia);

    await expect(world.platform.connect(world.empleador).ejecutarPenalizacion(id)).to.be.revertedWithCustomError(
      world.platform,
      "TransicionInvalida",
    );

    await world.platform
      .connect(world.arbitro)
      .resolverControversia(id, 2, 15, ethers.keccak256(ethers.toUtf8Bytes("resolucion")));
    await expect(world.platform.ejecutarPenalizacion(id)).to.emit(world.platform, "PenalizacionEjecutada");

    expect(await world.platform.fondoCompensacion()).to.equal(X + AVAL * 3n);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(0n);
    expect(await world.platform.saldosRetirables(world.empleador.address)).to.equal(0n);
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.Liquidada);

    await world.platform.connect(world.fondo).retirarFondoCompensacion();
    expect(await world.platform.fondoCompensacion()).to.equal(0n);
    await expect(world.platform.connect(world.fondo).retirarFondos()).to.be.revertedWithCustomError(
      world.platform,
      "RetiroNoAutorizado",
    );
    await expectSolvent(world.platform);
  });

  it("penaliza solo al postulante cuando los garantes no son responsables", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "fraude-parcial");
    await world.platform.connect(world.empleador).contratarProfesional(id, 3 * 24 * 60 * 60);
    await world.platform.connect(world.empleador).evaluarProfesional(id, 2, ethers.ZeroHash);
    await world.platform.connect(world.arbitro).resolverControversia(id, 2, 1, ethers.keccak256(ethers.toUtf8Bytes("solo-postulante")));
    await world.platform.ejecutarPenalizacion(id);
    expect(await world.platform.fondoCompensacion()).to.equal(X);
    expect(await world.platform.saldosRetirables(world.g1.address)).to.equal(AVAL);
    expect(await world.platform.saldosRetirables(world.g2.address)).to.equal(AVAL);
    expect(await world.platform.saldosRetirables(world.g3.address)).to.equal(AVAL);
    await expectSolvent(world.platform);
  });

  it("escenario 11 y 12: un retiro ajeno y un segundo retiro se revierten", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "retiros");
    await world.platform.connect(world.empleador).contratarProfesional(id, 24 * 60 * 60);
    await world.platform.connect(world.empleador).evaluarProfesional(id, 0, ethers.ZeroHash);
    await expect(world.platform.connect(world.postulante).retirarFondos()).to.be.revertedWithCustomError(
      world.platform,
      "RetiroNoAutorizado",
    );
    await pasarVentana();
    await world.platform.liberarGarantias(id);
    await expect(world.platform.connect(world.atacante).retirarFondos()).to.be.revertedWithCustomError(
      world.platform,
      "RetiroNoAutorizado",
    );
    await world.platform.connect(world.postulante).retirarFondos();
    await expect(world.platform.connect(world.postulante).retirarFondos()).to.be.revertedWithCustomError(
      world.platform,
      "RetiroNoAutorizado",
    );
    await expect(world.platform.liberarGarantias(id)).to.be.revertedWithCustomError(world.platform, "TransicionInvalida");
    await expectSolvent(world.platform);
  });

  it("escenario 13: una denuncia falsa abre controversia y el árbitro puede devolver las garantías", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "denuncia-falsa");
    await world.platform.connect(world.empleador).contratarProfesional(id, 24 * 60 * 60);
    await world.platform.connect(world.empleador).evaluarProfesional(id, 2, ethers.keccak256(ethers.toUtf8Bytes("falsa")));
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.EnControversia);
    await expect(world.platform.liberarGarantias(id)).to.be.revertedWithCustomError(world.platform, "TransicionInvalida");

    await world.platform.connect(world.arbitro).resolverControversia(id, 0, 0, ethers.keccak256(ethers.toUtf8Bytes("infundada")));
    await world.platform.liberarGarantias(id);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(X);
    expect(await world.platform.fondoCompensacion()).to.equal(0n);
    expect(await world.platform.saldosRetirables(world.empleador.address)).to.equal(0n);
    await expectSolvent(world.platform);
  });

  it("escenario 14: no paga el doble si la recompensa de ese proceso no está reservada", async () => {
    const world = await deploy();
    const primero = await certificar(world, "recompensa-a");
    const segundo = await certificar(world, "recompensa-b");
    const requerido = X + AVAL * 3n;

    await expect(
      world.platform.reservarRecompensa(primero.id, requerido),
    ).to.be.revertedWithCustomError(world.platform, "RecompensaNoFinanciada");

    await world.platform.financiarRecompensas({ value: requerido });
    await world.platform.reservarRecompensa(primero.id, requerido);
    await expect(world.platform.reservarRecompensa(segundo.id, 1n)).to.be.revertedWithCustomError(
      world.platform,
      "RecompensaNoFinanciada",
    );

    await world.platform.connect(world.empleador).contratarProfesional(primero.id, 24 * 60 * 60);
    await world.platform.connect(world.empleador).evaluarProfesional(primero.id, 0, ethers.ZeroHash);
    await pasarVentana();
    await world.platform.connect(world.postulante).liberarConRecompensa(primero.id);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(X * 2n);
    expect(await world.platform.saldosRetirables(world.g1.address)).to.equal(AVAL * 2n);

    await world.platform.connect(world.empleador).contratarProfesional(segundo.id, 24 * 60 * 60);
    await world.platform.connect(world.empleador).evaluarProfesional(segundo.id, 0, ethers.ZeroHash);
    await pasarVentana();
    await expect(world.platform.connect(world.postulante).liberarConRecompensa(segundo.id)).to.be.revertedWithCustomError(
      world.platform,
      "RecompensaNoFinanciada",
    );
    await world.platform.liberarGarantias(segundo.id);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(X * 2n + X);
    await expectSolvent(world.platform);
  });

  it("escenario 17: al vencer la evaluación cualquiera puede liquidar y se devuelven los depósitos", async () => {
    const world = await deploy();
    const { id } = await certificar(world, "vencimiento");
    await world.platform.connect(world.empleador).contratarProfesional(id, 100);
    await expect(world.platform.liquidarPorVencimiento(id)).to.be.revertedWithCustomError(world.platform, "PlazoNoVencido");
    await time.increase(101);
    await expect(
      world.platform.connect(world.empleador).evaluarProfesional(id, 1, ethers.ZeroHash),
    ).to.be.revertedWithCustomError(world.platform, "PlazoVencido");
    await world.platform.connect(world.atacante).liquidarPorVencimiento(id);
    expect((await world.platform.consultarProceso(id)).estado).to.equal(Estado.Liquidada);
    expect(await world.platform.saldosRetirables(world.postulante.address)).to.equal(X);
    expect(await world.platform.saldosRetirables(world.g3.address)).to.equal(AVAL);
    await expectSolvent(world.platform);
  });

  it("un segundo proceso no puede consumir el capital del primero", async () => {
    const world = await deploy();
    const primero = await certificar(world, "aislamiento-1");
    const segundo = await certificar(world, "aislamiento-2");
    expect(await world.platform.capitalProceso(primero.id)).to.equal(X * 2n);
    expect(await world.platform.capitalProceso(segundo.id)).to.equal(X * 2n);

    await world.platform.connect(world.postulante).cancelarProceso(segundo.id);
    await world.platform.liberarGarantias(segundo.id);
    expect(await world.platform.capitalProceso(primero.id)).to.equal(X * 2n);
    expect(await world.platform.capitalProceso(segundo.id)).to.equal(0n);
    expect(await world.platform.capitalCustodiado()).to.equal(X * 2n);
    await expectSolvent(world.platform);
  });

  it("un retiro reentrante del fondo no paga dos veces", async () => {
    const world = await deploy();
    const attacker = await ethers.deployContract("ReentrancyAttacker");
    const registry = world.registry;
    const platform = await ethers.deployContract("ProfessionalCertificationPlatform", [
      await registry.getAddress(),
      world.admin.address,
      await attacker.getAddress(),
      WINDOW,
    ]);
    await platform.grantRole(await platform.ARBITRATOR_ROLE(), world.arbitro.address);
    const local: World = { ...world, platform };

    const { id } = await certificar(local, "reentrancy");
    await platform.connect(world.empleador).contratarProfesional(id, 24 * 60 * 60);
    await platform.connect(world.empleador).evaluarProfesional(id, 2, ethers.ZeroHash);
    await platform.connect(world.arbitro).resolverControversia(id, 2, 15, ethers.keccak256(ethers.toUtf8Bytes("slash")));
    await platform.ejecutarPenalizacion(id);

    const total = X + AVAL * 3n;
    expect(await platform.fondoCompensacion()).to.equal(total);
    const antes = await ethers.provider.getBalance(await attacker.getAddress());
    await attacker.atacarFondo(await platform.getAddress());
    expect(await ethers.provider.getBalance(await attacker.getAddress())).to.equal(antes + total);
    expect(await platform.fondoCompensacion()).to.equal(0n);
    await expect(attacker.atacarFondo(await platform.getAddress())).to.be.revertedWithCustomError(platform, "FondoSinSaldo");
    await expectSolvent(platform);
  });
});

async function prepararSinAvales(world: World) {
  const hash = ethers.keccak256(ethers.toUtf8Bytes("sin-avales"));
  const id = await world.platform.connect(world.postulante).registrarHojaVida.staticCall(hash, X);
  await world.platform.connect(world.postulante).registrarHojaVida(hash, X);
  return { id, hash };
}
