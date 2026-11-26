const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(cors());

app.use(express.static(path.join(__dirname, "../frontend")));
app.get("/health", (req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));

const DB_FILE = process.env.DB_FILE || path.join(__dirname, "db.json");


function readDB() {

  if (!fs.existsSync(DB_FILE)) {

    return {
      usuarios: [],
      pacientes: [],
      triagens: [],
      consultas: [],
      altas: [],
      tv_chamada: null,
      tv_historico: [], estoque: [], movimentacoes_estoque: [], administracoes: [], auditoria: []
    };

  }

  const db =
    JSON.parse(
      fs.readFileSync(DB_FILE, "utf8")
    );

  if (!db.usuarios) db.usuarios = [];
  if (!db.pacientes) db.pacientes = [];
  if (!db.triagens) db.triagens = [];
  if (!db.consultas) db.consultas = [];
  if (!db.altas) db.altas = [];

  if (!db.tv_chamada)
    db.tv_chamada = null;

  if (!db.tv_historico) db.tv_historico = [];
  if (!db.estoque) db.estoque = [];
  if (!db.movimentacoes_estoque) db.movimentacoes_estoque = [];
  if (!db.administracoes) db.administracoes = [];
  if (!db.auditoria) db.auditoria = [];

  // Contas de demonstração: adiciona somente as que ainda não existem,
  // preservando usuários e dados já cadastrados no JSON do Render.
  const contasPadrao = [
    { usuario: "adm", senha: "123", tipo: "admin", nome: "Administrador" },
    { usuario: "medicacoes", senha: "123", tipo: "medicacoes", nome: "Setor de Medicações" }
  ];
  let adicionouConta = false;
  for (const conta of contasPadrao) {
    const existe = db.usuarios.some(u => String(u.usuario).toLowerCase() === conta.usuario);
    if (!existe) {
      db.usuarios.push(conta);
      adicionouConta = true;
    }
  }
  if (adicionouConta) writeDB(db);

  return db;
}


