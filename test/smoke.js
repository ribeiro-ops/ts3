const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinela-'));
  const db = path.join(dir, 'db.json');
  fs.writeFileSync(db, JSON.stringify({ usuarios:[{usuario:'teste',senha:'senha123',tipo:'atendimento'}], pacientes:[],triagens:[],consultas:[],altas:[],tv_chamada:null,tv_historico:[] }));
  const port = 31000 + Math.floor(Math.random()*10000);
  const child = spawn(process.execPath, [path.join(__dirname,'../backend/server.js')], {env:{...process.env,PORT:String(port),DB_FILE:db},stdio:'ignore'});
  const base = `http://127.0.0.1:${port}`;
  const request = async (url, method='GET', body) => {
    for(let i=0;i<30;i++) { try { const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}); return {status:r.status,data:await r.json()}; } catch { await new Promise(r=>setTimeout(r,150)); } }
    throw new Error('Servidor não iniciou');
  };
  try {
    let r=await request('/health'); assert.equal(r.status,200);
    r=await request('/login','POST',{usuario:'teste',senha:'senha123'}); assert.equal(r.status,200); assert.equal(r.data.senha,undefined);
    r=await request('/atendimento','POST',{nome:'Paciente Teste',cpf:'111.111.111-11'}); assert.equal(r.status,201); const id=r.data.id;
    r=await request('/triagem','POST',{pacienteId:id,risco:'verde',temperatura:36.5}); assert.equal(r.status,201);
    r=await request('/consulta','POST',{pacienteId:id,diagnostico:'Teste',medicacao:'Medicamento A'}); assert.equal(r.status,201); const consultaId=r.data.consulta.id;
    r=await request('/alta','POST',{pacienteId:id,condicao:'Estável'}); assert.equal(r.status,201);
    r=await request('/estoque','POST',{nome:'Material teste',codigo:'T-01',quantidade:5,minimo:1}); assert.equal(r.status,201); const itemId=r.data.id;
    r=await request(`/estoque/${itemId}/movimentacoes`,'POST',{tipo:'Saída',quantidade:6,responsavel:'Teste',motivo:'Teste'}); assert.equal(r.status,409);
    r=await request(`/estoque/${itemId}/movimentacoes`,'POST',{tipo:'Saída',quantidade:2,responsavel:'Teste',motivo:'Consumo'}); assert.equal(r.status,201);
    r=await request('/estoque','POST',{nome:'Medicamento A',codigo:'MED-A',categoria:'Medicamentos',quantidade:5,minimo:1,unidade:'comprimidos'}); assert.equal(r.status,201); const medId=r.data.id;
    r=await request('/administracoes','POST',{consultaId,pacienteId:id,medicamento:'Medicamento A',quantidade:2,responsavel:'Profissional teste',status:'administrado'}); assert.equal(r.status,201); assert.equal(r.data.estoque.quantidade,3);
    r=await request('/estoque'); assert.equal(r.data.find(x=>x.id===medId).quantidade,3);
    r=await request('/lista-medicacoes'); assert(r.data.includes('Medicamento A')); assert(!r.data.includes('Material teste'));
    r=await request('/administracoes','POST',{consultaId,pacienteId:id,medicamento:'Medicamento A',quantidade:9,responsavel:'Profissional teste',status:'administrado'}); assert.equal(r.status,409);
    r=await request('/administracoes','POST',{consultaId,pacienteId:id,medicamento:'Medicamento A',quantidade:1,responsavel:'Profissional teste',status:'nao_administrado'}); assert.equal(r.status,201); assert.equal(r.data.estoque.quantidade,3);
    console.log('Smoke tests: OK (health, login, atendimento, triagem, consulta, alta, estoque, lista de medicamentos disponíveis, bloqueio de saldo negativo, administração e baixa automática).');
  } finally { child.kill(); fs.rmSync(dir,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exit(1);});