function writeDB(data) {
  // Escrita atômica para reduzir o risco de db.json truncado.
  const temporario = `${DB_FILE}.tmp`;
  fs.writeFileSync(temporario, JSON.stringify(data, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporario, DB_FILE);
}

function registrarAuditoria(db, acao, detalhes = {}) {
  db.auditoria.unshift({ id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, acao, detalhes, dataHora: new Date().toISOString() });
  db.auditoria = db.auditoria.slice(0, 1000);
}


/* =========================================================
   FUNÇÕES DE ALERGIA
========================================================= */

function normalizarTexto(texto) {

  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

}


function medicamentoBloqueadoPorAlergia(medicamento, alergia) {

  if (!medicamento || !alergia) {
    return false;
  }

  const medicamentoNormalizado =
    normalizarTexto(medicamento);

  const alergias =
    String(alergia)
      .split(/[,;\/\n]+/)
      .map(item => normalizarTexto(item))
      .filter(Boolean);

  return alergias.some(
    alergiaItem =>
      medicamentoNormalizado === alergiaItem ||
      medicamentoNormalizado.includes(alergiaItem) ||
      alergiaItem.includes(medicamentoNormalizado)
  );

}


/* =========================================================
   LOGIN
========================================================= */

app.post("/login", (req, res) => {
  const usuario = String(req.body.usuario || "").trim();
  const senha = String(req.body.senha || "");
  if (!usuario || !senha) return res.status(400).json({ erro: "Informe usuário e senha." });
  const db = readDB();
  const user = db.usuarios.find(u => String(u.usuario).toLowerCase() === usuario.toLowerCase());
  if (!user || user.ativo === false) return res.status(401).json({ erro: "Usuário ou senha inválidos." });
  const crypto = require("crypto");
  let valido = false;
  if (user.senhaHash && user.salt) {
    const tentativa = crypto.scryptSync(senha, user.salt, 64);
    const armazenada = Buffer.from(user.senhaHash, "hex");
    valido = tentativa.length === armazenada.length && crypto.timingSafeEqual(tentativa, armazenada);
  } else {
    valido = user.senha === senha;
    if (valido) {
      user.salt = crypto.randomBytes(16).toString("hex");
      user.senhaHash = crypto.scryptSync(senha, user.salt, 64).toString("hex");
      delete user.senha;
      registrarAuditoria(db, "migração_hash_senha", { usuario: user.usuario });
      writeDB(db);
    }
  }
  if (!valido) return res.status(401).json({ erro: "Usuário ou senha inválidos." });
  // Não retorna senha, hash ou salt. Sessões e autorização por perfil continuam pendentes.
  res.json({ usuario: user.usuario, tipo: user.tipo, nome: user.nome || user.usuario });
});

/* =========================================================
   ATENDIMENTO - CADASTRAR PACIENTE
========================================================= */

app.post("/atendimento", (req, res) => {

  const db = readDB();

  const nome = String(req.body.nome || "").trim();
  if (!nome) return res.status(400).json({ erro: "Informe o nome do paciente." });
  const cpf = String(req.body.cpf || "").replace(/\D/g, "");
  if (cpf && db.pacientes.some(p => String(p.cpf || "").replace(/\D/g, "") === cpf)) {
    return res.status(409).json({ erro: "Já existe um paciente cadastrado com este CPF." });
  }
  const paciente = {

    id: Date.now(),

    nome,
    cpf: req.body.cpf || "",

    data:
      req.body.data,

    sexo:
      req.body.sexo,

    telefone:
      req.body.telefone,

    tipo:
      req.body.tipo,

    convenio:
      req.body.convenio,

    numeroCarteirinha:
      req.body.numeroCarteirinha,

    motivo:
      req.body.motivo,

    observacoes:
      req.body.observacoes,

    status:
      "triagem",

    createdAt:
      new Date().toISOString()

  };


  db.pacientes.push(paciente);

  writeDB(db);

  res.status(201).json(paciente);

});


/* =========================================================
   LISTAR PACIENTES
========================================================= */

app.get("/pacientes", (req, res) => {

  const db = readDB();

  res.json(db.pacientes);

});


/* =========================================================
   BUSCAR PACIENTE PELO ID
========================================================= */

app.get("/pacientes/:id", (req, res) => {

  const db = readDB();

  const pacienteId =
    Number(req.params.id);

  const paciente =
    db.pacientes.find(
      p => Number(p.id) === pacienteId
    );

  if (!paciente) {

    return res.status(404).json({
      erro: "Paciente não encontrado."
    });

  }

  res.json(paciente);

});


/* =========================================================
   BUSCAR ÚLTIMA CONSULTA DO PACIENTE
========================================================= */

app.get("/consulta/:pacienteId", (req, res) => {

  const db = readDB();

  const pacienteId =
    Number(req.params.pacienteId);

  const consultas =
    db.consultas
      .filter(
        c =>
          Number(c.pacienteId) === pacienteId
      )
      .sort(
        (a, b) =>
          Number(b.id) - Number(a.id)
      );

  if (consultas.length === 0) {

    return res.status(404).json({
      erro:
        "Nenhuma consulta encontrada para este paciente."
    });

  }

  res.json(consultas[0]);

});


/* =========================================================
   TRIAGEM
========================================================= */

app.post("/triagem", (req, res) => {

  const db = readDB();

  const pacienteId =
    Number(req.body.pacienteId);


  if (!pacienteId) {

    return res.status(400).json({
      erro:
        "Paciente não informado."
    });

  }


  const paciente =
    db.pacientes.find(
      p =>
        Number(p.id) === pacienteId
    );


  if (!paciente) {

    return res.status(404).json({
      erro:
        "Paciente não encontrado."
    });

  }


  if (
    paciente.status !== "triagem"
  ) {

    return res.status(409).json({
      erro:
        "Este paciente não está aguardando triagem."
    });

  }


  let risco =
    req.body.risco;


  const temperatura =
    Number(req.body.temperatura);


  if (temperatura >= 39) {

    risco = "vermelho";

  }

  else if (temperatura >= 38) {

    risco = "amarelo";

  }

  else if (!risco) {

    risco = "verde";

  }


  /*
    Compatibilidade:

    O sistema novo pode enviar "alergias"
    como array.

    O sistema antigo envia "alergia"
    como texto.

    Aqui os dois formatos são aceitos.
  */

  let alergia = "";

  if (Array.isArray(req.body.alergias)) {

    alergia =
      req.body.alergias
        .filter(Boolean)
        .join(", ");

  }

  else {

    alergia =
      req.body.alergia || "";

  }


  const triagem = {

    id:
      Date.now(),

    pacienteId:
      paciente.id,

    nome:
      paciente.nome,

    cpf:
      paciente.cpf,

    sintoma:
      req.body.sintoma || "",

    temperatura: Number.isFinite(temperatura) ? temperatura : null,
    pressaoArterial: req.body.pressaoArterial || req.body.pressao || "",
    frequenciaCardiaca: req.body.frequenciaCardiaca || req.body.fc || "",
    frequenciaRespiratoria: req.body.frequenciaRespiratoria || req.body.fr || "",
    saturacao: req.body.saturacao || req.body.spo2 || "",
    peso: req.body.peso || "",
    altura: req.body.altura || "",
    dor: req.body.dor || "",
    alergia:
      alergia,

    observacao:
      req.body.observacao || "",

    risco:
      risco,

    status:
      "aguardando_medico",

    createdAt:
      new Date().toISOString()

  };


  db.triagens.push(triagem);


  paciente.status =
    "aguardando_medico";


  writeDB(db);


  console.log(
    "TRIAGEM SALVA:",
    JSON.stringify(
      triagem,
      null,
      2
    )
  );


  console.log(
    "PACIENTE AGUARDANDO MÉDICO:",
    paciente.nome,
    paciente.id,
    paciente.status
  );


  res.status(201).json({

    mensagem:
      "Triagem salva com sucesso.",

    triagem

  });

});


/* =========================================================
   LISTAR TRIAGENS
========================================================= */

app.get("/triagens", (req, res) => {

  const db = readDB();

  const triagensFila =
    db.triagens.filter(
      t =>
        t.status === "aguardando_medico" ||
        t.status === "aguardando_alta"
    );

  res.json(triagensFila);

});


/* =========================================================
   TV - CHAMAR PACIENTE
========================================================= */

app.post("/tv/chamar", (req, res) => {

  const db = readDB();

  const chamada = {

    id:
      Date.now().toString(),

    localTipo:
      req.body.localTipo,

    localNumero:
      req.body.localNumero,

    paciente:
      req.body.paciente,

    hora:
      new Date().toLocaleTimeString(
        "pt-BR",
        {
          hour: "2-digit",
          minute: "2-digit"
        }
      )

  };


  db.tv_chamada =
    chamada;


  db.tv_historico.unshift(
    chamada
  );


  if (
    db.tv_historico.length > 5
  ) {

    db.tv_historico.pop();

  }


  writeDB(db);

  res.json(chamada);

});


/* =========================================================
   TV - CONSULTAR CHAMADA
========================================================= */

app.get("/tv/chamada", (req, res) => {

  const db = readDB();

  res.json({

    chamada:
      db.tv_chamada,

    historico:
      db.tv_historico

  });

});


/* =========================================================
   LISTA DE MEDICAÇÕES
========================================================= */

app.get("/lista-medicacoes", (req, res) => {
  const db = readDB();
  // Somente medicamentos cadastrados no almoxarifado e com saldo positivo.
  const hoje = new Date().toISOString().slice(0, 10);
  const disponiveis = db.estoque.filter(item => {
    const validade = String(item.validade || "").slice(0, 10);
    return Number(item.quantidade) > 0 &&
      normalizarTexto(item.categoria) === "medicamentos" &&
      (!validade || validade >= hoje) &&
      !/(vencid|bloquead|inativ)/i.test(String(item.status || ""));
  });
  res.json(disponiveis.map(item => item.nome));
});


/* =========================================================
   LISTAR CONSULTAS — usado pelo painel administrativo
========================================================= */

app.get("/consulta", (req, res) => {
  const db = readDB();
  res.json(db.consultas);
});


/* =========================================================
   CONSULTA MÉDICA
========================================================= */

app.post("/consulta", (req, res) => {

  const db = readDB();

  const pacienteId =
    Number(req.body.pacienteId);


  if (!pacienteId) {

    return res.status(400).json({
      erro:
        "Paciente não informado."
    });

  }


  const paciente =
    db.pacientes.find(
      p =>
        Number(p.id) ===
        pacienteId
    );


  if (!paciente) {

    return res.status(404).json({
      erro:
        "Paciente não encontrado."
    });

  }


  if (
    paciente.status !==
    "aguardando_medico"
  ) {

    return res.status(409).json({

      erro:
        "Este paciente não está aguardando atendimento médico."

    });

  }


  const diagnostico =
    req.body.diagnostico || "";


  if (!diagnostico.trim()) {

    return res.status(400).json({

      erro:
        "Informe o diagnóstico."

    });

  }


  const medicacoes = Array.isArray(req.body.medicacoes)
    ? [...new Set(req.body.medicacoes.map(v => String(v || "").trim()).filter(Boolean))]
    : String(req.body.medicacao || "").split(/[,;\n]+/).map(v => v.trim()).filter(Boolean);
  const medicacao = medicacoes.join(", ");

  if (medicacoes.length) {
    const hoje = new Date().toISOString().slice(0, 10);
    for (const nome of medicacoes) {
      const item = db.estoque.find(i => normalizarTexto(i.nome) === normalizarTexto(nome) && normalizarTexto(i.categoria) === "medicamentos");
      if (!item || Number(item.quantidade) <= 0 || (item.validade && String(item.validade).slice(0, 10) < hoje) || /(vencid|bloquead|inativ)/i.test(String(item.status || ""))) {
        return res.status(409).json({ erro: `O medicamento "${nome}" não está disponível no Almoxarifado.` });
      }
    }
  }

  /*
    ========================================================
    VERIFICAÇÃO DE ALERGIA NO SERVIDOR
    ========================================================
  */

  const triagem =
    db.triagens.find(
      t =>
        Number(t.pacienteId) === pacienteId &&
        t.status === "aguardando_medico"
    );


  if (
    triagem &&
    medicamentoBloqueadoPorAlergia(
      medicacao,
      triagem.alergia
    )
  ) {

    return res.status(409).json({

      erro:
        `Não é possível selecionar "${medicacao}". ` +
        `O paciente possui alergia registrada a este medicamento.`

    });

  }


  const consulta = {

    id:
      Date.now(),

    pacienteId:
      paciente.id,

    paciente:
      paciente.nome,

    diagnostico:
      diagnostico,

    medicacao,
    medicacoes,

    obs:
      req.body.obs || "",

    createdAt:
      new Date().toISOString()

  };


  db.consultas.push(
    consulta
  );


  paciente.status =
    "aguardando_alta";


  if (triagem) {

    triagem.status =
      "aguardando_alta";

  }


  writeDB(db);


  console.log(
    "CONSULTA SALVA:",
    paciente.nome
  );


  console.log(
    "STATUS DO PACIENTE:",
    paciente.status
  );


  res.status(201).json({

    mensagem:
      "Consulta salva. Paciente aguardando alta.",

    consulta

  });

});


/* =========================================================
   REGISTRAR ALTA DO PACIENTE
========================================================= */

app.post("/alta", (req, res) => {

  const db = readDB();

  const {
    pacienteId,
    paciente,
    condicao,
    orientacoes,
    recomendacoes,
    retorno,
    observacoes
  } = req.body;

  const idPaciente =
    Number(pacienteId);


  if (!idPaciente) {

    return res.status(400).json({
      erro:
        "Paciente não identificado."
    });

  }


  const pacienteEncontrado =
    db.pacientes.find(
      p =>
        Number(p.id) === idPaciente
    );


  if (!pacienteEncontrado) {

    return res.status(404).json({
      erro:
        "Paciente não encontrado."
    });

  }


  if (
    pacienteEncontrado.status !==
    "aguardando_alta"
  ) {

    return res.status(400).json({
      erro:
        "Este paciente não está aguardando alta."
    });

  }


  if (!condicao) {

    return res.status(400).json({
      erro:
        "Informe a condição do paciente na alta."
    });

  }


  const consultasPaciente =
    db.consultas
      .filter(
        c =>
          Number(c.pacienteId) === idPaciente
      )
      .sort(
        (a, b) =>
          Number(b.id) - Number(a.id)
      );


  const consulta =
    consultasPaciente[0] || null;


  const altaExistente =
    db.altas.find(
      a =>
        Number(a.pacienteId) === idPaciente
    );


  if (altaExistente) {

    return res.status(400).json({
      erro:
        "Este paciente já possui uma alta registrada."
    });

  }


  const alta = {

    id:
      Date.now(),

    pacienteId:
      idPaciente,

    paciente:
      paciente ||
      pacienteEncontrado.nome ||
      "Paciente não informado",

    diagnostico:
      consulta?.diagnostico || "",

    medicacao:
      consulta?.medicacao || "",

    observacaoConsulta:
      consulta?.obs || "",

    condicao:
      condicao,

    orientacoes:
      orientacoes || "",

    recomendacoes:
      recomendacoes || "",

    retorno:
      retorno || "",

    observacoes:
      observacoes || "",

    dataHora:
      new Date().toISOString()

  };


  db.altas.push(alta);


  pacienteEncontrado.status =
    "finalizado";


  const triagem =
    db.triagens.find(
      t =>
        Number(t.pacienteId) === idPaciente &&
        t.status === "aguardando_alta"
    );


  if (triagem) {

    triagem.status =
      "finalizado";

  }


  writeDB(db);


  res.status(201).json({

    mensagem:
      "Alta registrada com sucesso.",

    alta

  });

});


/* =========================================================
   LISTAR CONSULTAS
========================================================= */

app.get("/medicacoes", (req, res) => {

  const db = readDB();

  res.json(
    db.consultas
  );

});


/* =========================================================
   LISTAR ALTAS
========================================================= */

app.get("/altas", (req, res) => {

  const db = readDB();

  res.json(
    db.altas
  );

});



/* ALMOXARIFADO: persistência central no db.json */
app.get("/estoque", (req, res) => res.json(readDB().estoque));
app.get("/movimentacoes-estoque", (req, res) => res.json(readDB().movimentacoes_estoque));
app.post("/estoque", (req, res) => {
  const db=readDB(), nome=String(req.body.nome||"").trim(), codigo=String(req.body.codigo||"").trim();
  const quantidade=Number(req.body.quantidade), minimo=Number(req.body.minimo||0);
  if(!nome||!codigo||!Number.isInteger(quantidade)||quantidade<0||!Number.isInteger(minimo)||minimo<0) return res.status(400).json({erro:"Nome, código e quantidades inteiras válidas são obrigatórios."});
  if(db.estoque.some(i=>String(i.codigo).toLowerCase()===codigo.toLowerCase())) return res.status(409).json({erro:"Código já cadastrado."});
  const item={id:require("crypto").randomUUID(),nome,codigo,categoria:String(req.body.categoria||"Geral"),quantidade,minimo,validade:req.body.validade||"",unidade:req.body.unidade||"unidade",observacao:req.body.observacao||"",lotes:Array.isArray(req.body.lotes)?req.body.lotes:[],criadoEm:new Date().toISOString()};
  db.estoque.push(item); registrarAuditoria(db,"estoque_item_criado",{itemId:item.id,codigo}); writeDB(db); res.status(201).json(item);
});
app.put("/estoque/:id", (req,res)=>{
  const db=readDB(), item=db.estoque.find(i=>String(i.id)===String(req.params.id)); if(!item)return res.status(404).json({erro:"Material não encontrado."});
  if(req.body.quantidade!==undefined && Number(req.body.quantidade)!==item.quantidade)return res.status(400).json({erro:"Altere o saldo por movimentação de estoque."});
  for(const k of ["nome","categoria","minimo","validade","unidade","observacao","lotes"])if(req.body[k]!==undefined)item[k]=req.body[k];
  if(!Number.isInteger(Number(item.minimo))||Number(item.minimo)<0)return res.status(400).json({erro:"Estoque mínimo inválido."});
  item.atualizadoEm=new Date().toISOString(); registrarAuditoria(db,"estoque_item_atualizado",{itemId:item.id}); writeDB(db); res.json(item);
});
app.delete("/estoque/:id",(req,res)=>{
  const db=readDB(),i=db.estoque.findIndex(x=>String(x.id)===String(req.params.id)); if(i<0)return res.status(404).json({erro:"Material não encontrado."});
  if(db.estoque[i].quantidade!==0)return res.status(409).json({erro:"Só é possível excluir item com saldo zero."});
  const [item]=db.estoque.splice(i,1); registrarAuditoria(db,"estoque_item_excluido",{itemId:item.id}); writeDB(db); res.json({mensagem:"Material excluído."});
});
app.post("/estoque/:id/movimentacoes",(req,res)=>{
  const db=readDB(),item=db.estoque.find(x=>String(x.id)===String(req.params.id)); if(!item)return res.status(404).json({erro:"Material não encontrado."});
  const tipo=String(req.body.tipo||""),q=Number(req.body.quantidade),responsavel=String(req.body.responsavel||"").trim(),motivo=String(req.body.motivo||"").trim();
  if(!["Entrada","Saída","Ajuste"].includes(tipo)||!Number.isInteger(q)||q<=0||!responsavel||!motivo)return res.status(400).json({erro:"Tipo, quantidade positiva, responsável e motivo são obrigatórios."});
  if(tipo==="Saída"&&q>item.quantidade)return res.status(409).json({erro:"Estoque insuficiente."});
  if(tipo==="Entrada")item.quantidade+=q; else if(tipo==="Saída")item.quantidade-=q; else item.quantidade=q;
  const mov={id:require("crypto").randomUUID(),materialId:item.id,nome:item.nome,tipo,quantidade:q,saldoApos:item.quantidade,responsavel,motivo,lote:req.body.lote||"",validade:req.body.validade||"",data:new Date().toISOString()};
  db.movimentacoes_estoque.unshift(mov); item.atualizadoEm=mov.data; registrarAuditoria(db,"estoque_movimentado",{movimentoId:mov.id}); writeDB(db); res.status(201).json({item,movimentacao:mov});
});

/* A gestão de usuários e as rotas administrativas devem ser protegidas por sessão/perfil.
   Não expomos CRUD administrativo nesta versão sem autenticação completa. */

/* Administração integrada ao estoque: medicamento deve existir no almoxarifado. */
app.get("/administracoes", (req, res) => res.json(readDB().administracoes));
app.post("/administracoes", (req, res) => {
  const db = readDB();
  const medicamento = String(req.body.medicamento || "").trim();
  const responsavel = String(req.body.responsavel || "").trim();
  const status = String(req.body.status || "administrado").toLowerCase();
  const quantidade = Number(req.body.quantidade ?? 1);
  if (!medicamento || !responsavel || !["administrado", "nao_administrado"].includes(status))
    return res.status(400).json({ erro: "Medicamento, responsável e status válido são obrigatórios." });
  if (!Number.isInteger(quantidade) || quantidade <= 0)
    return res.status(400).json({ erro: "Informe uma quantidade inteira maior que zero." });
  const consulta = req.body.consultaId ? db.consultas.find(c => Number(c.id) === Number(req.body.consultaId)) : null;
  if (req.body.consultaId && !consulta) return res.status(404).json({ erro: "Consulta não encontrada." });
  const pacienteId = Number(req.body.pacienteId || consulta?.pacienteId);
  const paciente = db.pacientes.find(p => Number(p.id) === pacienteId);
  if (!paciente) return res.status(404).json({ erro: "Paciente não encontrado." });
  if (consulta && Number(consulta.pacienteId) !== pacienteId) return res.status(400).json({ erro: "A consulta não pertence ao paciente informado." });
  if (!consulta) return res.status(400).json({ erro: "Selecione a consulta que contém a prescrição." });
  const prescritos = Array.isArray(consulta.medicacoes) && consulta.medicacoes.length
    ? consulta.medicacoes : String(consulta.medicacao || "").split(/[,;\n]+/).map(v => v.trim()).filter(Boolean);
  if (!prescritos.some(nome => normalizarTexto(nome) === normalizarTexto(medicamento)))
    return res.status(409).json({ erro: "Este medicamento não corresponde à prescrição registrada para esta consulta." });
  if (status === "administrado" && db.administracoes.some(a => Number(a.consultaId) === Number(consulta.id) && normalizarTexto(a.medicamento) === normalizarTexto(medicamento) && a.status === "administrado"))
    return res.status(409).json({ erro: "Esta prescrição já teve uma administração registrada. Consulte o histórico antes de repetir." });
  const triagem = db.triagens.find(t => Number(t.pacienteId) === pacienteId);
  if (triagem && medicamentoBloqueadoPorAlergia(medicamento, triagem.alergia))
    return res.status(409).json({ erro: "Possível correspondência com alergia registrada. Administração bloqueada." });
  const hoje = new Date().toISOString().slice(0, 10);
  const item = db.estoque.find(i =>
    normalizarTexto(i.nome) === normalizarTexto(medicamento) &&
    normalizarTexto(i.categoria) === "medicamentos"
  );
  if (!item) return res.status(404).json({ erro: "Medicamento não cadastrado na categoria Medicamentos do Almoxarifado." });
  if (item.validade && String(item.validade).slice(0, 10) < hoje) return res.status(409).json({ erro: "Medicamento vencido. Não pode ser utilizado." });
  if (/(vencid|bloquead|inativ)/i.test(String(item.status || ""))) return res.status(409).json({ erro: "Medicamento bloqueado no Almoxarifado." });
  if (status === "administrado" && Number(item.quantidade) < quantidade)
    return res.status(409).json({ erro: `Estoque insuficiente. Disponível: ${item.quantidade} ${item.unidade || "unidades"}.` });
  // Registra e baixa no mesmo ciclo de gravação, evitando baixa se não administrado.
  const agora = new Date().toISOString();
  const registro = {
    id: require("crypto").randomUUID(), consultaId: consulta?.id || null, pacienteId,
    paciente: paciente.nome, medicamento: item.nome, materialId: item.id, status,
    quantidade, unidade: item.unidade || "unidade", responsavel, dose: req.body.dose || "",
    via: req.body.via || "", observacao: req.body.observacao || "", dataHora: agora
  };
  if (status === "administrado") {
    item.quantidade = Number(item.quantidade) - quantidade;
    item.atualizadoEm = agora;
    db.movimentacoes_estoque.unshift({
      id: require("crypto").randomUUID(), materialId: item.id, nome: item.nome,
      tipo: "Saída", quantidade, saldoApos: item.quantidade, responsavel,
      motivo: `Administração ao paciente ${paciente.nome}`, lote: req.body.lote || "",
      validade: item.validade || "", data: agora, origem: "administracao_medicacao",
      referenciaId: registro.id
    });
  }
  db.administracoes.unshift(registro);
  registrarAuditoria(db, "medicacao_registrada", { registroId: registro.id, pacienteId, status, quantidade });
  writeDB(db);
  res.status(201).json({ registro, estoque: item });
});

/* Gestão simples de usuários para o administrador (projeto acadêmico). */
function exigirAdmin(req, res, next) {
  if (String(req.headers["x-sentinela-tipo"] || "").toLowerCase() !== "admin")
    return res.status(403).json({ erro: "Acesso permitido somente ao administrador." });
  next();
}
app.get("/usuarios", exigirAdmin, (req, res) => {
  const db = readDB();
  res.json(db.usuarios.map(({ usuario, tipo, nome, ativo }) => ({ usuario, tipo, nome: nome || usuario, ativo: ativo !== false })));
});
app.post("/usuarios", exigirAdmin, (req, res) => {
  const db = readDB();
  const usuario = String(req.body.usuario || "").trim();
  const senha = String(req.body.senha || "");
  const tipo = String(req.body.tipo || "").trim().toLowerCase();
  const nome = String(req.body.nome || usuario).trim();
  const tipos = ["admin", "atendimento", "triagem", "medico", "medicacoes"];
  if (!usuario || !senha || senha.length < 3 || !tipos.includes(tipo))
    return res.status(400).json({ erro: "Informe usuário, senha (mínimo 3 caracteres) e perfil válido." });
  if (db.usuarios.some(u => String(u.usuario).toLowerCase() === usuario.toLowerCase()))
    return res.status(409).json({ erro: "Este usuário já existe." });
  const crypto = require("crypto");
  const salt = crypto.randomBytes(16).toString("hex");
  const senhaHash = crypto.scryptSync(senha, salt, 64).toString("hex");
  db.usuarios.push({ usuario, salt, senhaHash, tipo, nome, ativo: true });
  writeDB(db);
  res.status(201).json({ usuario, tipo, nome, ativo: true });
});
app.put("/usuarios/:usuario", exigirAdmin, (req, res) => {
  const db = readDB();
  const alvo = String(req.params.usuario).toLowerCase();
  const user = db.usuarios.find(u => String(u.usuario).toLowerCase() === alvo);
  if (!user) return res.status(404).json({ erro: "Usuário não encontrado." });
  if (alvo === "adm" && req.body.ativo === false) return res.status(409).json({ erro: "A conta principal não pode ser desativada." });
  const tipos = ["admin", "atendimento", "triagem", "medico", "medicacoes"];
  if (req.body.nome !== undefined) user.nome = String(req.body.nome).trim();
  if (req.body.tipo !== undefined) {
    const tipo = String(req.body.tipo).toLowerCase();
    if (!tipos.includes(tipo)) return res.status(400).json({ erro: "Perfil inválido." });
    user.tipo = tipo;
  }
  if (req.body.ativo !== undefined) user.ativo = Boolean(req.body.ativo);
  if (req.body.senha) {
    if (String(req.body.senha).length < 3) return res.status(400).json({ erro: "A senha deve ter ao menos 3 caracteres." });
    const crypto = require("crypto"); user.salt = crypto.randomBytes(16).toString("hex"); user.senhaHash = crypto.scryptSync(String(req.body.senha), user.salt, 64).toString("hex"); delete user.senha;
  }
  writeDB(db);
  res.json({ usuario: user.usuario, nome: user.nome || user.usuario, tipo: user.tipo, ativo: user.ativo !== false });
});

app.delete("/usuarios/:usuario", exigirAdmin, (req, res) => {
  const db = readDB();
  const alvo = String(req.params.usuario).toLowerCase();
  if (alvo === "adm") return res.status(409).json({ erro: "A conta principal adm não pode ser excluída." });
  const idx = db.usuarios.findIndex(u => String(u.usuario).toLowerCase() === alvo);
  if (idx < 0) return res.status(404).json({ erro: "Usuário não encontrado." });
  db.usuarios.splice(idx, 1);
  writeDB(db);
  res.json({ mensagem: "Usuário excluído." });
});


/* =========================================================
   START
========================================================= */

const PORT =
  process.env.PORT || 3000;


app.listen(
  PORT,
  () => {

    console.log(
      `Porta ${PORT}`
    );

  }
);
