let accessToken = null;
let currentProfile = null;
function applyProfessionalDefaults(profile){
  if(!profile) return;
  const medico=String(profile.nome||'').trim();
  const crm=String(profile.crm||'').trim();
  state.medico=medico || state.medico || '';
  if(!state.aux || typeof state.aux!=='object') state.aux={};
  state.aux.medicoResponsavel=medico;
  state.aux.crmResponsavel=crm;
  const inputMedico=$("medico");
  if(inputMedico && medico){ inputMedico.value=medico; inputMedico.readOnly=true; inputMedico.style.backgroundColor='#F8FAFC'; }
  const inputCrm=$("crmResponsavel")||$("crm");
  if(inputCrm && crm){ inputCrm.value=crm; inputCrm.readOnly=true; inputCrm.style.backgroundColor='#F8FAFC'; }
}

const authReady = AmbientalAuth.requireAuth({area:'atendimento'}).then(async profile=>{
  currentProfile = profile;
  accessToken = await AmbientalAuth.getAccessToken().catch(()=>null);
  
  // Tratamento de Impersonação Médica pelo Administrador
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const impId = sessionStorage.getItem('ambiental.impersonate_medico_id') || urlParams.get('medico_id') || urlParams.get('impersonate_medico_id');
    if (impId) {
      sessionStorage.setItem('ambiental.impersonate_medico_id', impId);
      if (profile.perfil === 'Administrador' || profile.perfilOriginal === 'Administrador') {
        let docNome = sessionStorage.getItem('ambiental.impersonate_medico_nome');
        let docCrm = sessionStorage.getItem('ambiental.impersonate_medico_crm');
        let docModo = sessionStorage.getItem('ambiental.impersonate_medico_modo');
        if (!docNome || !docModo) {
          try {
            const listRes = await fetch('/api/admin/medicos/lista-impersonate', {
              headers: { 'Authorization': `Bearer ${accessToken}`, 'Accept': 'application/json' }
            }).then(r => r.json()).catch(() => null);
            const items = listRes?.data?.items || listRes?.items || [];
            const found = items.find(m => String(m.id) === String(impId));
            if (found) {
              docNome = found.nome;
              docCrm = found.crm || '';
              docModo = found.modo_atendimento || 'agil';
              sessionStorage.setItem('ambiental.impersonate_medico_nome', docNome);
              sessionStorage.setItem('ambiental.impersonate_medico_crm', docCrm);
              sessionStorage.setItem('ambiental.impersonate_medico_modo', docModo);
            }
          } catch(_) {}
        }
        currentProfile = {
          ...profile,
          id: impId,
          nome: docNome || profile.nome,
          crm: docCrm || '',
          modo_atendimento: docModo || profile.modo_atendimento || 'agil',
          perfil: 'Médico',
          perfilOriginal: 'Administrador',
          is_impersonating: true,
          real_user_id: profile.id,
          real_user_name: profile.nome
        };
      }
    }
  } catch(e) {
    console.warn('Erro ao processar impersonate no atendimento:', e);
  }

  if (typeof aplicarVisibilidadeModoIA2 === "function") aplicarVisibilidadeModoIA2();

  applyProfessionalDefaults(currentProfile);
  const title = document.querySelector('.brand-title');
  if(title) title.textContent = 'AVALIAÇÃO MÉDICA PERICIAL — LTS';
  const hdr = document.querySelector('.header-actions');
  if(hdr && !document.getElementById('headerUser')){
    const el=document.createElement('div');el.id='headerUser';el.className='header-user';
    el.innerHTML='<span class="header-session-dot"></span><span><b></b><small></small></span><button type="button">Sair</button>';
    if (currentProfile.is_impersonating) {
      el.querySelector('b').textContent = `Dr(a). ${currentProfile.nome}`;
      el.querySelector('small').textContent = `${currentProfile.crm ? 'CRM: ' + currentProfile.crm : 'Médico'} (Acesso Admin)`;
      el.style.background = '#F0F9FF';
      el.style.borderColor = '#0284C7';
    } else {
      el.querySelector('b').textContent=profile.nome||profile.email||'Usuário';
      el.querySelector('small').textContent=profile.perfil||'Perfil';
    }
    el.querySelector('button').addEventListener('click',()=>AmbientalAuth.logout());
    hdr.prepend(el);
  }

  if (currentProfile?.is_impersonating && !document.getElementById('appImpersonateBanner')) {
    const banner = document.createElement('div');
    banner.id = 'appImpersonateBanner';
    banner.style.cssText = 'background:linear-gradient(90deg, #0369A1, #0284C7);color:#fff;padding:8px 16px;font-size:11.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;z-index:9999;box-shadow:0 2px 8px rgba(2,132,199,0.25);';
    banner.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px">
        <span style="background:rgba(255,255,255,0.22);padding:2px 8px;border-radius:6px;font-size:10px;text-transform:uppercase;letter-spacing:0.5px">Modo Administrativo</span>
        <span>Atuando em nome de Dr(a). <strong>${currentProfile.nome}</strong> (${currentProfile.crm ? 'CRM: ' + currentProfile.crm : 'Sem CRM'}). O atendimento e laudo serão finalizados com este médico.</span>
      </div>
      <button type="button" onclick="finalizeGoBack()" style="background:#fff;color:#0369A1;border:none;border-radius:6px;padding:4px 12px;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;transition:transform .15s">
        Voltar ao Portal Médico ➔
      </button>
    `;
    document.body.prepend(banner);
  }

  document.getElementById('authLoading')?.remove();
  return currentProfile;
}).catch(e=>{
  document.getElementById('authLoading')?.remove();
  if(e?.message!=='AUTH_REQUIRED'&&e?.message!=='PERMISSION_DENIED') console.error('Falha ao validar sessão.', e);
  return null;
});
setTimeout(() => { document.getElementById('authLoading')?.remove(); }, 1200);
const LOGO_DATA = "/logo.png";
const API_FALLBACK="http://127.0.0.1:8000";
const STORAGE_KEY="ambiental_lts_v2";
const LEGACY_STORAGE_KEY="ambiental_lts_v1";
let cidLoadStatus={status:"not_started",count:0,detail:"Ainda não iniciado"};
const steps = [
  ["01","Identificação","Dados do atendimento"],
  ["02","Queixa e duração","Informações iniciais"],
  ["03","Antecedentes","Histórico mórbido"],
  ["04","Documentação","Atestado / relatório / exames"],
  ["05","Exame","Físico ou mental"],
  ["06","Limitações","Físicas ou mentais"],
  ["07","Quesitos","Perguntas e respostas"],
  ["08","Justificativa","Capacidade e parecer"],
  ["09","Revisão","Conferência final"]
];

const examItems = [
  ["Nível de consciência","Sem comprometimento","Com comprometimento","sem comprometimento"],
  ["Orientação","Global preservada em tempo e espaço","Com comprometimento","global preservada em tempo e espaço"],
  ["Atenção e concentração","Sem desvios, preservadas","Com alterações","sem desvios, preservadas"],
  ["Memória","Não demonstrou dificuldades em responder questões sobre fatos e datas recentes e remotas sobre sua saúde e vida laboral","Com dificuldades","não demonstrou dificuldades aparentes"],
  ["Atitude / comportamento","Sem desvios, demonstra autocontrole","Com desvios","sem desvios, demonstra autocontrole"],
  ["Inteligência","Produz conteúdo compatível com sua formação e profissão","Necessita observação complementar","conteúdo compatível com formação e profissão"],
  ["Pensamento","Curso, forma e conteúdo sem comprometimentos","Com comprometimento","curso, forma e conteúdo sem comprometimentos"],
  ["Linguagem","Apropriada, sem alteração do tom, fala pausadamente, sem se exaltar ou gaguejar","Com alteração","apropriada, sem alterações relevantes"],
  ["Afetividade","Preservada","Alterada","preservada"],
  ["Humor","Eutímico, polarizado ao positivo","Alterado","eutímico, polarizado ao positivo"],
  ["Pragmatismo","Preservado, produz conteúdo satisfatório ao plano futuro","Prejudicado","preservado"],
  ["Volição","Sem prejuízos","Com prejuízos","sem prejuízos"],
  ["Sensopercepção","Sem sinais diretos ou indiretos que possam indicar comprometimento","Com sinais de comprometimento","sem sinais diretos ou indiretos de comprometimento"],
  ["Psicomotricidade","Sem comprometimento","Com comprometimento","sem comprometimento"],
  ["Juízo","Preservado","Comprometido","preservado"]
];

const state = {
  current:1, atendimento:"", medico:"", capacidade:"", parecer:"", outrasDoencas:"Não",
  medications:[], conditions:[], quesitos:[], exam:{}, documentosComplementares:[], cidsSecundarios:[], exameFisicoTipo:"", alteracoesClinicasExames:"", queixaDuracao:""
};

function $(id){return document.getElementById(id)}
function qsa(sel){return [...document.querySelectorAll(sel)]}
function esc(v){
  return String(v ?? "").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}
function getRadio(name){return document.querySelector(`input[name="${name}"]:checked`)?.value || ""}
function setRadio(name,value){
  qsa(`input[name="${name}"]`).forEach(r=>r.checked = r.value===value);
}
function today(){
  const d=new Date(); const off=d.getTimezoneOffset(); const local=new Date(d.getTime()-off*60000);
  return local.toISOString().slice(0,10);
}
function timeNow(){
  const d=new Date(); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
}
function generateId(){
  const y=new Date().getFullYear();
  const n = String(Math.floor(Math.random()*999999)).padStart(6,"0");
  return `ATD-${y}-${n}`;
}
function formatDate(v){
  if(!v) return "—";
  const s = String(v).trim();
  if(!s) return "—";
  if(/^\d{4}$/.test(s)) return s; // Ano puro (ex: 2020)
  if(s.includes("/")) return s; // Já formatado (dd/mm/aaaa)
  const parts = s.split("-");
  if(parts.length === 3) {
    const [y,m,d] = parts;
    return `${d}/${m}/${y}`;
  }
  return s;
}
function toIsoDate(dStr) {
  if (!dStr) return "";
  const s = String(dStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return s;
}
window.toIsoDate = toIsoDate;
if ($("logoHeader")) {
  try {
    $("logoHeader").src = (typeof LOGO_DATA !== "undefined" && LOGO_DATA) ? LOGO_DATA : ($("logoHeader").getAttribute("src") || "logo.png");
  } catch (_) {}
}


/* =========================================================
   CID ASSISTENTE — CURATED OCCUPATIONAL SUPPORT LIBRARY
   Base: CID-10 / BRCID10 (Ministério da Saúde) + workflow
   de avaliação clínico-ocupacional. Não é mecanismo de decisão.
   ========================================================= */
/* =========================================================
   CID ASSISTENTE — CARREGAMENTO VIA CSV
   ========================================================= */
const CID_CATEGORIES = {
  "A09": { n: "Gastroenterite e colite de origem infecciosa", g: "Doenças infecciosas e parasitárias", k: "A" },
  "A90": { n: "Dengue", g: "Doenças infecciosas e parasitárias", k: "A" },
  "B34": { n: "Infecção viral de localização não especificada", g: "Doenças infecciosas", k: "B" },
  "C50": { n: "Neoplasia maligna da mama", g: "Neoplasias (tumores)", k: "C" },
  "E10": { n: "Diabetes mellitus insulinodependente", g: "Doenças endócrinas e metabólicas", k: "E" },
  "E11": { n: "Diabetes mellitus não-insulinodependente", g: "Doenças endócrinas e metabólicas", k: "E" },
  "E66": { n: "Obesidade", g: "Doenças endócrinas e metabólicas", k: "E" },
  "F10": { n: "Transtornos mentais pelo uso de álcool", g: "Transtornos mentais e comportamentais", k: "F" },
  "F32": { n: "Episódios depressivos", g: "Transtornos mentais e comportamentais", k: "F" },
  "F32.0": { n: "Episódio depressivo leve", g: "Transtornos mentais e comportamentais", k: "F" },
  "F32.1": { n: "Episódio depressivo moderado", g: "Transtornos mentais e comportamentais", k: "F" },
  "F32.2": { n: "Episódio depressivo grave sem sintomas psicóticos", g: "Transtornos mentais e comportamentais", k: "F" },
  "F32.3": { n: "Episódio depressivo grave com sintomas psicóticos", g: "Transtornos mentais e comportamentais", k: "F" },
  "F33": { n: "Transtorno depressivo recorrente", g: "Transtornos mentais e comportamentais", k: "F" },
  "F41": { n: "Outros transtornos ansiosos", g: "Transtornos mentais e comportamentais", k: "F" },
  "F41.0": { n: "Transtorno de pânico (ansiedade paroxística episódica)", g: "Transtornos mentais e comportamentais", k: "F" },
  "F41.1": { n: "Ansiedade generalizada (TAG)", g: "Transtornos mentais e comportamentais", k: "F" },
  "F41.2": { n: "Transtorno misto ansioso e depressivo", g: "Transtornos mentais e comportamentais", k: "F" },
  "F43": { n: "Reações ao estresse grave e transtornos de adaptação", g: "Transtornos mentais e comportamentais", k: "F" },
  "F43.0": { n: "Reação aguda ao estresse", g: "Transtornos mentais e comportamentais", k: "F" },
  "F43.1": { n: "Estado de estresse pós-traumático (TEPT)", g: "Transtornos mentais e comportamentais", k: "F" },
  "F43.2": { n: "Transtornos de adaptação", g: "Transtornos mentais e comportamentais", k: "F" },
  "G43": { n: "Enxaqueca", g: "Doenças do sistema nervoso", k: "G" },
  "G44": { n: "Outras síndromes de algias cefálicas (cefaleia tensional)", g: "Doenças do sistema nervoso", k: "G" },
  "G56": { n: "Mononeuropatias dos membros superiores", g: "Doenças do sistema nervoso", k: "G" },
  "G56.0": { n: "Síndrome do túnel do carpo", g: "Doenças do sistema nervoso", k: "G" },
  "I10": { n: "Hipertensão essencial (primária)", g: "Doenças do aparelho circulatório", k: "I" },
  "I20": { n: "Angina pectoris", g: "Doenças do aparelho circulatório", k: "I" },
  "I21": { n: "Infarto agudo do miocárdio", g: "Doenças do aparelho circulatório", k: "I" },
  "I64": { n: "Acidente vascular cerebral (AVC)", g: "Doenças do aparelho circulatório", k: "I" },
  "J06": { n: "Infecções agudas das vias aéreas superiores", g: "Doenças do aparelho respiratório", k: "J" },
  "J45": { n: "Asma", g: "Doenças do aparelho respiratório", k: "J" },
  "M50": { n: "Transtornos dos discos cervicais", g: "Doenças do sistema osteomuscular", k: "M" },
  "M51": { n: "Transtornos de outros discos intervertebrais (hérnia de disco)", g: "Doenças do sistema osteomuscular", k: "M" },
  "M54": { n: "Dorsalgia", g: "Doenças do sistema osteomuscular", k: "M" },
  "M54.1": { n: "Radiculopatia", g: "Doenças do sistema osteomuscular", k: "M" },
  "M54.2": { n: "Cervicalgia", g: "Doenças do sistema osteomuscular", k: "M" },
  "M54.4": { n: "Lumbago com ciática (lombociatalgia)", g: "Doenças do sistema osteomuscular", k: "M" },
  "M54.5": { n: "Dor lombar baixa (lombalgia)", g: "Doenças do sistema osteomuscular", k: "M" },
  "M65": { n: "Sinovite e tenossinovite", g: "Doenças do sistema osteomuscular", k: "M" },
  "M65.4": { n: "Tenossinovite estilóide radial (De Quervain)", g: "Doenças do sistema osteomuscular", k: "M" },
  "M75": { n: "Lesões do ombro", g: "Doenças do sistema osteomuscular", k: "M" },
  "M75.1": { n: "Síndrome do manguito rotador", g: "Doenças do sistema osteomuscular", k: "M" },
  "M75.2": { n: "Tendinite bicipital", g: "Doenças do sistema osteomuscular", k: "M" },
  "M77": { n: "Outras entesopatias (epicondilite lateral/medial)", g: "Doenças do sistema osteomuscular", k: "M" },
  "M79": { n: "Outros transtornos dos tecidos moles (fibromialgia)", g: "Doenças do sistema osteomuscular", k: "M" },
  "S93": { n: "Luxação, entorse e distensão do tornozelo e do pé", g: "Lesões e traumatismos", k: "S" },
  "Z73": { n: "Problemas relacionados com a organização do modo de vida", g: "Fatores que influenciam o estado de saúde", k: "Z" },
  "Z73.0": { n: "Esgotamento (Burnout)", g: "Fatores que influenciam o estado de saúde", k: "Z" }
};

// Inicializa a biblioteca previamente com a base essencial para resposta imediata offline
let cidLibrary = Object.keys(CID_CATEGORIES).map(code => {
  const cat = CID_CATEGORIES[code];
  return {
    c: code,
    n: cat.n,
    g: cat.g,
    k: cat.k || code[0],
    q: cidFamilyFallback(code).q
  };
});

function normalizeCID(v){return String(v||"").trim().toUpperCase().replace(/\s+/g,"")}

function cidFamilyFallback(code){
  const c = normalizeCID(code);
  const k = c ? c[0] : "";
  const map = {
    F:{g:"F — transtornos mentais e comportamentais",q:["Caracterizar sintomas, evolução e tratamento.","Descrever estado mental atual e funcionalidade.","Registrar impacto concreto nas atividades essenciais do cargo.","Explorar fatores psicossociais/ocupacionais relevantes quando pertinentes.","Não inferir incapacidade ou nexo apenas pelo CID."]},
    M:{g:"M — doenças do sistema osteomuscular",q:["Caracterizar dor, função e evolução.","Documentar achados do exame físico.","Relacionar limitações observadas às exigências reais do cargo.","Registrar tratamento e resposta.","Evitar concluir incapacidade apenas pelo código."]},
    G:{g:"G — doenças do sistema nervoso",q:["Caracterizar sintomas neurológicos e evolução.","Documentar achados funcionais do exame.","Avaliar impacto nas tarefas essenciais.","Registrar tratamento e resposta.","Não concluir incapacidade pelo CID isoladamente."]},
    I:{g:"I — doenças do aparelho circulatório",q:["Registrar controle clínico e tratamento.","Investigar sintomas e complicações relevantes.","Avaliar exigências do cargo em relação aos achados clínicos.","Documentar funcionalidade atual.","Não concluir incapacidade pelo CID isoladamente."]},
    J:{g:"J — doenças do aparelho respiratório",q:["Caracterizar sintomas, crises e evolução.","Investigar tolerância ao esforço e exposições relevantes.","Registrar tratamento e resposta.","Relacionar achados às demandas do cargo.","Não concluir incapacidade pelo CID isoladamente."]},
    E:{g:"E — doenças endócrinas, nutricionais e metabólicas",q:["Registrar controle e tratamento.","Investigar complicações relevantes.","Avaliar necessidades funcionais relacionadas à atividade.","Documentar repercussão atual.","Não concluir incapacidade pelo CID isoladamente."]},
    Z:{g:"Z — fatores que influenciam o estado de saúde",q:["Caracterizar o fator/contexto que motivou o registro.","Documentar história clínica e ocupacional.","Avaliar funcionalidade atual.","Explorar contexto de trabalho quando pertinente.","Não presumir nexo causal."]}
  };
  const res = map[k] || {g:"CID-10",q:["Confirmar o diagnóstico conforme documento médico.","Caracterizar sintomas, evolução e tratamento.","Documentar achados objetivos e limitações funcionais.","Relacionar funcionalidade às exigências reais do cargo.","Não concluir incapacidade, nexo ou parecer apenas pelo CID."]};
  return {
    c: c || "CID",
    k: k,
    n: CID_CATEGORIES[c]?.n || "",
    g: CID_CATEGORIES[c]?.g || res.g,
    q: res.q
  };
}

function findCID(code){
  const raw = String(code || "").trim();
  if (!raw) return null;
  const c = normalizeCID(raw);
  if (!c) return null;
  const cNoDot = c.replace(/\./g, "");
  let exact = cidLibrary.find(x => x.c.toUpperCase() === c || x.c.toUpperCase().replace(/\./g, "") === cNoDot);
  if (exact) return exact;
  if (!c.includes(".") && c.length >= 4) {
    const withDot = c.slice(0, 3) + "." + c.slice(3);
    exact = cidLibrary.find(x => x.c.toUpperCase() === withDot);
    if (exact) return exact;
  }
  if (CID_CATEGORIES[c]) {
    const fb = cidFamilyFallback(c);
    return { c: c, n: CID_CATEGORIES[c].n, g: CID_CATEGORIES[c].g || fb.g, k: CID_CATEGORIES[c].k || c[0], q: fb.q };
  }
  if (CID_CATEGORIES[cNoDot]) {
    const fb = cidFamilyFallback(cNoDot);
    return { c: cNoDot, n: CID_CATEGORIES[cNoDot].n, g: CID_CATEGORIES[cNoDot].g || fb.g, k: CID_CATEGORIES[cNoDot].k || cNoDot[0], q: fb.q };
  }
  const cat3 = c.slice(0, 3);
  const starts = cidLibrary.find(x => x.c.toUpperCase().startsWith(cat3) || x.c.toUpperCase().replace(/\./g, "").startsWith(cat3));
  if (starts) {
    const catName = CID_CATEGORIES[cat3]?.n;
    if (catName) {
      return { c: c, n: catName, g: starts.g, k: starts.k, q: starts.q };
    }
    return starts;
  }
  return null;
}

function searchCIDs(query, limit = 12) {
  const q = String(query || "").trim();
  if (!q) return [];
  const qNorm = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const qClean = qNorm.replace(/\s+/g, "");
  const qNoDot = qClean.replace(/\./g, "");
  const exacts = [], prefix = [], matches = [];
  for (let i = 0; i < cidLibrary.length; i++) {
    const item = cidLibrary[i];
    const cUpper = item.c.toUpperCase();
    const cNoDot = cUpper.replace(/\./g, "");
    if (cUpper === qClean || cNoDot === qNoDot) {
      exacts.push(item);
    } else if (cUpper.startsWith(qClean) || cNoDot.startsWith(qNoDot)) {
      prefix.push(item);
    } else if (item._norm && item._norm.includes(qNorm)) {
      matches.push(item);
    }
    if (exacts.length + prefix.length + matches.length >= limit * 2) break;
  }
  return [...exacts, ...prefix, ...matches].slice(0, limit);
}

function discardAIJustificativa() {
    const out = document.getElementById("aiJustificativaOutput");
    if (out) out.style.display = "none";
    document.getElementById("aiOutput").textContent = "";
    
    aiLastResult = null;
    invalidateAICache(); // Limpa o cache para forçar a IA a pensar de novo na próxima chamada
    
    toast("Sugestão descartada. Clique em 'Rascunhar justificativa' para gerar outra.");
}

// Carrega o CSV completo e mescla com a base de categorias
async function loadCIDs(){
  cidLoadStatus={status:"loading",count:cidLibrary.length,detail:"Carregando base oficial de CIDs..."};
  const url = location.protocol === "file:" ? `${API_FALLBACK}/cid10_saude_ocupacional_afastamentos.csv` : "/cid10_saude_ocupacional_afastamentos.csv";
  try{
    const response = await fetch(url, {cache:"default"});
    if(!response.ok) throw new Error(`HTTP ${response.status}`);
    const csvText = (await response.text()).replace(/^\uFEFF/,"");
    const rows = parseCSV(csvText);
    if(!rows.length) throw new Error("CSV vazio ou sem registros.");
    const headers = rows[0].map(normalizeHeader);
    const idxCode = findHeader(headers,["codigo_cid","codigo","cid","code"]);
    const idxName = findHeader(headers,["nome_doenca","nome","descricao","descrição","disease"]);
    const idxGroup = findHeader(headers,["grupo_doenca","grupo","group"]);
    const ci = idxCode>=0?idxCode:0, ni = idxName>=0?idxName:1;
    
    const existing = new Set();
    const merged = [];
    for(let i=1;i<rows.length;i++){
      const row = rows[i]; if(!row||row.every(v=>!String(v??"").trim())) continue;
      const code = String(row[ci]??"").trim(), name = String(row[ni]??"").trim();
      if(!code&&!name) continue;
      const group = idxGroup>=0?String(row[idxGroup]??"").trim():"", fb = cidFamilyFallback(code);
      const rawNorm = (code.replace(/\./g,"") + " " + code + " " + name).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
      merged.push({c:code,n:name||"Descrição não informada",g:group||fb.g,k:normalizeCID(code).charAt(0),q:fb.q,_norm:rawNorm});
      existing.add(code.toUpperCase());
    }
    
    // Assegura que categorias chave sem ponto também estejam presentes para buscas rápidas
    Object.keys(CID_CATEGORIES).forEach(code => {
      if(!existing.has(code.toUpperCase())){
        const cat = CID_CATEGORIES[code];
        const fb = cidFamilyFallback(code);
        const rawNorm = (code.replace(/\./g,"") + " " + code + " " + cat.n).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
        merged.push({c:code,n:cat.n,g:cat.g||fb.g,k:cat.k||code[0],q:fb.q,_norm:rawNorm});
      }
    });
    
    merged.sort((a,b)=>a.c.localeCompare(b.c,"pt-BR",{numeric:true}));
    cidLibrary = merged;
    cidLoadStatus = {status:"ok",count:cidLibrary.length,detail:"Base oficial carregada"};
    updateCsvDiagnostic?.();
    if($("cid") && $("cid").value) renderCIDAssist(findCID($("cid").value)||null);
  }catch(error){
    console.error("Falha ao carregar CSV CID:",error);
    cidLoadStatus={status:"fallback",count:cidLibrary.length,detail:error?.message||"Modo local"};
    updateCsvDiagnostic?.();
  }
}
// Dispara o carregamento em paralelo imediatamente
loadCIDs().catch(()=>{});

function normalizeHeader(v){return String(v??"").replace(/^\uFEFF/,"").trim().toLowerCase();}
function findHeader(headers,candidates){for(const c of candidates){const i=headers.indexOf(c.toLowerCase());if(i>=0)return i;}return -1;}
function parseCSV(text){
  const rows=[];let row=[],field="",inQuotes=false;const s=String(text??"");
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(inQuotes){
      if(ch==='"'){if(s[i+1]==='"'){field+='"';i++;}else inQuotes=false;}else field+=ch;
    }else{
      if(ch==='"')inQuotes=true;
      else if(ch===','||ch===';'){row.push(field);field="";}
      else if(ch==='\r'||ch==='\n'){
        if(ch==='\r'&&s[i+1]==='\n')i++;
        row.push(field);field="";if(row.some(v=>String(v??"").trim()!==""))rows.push(row);row=[];
      }else field+=ch;
    }
  }
  if(inQuotes)throw new Error("CSV contém aspas não fechadas.");
  if(field.length||row.length){row.push(field);if(row.some(v=>String(v??"").trim()!==""))rows.push(row);}
  return rows;
}

function renderCIDAssist(entry){
  const inputCode = $("cid") ? $("cid").value : "";
  const data = entry || cidFamilyFallback(inputCode);
  if(!data) return;
  const currentCode = data.c || normalizeCID(inputCode) || "CID";
  const currentName = data.n || CID_CATEGORIES[currentCode]?.n || "Apoio de preenchimento por família de CID";
  
  $("cidAssistCode").textContent = currentCode;
  $("cidAssistName").textContent = currentName;
  $("cidAssistGroup").textContent = data.g || "CID-10";
  
  const quick = data.k==="F"
    ?"Sugestão de foco: estado mental atual, evolução temporal, tratamento, funcionalidade e relação entre sintomas e tarefas essenciais do cargo."
    :data.k==="M"
    ?"Sugestão de foco: função, dor, achados objetivos do exame físico, movimentos relevantes e exigências físicas reais do cargo."
    :data.k==="G"
    ?"Sugestão de foco: sintomas neurológicos, achados funcionais objetivos, tolerância e impacto nas tarefas essenciais."
    :data.k==="I"
    ?"Sugestão de foco: controle clínico, tratamento em curso, resposta terapêutica e esforço cardiovascular exigido no cargo."
    :data.k==="J"
    ?"Sugestão de foco: sintomas respiratórios, crises, tolerância ao esforço e eventuais agentes ocupacionais inalatórios."
    :data.k==="Z"
    ?"Sugestão de foco: contexto que motivou o atendimento, funcionalidade real e histórico clínico-ocupacional."
    :"Sugestão de foco: evolução clínica, tratamento, funcionalidade e exigências reais da atividade laboral.";
  $("cidQuick").textContent = quick;
  
  const cards = [
    ["Evolução clínica", data.q.slice(0,2), "sintomas", "Sintomas (Etapa 2)"],
    ["Tratamento e documentação", data.q.slice(2,3).length ? data.q.slice(2,3) : ["Registrar tratamento, exames/relatórios relevantes e resposta clínica."], "observacoes", "Atestado (Etapa 4)"],
    ["Capacidade funcional / trabalho", data.q.slice(3).length ? data.q.slice(3) : ["Descrever limitações funcionais concretas e relacioná-las às tarefas essenciais do cargo."], "limitacoes", "Limitações (Etapa 6)"],
    ["Nexo / contexto ocupacional", ["Considerar história clínica e ocupacional, organização e ambiente de trabalho, exposições e outros fatores pertinentes quando houver suspeita de relação com o trabalho."], "justificativa", "Justificativa (Etapa 8)"]
  ];
  
  $("cidCards").innerHTML = cards.map(([t,items,target,targetLabel]) => `
    <div class="cid-card">
      <h5>${esc(t)}</h5>
      <ul>${items.map(x=>`
        <li>
          <span class="cid-item-text">${esc(x)}</span>
          <button type="button" class="cid-item-btn" onclick="insertCIDText('${target}','${esc(x).replace(/'/g, "\\'")}')" title="Inserir no campo ${targetLabel}">+ Inserir</button>
        </li>
      `).join("")}</ul>
    </div>
  `).join("");
  $("cidAssist").classList.add("show");
}

function renderCIDSuggestions(value){
  const box = $("cidSuggestions");
  if(!box) return;
  const q = String(value || "").trim();
  if(!q){ box.classList.remove("show"); box.innerHTML=""; return; }
  const results = searchCIDs(q, 12);
  if(!results.length){ box.classList.remove("show"); box.innerHTML=""; return; }
  box.innerHTML = results.map(x => `
    <button type="button" class="cid-option" data-cid-code="${esc(x.c)}">
      <span class="cid-code">${esc(x.c)}</span>
      <span>
        <div class="cid-name">${esc(x.n)}</div>
        <div class="cid-group">${esc(x.g)}</div>
      </span>
    </button>
  `).join("");
  box.classList.add("show");
}

function onCidInput(value){
  renderCIDSuggestions(value);
  const exact = findCID(value);
  if(exact) {
    renderCIDAssist(exact);
    const rotulo = `${exact.c} — ${exact.n}`;
    const oldDoenca = String(state.aux?.doencaMotivo || state.doencaMotivo || $("doencaMotivo")?.value || "").trim();
    const isOldCID = /^[A-Z]\d{2}(\.\d+)?\s*[—–-]/i.test(oldDoenca);
    if((!oldDoenca || oldDoenca === "Conforme queixa relatada" || isOldCID || !oldDoenca.toUpperCase().startsWith(exact.c.toUpperCase())) && exact.n && !exact.n.includes("Apoio")){
      $("doencaMotivo").value = rotulo;
      state.doencaMotivo = rotulo;
      if(!state.aux) state.aux = {};
      state.aux.doencaMotivo = rotulo;
    }
  } else if(normalizeCID(value).length >= 1) {
    renderCIDAssist(null);
  } else {
    $("cidAssist")?.classList.remove("show");
  }
  state.cid = value;
  if(!state.aux) state.aux = {};
  state.aux.cid = value;
  autoSave();
}

async function deleteAtendimento() {
    if (isFinalizedReadOnly()) {
        toast("Atendimentos finalizados não podem ser excluídos por aqui. Use a Gestão.");
        return;
    }
    
    if (!(await confirm("Tem certeza que deseja excluir este atendimento? Ele será arquivado e fechado."))) { return; }
    
    const btn = document.querySelector('button[onclick="deleteAtendimento()"]');
    if(btn) { btn.disabled = true; btn.textContent = "Excluindo..."; }
    
    // Aborta salvamentos automáticos pendentes (Evita o erro PUT 409)
    clearTimeout(window.__saveTimer);
    clearTimeout(window.__serverSaveTimer);
    
    try {
        const idToArchive = state.__serverId || state.atendimento;
        if (idToArchive) {
            const res = await AmbientalAuth.authFetch(`${getApiBase()}/api/atendimentos/${encodeURIComponent(idToArchive)}`, {
                method: 'DELETE',
                headers: { 'Accept': 'application/json' }
            });
            const body = await res.json().catch(()=>null);
            if (!res.ok && res.status !== 404) {
                throw new Error(body?.error?.message || body?.message || `Não foi possível arquivar o atendimento (${res.status}).`);
            }
        }
        
        // Remove backups locais do atendimento após o arquivamento no servidor.
        const keysToRemove = [state.atendimento, state.__serverId].filter(Boolean).map(String);
        for (const k of keysToRemove) {
            await window.AmbientalUtils?.DraftStore?.remove?.(`atendimento:${k}`);
        }
        window.AmbientalUtils?.legacyStorage?.remove?.("ambiental_lts_v2");
        window.AmbientalUtils?.legacyStorage?.remove?.("ambiental_lts_v1");
        
        // Limpa também do REGISTRY_KEY (ambiental_atendimentos_v1) e caches de gestão
        try {
            const raw = localStorage.getItem("ambiental_atendimentos_v1");
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    const filtered = parsed.filter(item => !keysToRemove.includes(String(item?.atendimento || item?.id || '')));
                    localStorage.setItem("ambiental_atendimentos_v1", JSON.stringify(filtered));
                } else if (parsed && typeof parsed === 'object') {
                    keysToRemove.forEach(k => delete parsed[k]);
                    Object.keys(parsed).forEach(k => {
                        const item = parsed[k];
                        if (keysToRemove.includes(String(item?.atendimento || item?.id || k || ''))) {
                            delete parsed[k];
                        }
                    });
                    localStorage.setItem("ambiental_atendimentos_v1", JSON.stringify(parsed));
                }
            }
        } catch (_) {}
        
        try {
            sessionStorage.removeItem('ambiental.gestao.dataset_version');
            sessionStorage.removeItem('ambiental.gestao.atendimentos_cache');
            localStorage.removeItem('ambiental.gestao.atendimentos_cache');
        } catch (_) {}
        
        toast("Atendimento excluído com sucesso!");
        
        // Redireciona para a central ou portal médico após o arquivamento
        setTimeout(() => { openManagement(); }, 1200);
        
    } catch (e) {
        toast(e.message || "Erro ao excluir o atendimento.");
        if(btn) { btn.disabled = false; btn.textContent = "Excluir"; }
    }
}

function isGenericCIDLabel(txt) {
  if (!txt || typeof txt !== "string") return false;
  const t = txt.trim();
  if (state?.isAcompanhante || state?.aux?.isAcompanhante || t.toLowerCase().includes("199") || t.toLowerCase().includes("acompanh") || t.includes(".") || t.length > 70) return false;
  return /^[A-Z]\d{2}(\.\d+)?\s*[\u2014\u2013\-]\s*[A-Za-z\u00C0-\u00FF\s]+$/i.test(t);
}

function selectCID(code){
  const found = findCID(code);
  const cleanCode = code || "";
  $("cid").value = cleanCode;
  $("cidSuggestions").classList.remove("show");
  renderCIDAssist(found);
  
  state.cid = cleanCode;
  if (!state.aux) state.aux = {};
  state.aux.cid = cleanCode;
  
  if (found && found.n && !found.n.includes("Apoio")) {
    const rotulo = `${found.c} — ${found.n}`;
    const oldDoenca = String(state.aux?.doencaMotivo || state.doencaMotivo || $("doencaMotivo")?.value || "").trim();
    if (!oldDoenca || oldDoenca === "Conforme queixa relatada" || isGenericCIDLabel(oldDoenca)) {
      $("doencaMotivo").value = rotulo;
      state.doencaMotivo = rotulo;
      state.aux.doencaMotivo = rotulo;
    }
  }
  
  autoSave();
  toast(`CID ${cleanCode}${found?.n ? ' (' + found.n + ')' : ''} selecionado.`);
}

function openOfficialCID(){
  window.open("https://terminologia.saude.gov.br/fhir/CodeSystem-BRCID10.html","_blank","noopener,noreferrer");
}

function insertCIDText(target, customText = null){
  const rawCode = $("cid") ? $("cid").value : "";
  const code = normalizeCID(rawCode);
  const entry = findCID(code);
  const data = entry || cidFamilyFallback(code);
  const nomeDoenca = entry?.n || CID_CATEGORIES[code]?.n || "";
  const rotuloDoenca = nomeDoenca && !nomeDoenca.includes("Apoio") ? `${code} — ${nomeDoenca}` : (code || "CID");
  
  if (target === "doenca") {
    if (!code) {
      toast("Informe um código de CID primeiro.");
      return;
    }
    const val = rotuloDoenca;
    $("doencaMotivo").value = val;
    state.doencaMotivo = val;
    if (!state.aux) state.aux = {};
    state.aux.doencaMotivo = val;
    autoSave();
    toast(`Doença motivadora preenchida: ${val}`);
    return;
  }
  
  let text = customText || "";
  if (!text) {
    if (target === "observacoes") {
      const qTrat = data.q && data.q[2] ? data.q[2] : "Registrar tratamento, relatórios médicos apresentados e resposta clínica.";
      text = `[Apoio CID ${rotuloDoenca}]: ${qTrat} Descrever dados objetivos do atestado/relatório médico apresentado.`;
    } else if (target === "sintomas") {
      const qEvol = (data.q || []).slice(0, 2).join(" ");
      text = `Roteiro de sintomas (${rotuloDoenca}): ${qEvol || "Caracterizar sintomas, evolução, intensidade, fatores de piora/melhora e tratamento em curso."}`;
    } else if (target === "limitacoes") {
      const qLim = (data.q || []).slice(3).join(" ");
      text = `Roteiro de limitações (${rotuloDoenca}): ${qLim || "Registrar limitações funcionais concretas e relacioná-las às tarefas essenciais e exigências reais do cargo."}`;
    } else if (target === "justificativa") {
      text = `Fundamentação técnica (${rotuloDoenca}): Analisar nexo, correlação entre sintomas e atividade do cargo, consistência dos documentos médicos e capacidade laborativa observada. Não presumir incapacidade apenas pelo diagnóstico.`;
    }
  }
  
  if (target === "observacoes") {
    const el = $("obsDocumentos");
    if (el) el.value = (el.value ? el.value.trim() + "\n\n" : "") + text;
    toast("Roteiro inserido nas observações do atestado (Etapa 4)!");
  } else if (target === "sintomas") {
    const el = $("sintomasLimitacao");
    if (el) el.value = (el.value ? el.value.trim() + "\n\n" : "") + text;
    toast("Roteiro inserido em Sintomas / Queixa (Etapa 2)!");
  } else if (target === "limitacoes") {
    setRadio("limitacaoFuncional", "Sim");
    toggleLimitacao1();
    const el = $("descLimitacao");
    if (el) el.value = (el.value ? el.value.trim() + "\n\n" : "") + text;
    toast("Roteiro inserido em Limitações Funcionais (Etapa 6)!");
  } else if (target === "justificativa") {
    const el = $("justificativa");
    if (el) el.value = (el.value ? el.value.trim() + "\n\n" : "") + text;
    toast("Lembrete inserido na Justificativa (Etapa 8)!");
  }
  
  autoSave();
}
document.addEventListener("click",(e)=>{
  if(!e.target.closest(".cid-wrap")){
    const box=$("cidSuggestions"); if(box)box.classList.remove("show");
  }
});

/* =========================================================
   IA — SUGESTÃO PONTUAL DE JUSTIFICATIVA
   ========================================================= */
let aiController=null,aiLastResult=null,aiLastAction="",aiInFlight=false,aiClientCache=new Map();
function setAIState(text,kind=""){const el=$("aiState");if(el){el.className=`ai-state ${kind}`;el.textContent=text;}}
function stableHash(value){let str="";try{const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.keys(v).sort().reduce((o,k)=>(o[k]=stable(v[k]),o),{}):v;str=JSON.stringify(stable(value));}catch{str=String(value)}let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h+=(h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24);}return (h>>>0).toString(16);}
function cleanJustificativaText(text) {
  let t = String(text || "").trim();
  if (!t) return "";
  t = t.replace(/\bPaciente\b/g, "Servidor")
       .replace(/\bpaciente\b/g, "servidor")
       .replace(/\bPacientes\b/g, "Servidores")
       .replace(/\bpacientes\b/g, "servidores");
  t = t.replace(/[\s\.\,]*\b(?:Concedo|concedo|Concedido[s]?|concedido[s]?)\s+\d+\s+dias?\s+de\s+afastamento[^\.\n\r]*[\.\,]?/g, ".");
  t = t.replace(/[\s\.\,]*\btempo\s+este\s+considerado\s+suficiente\s+para\s+(?:o\s+)?restabelecimento\s+da\s+capacidade\s+laborativa[^\.\n\r]*[\.\,]?/gi, ".");
  t = t.replace(/[\s\.\,]*\ba\s+contar\s+da\s+data\s+de\s+in[íi]cio\s+dos\s+sintomas[^\.\n\r]*[\.\,]?/gi, ".");
  t = t.replace(/\bCID\s+([A-Z]\d{2}(?:\.\d+)?)\s*\(\s*([A-Z]\d{2}(?:\.\d+)?)\s*[—–-]\s*([^\)]+)\)/gi, (m, c1, c2, d2) => {
    const c1Clean = c1.toUpperCase().replace(/\./g, "");
    const c2Clean = c2.toUpperCase().replace(/\./g, "");
    if (c1Clean === c2Clean) return `CID ${c1} — ${d2.trim()}`;
    const info1 = findCID(c1);
    if (info1 && info1.n && !info1.n.includes("Apoio")) return `CID ${c1} — ${info1.n}`;
    return `CID ${c1}`;
  });
  t = t.replace(/\bCID\s+([A-Z]\d{2}(?:\.\d+)?)\s*[—–-]\s*([A-Z]\d{2}(?:\.\d+)?)\s*[—–-]\s*([^,\.\n]+)/gi, (m, c1, c2, d2) => {
    const c1Clean = c1.toUpperCase().replace(/\./g, "");
    const c2Clean = c2.toUpperCase().replace(/\./g, "");
    if (c1Clean === c2Clean) return `CID ${c1} — ${d2.trim()}`;
    const info1 = findCID(c1);
    if (info1 && info1.n && !info1.n.includes("Apoio")) return `CID ${c1} — ${info1.n}`;
    return `CID ${c1}`;
  });
  t = t.replace(/\s*,\s*\./g, ".").replace(/\.{2,}/g, ".").replace(/[ \t]{2,}/g, " ").trim();
  t = t.replace(/^[\s\.\,]+/, "").trim();
  if (t && !/[.!?]$/.test(t)) t += ".";
  return t;
}

function renderAIResult(result,target="aiOutput"){
  const box=$(target),out=$("aiJustificativaOutput");
  if(!box)return;
  const rawText=String(result?.justificativa||"").trim();
  const text=cleanJustificativaText(rawText);
  box.textContent=text||"A IA não retornou uma sugestão válida.";
  if(out)out.style.display=text?"block":"none";
}
function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
async function apiAI(path, payload, action, label, target = "aiOutput") {
  if (aiInFlight) {
    toast("Já existe uma sugestão de IA em andamento.");
    return null;
  }

  const contextHash = stableHash(payload);
  const cacheKey = `${path}:${contextHash}`;
  
  if (aiClientCache.has(cacheKey)) {
    const cached = aiClientCache.get(cacheKey);
    aiLastResult = cached;
    aiLastAction = action || "";
    renderAIResult(cached, target);
    setAIState("Sugestão reutilizada", "success");
    return cached;
  }

  aiController = new AbortController();
  aiInFlight = true;
  const timer = setTimeout(() => aiController.abort(), 45000);
  setAIState(label || "Processando contexto...", "loading");

  // --- UP VISUAL: Ativar Shimmer e Spinner ---
  const box = document.getElementById(target);
  const outBox = document.getElementById("aiJustificativaOutput");
  const aiButtons = document.querySelectorAll('.btn-ai');

  // Trava os botões e mostra o spinner
  aiButtons.forEach(btn => {
    if (!btn.dataset.originalText) btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-ai"></span> Gerando...';
    btn.classList.add('loading');
  });

  // Mostra a caixa e injeta o Shimmer (esqueleto animado)
  if (outBox) outBox.style.display = "block";
  if (box) {
    box.innerHTML = `
      <div class="skeleton-loader skeleton-title"></div>
      <div class="skeleton-loader skeleton-line-1"></div>
      <div class="skeleton-loader skeleton-line-2"></div>
      <div class="skeleton-loader skeleton-line-3"></div>
      <div class="skeleton-loader skeleton-line-4"></div>
    `;
  }
  // ------------------------------------------

  // --- Suporte a Streaming em Tempo Real (SSE) para Justificativas Periciais ---
  if (path === "/api/ai/justificativa" && window.AmbientalAPI?.ai?.justificativaStream) {
    try {
      if (box) {
        box.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
            <span class="spinner-ai" style="width:13px;height:13px;border-width:2px;border-top-color:#0284c7"></span>
            <span style="font-size:11.5px;font-weight:700;color:#0284c7;letter-spacing:0.3px">TRANSMISSÃO EM TEMPO REAL (GEMINI AI)</span>
          </div>
          <div class="streaming-text cursor-blink" id="aiStreamingOutput" style="white-space:pre-wrap;font-size:13.5px;line-height:1.6;color:#1e293b;min-height:50px"></div>
        `;
      }
      const streamContainer = document.getElementById("aiStreamingOutput");
      const fullText = await AmbientalAPI.ai.justificativaStream(payload, {
        onChunk: (chunk, acc) => {
          if (streamContainer) {
            streamContainer.textContent = acc;
          }
        }
      });
      clearTimeout(timer);
      const cleaned = typeof cleanJustificativaText === "function" ? cleanJustificativaText(fullText) : fullText;
      const d = { justificativa: cleaned, cached: false };
      aiLastResult = d;
      aiLastAction = action || "";
      aiClientCache.set(cacheKey, d);
      renderAIResult(d, target);
      setAIState("Justificativa gerada em tempo real!", "success");
      return d;
    } catch (streamErr) {
      console.warn("Falha no streaming SSE da justificativa, alternando para fallback HTTP padrão:", streamErr);
    }
  }

  try {
    const r = await AmbientalAuth.authFetch(`${getApiBase()}${path}`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json", 
        "Accept": "application/json",
        "Authorization": `Bearer ${accessToken}` 
      },
      body: JSON.stringify(payload),
      signal: aiController.signal
    });
    
    const d = await r.json().catch(() => null);
    if (!r.ok) {
      throw new Error(formatApiError(d, r.status));
    }
    
    aiLastResult = d;
    aiLastAction = action || "";
    aiClientCache.set(cacheKey, d);
    renderAIResult(d, target);
    setAIState("Sugestão pronta — revise antes de usar", "success");
    return d;

  } catch (e) {
    if (e?.name === "AbortError") toast("A geração da sugestão excedeu o tempo limite.");
    else toast(e.message || "Não foi possível gerar a sugestão.");
    
    setAIState("Falha ao gerar sugestão", "error");
    if (box) box.innerHTML = '<span style="color: #A12626;">Erro: A inteligência artificial não conseguiu processar este pedido. Tente novamente.</span>';
    return null;

  } finally {
    clearTimeout(timer);
    aiController = null;
    aiInFlight = false;
    
    // --- UP VISUAL: Restaurar Botões ---
    aiButtons.forEach(btn => {
      if (btn.dataset.originalText) btn.innerHTML = btn.dataset.originalText;
      btn.classList.remove('loading');
    });
  }
}
function getJustificativaContext(){
  const v=values();
  const limitacoes=[v.descLimitacao,v.atividadesComprometidas,v.sintomasLimitacao,v.alteracoesClinicasExames].filter(x=>String(x||"").trim()).join(" | ");
  const subtipo = state.outrosSubtipo || state.aux?.outrosSubtipo || state.aux?.areaExameClinico || "";
  const resultado = state.outrosResultado || state.aux?.outrosResultado || state.aux?.resultadoAvaliacao || "";
  
  const cidVal = String(v.cid || state.cid || "").trim();
  let doencaVal = String(v.doencaMotivo || state.doencaMotivo || "").trim();
  const foundCid = findCID(cidVal);
  if (foundCid && foundCid.n && !foundCid.n.includes("Apoio")) {
    const isOldCID = /^[A-Z]\d{2}(\.\d+)?\s*[—–-]/i.test(doencaVal);
    if (!doencaVal || doencaVal === "Conforme queixa relatada" || (isOldCID && !doencaVal.toUpperCase().startsWith(cidVal.toUpperCase()))) {
      doencaVal = `${foundCid.c} — ${foundCid.n}`;
      if ($("doencaMotivo")) $("doencaMotivo").value = doencaVal;
      if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = doencaVal;
      state.doencaMotivo = doencaVal;
      if (!state.aux) state.aux = {};
      state.aux.doencaMotivo = doencaVal;
    }
  }

  return {
    atendimento:v.atendimento,
    cargo:v.cargo,
    idade:v.idade,
    cid:cidVal,
    cids_secundarios:v.cidsSecundarios || state.cidsSecundarios || [],
    cidsSecundarios:v.cidsSecundarios || state.cidsSecundarios || [],
    doenca_motivo:doencaVal,
    queixa_duracao:v.queixaDuracao,
    tempo_funcao:v.tempoCargo,
    unidade_tempo:v.unidadeTempo,
    sintomas_limitacoes:v.sintomasLimitacao,
    medicamentos:v.medicamentos,
    condicoes:v.condicoes,
    antecedentes:v.historicoPregresso,
    historico_pregresso:v.historicoPregresso,
    documentos_complementares:v.documentosComplementares,
    exame_fisico_tipo:v.exameFisicoTipo,
    outros_subtipo:subtipo,
    outros_resultado:resultado,
    area_exame_clinico:subtipo,
    resultado_avaliacao:resultado,
    alteracoes_clinicas_exames:v.alteracoesClinicasExames,
    exame:v.exame,
    limitacoes,
    desc_limitacao:v.descLimitacao,
    atividades_comprometidas:v.atividadesComprometidas,
    capacidade:v.capacidade,
    parecer:v.parecer,
    quesitos:v.quesitos
  };
}
function invalidateAICache(){aiClientCache.clear();}
async function applyAIText(mode) {
  if(isFinalizedReadOnly()){toast("Atendimento finalizado: a sugestão pode ser analisada, mas não aplicada.");return;}
  const rawText = String(aiLastResult?.justificativa || "").trim();
  const text = cleanJustificativaText(rawText);
  if(!text)return toast("Não há sugestão de IA disponível.");
  const f=$("justificativa"),cur=f.value.trim();
  if(mode==="replace"){
    if (cur && !(await confirm("Substituir o texto atual pela sugestão da IA?"))) return;
    state._justificativa_anterior = cur;
    f.value=text;
  }else{
    state._justificativa_anterior = cur;
    f.value=cur?cur+"\n\n"+text:text;
  }
  if ($("agilJustificativa")) $("agilJustificativa").value = f.value;
  if (!state.aux) state.aux = {};
  state.aux.justificativa = f.value;
  state.justificativa = f.value;
  const btnUndo = $("btnUndoJustificativa");
  if(btnUndo) btnUndo.style.display = "inline-flex";
  invalidateAICache();autoSave();
  toast(mode==="replace"?"Justificativa substituída após confirmação.":"Sugestão adicionada abaixo do texto existente.");
}

function undoJustificativa() {
  if (state._justificativa_anterior !== undefined && state._justificativa_anterior !== null) {
    const f = $("justificativa");
    const current = f.value;
    f.value = state._justificativa_anterior;
    if ($("agilJustificativa")) $("agilJustificativa").value = f.value;
    if (!state.aux) state.aux = {};
    state.aux.justificativa = f.value;
    state.justificativa = f.value;
    state._justificativa_anterior = current;
    autoSave();
    toast("Texto anterior da justificativa restaurado.");
  }
}
async function gerarJustificativaIA(){return apiAI("/api/ai/justificativa",getJustificativaContext(),"justificativa","Gerando justificativa...");}
async function verSugestaoJustificativaIA(){go(8);return gerarJustificativaIA();}
async function gerarJustificativaAgilIA(){
  if (aiInFlight) {
    toast("Já existe uma geração de IA em andamento para este cadastro. Aguarde a conclusão.");
    return;
  }
  if (state.exameFisicoTipo === "Outros" && state.outrosResultado === "Alterado") {
    const cidVal = state.cid || state.aux?.cid || $("cid")?.value || $("agilCid")?.value || "";
    const cidInfo = typeof findCID === "function" ? findCID(cidVal) : null;
    const cidNome = cidInfo?.n || "patologia em tratamento";
    const cargoNome = state.aux?.cargo || state.cargo || $("cargo")?.value || $("agilCargo")?.value || "servidor";
    const curDesc = String(state.descLimitacao || state.aux?.descLimitacao || "").trim();
    const isOldLimitacao = curDesc.startsWith("Limitações funcionais decorrentes do quadro clínico");
    if (!curDesc || isOldLimitacao) {
      const limitacaoCid = `Limitações funcionais decorrentes do quadro clínico (${cidVal ? cidVal + ' - ' : ''}${cidNome}), com redução temporária do rendimento e necessidade de repouso/adaptação funcional para as atividades do cargo de ${cargoNome}.`;
      state.descLimitacao = limitacaoCid;
      if (!state.aux) state.aux = {};
      state.aux.descLimitacao = limitacaoCid;
      if ($("descLimitacao")) $("descLimitacao").value = limitacaoCid;
      if (!state.aux.sintomasLimitacao || state.aux.sintomasLimitacao.startsWith("Limitações funcionais decorrentes")) {
        state.aux.sintomasLimitacao = limitacaoCid;
        state.sintomasLimitacao = limitacaoCid;
      }
    }
  }
  syncAgilToExtended();
  const btn = $("btnAgilJustificativaIA");
  const oldText = btn ? btn.innerHTML : "✨ Gerar Justificativa com IA";
  if (btn) { btn.disabled = true; btn.innerHTML = "<span>⏳</span> Gerando..."; }
  try {
    const res = await apiAI("/api/ai/justificativa", getJustificativaContext(), "justificativa", "Gerando justificativa...");
    if (res && res.justificativa) {
      const text = cleanJustificativaText(res.justificativa);
      if ($("agilJustificativa")) $("agilJustificativa").value = text;
      if ($("justificativa")) $("justificativa").value = text;
      if (!state.aux) state.aux = {};
      state.aux.justificativa = text;
      state.justificativa = text;
      autoSave();
      toast("Justificativa sugerida pela IA aplicada com sucesso!");
    }
  } catch (err) {
    toast(err?.message || "Erro ao gerar justificativa com IA.");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldText; }
  }
}
const EXAME_FISICO_OPTIONS=["Exame Físico Geral","Tecido celular subcutâneo","Pele e Fâneros","Aparelho Circulatório","Aparelho Respiratório","Aparelho Hemolinfopoiético","Aparelho Digestivo","Aparelho Genitourinário","Aparelho Osteomuscular e Tecido Conjutivo","Aparelho Endócrino","Sistema Nervoso","Órgãos dos Sentidos","Exame Mental","Outros"];
function renderFillSuggestion(result){
  const box=$("reviewFillOutput");if(!box)return;
  const s=result?.sugestoes_preenchimento||{}; const q=Array.isArray(result?.quesitos_sugeridos)?result.quesitos_sugeridos:[];
  const rows=[
    ["Queixa e duração",s.queixa_e_duracao],
    ["Antecedentes mórbidos",s.antecedentes_morbidos],
    ["Exame físico/mental",s.exame_fisico_mental],
    ["Alterações clínicas / exames",s.alteracoes_clinicas_exames],
    ["Limitações físicas/mentais",s.limitacoes_fisicas_mentais],
    ["Justificativa Parecer Final",s.justificativa_parecer_final]
  ].filter(r=>String(r[1]||"").trim());
  const docs=Array.isArray(s.atestado_relatorio_exames)?s.atestado_relatorio_exames:[];
  const qs=Array.isArray(result?.quesitos_sugeridos)?result.quesitos_sugeridos:[];
  box.innerHTML=`<div class="fill-suggestion review-ai-fill"><h4>Preenchimento assistido — revisão humana obrigatória</h4>${rows.map(r=>`<div class="suggestion-row"><div class="suggestion-label">${esc(r[0])}</div><div class="suggestion-value">${esc(r[1])}</div></div>`).join("")}${docs.length?`<div class="suggestion-row"><div class="suggestion-label">Documentos / exames</div><div class="suggestion-value">${docs.map(d=>esc([d.tipo,d.data,d.resultado].filter(Boolean).join(" — "))).join("<br>")}</div></div>`:""}${qs.length?`<div class="suggestion-row"><div class="suggestion-label">Quesitos sugeridos</div><div class="suggestion-value">${qs.map(q=>`Q${esc(q.numero||"")}: ${esc(q.resposta||"—")}${q.justificativa?` — ${esc(q.justificativa)}`:""}`).join("<br>")}</div></div>`:""}<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-outline" type="button" onclick="applyFillSuggestions()">Aplicar sugestões aos campos vazios</button><button class="btn btn-outline" type="button" onclick='$("reviewFillOutput").innerHTML=""'>Descartar</button></div></div>`;
  window.__aiFillResult=result;
}
async function applyFillSuggestions(){
  if(isFinalizedReadOnly()){toast("Atendimento finalizado: sugestões não podem ser aplicadas sem reabertura.");return;}
  const r=window.__aiFillResult||{}; const s=r.sugestoes_preenchimento||{};
  if(!confirm("Aplicar somente sugestões da IA aos campos vazios? Os dados já preenchidos não serão substituídos."))return;
  if($("queixaDuracao")&&!$("queixaDuracao").value.trim()&&s.queixa_e_duracao)$("queixaDuracao").value=s.queixa_e_duracao;
  if(!$("historicoPregresso").value.trim()&&s.antecedentes_morbidos)$("historicoPregresso").value=s.antecedentes_morbidos;
  if(!$("exameFisicoTipo").value.trim()&&s.exame_fisico_mental)$("exameFisicoTipo").value=s.exame_fisico_mental;
  if(!$("alteracoesClinicasExames").value.trim()&&s.alteracoes_clinicas_exames)$("alteracoesClinicasExames").value=s.alteracoes_clinicas_exames;
  if(!$("descLimitacao").value.trim()&&s.limitacoes_fisicas_mentais)$("descLimitacao").value=s.limitacoes_fisicas_mentais;
  if(!$("justificativa").value.trim()&&s.justificativa_parecer_final)$("justificativa").value=s.justificativa_parecer_final;
  if (!(await confirm("Aplicar somente sugestões da IA aos campos vazios?"))) return;
}
async function sugerirPreenchimentoIA(){
  const c=getFormContext(); const r=await apiAI("/api/ai/preenchimento",c,"preenchimento","Revisando e sugerindo preenchimento..."); if(r){renderFillSuggestion(r);setAIState("Revisão assistida concluída",r?.nivel_atencao==="baixo"?"success":"attention");} return r;
}
function renderFinalReportAI(result){
  const box=$("reviewFillOutput"); if(!box)return;
  const docs=Array.isArray(result?.atestado_relatorio_exames)?result.atestado_relatorio_exames:[];
  const qs=Array.isArray(result?.quesitos_sugeridos)?result.quesitos_sugeridos.slice(0,3):[];
  const rows=[
    ["Queixa e duração",result?.queixa_e_duracao],
    ["Antecedentes mórbidos",result?.antecedentes_morbidos],
    ["Exame físico / mental",result?.exame_fisico_mental],
    ["Alterações clínicas / exames",result?.alteracoes_clinicas_exames],
    ["Limitações físicas / mentais",result?.limitacoes_fisicas_mentais],
    ["Justificativa Parecer Final",result?.justificativa_parecer_final]
  ].filter(x=>String(x[1]||"").trim());
  const sameThree=qs.length===3 && new Set(qs.map(q=>String(q.resposta||"").trim())).size===1;
  box.innerHTML=`<div class="fill-suggestion review-ai-fill final-ai-draft">
    <h4>Minuta final com IA — conferência humana obrigatória</h4>
    <p class="help">Texto objetivo para os campos finais. Nada será aplicado automaticamente.</p>
    ${rows.map(r=>`<div class="suggestion-row"><div class="suggestion-label">${esc(r[0])}</div><div class="suggestion-value">${esc(r[1])}</div></div>`).join("")}
    ${docs.length?`<div class="suggestion-row"><div class="suggestion-label">Atestado / relatório / exames</div><div class="suggestion-value">${docs.map(d=>esc([d.tipo,d.data,d.resultado].filter(Boolean).join(" — "))).join("<br>")}</div></div>`:""}
    ${qs.length?`<div class="suggestion-row"><div class="suggestion-label">Quesitos padronizados</div><div class="suggestion-value">${qs.map(q=>`Q${esc(q.numero||"")}: <b>${esc(q.resposta||"—")}</b>${q.justificativa?` — ${esc(q.justificativa)}`:""}`).join("<br>")}</div></div>`:""}
    ${result?.inconsistencias?.length?`<div class="suggestion-alert"><b>Pontos para revisão:</b><ul>${result.inconsistencias.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}
    ${sameThree?`<div class="suggestion-alert"><b>Atenção:</b> as três respostas sugeridas ficaram iguais. O sistema não aplicará essas respostas automaticamente; revise cada quesito.</div>`:""}
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" type="button" onclick="applyFinalReportAI()">Aplicar aos campos vazios</button><button class="btn btn-outline" type="button" onclick='$("reviewFillOutput").innerHTML=""'>Descartar minuta</button></div>
  </div>`;
  window.__aiFinalReport=result;
}
// Mantém apenas uma implementação da ação de conteúdo final.
// A rota dedicada /api/ai/documento usa prompt específico e cache por contexto.

async function applyFinalReportAI(){
  if(isFinalizedReadOnly()){toast("Atendimento finalizado: a minuta pode ser revisada, mas não aplicada.");return;}
  const r=window.__aiFinalReport||{};
  if(!confirm("Aplicar a minuta da IA somente aos campos vazios? Os dados já preenchidos não serão substituídos."))return;
  const setIfEmpty=(id,value)=>{const el=$(id);if(el&&!el.value.trim()&&String(value||"").trim()){el.value=value;return true;}return false;};
  setIfEmpty("queixaDuracao",r.queixa_e_duracao);
  setIfEmpty("historicoPregresso",r.antecedentes_morbidos);
  setIfEmpty("exameFisicoTipo",r.exame_fisico_mental);
  setIfEmpty("alteracoesClinicasExames",r.alteracoes_clinicas_exames);
  setIfEmpty("descLimitacao",r.limitacoes_fisicas_mentais);
  setIfEmpty("justificativa",r.justificativa_parecer_final);
  if(Array.isArray(r.atestado_relatorio_exames)&&r.atestado_relatorio_exames.length&&!state.documentosComplementares.length){
    state.documentosComplementares=r.atestado_relatorio_exames.map(d=>({tipo:d.tipo||"",data:d.data||"",resultado:d.resultado||""})).filter(d=>d.tipo||d.data||d.resultado);
    renderDocumentRecords();
  }
  if(!state.quesitos.length && Array.isArray(r.quesitos_sugeridos) && r.quesitos_sugeridos.length===3){
    const p=["Há doença(s) ou sequela(s) de doença(s) prévia(s)?","A(s) doença(s) ou sequela(s) de doença(s) prévia(s) gera(m) limitação(ões) para periciando(a)?","A(s) limitação(ões) impede(m) o(a) periciando(a) de exercer alguma atividade do rol?"];
    state.quesitos=r.quesitos_sugeridos.slice(0,3).map((q,i)=>({pergunta:p[i],resposta:["Sim","Não"].includes(q.resposta)?q.resposta:"",justificativa:q.justificativa||""}));
    renderQuesitos();
  }
  if (!(await confirm("Aplicar a minuta da IA somente aos campos vazios?"))) return;
}

function getApiBase(){return location.protocol==="file:"?API_FALLBACK:location.origin;}
function refreshAIStatus(){AmbientalAuth.authFetch(`${getApiBase()}/status-ia`,{headers:{"Accept":"application/json"},cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{aiBackendOnline=!!d?.backend_online;aiGeminiAvailable=!!d?.gemini_disponivel;setAIStatus(aiGeminiAvailable?"online":"offline",aiGeminiAvailable?"IA Online":"IA Indisponível");}).catch(()=>{aiBackendOnline=false;aiGeminiAvailable=false;setAIStatus("offline","IA Indisponível");});}
function formatApiError(data,status){const err=data?.error||{};const d=String(err?.message||data?.detail||data?.error?.detail||"").trim();const details=err?.details||{};const g=details?.status_gemini??data?.status_gemini;const ra=Number(details?.retry_after_seconds||data?.retry_after_seconds||0);if(g===404)return `Modelo Gemini indisponível (HTTP ${g}). ${d}`;if(g===401||g===403)return `Chave Gemini inválida ou sem permissão (HTTP ${g}). ${d}`;if(g===429||status===429)return `IA temporariamente ocupada. ${d||"Aguarde alguns segundos e tente novamente."}${ra?` Aguarde ${ra}s.`:""}`;if(g>=500&&g<=599)return `Indisponibilidade temporária da IA. ${d||"Tente novamente em instantes."}`;return d||`Erro HTTP ${status||"desconhecido"}.`;}

function openDiagnostic(){$("diagnosticModal").classList.add("show");renderDiagnosticBase();runDiagnostics();}
function setDiag(id,status,text){const el=$(id);if(el){el.className=`diag-status ${status}`;el.textContent=text;}}
function setDiagDetail(id,text){const el=$(id);if(el)el.textContent=text;}
function renderDiagnosticBase(){
 $("diagTimestamp").textContent=new Date().toLocaleString("pt-BR");$("diagApiBase").textContent=getApiBase();setDiag("diagJs","ok","✓ JavaScript funcionando");
 const file=location.protocol==="file:";setDiag("diagMode",file?"warn":"ok",file?"⚠ O HTML está sendo aberto diretamente pelo file://.":"✓ HTML executando via servidor HTTP");setDiagDetail("diagModeDetail",file?"Recomenda-se utilizar um servidor HTTP local.":`Protocolo detectado: ${location.protocol}`);
 $("diagModeTech").textContent=file?"file:":"HTTP";updateCsvDiagnostic();
}
function updateCsvDiagnostic(){if(!$( "diagCsv"))return;if(cidLoadStatus.status==="ok"){setDiag("diagCsv","ok","✓ CSV carregado");setDiagDetail("diagCsvDetail",`Registros: ${cidLoadStatus.count}`);$("diagCsvTech").textContent=`OK — ${cidLoadStatus.count}`;}else if(cidLoadStatus.status==="error"){setDiag("diagCsv","error","✕ CSV não carregado");setDiagDetail("diagCsvDetail",cidLoadStatus.detail);$("diagCsvTech").textContent="ERRO";}else{setDiag("diagCsv","loading","⏳ CSV carregando...");setDiagDetail("diagCsvDetail",cidLoadStatus.detail);$("diagCsvTech").textContent="carregando";}}
async function runDiagnostics(){
 $("diagRun").disabled=true;setDiag("diagFlask","loading","⏳ Testando Flask...");setDiag("diagRoute","loading","⏳ Testando rota IA...");
 try{const r=await AmbientalAuth.authFetch(`${getApiBase()}/`,{headers:{"Accept":"application/json"},cache:"no-store"}),d=await r.json().catch(()=>null);if(!r.ok||d?.status!=="online")throw new Error(formatApiError(d,r.status));setDiag("diagFlask","ok","✓ Flask online");setDiagDetail("diagFlaskDetail",`Modelo: ${d.modelo||"—"} | Chave configurada: ${d.chave_configurada?"SIM":"NÃO"}`);$("diagModel").textContent=d.modelo||"—";$("diagKey").textContent=d.chave_configurada?"SIM":"NÃO";$("diagFlaskTech").textContent="online";}catch(e){setDiag("diagFlask","error","✕ Flask indisponível");setDiagDetail("diagFlaskDetail",e?.message||"Servidor Flask não está rodando.");$("diagModel").textContent="—";$("diagKey").textContent="—";$("diagFlaskTech").textContent="indisponível";}
 try{const r=await AmbientalAuth.authFetch(`${getApiBase()}/status-ia`,{headers:{"Accept":"application/json"},cache:"no-store"});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(`HTTP ${r.status}`);if(d?.gemini_disponivel){setDiag("diagStatusIA","ok","✓ Gemini disponível");setDiagDetail("diagStatusIADetail",`Modelo: ${d.modelo||"—"} | Chave configurada: ${d.chave_configurada?"SIM":"NÃO"}`);}else{setDiag("diagStatusIA","warn","⚠ Gemini indisponível");setDiagDetail("diagStatusIADetail",d?.detalhe||"Não configurado");}}catch(e){setDiag("diagStatusIA","error","✕ /status-ia indisponível");setDiagDetail("diagStatusIADetail",e?.message||"Falha de conexão.");}
 try{const r=await AmbientalAuth.authFetch(`${getApiBase()}/gerar-justificativa`,{method:"OPTIONS",headers:{"Accept":"application/json"}});if(r.ok||r.status===204){setDiag("diagRoute","ok","✓ Rota /gerar-justificativa disponível");setDiagDetail("diagRouteDetail",`HTTP ${r.status}`);$("diagRouteTech").textContent="disponível";}else throw new Error(`HTTP ${r.status}`);}catch(e){setDiag("diagRoute","error","✕ Rota da IA indisponível");setDiagDetail("diagRouteDetail",e?.message||"Servidor Flask não está acessível.");$("diagRouteTech").textContent="indisponível";}
 updateCsvDiagnostic();$("diagTimestamp").textContent=new Date().toLocaleString("pt-BR");$("diagRun").disabled=false;
}
async function testDiagnosticAI(){
 const btn=$("diagAiTest"),prev=btn.textContent;btn.disabled=true;btn.textContent="Testando IA...";setDiag("diagAi","loading","⏳ Testando geração da IA...");setDiagDetail("diagAiDetail","Enviando apenas dados fictícios de teste.");
 try{const r=await AmbientalAuth.authFetch(`${getApiBase()}/gerar-justificativa`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({cargo:"Teste",idade:"40",cid:"Z00",limitacoes:"Nenhuma limitação objetiva registrada para este teste.",capacidade:"Capacidade laborativa preservada"})});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(formatApiError(d,r.status));const t=String(d?.justificativa||d?.resumo||"").trim();if(!t)throw new Error("Resposta estruturada vazia da API.");setDiag("diagAi","ok","✓ Gemini respondeu corretamente");setDiagDetail("diagAiDetail",`Resposta recebida (${t.length} caracteres). Nenhum dado do formulário foi usado.`);}catch(e){setDiag("diagAi","error","✕ Falha no teste do Gemini");setDiagDetail("diagAiDetail",e?.message||"Falha desconhecida.");}finally{btn.disabled=false;btn.textContent=prev;}
}
function buildSteps(){
  $("steps").innerHTML=steps.map((s,i)=>`
    <button class="step ${i===0?"active":""}" id="step-${i+1}" onclick="go(${i+1})" aria-label="Etapa ${s[0]} — ${s[1]}">
      <div class="step-num">${s[0]}</div>
      <div class="step-copy"><b>${s[1]}</b><small>${s[2]}</small></div>
      <span class="step-status" aria-hidden="true"></span>
    </button>`).join("");
}

function updateProgress(){
  const pct=Math.round((state.current/9)*100);$("sideProgress").textContent=`Etapa ${state.current} de 9`;$("progressLabel").textContent=`${state.current}. ${steps[state.current-1][1]}`;$("progressPercent").textContent=`${pct}%`;$("progressFill").style.width=pct+"%";qsa(".step").forEach((el,i)=>{el.classList.toggle("active",i===state.current-1);el.classList.toggle("done",i<state.current-1);});updateStepValidation();
}
function isYesNoAnswer(value){
  if(!value) return false;
  const s = String(value).trim().replace(/^['"]|['"]$/g, "").toLowerCase();
  return s === "sim" || s === "s" || s === "não" || s === "nao" || s.startsWith("s") || s.startsWith("n") || s.includes("\ufffd");
}
function updateStepValidation(){
  const result=ValidationEngine.get(); const qv=result.quesitos || QuesitoService.validate();
  qsa(".step").forEach((el,i)=>{const step=i+1;const data=result.steps[step]||{count:0,pending:[]};const st=el.querySelector(".step-status");el.classList.toggle("needs-review",data.count>0);el.classList.toggle("complete-valid",data.count===0&&step<=state.current);if(!st)return;if(step===7){const needs=qv.answered<3;st.textContent=needs?`! ${3-qv.answered}`:(qv.allSame?"⚠":"✓");el.classList.toggle("needs-review",needs);el.classList.toggle("complete-valid",qv.answered===3&&step<=state.current);}else st.textContent=data.count?`! ${data.count}`:(data.count===0&&step<=state.current?"✓":"");});
}
function go(n){
  if(n<1||n>9)return;
  state.current=n;
  qsa(".section").forEach(s=>s.classList.remove("active"));
  $("section-"+n).classList.add("active");
  updateProgress();
  if(n===5) renderExam();
  if(n===9){ try{ renderReview(); }catch(error){ console.error("Falha ao renderizar revisão:",error); const rs=$("reviewStatus"); if(rs){rs.className="review-status error";rs.innerHTML='<span class="review-symbol">🔴</span><span>Não foi possível montar a revisão. Recarregue o atendimento e tente novamente.</span>'; } } }
  window.scrollTo({top:0,behavior:"smooth"});
  if(state.atendimento) autoSave(); else setPersistStatus("","Não salvo — clique em Salvar rascunho");
}

function bind(id, prop=null){
  const el=$(id); if(!el)return;
  el.addEventListener("input",()=>{
    if(prop) state[prop]=el.value;
    autoSave();
  });
}
[
  "dataAtd","horaAtd","medico","crmResponsavel","nomePaciente","cpfPaciente","cargo","tempoCargo","tempoUnidade","idade",
  "atividadesReadaptado","queixaDuracao","doencaMotivo","inicioTratamento","freqConsultas","sintomasLimitacao",
  "dataAlteracaoMed","obsAlteracaoMed","obsTerapias","historicoPregresso","crmCro","cid",
  "dataDocumento","diasSolicitados","obsDocumentos","descLimitacao","atividadesComprometidas",
  "obsLimitacoes","justificativa","alteracoesClinicasExames"
].forEach(id=>bind(id));
$("exameFisicoTipo")?.addEventListener("change",e=>setExamType(e.target.value)); $("exameFisicoDescricao")?.addEventListener("input",e=>{state.exameFisicoDescricao=e.target.value;state.exam={...(state.exam||{}),descricao:e.target.value};autoSave();});
$("alteracoesClinicasExames")?.addEventListener("input",e=>setExamDescription(e.target.value));
$("dataAtd").value=today(); $("horaAtd").value=timeNow();

function isArtifactAttendanceDate(val, atdDate) {
  if (!val) return false;
  const s = String(val).trim();
  if (!s) return false;
  const atd = String(atdDate || $("dataAtd")?.value || today()).trim();
  const atdBr = typeof formatDate === "function" ? formatDate(atd) : "";
  const todayStr = typeof today === "function" ? today() : "";
  const todayBr = typeof formatDate === "function" ? formatDate(todayStr) : "";
  return s === atd || (atdBr && s === atdBr) || (todayStr && s === todayStr) || (todayBr && s === todayBr);
}

let __isSyncingState = false;
function syncState(){
  if (__isSyncingState || window.__isBulkApplyingIA) return;
  __isSyncingState = true;
  try {
    if (typeof currentAttendanceMode !== "undefined" && currentAttendanceMode === "agil") {
      syncAgilToExtended();
    }
    const prevAux = state.aux || {};
    const getVal = (id, fallback) => {
      const el = $(id);
      if (el && el.value && String(el.value).trim() !== "") return el.value;
      return fallback !== undefined ? fallback : "";
    };

    state.atendimento=$("atd")?.value || state.atendimento || ""; state.medico=$("medico")?.value || state.medico || "";
    state.readaptado=getRadio("readaptado")||getRadio("agilReadaptado")||state.readaptado||prevAux.readaptado||"Não";
    state.outrasDoencas=getRadio("outrasDoencas")||getRadio("agilOutrasDoencas")||state.outrasDoencas||"Não";
    state.alteracaoMed=getRadio("alteracaoMed")||state.alteracaoMed||"Não";
    state.limitacaoFuncional=getRadio("limitacaoFuncional")||getRadio("agilLimitacaoFuncional")||state.limitacaoFuncional||prevAux.limitacaoFuncional||"Não";
    state.limitacaoRol=getRadio("limitacaoRol")||getRadio("agilLimitacaoRol")||state.limitacaoRol||prevAux.limitacaoRol||"Não";
    const isAgilSync = (typeof currentAttendanceMode !== "undefined" && currentAttendanceMode === "agil") || (typeof document !== "undefined" && document.body && document.body.classList.contains("mode-agil-active"));
    if (isAgilSync) {
      state.psicoterapia = $("agilPsicoterapia") ? $("agilPsicoterapia").checked : ($("psicoterapia") ? $("psicoterapia").checked : !!state.psicoterapia);
      state.fisioterapia = $("agilFisioterapia") ? $("agilFisioterapia").checked : ($("fisioterapia") ? $("fisioterapia").checked : !!state.fisioterapia);
    } else {
      state.psicoterapia = $("psicoterapia") ? $("psicoterapia").checked : ($("agilPsicoterapia") ? $("agilPsicoterapia").checked : !!state.psicoterapia);
      state.fisioterapia = $("fisioterapia") ? $("fisioterapia").checked : ($("agilFisioterapia") ? $("agilFisioterapia").checked : !!state.fisioterapia);
    }
    if (!state.aux) state.aux = {};
    state.aux.psicoterapia = state.psicoterapia;
    state.aux.fisioterapia = state.fisioterapia;
    state.capacidade=getRadio("capacidade")||state.capacidade||prevAux.capacidade||"";
    state.parecer=getRadio("parecer")||getRadio("agilParecer")||state.parecer||prevAux.parecer||"";
    state.exameFisicoTipo=$("agilExameFisicoTipo")?.value||$("exameFisicoTipo")?.value||state.exameFisicoTipo||prevAux.exameFisicoTipo||"";
    state.exameFisicoDescricao=$("agilExameFisicoDescricao")?.value||$("exameFisicoDescricao")?.value||state.exameFisicoDescricao||"";
    state.alteracoesClinicasExames=$("alteracoesClinicasExames")?.value||state.alteracoesClinicasExames||"";
    state.altura=$("agilAltura")?.value||$("altura")?.value||state.altura||prevAux.altura||"";
    state.peso=$("agilPeso")?.value||$("peso")?.value||state.peso||prevAux.peso||"";
    state.pressaoSistolica=$("agilPressaoSistolica")?.value||$("pressaoSistolica")?.value||state.pressaoSistolica||prevAux.pressaoSistolica||"";
    state.pressaoDiastolica=$("agilPressaoDiastolica")?.value||$("pressaoDiastolica")?.value||state.pressaoDiastolica||prevAux.pressaoDiastolica||"";
    state.pulso=$("agilPulso")?.value||$("pulso")?.value||state.pulso||prevAux.pulso||"";
    state.outrosSubtipo=state.outrosSubtipo||prevAux.outrosSubtipo||prevAux.areaExameClinico||"";
    if(state.outrosSubtipo) state.areaExameClinico=state.outrosSubtipo;
    state.outrosResultado=state.outrosResultado||prevAux.outrosResultado||prevAux.resultadoAvaliacao||"";
    if(state.outrosResultado) state.resultadoAvaliacao=state.outrosResultado;
    state.exam={selected:state.exameFisicoTipo,descricao:state.exameFisicoDescricao};
    if (typeof QuesitoService !== "undefined") {
      state.quesitos = QuesitoService.get();
    }

    state.aux={
      ...prevAux,
      dataAtd:getVal("dataAtd", prevAux.dataAtd || today()),
      horaAtd:getVal("horaAtd", prevAux.horaAtd || timeNow()),
      crmResponsavel:getVal("crmResponsavel", prevAux.crmResponsavel),
      nomePaciente:getVal("nomePaciente", prevAux.nomePaciente),
      cpfPaciente:getVal("cpfPaciente", prevAux.cpfPaciente),
      cargo:getVal("cargo", prevAux.cargo),
      tempoCargo:getVal("tempoCargo", prevAux.tempoCargo),
      tempoUnidade:getVal("tempoUnidade", prevAux.tempoUnidade),
      idade:getVal("idade", prevAux.idade),
      atividadesReadaptado:getVal("atividadesReadaptado", prevAux.atividadesReadaptado),
      queixaDuracao:$("queixaDuracao")?$("queixaDuracao").value:(state.queixaDuracao||prevAux.queixaDuracao||""),
      doencaMotivo:getVal("doencaMotivo", prevAux.doencaMotivo),
      inicioTratamento:(() => {
        let val = (typeof currentAttendanceMode !== "undefined" && currentAttendanceMode === "agil" && $("agilInicioTratamento"))
          ? $("agilInicioTratamento").value
          : getVal("inicioTratamento", prevAux.inicioTratamento);
        if (isArtifactAttendanceDate(val, prevAux.dataAtd || $("dataAtd")?.value)) {
          val = "";
          if ($("agilInicioTratamento")) $("agilInicioTratamento").value = "";
          if ($("inicioTratamento")) $("inicioTratamento").value = "";
        }
        return val;
      })(),
      freqConsultas:getVal("freqConsultas", prevAux.freqConsultas),
      sintomasLimitacao:getVal("sintomasLimitacao", prevAux.sintomasLimitacao),
      dataAlteracaoMed:getVal("dataAlteracaoMed", prevAux.dataAlteracaoMed),
      obsAlteracaoMed:getVal("obsAlteracaoMed", prevAux.obsAlteracaoMed),
      obsTerapias:getVal("obsTerapias", prevAux.obsTerapias),
      historicoPregresso:getVal("historicoPregresso", prevAux.historicoPregresso || $("agilHistoricoPregresso")?.value || ""),
      crmCro:getVal("crmCro", prevAux.crmCro),
      cid:getVal("cid", prevAux.cid || state.cid),
      dataDocumento:getVal("dataDocumento", prevAux.dataDocumento),
      diasSolicitados:getVal("diasSolicitados", prevAux.diasSolicitados),
      obsDocumentos:getVal("obsDocumentos", prevAux.obsDocumentos),
      descLimitacao:getVal("descLimitacao", prevAux.descLimitacao || $("agilDescLimitacao")?.value || ""),
      atividadesComprometidas:getVal("atividadesComprometidas", prevAux.atividadesComprometidas),
      obsLimitacoes:getVal("obsLimitacoes", prevAux.obsLimitacoes),
      exameFisicoTipo:state.exameFisicoTipo,
      exameFisicoDescricao:getVal("exameFisicoDescricao", prevAux.exameFisicoDescricao || state.exameFisicoDescricao),
      pressaoSistolica:getVal("pressaoSistolica", prevAux.pressaoSistolica || $("agilPressaoSistolica")?.value || state.pressaoSistolica),
      pressaoDiastolica:getVal("pressaoDiastolica", prevAux.pressaoDiastolica || $("agilPressaoDiastolica")?.value || state.pressaoDiastolica),
      pulso:getVal("pulso", prevAux.pulso || $("agilPulso")?.value || state.pulso),
      altura:getVal("altura", prevAux.altura || $("agilAltura")?.value || state.altura),
      peso:getVal("peso", prevAux.peso || $("agilPeso")?.value || state.peso),
      outrosSubtipo:state.outrosSubtipo,
      areaExameClinico:state.areaExameClinico || state.outrosSubtipo,
      outrosResultado:state.outrosResultado,
      resultadoAvaliacao:state.resultadoAvaliacao || state.outrosResultado,
      exameMentalResultado:state.exameMentalResultado || prevAux.exameMentalResultado || "",
      osteomuscularResultado:state.osteomuscularResultado || prevAux.osteomuscularResultado || "",
      osteomuscularRegioes:state.osteomuscularRegioes || prevAux.osteomuscularRegioes || {},
      justificativa:getVal("justificativa", prevAux.justificativa || state.justificativa || $("agilJustificativa")?.value || ""),
      ia2EscritaTexto: ($("ia2EscritaText") && typeof $("ia2EscritaText").value === "string" && ($("ia2EscritaText").value.trim() !== "" || window._ia2EscritaLimpouManualmente))
        ? $("ia2EscritaText").value
        : (prevAux.ia2EscritaTexto ?? state.ia2EscritaTexto ?? ""),
      ia2EscritaAtualizadoEm: prevAux.ia2EscritaAtualizadoEm || state.ia2EscritaAtualizadoEm || "",
      ia2TextoBruto: ($("ia2EscritaText") && $("ia2EscritaText").value && $("ia2EscritaText").value.trim())
        ? $("ia2EscritaText").value
        : (prevAux.ia2TextoBruto || prevAux.ia2EscritaTexto || state.ia2EscritaTexto || ""),
      ia2GravacaoTranscricao: ($("ia2GravacaoTranscricao") && $("ia2GravacaoTranscricao").value && $("ia2GravacaoTranscricao").value.trim())
        ? $("ia2GravacaoTranscricao").value
        : (prevAux.ia2GravacaoTranscricao || "")
    };
    state.ia2EscritaTexto = state.aux.ia2EscritaTexto || "";
    state.ia2EscritaAtualizadoEm = state.aux.ia2EscritaAtualizadoEm || "";
    if (typeof hasFichaVinculada === "function" && hasFichaVinculada() && typeof preservarDadosFichaVinculada === "function") {
      preservarDadosFichaVinculada();
    }
  } finally {
    __isSyncingState = false;
  }
}
function normalizeLegacyYesNo(value){ const v=String(value??"").trim().toLowerCase(); if(v==="sim")return "Sim"; if(v==="não"||v==="nao")return "Não"; return ""; }
function applyState(){
  state.medications=Array.isArray(state.medications)?state.medications:[]; state.conditions=Array.isArray(state.conditions)?state.conditions:[]; state.quesitos=Array.isArray(state.quesitos)?state.quesitos:[]; state.exam=state.exam&&typeof state.exam==="object"?state.exam:{}; state.documentosComplementares=Array.isArray(state.documentosComplementares)?state.documentosComplementares:[]; state.aux=state.aux&&typeof state.aux==="object"?state.aux:{};
  state.cidsSecundarios=Array.isArray(state.cidsSecundarios)?state.cidsSecundarios:(Array.isArray(state.aux?.cidsSecundarios)?state.aux.cidsSecundarios:[]);
  state.limitacaoFuncional=normalizeLegacyYesNo(state.limitacaoFuncional||state.aux.limitacaoFuncional);
  state.limitacaoRol=normalizeLegacyYesNo(state.limitacaoRol||state.aux.limitacaoRol);
  state.readaptado=normalizeLegacyYesNo(state.readaptado||state.aux.readaptado);
  state.outrasDoencas=normalizeLegacyYesNo(state.outrasDoencas||state.aux.outrasDoencas)||"Não";
  state.alteracaoMed=normalizeLegacyYesNo(state.alteracaoMed||state.aux.alteracaoMed);
  state.queixaDuracao=state.queixaDuracao||state.aux.queixaDuracao||""; state.exameFisicoTipo=state.exameFisicoTipo||state.exam.selected||""; state.exameFisicoDescricao=state.exameFisicoDescricao||state.exam.descricao||""; state.alteracoesClinicasExames=state.alteracoesClinicasExames||state.examDescription||"";
  const isUuidAtd = (val) => Boolean(val && /^[0-9a-fA-F-]{36}$/.test(String(val).trim()));
  const protoCandApply = state.protocolo || state.aux?.protocolo || state.aux?.agenda_protocolo || (new URLSearchParams(location.search).get("protocolo")) || "";
  if (isUuidAtd(state.atendimento) && protoCandApply) {
    state.atendimento = protoCandApply;
  }
  $("atd").value=state.atendimento||""; $("atdDisplay").textContent=state.atendimento?"Identificação registrada":["Será gerada ao salvar"][0]; $("atdNumber").textContent=state.atendimento||"Novo atendimento"; $("atdDate").textContent=formatDate(state.aux.dataAtd||today()); $("dataAtd").value=state.aux.dataAtd||today(); $("horaAtd").value=state.aux.horaAtd||timeNow(); $("medico").value=state.medico||""; $("crmResponsavel").value=state.aux.crmResponsavel||"";
  Object.keys(state.aux).forEach(k=>{const el=$(k);if(el&&k!=="dataAtd"&&k!=="horaAtd")el.value=state.aux[k]??"";});
  $("queixaDuracao") && ($("queixaDuracao").value=state.queixaDuracao||state.aux.queixaDuracao||"");
  $("exameFisicoTipo") && ($("exameFisicoTipo").value=state.exameFisicoTipo||"");
  $("exameFisicoDescricao") && ($("exameFisicoDescricao").value=state.exameFisicoDescricao||"");
  togglePanelsOnly(); updateLimitacaoStatus(); renderMedications();renderConditions();renderDocumentRecords();if(typeof ensureDefaultQuesitos==="function")ensureDefaultQuesitos();renderQuesitos();renderExam();renderSecondaryCIDs();renderParecerHint();applyFinalizedLock(); if($("cid").value)renderCIDAssist(findCID($("cid").value)||null);
  if ($("fisioterapia")) $("fisioterapia").checked = !!(state.fisioterapia || state.aux?.fisioterapia);
  if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!(state.fisioterapia || state.aux?.fisioterapia);
  if ($("psicoterapia")) $("psicoterapia").checked = !!(state.psicoterapia || state.aux?.psicoterapia);
  if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!(state.psicoterapia || state.aux?.psicoterapia);
  syncExtendedToAgil(); if(typeof atualizarBannerAcompanhante==="function")atualizarBannerAcompanhante();
  if (typeof atualizarBannerReadaptado === "function") atualizarBannerReadaptado();
  if (typeof restaurarRascunhoEscritaIA2 === "function") restaurarRascunhoEscritaIA2();
  if (currentAttendanceMode === "agil") {
    document.body.classList.add("mode-agil-active");
  } else {
    go(Math.min(9,Math.max(1,Number(state.current)||1)));
  }
}
function togglePanelsOnly(){
  const readapVal = getRadio("readaptado") || getRadio("agilReadaptado");
  $("readaptadoPanel")?.classList.toggle("hidden", readapVal !== "Sim");
  $("agilReadaptadoPanel")?.classList.toggle("hidden", readapVal !== "Sim");
  if (typeof atualizarBannerReadaptado === "function") atualizarBannerReadaptado();

  const altVal = getRadio("alteracaoMed") || getRadio("agilAlteracaoMed");
  $("alteracaoPanel")?.classList.toggle("hidden", altVal !== "Sim");
  $("agilAlteracaoPanel")?.classList.toggle("hidden", altVal !== "Sim");

  const outrasVal = getRadio("outrasDoencas") || getRadio("agilOutrasDoencas");
  $("doencasPanel")?.classList.toggle("hidden", outrasVal !== "Sim");
  $("agilDoencasPanel")?.classList.toggle("hidden", outrasVal !== "Sim");

  $("limitacao1Panel")?.classList.toggle("hidden", getRadio("limitacaoFuncional") !== "Sim");
  $("limitacao2Panel")?.classList.toggle("hidden", getRadio("limitacaoRol") !== "Sim");
}
async function syncToRegistry(){
  try{
    const id=state.atendimento;
    if(!id || !window.AmbientalUtils?.DraftStore) return false;
    const snapshot=JSON.parse(JSON.stringify(state));
    snapshot.__registryAt=new Date().toISOString();
    snapshot.__status=snapshot.finalizado?"FINALIZADO":(snapshot.workflowStatus||"RASCUNHO");
    await AmbientalUtils.DraftStore.put(`atendimento:${id}`, snapshot);
    return true;
  }catch(error){
    console.warn("Falha ao atualizar o backup local:", error?.name || "StorageError");
    return false;
  }
}

/* =========================================================
   MODO IA 2.0 — ATENDIMENTO INTELIGENTE (GRAVAÇÃO & ESCRITA)
   ========================================================= */

const COLINHA_IA2_CONFIG = [
  {
    id: 1,
    numero: "01",
    pergunta: "Qual é a sua idade ?",
    subtexto: "Idade ou ano de nascimento do servidor",
    validar: (text) => {
      const m = text.match(/\b(?:idade(?:\s*[:=]|\s+(?:é|de))?|tenho|tem|estou\s+com)\s*(\d{1,2}(?:\s*anos)?)\b/i) ||
                text.match(/\b(\d{1,2})\s*anos(?:\s+de\s+idade)?\b/i) ||
                text.match(/\b(?:tenho|com)\s+((?:vinte|trinta|quarenta|cinquenta|sessenta|setenta)(?:\s+e\s+(?:um|dois|tr[êe]s|quatro|cinco|seis|sete|oito|nove))?)\s*anos?\b/i) ||
                text.match(/\bnascid[oa]\s+em\s+(\d{4})\b/i) ||
                text.match(/\bano\s+de\s+nascimento\s*[:=]?\s*(\d{4})\b/i) ||
                text.match(/\b(?:qual\s+(?:é\s+)?a\s+sua\s+idade|qual\s+sua\s+idade|quantos\s+anos\s+(?:voc[êe]\s+)?tem)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 2,
    numero: "02",
    pergunta: "Qual é o seu cargo.",
    subtexto: "Função ou ocupação exercida no Estado",
    validar: (text) => {
      const m = text.match(/\b(?:cargo|fun[çc][ãa]o|profiss[ãa]o|trabalho\s+como|exer[çc]o|ocupo\s+o\s+cargo)\s*[:=]?\s*([a-zà-ú\s]{3,35})\b/i) ||
                text.match(/\b(?:sou|é|atua\s+como)\s+(professora?|docente|agente|policial|investigador[a]?|diretor[a]?|secret[áa]ri[oa]|escriv[ãa][oa]|auxiliar|t[ée]cnic[oa]|m[ée]dic[oa]|enfermeir[oa]|motorista|oficial|servidor[a]?|analista|operador[a]?|inspetor[a]?|atendente|coordenador[a]?|merendeir[ao]|cuidador[ao]|gestor[ao]|especialista|peb\s*(?:i|ii|1|2)?)\b/i) ||
                text.match(/\b(?:peb\s*(?:i|ii|1|2)?|professor[a]?\s+de\s+educa[çc][ãa]o\s+b[áa]sica|policial\s+militar|policial\s+civil|agente\s+de\s+seguran[çc]a|agente\s+penitenci[áa]ri[oa]|oficial\s+administrativ[oa]|auxiliar\s+de\s+servi[çc]os?|merendeir[ao])\b/i) ||
                text.match(/\b(?:qual\s+(?:é\s+)?o\s+seu\s+cargo|qual\s+a\s+sua\s+fun[çc][ãa]o|qual\s+sua\s+profiss[ãa]o)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 3,
    numero: "03",
    pergunta: "Quanto tempo está no cargo ?",
    subtexto: "Tempo de serviço na função ou no Estado",
    validar: (text) => {
      const m = text.match(/\b(?:tempo\s+(?:no|de|do)\s+cargo|tempo\s+de\s+servi[çc]o|trabalho\s+h[áa]|estou\s+h[áa]|no\s+cargo\s+h[áa]|admiss[ãa]o\s+em)\s*[:=]?\s*([^\.\,\;\n]+)/i) ||
                text.match(/\b(?:h[áa]|faz)\s+(\d+|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta)\s+(?:anos|meses)\b/i) ||
                text.match(/\bdesde\s+(?:o\s+ano\s+de\s+)?(19\d{2}|20\d{2})\b/i) ||
                text.match(/\b(\d+)\s+anos\s+(?:de\s+casa|de\s+servi[çc]o|no\s+estado|no\s+cargo|de\s+prefeitura|de\s+concurso|de\s+estado)\b/i) ||
                text.match(/\b(?:quanto\s+tempo\s+(?:voc[êe]\s+)?est[áa]\s+no\s+cargo|quanto\s+tempo\s+de\s+servi[çc]o|quanto\s+tempo\s+no\s+estado)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 4,
    numero: "04",
    pergunta: "É readaptado? Se sim, quais atividades exerce atualmente?",
    subtexto: "Readaptação funcional e atribuições vigentes",
    validar: (text) => {
      const m = text.match(/\b(?:(?:re)?adaptad[oa]|(?:re)?adapta[çc][ãa]o)\b/i) ||
                text.match(/\bn[ãa]o\s+sou\s+(?:re)?adaptad[oa]\b/i) ||
                text.match(/\bnunca\s+fui\s+(?:re)?adaptad[oa]\b/i) ||
                text.match(/\bsem\s+(?:re)?adapta[çc][ãa]o\b/i) ||
                text.match(/\b(?:é|sou|fui)\s+(?:re)?adaptad[oa]\b/i) ||
                text.match(/\batividades\s+(?:que\s+)?exerce\s*[:=]?\s*([^\.\,\;\n]+)/i) ||
                text.match(/\btrabalhando\s+no\s+(?:setor|desvio|administrativo|secretaria|biblioteca)\b/i) ||
                text.match(/\batribui[çc][õo]es\s+atuais\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 5,
    numero: "05",
    pergunta: "Qual foi a data do diagnóstico da doença ?",
    subtexto: "Data ou período de diagnóstico / início dos sintomas",
    validar: (text) => {
      const m = text.match(/\b(?:(?:data\s+(?:do\s+)?)?diagn[óo]stico(?:\s+foi)?\s+em|data\s+(?:do\s+)?diagn[óo]stico|in[íi]cio\s+do\s+quadro|in[íi]cio\s+dos\s+sintomas|diagnosticad[oa]\s+em|descobri\s+em|come[çc]ou\s+em|iniciou\s+em)\s*[:=]?\s*([^\.\;\n]+)/i) ||
                text.match(/\b(?:desde|em)\s+(?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+(?:de\s+)?\d{4})?\b/i) ||
                text.match(/\bdesde\s+(\d{4})\b/i) ||
                text.match(/\b(?:ano|m[êe]s|semana)\s+passad[oa]\b/i) ||
                text.match(/\b(?:in[íi]cio|come[çc]ou|iniciou|descobri)\s+h[áa]\s+(\d+|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|poucos?|muitos?)\s+(?:dias|semanas|meses|anos)\b/i) ||
                text.match(/\blaudo\s+de\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/i) ||
                text.match(/\b(?:qual\s+(?:foi\s+)?a\s+data\s+do\s+diagn[óo]stico|quando\s+come[çc]ou\s+(?:a\s+doen[çc]a|o\s+quadro|os\s+sintomas)|quando\s+foi\s+diagnosticad[oa])\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 6,
    numero: "06",
    pergunta: "Qual doença está tratando que motivou o afastamento?",
    subtexto: "Diagnóstico, queixa principal, CID ou patologia",
    validar: (text) => {
      const m = text.match(/\b(?:doen[çc]a|patologia|motivo\s+do\s+afastamento|afastament[oa]|afastad[oa]\s+por|tratando\s+de|quadro\s+de)\s*[:=]?\s*([^\.\;\n]+)/i) ||
                text.match(/\b(?:cid\b|diagn[óo]stico\s+de|hip[óo]tese\s+diagn[óo]stica)\b/i) ||
                text.match(/\b(?:depress[ãa]o|ansiedade|burnout|bipolar|p[âa]nico|estresse|transtorno|lombalgia|lombociatalgia|discopatia|h[ée]rnia|t[úu]nel\s+do\s+carpo|tendinite|tendinose|bursite|manguito|fibromialgia|artrose|artrite|sinovite|espondilo|cefaleia|enxaqueca|fratura|les[ãa]o|cirurgia|dor\s+lombar|coluna|cervicalgia|ci[áa]tica|gripe|dengue|covid|sinusite|pneumonia)\b/i) ||
                text.match(/\b(?:qual\s+(?:a\s+)?doen[çc]a\s+est[áa]\s+tratando|qual\s+o\s+motivo\s+do\s+afastamento|o\s+que\s+motivou\s+o\s+afastamento)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 7,
    numero: "07",
    pergunta: "Com que frequência comparece às consultas?",
    subtexto: "Periodicidade de acompanhamento médico",
    validar: (text) => {
      const hasTerapia = /\b(?:fisioterapia|psicoterapia|fisio|psico|fisioterapeuta|psic[óo]log[ao]|cinesioterapia|pilates|hidroterapia|acupuntura|rpg)\b/i.test(text);
      const hasConsultaMedica = /\b(?:consultas?|m[ée]dic[oa]s?|retornos?|comparece|psiquiatra|ortopedista|neurologista|reumatologista|cardiologista|ambulul?at[óo]rio)\b/i.test(text);
      if (hasTerapia && !hasConsultaMedica) {
        return { matched: false };
      }
      const m = text.match(/\b(?:frequ[êe]ncia|periodicidade|consultas?|retornos?|comparece|acompanhamento)\s*[:=]?\s*([^\.\;\n]+)/i) ||
                text.match(/\b(?:mensal(?:mente)?|quinzenal(?:mente)?|semanal(?:mente)?|bimestral|trimestral|semestral)\b/i) ||
                text.match(/\ba\s+cada\s+(\d+|um|uma|dois|duas|tr[êe]s|quinze|vinte|trinta)\s+(?:dias|semanas|meses)\b/i) ||
                text.match(/\bde\s+(\d+|um|dois|tr[êe]s|dez|quinze|vinte|trinta)\s+em\s+\d+\s+dias\b/i) ||
                text.match(/\b(?:todo\s+m[êe]s|toda\s+semana|uma\s+vez\s+por\s+m[êe]s|duas\s+vezes\s+por\s+m[êe]s|1x\s+ao\s+m[êe]s|1x\/m[êe]s)\b/i) ||
                text.match(/\b(?:passo|vou)\s+no\s+m[ée]dico\b/i) ||
                text.match(/\bconsultas?\s+regulares\b/i) ||
                text.match(/\b(?:com\s+que\s+frequ[êe]ncia\s+(?:voc[êe]\s+)?(?:comparece|vai)|de\s+quanto\s+em\s+quanto\s+tempo\s+vai\s+ao\s+m[ée]dico)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 8,
    numero: "08",
    pergunta: "Quais sintomas causam limitações para o trabalho?",
    subtexto: "Sintomatologia e impactos no trabalho",
    validar: (text) => {
      const m = text.match(/\b(?:sintomas?|limita[çc][ãa]o|limita[çc][õo]es|dificuldade\s+(?:para|de)|n[ãa]o\s+consig[ou]|impossibilitad[oa]|impede)\s*[:=]?\s*([^\.\;\n]+)/i) ||
                text.match(/\b(?:dor|dores|dor\s+lombar|parestesia|formigamento|fraqueza|perda\s+de\s+for[çc]a|irradia[çc][ãa]o|irradiada|limita[çc][ãa]o\s+de\s+movimento|rigidez|edema|incha[çc]o|fadiga|cansa[çc]o|ins[ôo]nia|choro|tristeza|ang[úu]stia|desespero|falta\s+de\s+concentra[çc][ãa]o|crise|p[âa]nico|ortost[áa]tic[ao]|sentad[ao]|carregamento|deambula[çc][ãa]o|andar|ficar\s+em\s+p[ée]|falta\s+de\s+ar|tontura|vertigem|tremor)\b/i) ||
                text.match(/\b(?:quais\s+(?:os\s+)?sintomas\s+causam\s+limita[çc][õo]es|o\s+que\s+voc[êe]\s+sente|quais\s+as\s+limita[çc][õo]es\s+para\s+o\s+trabalho)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 9,
    numero: "09",
    pergunta: "Faz o uso de quais medicações?",
    subtexto: "Medicações em uso contínuo ou temporário",
    validar: (text) => {
      const m = text.match(/\b(?:medica[çc][ãa]o|medica[çc][õo]es|rem[ée]dios?|medicamentos?|prescri[çc][ãa]o|uso\s+de|tomo|toma|tomando)\s*[:=]?\s*([^\.\;\n]+)/i) ||
                text.match(/\b(?:fluoxetina|sertralina|escitalopram|citalopram|venlafaxina|desvenlafaxina|duloxetina|paroxetina|clonazepam|rivotril|alprazolam|diazepam|quetiapina|risperidona|olanzapina|aripiprazol|pregabalina|gabapentina|amitriptilina|nortriptilina|ibuprofeno|cetoprofeno|dipirona|paracetamol|tramadol|code[íi]na|toragesic|torsilax|mioflex|anti-inflamat[óo]rio|cortic[óo]ide|prednisona|dexametasona|losartana|atenolol|metformina|omeprazol|ciclobenzaprina|zolpidem|bupropiona)\b/i) ||
                text.match(/\bn[ãa]o\s+tomo\s+(?:nenhum|rem[ée]dio|medica[çc][ãa]o)\b/i) ||
                text.match(/\bsem\s+medica[çc][ãa]o\b/i) ||
                text.match(/\b(?:faz\s+uso\s+de\s+qual\s+medica[çc][ãa]o|quais\s+rem[ée]dios\s+voc[êe]\s+toma|toma\s+algum\s+medicamento)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 10,
    numero: "10",
    pergunta: "Qual a dosagem (anotar mg/dia)? No caso de CID F, perguntar quando houve troca ou alteração das dosagens da medicação.",
    subtexto: "Posologia (mg/dia) e histórico de troca ou alteração de dose",
    validar: (text) => {
      const m = text.match(/\b(?:dosagem|dose|posologia|mg\/dia|miligramas)\s*[:=]?\s*([^\.\;\n]+)/i) ||
                text.match(/\b\d+\s*(?:mg|miligramas?|mcg|ml)\b/i) ||
                text.match(/\b(\d+|um|uma|dois|duas|tr[êe]s)\s+(?:comprimidos?|gotas?|c[áa]psulas?)\b/i) ||
                text.match(/\b(?:troca|trocou|altera[çc][ãa]o|alterou|mudou|aumentou|diminuiu|ajuste\s+de\s+dose|substitui[çc][ãa]o|mesma\s+dose|manteve\s+a\s+dose)\b/i) ||
                text.match(/\b(?:pela\s+manh[ãa]|de\s+manh[ãa]|[àa]\s+noite|ao\s+deitar|12\/12|8\/8|de\s+resgate|se\s+dor|uma\s+vez\s+ao\s+dia|duas\s+vezes\s+ao\s+dia)\b/i) ||
                text.match(/\b(?:qual\s+(?:é\s+)?a\s+dosagem|quantos\s+miligramas|houve\s+troca\s+de\s+dose)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  },
  {
    id: 11,
    numero: "11",
    pergunta: "Faz psicoterapia ou fisioterapia?",
    subtexto: "Psicoterapia, fisioterapia ou reabilitação",
    validar: (text) => {
      const m = text.match(/\b(?:psicoterapia|fisioterapia|fisioterapeuta|cinesioterapia|terapia|psic[óo]log[ao]|fisio\b|psico\b|pilates|hidroterapia|reabilita[çc][ãa]o|acupuntura|rpg|terapia\s+ocupacional|fonoaudiologia)\s*([^\.\;\n]*)/i) ||
                text.match(/\b(?:fa[çc]o|realizo|faz|realiza|estou\s+fazendo|t[ôo]\s+fazendo|iniciei|comecei|frequento)\s+(?:sess[õo]es\s+de\s+)?(?:fisioterapia|psicoterapia|fisio|psico|terapia|acompanhamento\s+psicol[óo]gico|reabilita[çc][ãa]o)\b/i) ||
                text.match(/\bn[ãa]o\s+(?:fa[çc]o|realizo|faz|realiza)\s+(?:fisio|psico|terapia|fisioterapia|psicoterapia)\b/i) ||
                text.match(/\bsem\s+(?:fisioterapia|psicoterapia)\b/i) ||
                text.match(/\b\d+\s*x(?:\s+por\s+semana|\/semana)\b/i);
      return m ? { matched: true, snippet: m[0].trim() } : { matched: false };
    }
  }
];

let ia2ColinhaStatus = {};
COLINHA_IA2_CONFIG.forEach(q => {
  ia2ColinhaStatus[q.id] = { matched: false, snippet: "", manualState: null };
});

let ia2Gravando = false;
let ia2TimerInterval = null;
let ia2SegundosDecorridos = 0;
let ia2SpeechRecognition = null;
let ia2AudioStream = null;
let ia2AudioContext = null;
let ia2Analyser = null;
let ia2AnimFrame = null;
let ia2MediaRecorder = null;
let ia2AudioChunks = [];
let ia2RestartTimeout = null;

let ia2SubViewAtual = "selecao";
let ia2DitadoEscritaAtivo = false;
let ia2DitadoEscritaRecognition = null;
let ia2DitadoEscritaStream = null;
let ia2DitadoEscritaRestartTimeout = null;
window.__ia2UltimoTextoProcessado = "";
window._ia2BaseTextGravacao = "";
window._ia2BaseTextEscrita = "";
window._ia2AbaTranscricaoAtual = "visual";
window._ia2DuvidasLowConfidence = [];
window.__ia2AudioBlobPendente = null;

function destacarDuvidasHtml(texto, duvidasPersonalizadas = []) {
  if (!texto) return { html: "", totalDuvidas: 0 };
  let html = esc(texto);
  let totalDuvidas = 0;

  // 1. Padrões clínicos, correções e hesitações
  const padroesDuvida = [
    {
      re: /\b(?:ano\s+é\s+\d+\s+não\s+é\s+\d+|\d+\s+não\s+é\s+\d+|não\s+é\s+\d+|ano\s+é\s+\d+)\b/gi,
      motivo: "Inconsistência ou autocorreção de data/ano detectada"
    },
    {
      re: /\bas\s+(?:psicoterapia|fisioterapia)\b/gi,
      motivo: "Possível falha fonética (esperado: 'faz psicoterapia/fisioterapia')"
    },
    {
      re: /\b10\s*mg\b/gi,
      motivo: "Dose de 10 mg atípica (conferir medicamento/dosagem)"
    },
    {
      re: /\b\d+\s+vezes\s+no\s+mês\b/gi,
      motivo: "Frequência mensal atípica para tratamento continuado"
    },
    {
      re: /\b(?:ou\s+melhor|acho\s+que|se\s+não\s+me\s+engano|talvez|não\s+tenho\s+certeza|não\s+lembro|mais\s+ou\s+menos|por\s+aí|esqueci|não\s+sei\s+dizer|sei\s+lá)\b/gi,
      motivo: "Hesitação, dúvida ou incerteza relatada pelo interlocutor"
    },
    {
      re: /\b(?:inaud[íi]vel|indeterminado|inconclusivo|\?{2,})\b/gi,
      motivo: "Termo inaudível ou não identificado com clareza pelo áudio"
    }
  ];

  padroesDuvida.forEach(p => {
    html = html.replace(p.re, (m, offset, full) => {
      const antes = full.slice(0, offset);
      const ultimoAbre = antes.lastIndexOf("<");
      const ultimoFecha = antes.lastIndexOf(">");
      if (ultimoAbre > ultimoFecha) return m;
      totalDuvidas++;
      return `<mark class="ia2-doubt-word" title="${p.motivo} — clique para editar">${m}</mark>`;
    });
  });

  // 2. Termos com baixa confiança acústica do SpeechRecognition (< 0.82)
  if (Array.isArray(duvidasPersonalizadas)) {
    duvidasPersonalizadas.forEach(trecho => {
      if (!trecho || trecho.length < 2) return;
      const safe = esc(trecho);
      const reTrecho = new RegExp(`(?<!<mark[^>]*>)\\b${safe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b(?![^<]*<\/mark>)`, "gi");
      html = html.replace(reTrecho, (m) => {
        totalDuvidas++;
        return `<mark class="ia2-doubt-word" title="Baixa confiança acústica do microfone — confira se a palavra está correta">${m}</mark>`;
      });
    });
  }

  return { html, totalDuvidas };
}

function atualizarGuiaPassosIA2(etapa) {
  const s1 = $("ia2GuideStep1");
  const s2 = $("ia2GuideStep2");
  const s3 = $("ia2GuideStep3");
  const btnFim = $("ia2BtnFinalizarGravacao");

  if (s1 && s2 && s3) {
    if (etapa === 1) {
      s1.className = "ia2-guide-step active";
      s2.className = "ia2-guide-step";
      s3.className = "ia2-guide-step";
    } else if (etapa === 2) {
      s1.className = "ia2-guide-step done";
      s2.className = "ia2-guide-step active";
      s3.className = "ia2-guide-step";
    } else if (etapa === 3) {
      s1.className = "ia2-guide-step done";
      s2.className = "ia2-guide-step done";
      s3.className = "ia2-guide-step active";
    }
  }

  if (btnFim) {
    if (etapa === 3) {
      btnFim.classList.add("ia2-btn-ready-pulse");
    } else {
      btnFim.classList.remove("ia2-btn-ready-pulse");
    }
  }
}

function estruturarTranscricaoEmDialogo(textoBruto) {
  if (!textoBruto || !textoBruto.trim()) {
    return { itens: [], plainText: "", totalDuvidas: 0, html: "" };
  }

  const raw = textoBruto.trim();

  // 1. Se o texto já estiver estruturado pela IA ("Médico Perito: ... / Periciado: ...") ou em tópicos ("• ..."),
  // preserva TODAS as perguntas (incluindo Perguntas Adicionais além das 11 da Colinha)
  if (/(?:^|\n)\s*(?:Médico(?:\s+Perito)?|Perito|Pergunta)\s*:/i.test(raw)) {
    const blocos = raw.split(/\n\s*\n+/).map(b => b.trim()).filter(Boolean);
    const itensEstruturados = [];
    blocos.forEach(bloco => {
      const linhas = bloco.split(/\n/).map(l => l.trim()).filter(Boolean);
      let perguntaTxt = "";
      let respostaTxt = "";
      let notaTxt = "";
      linhas.forEach(linha => {
        const mQ = linha.match(/^(?:Médico(?:\s+Perito)?|Perito|Pergunta)\s*:\s*(.*)$/i);
        const mA = linha.match(/^(?:Periciad[oa]|Paciente|Servidor(?:a)?|Resposta)\s*:\s*(.*)$/i);
        const mN = linha.match(/^(?:\[?Observação\]?|Nota)\s*:\s*(.*)$/i);
        if (mQ) {
          perguntaTxt = (perguntaTxt ? perguntaTxt + " " : "") + mQ[1].trim();
        } else if (mA) {
          respostaTxt = (respostaTxt ? respostaTxt + " " : "") + mA[1].trim();
        } else if (mN) {
          notaTxt = (notaTxt ? notaTxt + " " : "") + mN[1].trim();
        } else if (respostaTxt) {
          respostaTxt += " " + linha;
        } else if (perguntaTxt) {
          perguntaTxt += " " + linha;
        } else {
          notaTxt = (notaTxt ? notaTxt + " " : "") + linha;
        }
      });

      if (perguntaTxt || respostaTxt) {
        itensEstruturados.push({
          tipo: "qa",
          pergunta: perguntaTxt || "Pergunta realizada na consulta",
          perguntaOriginal: perguntaTxt || "Pergunta realizada na consulta",
          resposta: respostaTxt || "Não informado"
        });
      } else if (notaTxt) {
        itensEstruturados.push({ tipo: "nota", texto: notaTxt });
      }
    });

    if (itensEstruturados.length > 0) {
      let totalDuvidas = 0;
      let plainTextLines = [];
      let htmlCards = "";

      itensEstruturados.forEach((it, idx) => {
        if (it.tipo === "nota") {
          const d = destacarDuvidasHtml(it.texto, window._ia2DuvidasLowConfidence || []);
          totalDuvidas += d.totalDuvidas;
          plainTextLines.push(`Nota: ${it.texto}`);
          htmlCards += `
            <div class="ia2-qa-note">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
                <span class="ia2-qa-badge-note">📝 Anotação / Fala Complementar</span>
                <span style="font-size:10.5px;color:#64748B">✏️ Clique no texto para editar</span>
              </div>
              <div class="ia2-qa-note-text" contenteditable="true" data-idx="${idx}" onblur="salvarEdicaoVisualIA2()">${d.html}</div>
            </div>
          `;
        } else {
          const dQ = destacarDuvidasHtml(it.perguntaOriginal || it.pergunta, []);
          const dA = destacarDuvidasHtml(it.resposta, window._ia2DuvidasLowConfidence || []);
          totalDuvidas += dQ.totalDuvidas + dA.totalDuvidas;

          // Identificar se corresponde a algum item da colinha para exibir a badge (priorizando Item 11 sobre Item 07)
          let colId = null;
          const orderedCols = [
            ...COLINHA_IA2_CONFIG.filter(q => q.id === 11),
            ...COLINHA_IA2_CONFIG.filter(q => q.id !== 11 && q.id !== 7),
            ...COLINHA_IA2_CONFIG.filter(q => q.id === 7)
          ];
          for (const qCol of orderedCols) {
            const vResQ = qCol.validar(String(it.perguntaOriginal || it.pergunta || ""));
            if (vResQ && vResQ.matched) {
              colId = qCol.id;
              break;
            }
          }
          if (!colId) {
            for (const qCol of orderedCols) {
              const vRes = qCol.validar(`${it.pergunta} ${it.resposta}`);
              if (vRes && vRes.matched) {
                colId = qCol.id;
                break;
              }
            }
          }
          if (colId && ia2ColinhaStatus[colId] && ia2ColinhaStatus[colId].manualState !== false) {
            ia2ColinhaStatus[colId].matched = true;
            if (!ia2ColinhaStatus[colId].snippet) {
              ia2ColinhaStatus[colId].snippet = String(it.resposta || it.pergunta || "").slice(0, 60);
            }
          }
          const badgeColinha = colId
            ? `<span class="badge" style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;margin-left:auto;white-space:nowrap">Item ${String(colId).padStart(2, "0")}</span>`
            : `<span class="badge" style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;font-size:10px;font-weight:600;padding:1px 6px;border-radius:6px;margin-left:auto;white-space:nowrap">Pergunta da Consulta</span>`;

          plainTextLines.push(`Médico Perito: ${it.pergunta}\nPericiado: ${it.resposta}`);
          htmlCards += `
            <div class="ia2-qa-card">
              <div class="ia2-qa-q-row">
                <span class="ia2-qa-badge-q">👨‍⚕️ Médico Perito</span>
                <span class="ia2-qa-q-text">${dQ.html}</span>
                ${badgeColinha}
              </div>
              <div class="ia2-qa-a-row">
                <span class="ia2-qa-badge-a">👤 Paciente</span>
                <div class="ia2-qa-a-text" contenteditable="true" data-idx="${idx}" title="Clique para corrigir ou complementar esta resposta" onblur="salvarEdicaoVisualIA2()">${dA.html}</div>
              </div>
            </div>
          `;
        }
      });

      htmlCards += `
        <div style="text-align:center;margin-top:10px">
          <button type="button" class="btn btn-outline btn-sm" onclick="adicionarNotaManualVisualIA2()" style="font-size:12px;font-weight:700;color:#2563EB;border-color:#BFDBFE;background:#EFF6FF;padding:6px 14px;border-radius:8px">
            ➕ Adicionar Observação ou Resposta Manual
          </button>
        </div>
      `;

      return {
        itens: itensEstruturados,
        plainText: plainTextLines.join("\n\n").trim(),
        totalDuvidas,
        html: htmlCards
      };
    }
  }

  // Lista de padrões de perguntas clínicas com títulos padronizados (para texto corrido sem prefixo)
  const listaPerguntas = [
    { re: /\b(?:qual\s+(?:é\s+)?a\s+sua\s+idade|qual\s+(?:é\s+)?a\s+idade|qual\s+sua\s+idade|quantos\s+anos(?:\s+tem)?)\b/i, label: "Qual a sua idade?" },
    { re: /\b(?:(?:qual\s+(?:é\s+)?|e\s+)?(?:o\s+)?(?:seu\s+)?cargo|qual\s+(?:é\s+)?o\s+cargo|qual\s+a\s+(?:sua\s+)?fun[çc][ãa]o|qual\s+sua\s+profiss[ãa]o|sua\s+fun[çc][ãa]o|sua\s+profiss[ãa]o)\b/i, label: "Qual o seu cargo?" },
    { re: /\b(?:quanto\s+tempo\s+est[áa]\s+no\s+cargo|quanto\s+tempo\s+de\s+servi[çc]o|quanto\s+tempo\s+no\s+cargo|quanto\s+tempo)\b/i, label: "Quanto tempo está no cargo?" },
    { re: /\b(?:(?:voc[êe]\s+)?[ée]\s+(?:re)?adaptad[oa]|tem\s+(?:re)?adapta[çc][ãa]o|est[áa]\s+(?:re)?adaptad[oa])\b/i, label: "É readaptado(a)? Quais atividades exerce?" },
    { re: /\b(?:(?:qual\s+(?:foi\s+)?a\s+)?data\s+(?:do\s+)?diagn[óo]stico(?:\s+da\s+doen[çc]a)?|quando\s+come[çc]ou(?:\s+o\s+quadro|\s+a\s+doen[çc]a)?|quando\s+iniciou|in[íi]cio\s+dos\s+sintomas)\b/i, label: "Qual a data do diagnóstico / início da doença?" },
    { re: /\b(?:qual\s+(?:a\s+)?doen[çc]a(?:\s+est[áa]\s+tratando)?|qual\s+o\s+motivo\s+do\s+afastamento|o\s+que\s+motivou\s+o\s+afastamento|qual\s+o\s+diagn[óo]stico)\b/i, label: "Qual doença motivou o afastamento?" },
    { re: /\b(?:com\s+que\s+frequ[êe]ncia\s+comparece(?:\s+[àa]s\s+consultas)?|com\s+que\s+frequ[êe]ncia\s+vai(?:\s+ao\s+m[ée]dico)?|de\s+quanto\s+em\s+quanto\s+tempo|frequ[êe]ncia\s+das\s+consultas|(?:e\s+|quanto\s+[àa]s\s+|sobre\s+as\s+|[àa]s\s+)?consultas(?:\s+m[ée]dicas)?)\b/i, label: "Com que frequência comparece às consultas?" },
    { re: /\b(?:quais\s+sintomas\s+causam\s+limita[çc][õo]es(?:\s+para\s+o\s+trabalho)?|quais\s+(?:os\s+)?sintomas|o\s+que\s+sente|quais\s+as\s+limita[çc][õo]es|sintomas\s+que\s+impedem)\b/i, label: "Quais sintomas causam limitações para o trabalho?" },
    { re: /\b(?:faz\s+uso\s+de\s+qual\s+medica[çc][ãa]o|faz\s+uso\s+de\s+quais\s+medica[çc][õo]es|quais\s+rem[ée]dios(?:\s+toma|\s+est[áa]\s+tomando)?|toma\s+algum\s+rem[ée]dio|quais\s+medicamentos)\b/i, label: "Faz uso de quais medicações?" },
    { re: /\b(?:qual\s+a\s+dosagem|qual\s+a\s+dose|quantos\s+miligramas|qual\s+a\s+posologia|houve\s+troca\s+de\s+dosagem)\b/i, label: "Qual a dosagem e posologia?" },
    { re: /\b(?:(?:faz|as)\s+psicoterapia\s+ou\s+fisioterapia|(?:faz|as)\s+fisioterapia\s+ou\s+psicoterapia|faz\s+fisio\s+ou\s+psico|faz\s+fisioterapia|faz\s+psicoterapia)\b/i, label: "Faz psicoterapia ou fisioterapia?" }
  ];

  // Encontrar todas as ocorrências de perguntas no texto
  const matches = [];
  listaPerguntas.forEach(qDef => {
    let m;
    const regexGlobal = new RegExp(qDef.re.source, "gi");
    while ((m = regexGlobal.exec(raw)) !== null) {
      matches.push({
        index: m.index,
        length: m[0].length,
        rawQuestion: m[0],
        label: qDef.label
      });
    }
  });

  // Ordenar matches pela posição no texto
  matches.sort((a, b) => a.index - b.index);

  // Se não encontrar nenhuma pergunta formatada, trata como bloco clínico / observação
  if (matches.length === 0) {
    const resDuvida = destacarDuvidasHtml(raw, window._ia2DuvidasLowConfidence || []);
    const plain = raw;
    const html = `
      <div class="ia2-qa-note">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
          <span class="ia2-qa-badge-note">Observação / Fala Livre</span>
          <span style="font-size:10.5px;color:#64748B">✏️ Clique no texto para editar</span>
        </div>
        <div class="ia2-qa-note-text" contenteditable="true" onblur="salvarEdicaoVisualIA2()">${resDuvida.html}</div>
      </div>
      <div style="text-align:center;margin-top:10px">
        <button type="button" class="btn btn-outline btn-sm" onclick="adicionarNotaManualVisualIA2()" style="font-size:12px;font-weight:700;color:#2563EB;border-color:#BFDBFE;background:#EFF6FF;padding:6px 14px;border-radius:8px">
          ➕ Adicionar Observação ou Resposta Manual
        </button>
      </div>
    `;
    return {
      itens: [{ tipo: "nota", texto: raw }],
      plainText: plain,
      totalDuvidas: resDuvida.totalDuvidas,
      html
    };
  }

  const itens = [];
  let totalDuvidas = 0;

  // Se houver texto ANTES da primeira pergunta (ex: introdução do atendimento)
  if (matches[0].index > 0) {
    const preTexto = raw.substring(0, matches[0].index).trim();
    if (preTexto) {
      itens.push({ tipo: "nota", texto: preTexto });
    }
  }

  // Fatiar cada par Pergunta -> Resposta
  for (let i = 0; i < matches.length; i++) {
    const curr = matches[i];
    const nextStart = (i + 1 < matches.length) ? matches[i + 1].index : raw.length;
    const respRaw = raw.substring(curr.index + curr.length, nextStart).trim();

    itens.push({
      tipo: "qa",
      pergunta: curr.label || curr.rawQuestion,
      perguntaOriginal: curr.rawQuestion,
      resposta: respRaw || "Não informado"
    });
  }

  // Gerar plainText formatado (para o textarea e backend) e HTML rico (para o visual)
  let plainTextLines = [];
  let htmlCards = "";

  itens.forEach((it, idx) => {
    if (it.tipo === "nota") {
      const d = destacarDuvidasHtml(it.texto, window._ia2DuvidasLowConfidence || []);
      totalDuvidas += d.totalDuvidas;
      plainTextLines.push(`[Observação]: ${it.texto}\n`);
      htmlCards += `
        <div class="ia2-qa-note">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
            <span class="ia2-qa-badge-note">Observação / Fala</span>
            <span style="font-size:10.5px;color:#64748B">✏️ Clique para editar</span>
          </div>
          <div class="ia2-qa-note-text" contenteditable="true" data-idx="${idx}" onblur="salvarEdicaoVisualIA2()">${d.html}</div>
        </div>
      `;
    } else {
      const dQ = destacarDuvidasHtml(it.perguntaOriginal || it.pergunta, window._ia2DuvidasLowConfidence || []);
      const dA = destacarDuvidasHtml(it.resposta, window._ia2DuvidasLowConfidence || []);
      totalDuvidas += dQ.totalDuvidas + dA.totalDuvidas;

      plainTextLines.push(`• ${it.pergunta}\n  ${it.resposta}\n`);
      htmlCards += `
        <div class="ia2-qa-card">
          <div class="ia2-qa-q-row">
            <span class="ia2-qa-badge-q">Pergunta</span>
            <span class="ia2-qa-q-text">${dQ.html}</span>
          </div>
          <div class="ia2-qa-a-row">
            <span class="ia2-qa-badge-a">Resposta</span>
            <div class="ia2-qa-a-text" contenteditable="true" data-idx="${idx}" title="Clique para corrigir ou complementar esta resposta" onblur="salvarEdicaoVisualIA2()">${dA.html}</div>
          </div>
        </div>
      `;
    }
  });

  htmlCards += `
    <div style="text-align:center;margin-top:10px">
      <button type="button" class="btn btn-outline btn-sm" onclick="adicionarNotaManualVisualIA2()" style="font-size:12px;font-weight:700;color:#2563EB;border-color:#BFDBFE;background:#EFF6FF;padding:6px 14px;border-radius:8px">
        ➕ Adicionar Observação ou Resposta Manual
      </button>
    </div>
  `;

  return {
    itens,
    plainText: plainTextLines.join("\n").trim(),
    totalDuvidas,
    html: htmlCards
  };
}

function adicionarNotaManualVisualIA2() {
  const container = $("ia2GravacaoVisual");
  if (!container) return;
  const noteDiv = document.createElement("div");
  noteDiv.className = "ia2-qa-note";
  noteDiv.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
      <span class="ia2-qa-badge-note">📝 Anotação Manual do Médico</span>
      <span style="font-size:10.5px;color:#64748B">Digite abaixo e clique fora para salvar</span>
    </div>
    <div class="ia2-qa-note-text" contenteditable="true" onblur="salvarEdicaoVisualIA2()" style="min-height:24px;background:#fff;padding:6px 8px;border-radius:6px;border:1px solid #93C5FD"></div>
  `;
  container.appendChild(noteDiv);
  const editable = noteDiv.querySelector(".ia2-qa-note-text");
  if (editable) {
    setTimeout(() => {
      try {
        editable.focus();
        noteDiv.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch (_) {}
    }, 50);
  }
}

function trocarAbaTranscricaoIA2(aba) {
  window._ia2AbaTranscricaoAtual = aba;
  const visual = $("ia2GravacaoVisual");
  const textarea = $("ia2GravacaoTranscricao");
  const btnVisual = $("ia2BtnAbaVisual");
  const btnTexto = $("ia2BtnAbaTexto");

  if (aba === "visual") {
    if (visual) visual.style.display = "block";
    if (textarea) textarea.style.display = "none";
    if (btnVisual) {
      btnVisual.style.background = "#2563EB";
      btnVisual.style.color = "#fff";
    }
    if (btnTexto) {
      btnTexto.style.background = "transparent";
      btnTexto.style.color = "#64748B";
    }
    atualizarVisualTranscricaoIA2(false);
  } else {
    if (visual) visual.style.display = "none";
    if (textarea) textarea.style.display = "block";
    if (btnVisual) {
      btnVisual.style.background = "transparent";
      btnVisual.style.color = "#64748B";
    }
    if (btnTexto) {
      btnTexto.style.background = "#2563EB";
      btnTexto.style.color = "#fff";
    }
    if (textarea) setTimeout(() => { try { textarea.focus(); } catch (_) {} }, 50);
  }
}

function atualizarVisualTranscricaoIA2(forcarSincronizacaoTexto = false) {
  const container = $("ia2GravacaoVisual");
  const tArea = $("ia2GravacaoTranscricao");
  if (!container || !tArea) return;

  const raw = tArea.value || "";
  if (!raw.trim()) {
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:#94A3B8;text-align:center;padding:24px">
        <div style="width:64px;height:64px;border-radius:50%;background:#F1F5F9;display:flex;align-items:center;justify-content:center;font-size:30px;margin-bottom:12px">🎙️</div>
        <p style="font-size:15px;max-width:420px;margin:0 0 8px;color:#334155;font-weight:800">Passo 1: Clique no botão verde "1. Iniciar Gravação" acima</p>
        <span style="font-size:12.5px;color:#64748B;max-width:440px;line-height:1.5">Converse normalmente com o paciente. Quando você clicar em <strong>Pausar</strong>, a IA escreverá todo o diálogo aqui e mostrará se faltou alguma pergunta da Colinha.</span>
      </div>
    `;
    const bDuvidas = $("ia2BadgeDuvidas");
    if (bDuvidas) bDuvidas.style.display = "none";
    const lDuvidas = $("ia2DuvidasLegenda");
    if (lDuvidas) lDuvidas.style.display = "none";
    return;
  }

  const res = estruturarTranscricaoEmDialogo(raw);
  container.innerHTML = res.html;

  const bDuvidas = $("ia2BadgeDuvidas");
  const qDuvidas = $("ia2QtdDuvidas");
  const lDuvidas = $("ia2DuvidasLegenda");

  if (res.totalDuvidas > 0) {
    if (bDuvidas) bDuvidas.style.display = "inline-flex";
    if (qDuvidas) qDuvidas.textContent = res.totalDuvidas;
    if (lDuvidas) lDuvidas.style.display = "inline";
  } else {
    if (bDuvidas) bDuvidas.style.display = "none";
    if (lDuvidas) lDuvidas.style.display = "none";
  }

  if (forcarSincronizacaoTexto && res.plainText) {
    tArea.value = res.plainText;
    window._ia2BaseTextGravacao = res.plainText;
    analisarColinhaEmTempoReal(res.plainText);
    atualizarContadorGravacaoIA2();
  }
}

function salvarEdicaoVisualIA2() {
  const container = $("ia2GravacaoVisual");
  const tArea = $("ia2GravacaoTranscricao");
  if (!container || !tArea) return;

  const cards = container.querySelectorAll(".ia2-qa-card, .ia2-qa-note");
  if (!cards || cards.length === 0) return;

  const lines = [];
  cards.forEach(card => {
    if (card.classList.contains("ia2-qa-note")) {
      const txt = (card.querySelector(".ia2-qa-note-text")?.innerText || "").trim();
      if (txt) lines.push(`Nota: ${txt}`);
    } else {
      const q = (card.querySelector(".ia2-qa-q-text")?.innerText || "").trim();
      const aEl = card.querySelector(".ia2-qa-a-text");
      let a = (aEl?.innerText || "").trim();
      if (/^Clique para preencher a resposta/i.test(a)) {
        a = "";
      } else if (!a && aEl && aEl.getAttribute("data-placeholder") === "true") {
        aEl.innerHTML = `<span style="color:#94A3B8;font-style:italic">Clique para preencher a resposta do paciente...</span>`;
      }
      const colId = parseInt(card.getAttribute("data-colinha-id") || "0", 10);
      if (a) {
        if (colId && ia2ColinhaStatus[colId]) {
          ia2ColinhaStatus[colId].matched = true;
          ia2ColinhaStatus[colId].snippet = a;
        }
        lines.push(`Médico Perito: ${q}\nPericiado: ${a}`);
      }
    }
  });

  const fullText = lines.join("\n\n").trim();
  tArea.value = fullText;
  window._ia2BaseTextGravacao = fullText;
  analisarColinhaEmTempoReal(fullText);
  renderizarColinhaIA2();
  atualizarBannerCamposNaoPerguntadosIA2();
  atualizarContadorGravacaoIA2();
}

let _ia2RefinandoAtivo = false;
let _ia2RefinandoPromise = null;

async function refinarDialogoComIA2(automatico = false) {
  if (_ia2RefinandoAtivo && _ia2RefinandoPromise) {
    return _ia2RefinandoPromise;
  }
  const tArea = $("ia2GravacaoTranscricao");
  const rawText = (tArea?.value || "").trim();
  const audioBlob = window.__ia2AudioBlobPendente || (
    Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0
      ? new Blob(ia2AudioChunks, { type: (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm" })
      : null
  );
  const hasAudio = Boolean(audioBlob && audioBlob.size > 200);

  if (!hasAudio && rawText.length < 5) {
    if (!automatico) toast("Nenhuma gravação ou texto para refinar.");
    return null;
  }

  _ia2RefinandoAtivo = true;
  const bar = $("ia2RefinandoBar");
  const barTxt = $("ia2RefinandoText");
  if (bar) {
    bar.style.display = "flex";
    if (barTxt) {
      barTxt.textContent = hasAudio 
        ? "✨ IA Gemini transcrevendo áudio, identificando vozes e separando falas..." 
        : "✨ IA Médica estruturando diálogo e reconhecendo perguntas...";
    }
  }

  _ia2RefinandoPromise = (async () => {
    try {
      const formData = new FormData();
      if (hasAudio) {
        const mimeType = audioBlob.type || (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm";
        const fileName = audioBlob.name || "consulta_pericial.webm";
        formData.append("audio", audioBlob, fileName);
      }
      if (rawText) {
        formData.append("texto_rascunho", rawText);
      }

      const apiUrl = `${getApiBase()}/api/ai/refinar-dialogo-ia2`;
      const resp = await (window.AmbientalAuth ? window.AmbientalAuth.authFetch : fetch)(apiUrl, {
        method: "POST",
        body: formData
      });

      if (!resp.ok) {
        let errDetail = `Status ${resp.status}`;
        try {
          const errJson = await resp.json();
          errDetail = errJson?.error?.message || errJson?.detail || errJson?.message || errDetail;
        } catch (_) {}
        throw new Error(`Falha no servidor (${errDetail})`);
      }

      const resJson = await resp.json();
      const resData = (resJson && (resJson.data || (resJson.success && resJson))) || null;
      if (resData) {
        const { dialogo, colinha_status, total_duvidas } = resData;
        let texto_formatado = (resData.texto_formatado || "").trim();
        window._ia2DuvidasLowConfidence = [];
        window.__ia2JaTranscreveuOuRefinou = true;
        window.__ia2UltimoAudioSizeTranscrito = hasAudio ? audioBlob.size : 0;

        // Reconstrução de segurança caso o backend não tenha devolvido texto_formatado mas tenha devolvido diálogo
        if (!texto_formatado && Array.isArray(dialogo) && dialogo.length > 0) {
          const lines = [];
          dialogo.forEach(it => {
            if (it.tipo === "qa") {
              if (it.pergunta) lines.push(`Médico Perito: ${it.pergunta}`);
              if (it.resposta) lines.push(`Periciado: ${it.resposta}`);
            } else if (it.texto || it.resposta) {
              lines.push(`Nota: ${it.texto || it.resposta}`);
            }
          });
          texto_formatado = lines.join("\n\n");
        }

        // Normalizar colinha_id no diálogo para garantir que fisioterapia/psicoterapia seja sempre Item 11 (e nunca Item 07)
        const qCol11 = COLINHA_IA2_CONFIG.find(q => q.id === 11);
        if (Array.isArray(dialogo) && qCol11) {
          dialogo.forEach(item => {
            if (item && item.tipo !== "nota") {
              const qaText = `${item.pergunta || ""} ${item.resposta || ""}`;
              const v11 = qCol11.validar(qaText);
              if (v11 && v11.matched) {
                item.colinha_id = 11;
                if (ia2ColinhaStatus[11] && ia2ColinhaStatus[11].manualState !== false) {
                  ia2ColinhaStatus[11].matched = true;
                  ia2ColinhaStatus[11].aiMatched = true;
                  ia2ColinhaStatus[11].snippet = String(item.resposta || v11.snippet || "").slice(0, 60);
                }
              }
            }
          });
        }

        // 1. Atualizar colinha pericial semanticamente e banner de campos não perguntados
        if (Array.isArray(colinha_status)) {
          colinha_status.forEach(it => {
            if (it && it.id && ia2ColinhaStatus[it.id]) {
              if (it.id === 11 && ia2ColinhaStatus[11].aiMatched && !it.matched) {
                return;
              }
              ia2ColinhaStatus[it.id].matched = !!it.matched;
              ia2ColinhaStatus[it.id].aiMatched = !!it.matched;
              if (it.snippet) {
                ia2ColinhaStatus[it.id].snippet = it.snippet;
                ia2ColinhaStatus[it.id].aiSnippet = it.snippet;
              } else if (!it.matched) {
                ia2ColinhaStatus[it.id].snippet = "";
                ia2ColinhaStatus[it.id].aiSnippet = "";
              }
            }
          });
          renderizarColinhaIA2();
          atualizarBannerCamposNaoPerguntadosIA2();
        } else {
          renderizarColinhaIA2();
          atualizarBannerCamposNaoPerguntadosIA2();
        }

        // 2. Atualizar textarea e base de texto
        if (texto_formatado) {
          tArea.value = texto_formatado;
          window._ia2BaseTextGravacao = texto_formatado;
          atualizarContadorGravacaoIA2();
        }

        // 3. Renderizar cartões do diálogo com badges da colinha e dúvidas
        const containerVisual = $("ia2GravacaoVisual");
        if (containerVisual && Array.isArray(dialogo) && dialogo.length > 0) {
          let htmlCards = "";
          let countDuvidas = 0;

          dialogo.forEach((item, idx) => {
            if (item.tipo === "nota") {
              const d = destacarDuvidasHtml(item.texto || item.resposta || "", item.duvidas || []);
              countDuvidas += d.totalDuvidas;
              htmlCards += `
                <div class="ia2-qa-note">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
                    <span class="ia2-qa-badge-note">📝 Observação / Fala Livre</span>
                    <span style="font-size:10.5px;color:#64748B">✏️ Clique no texto para editar</span>
                  </div>
                  <div class="ia2-qa-note-text" contenteditable="true" data-idx="${idx}" onblur="salvarEdicaoVisualIA2()">${d.html}</div>
                </div>
              `;
            } else {
              const dQ = destacarDuvidasHtml(item.pergunta || "", []);
              const dA = destacarDuvidasHtml(item.resposta || "", item.duvidas || []);
              countDuvidas += dQ.totalDuvidas + dA.totalDuvidas;
              const badgeColinha = item.colinha_id 
                ? `<span class="badge" style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;margin-left:auto;white-space:nowrap">Item ${String(item.colinha_id).padStart(2, "0")}</span>` 
                : `<span class="badge" style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;font-size:10px;font-weight:600;padding:1px 6px;border-radius:6px;margin-left:auto;white-space:nowrap">Pergunta Adicional</span>`;

              htmlCards += `
                <div class="ia2-qa-card" data-colinha-id="${item.colinha_id || ''}">
                  <div class="ia2-qa-q-row">
                    <span class="ia2-qa-badge-q">👨‍⚕️ Médico Perito</span>
                    <span class="ia2-qa-q-text">${dQ.html}</span>
                    ${badgeColinha}
                  </div>
                  <div class="ia2-qa-a-row">
                    <span class="ia2-qa-badge-a">👤 Paciente / Servidor</span>
                    <div class="ia2-qa-a-text" contenteditable="true" data-idx="${idx}" title="Clique para corrigir ou complementar esta resposta" onblur="salvarEdicaoVisualIA2()">${dA.html}</div>
                  </div>
                </div>
              `;
            }
          });

          htmlCards += `
            <div style="text-align:center;margin-top:10px">
              <button type="button" class="btn btn-outline btn-sm" onclick="adicionarNotaManualVisualIA2()" style="font-size:12px;font-weight:700;color:#2563EB;border-color:#BFDBFE;background:#EFF6FF;padding:6px 14px;border-radius:8px">
                ➕ Adicionar Observação ou Resposta Manual
              </button>
            </div>
          `;

          containerVisual.innerHTML = htmlCards;

          // Atualizar badges de dúvidas
          const totalD = total_duvidas !== undefined ? total_duvidas : countDuvidas;
          const bDuvidas = $("ia2BadgeDuvidas");
          const qDuvidas = $("ia2QtdDuvidas");
          const lDuvidas = $("ia2DuvidasLegenda");
          if (totalD > 0) {
            if (bDuvidas) bDuvidas.style.display = "inline-flex";
            if (qDuvidas) qDuvidas.textContent = totalD;
            if (lDuvidas) lDuvidas.style.display = "inline";
          } else {
            if (bDuvidas) bDuvidas.style.display = "none";
            if (lDuvidas) lDuvidas.style.display = "none";
          }
        }

        const badgeStatus = $("ia2GravacaoStatusBadge");
        if (badgeStatus && !ia2Gravando) {
          badgeStatus.style.background = "#ECFDF5";
          badgeStatus.style.color = "#047857";
          badgeStatus.style.borderColor = "#A7F3D0";
          badgeStatus.innerHTML = "✅ Transcrição pronta! Confira abaixo ou clique em '3. Finalizar Atendimento'";
        }

        atualizarGuiaPassosIA2(3);

        if (!automatico) {
          toast("✨ Diálogo refinado e colinha pericial atualizada com IA!");
        }
        return { ...resData, texto_formatado };
      }
      return null;
    } catch (err) {
      console.error("Falha no refinamento automático por IA:", err);
      atualizarVisualTranscricaoIA2(false);
      if (!automatico) {
        toast("Não foi possível conectar à IA: " + (err.message || "Erro de conexão"));
      }
      throw err;
    } finally {
      _ia2RefinandoAtivo = false;
      _ia2RefinandoPromise = null;
      if (bar) bar.style.display = "none";
    }
  })();

  return _ia2RefinandoPromise;
}

function organizarTranscricaoManualmenteIA2() {
  const tArea = $("ia2GravacaoTranscricao");
  if (!tArea || !tArea.value.trim()) {
    toast("Nenhuma transcrição para organizar.");
    return;
  }
  trocarAbaTranscricaoIA2("visual");
  refinarDialogoComIA2(false);
}

function formatarDataIsoParaBr(str) {
  if (!str) return "";
  const s = String(str).trim();
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) return `${mIso[3]}/${mIso[2]}/${mIso[1]}`;
  const mBr = s.match(/^(\d{1,2})[/\-\.](\d{1,2})[/\-\.](\d{4})/);
  if (mBr) return `${mBr[1].padStart(2, "0")}/${mBr[2].padStart(2, "0")}/${mBr[3]}`;
  return s;
}

function abrirModoIA2(view = "selecao") {
  if (typeof isModoIA2Habilitado === "function" && !isModoIA2Habilitado()) {
    toast("O Modo IA 2.0 está disponível exclusivamente para médicos configurados no Modo IA na Gestão de Médicos.");
    return;
  }
  syncState();
  const v = values();

  // Atualizar barra de identificação
  const nome = state.aux?.nomePaciente || state.nomePaciente || v.nomePaciente || $("agilNomePaciente")?.value || $("nomePaciente")?.value || "Não informado";
  const cpf = formatCPF(state.aux?.cpfPaciente || state.cpfPaciente || v.cpfPaciente || $("agilCpfPaciente")?.value || $("cpfPaciente")?.value || "");
  const cargo = state.aux?.cargo || state.cargo || v.cargo || $("agilCargo")?.value || $("cargo")?.value || "Não informado";
  const isUuidVal = (x) => Boolean(x && /^[0-9a-fA-F-]{36}$/.test(String(x).trim()));
  const protoCand = state.protocolo || state.aux?.protocolo || state.aux?.agenda_protocolo || (new URLSearchParams(location.search).get("protocolo")) || "";
  let atd = state.atendimento || v.atendimento || $("atd")?.value || "";
  if ((!atd || isUuidVal(atd)) && protoCand) {
    atd = protoCand;
    state.atendimento = protoCand;
    if ($("atd")) $("atd").value = protoCand;
    if ($("atdNumber")) $("atdNumber").textContent = protoCand;
  }
  atd = atd || "—";
  const diasSol = state.diasSolicitados || state.aux?.diasSolicitados || v.diasSolicitados || $("agilDiasSolicitados")?.value || $("diasSolicitados")?.value || "";
  const dtDoc = state.dataDocumento || state.aux?.dataDocumento || v.dataDocumento || $("agilDataDocumento")?.value || $("dataDocumento")?.value || "";
  const dtExp = state.aux?.dataExpedicao || state.dataExpedicao || v.dataExpedicao || $("agilDataExpedicao")?.value || $("dataExpedicao")?.value || "";

  if ($("ia2PatientNome")) $("ia2PatientNome").textContent = nome;
  if ($("ia2PatientCpf")) $("ia2PatientCpf").textContent = cpf || "Não informado";
  if ($("ia2PatientCargo")) $("ia2PatientCargo").textContent = cargo;
  if ($("ia2PatientAtd")) $("ia2PatientAtd").textContent = atd;
  if ($("ia2PatientDataAtestado")) $("ia2PatientDataAtestado").textContent = formatarDataIsoParaBr(dtDoc) || "—";
  if ($("ia2PatientDias")) $("ia2PatientDias").textContent = diasSol ? `${diasSol} dia${diasSol > 1 ? "s" : ""}` : "—";
  if ($("ia2PatientExpedicao")) $("ia2PatientExpedicao").textContent = formatarDataIsoParaBr(dtExp) || "—";

  if (typeof recalcularRetroacaoAgil === "function") {
    try { recalcularRetroacaoAgil(); } catch (e) { /* ignore */ }
  }

  const isRetroInvalida = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const badgeRetroBarra = $("ia2BadgeRetroacaoBarra");
  if (badgeRetroBarra) {
    badgeRetroBarra.style.display = isRetroInvalida ? "inline-flex" : "none";
  }
  if (typeof atualizarBannerReadaptado === "function") atualizarBannerReadaptado();

  document.body.classList.add("modo-ia2-active");
  const container = $("containerModoIA2");
  if (container) container.style.display = "block";

  let targetView = view;
  if (targetView === "selecao") {
    const urlSub = new URLSearchParams(location.search).get("subview");
    const hasSavedEscrita = Boolean(
      (state?.aux?.ia2EscritaTexto || state?.ia2EscritaTexto || $("ia2EscritaText")?.value || "").trim()
    );
    if (urlSub === "escrita" || hasSavedEscrita) {
      targetView = "escrita";
    }
  }
  trocarSubViewIA2(targetView);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function sairModoIA2() {
  if (ia2Gravando) {
    pausarGravacaoIA2();
  }
  if (ia2DitadoEscritaAtivo) {
    alternarDitadoVozEscritaIA2();
  }
  document.body.classList.remove("modo-ia2-active");
  const container = $("containerModoIA2");
  if (container) container.style.display = "none";
  toast("Visualizando prontuário médico.");
}

function trocarSubViewIA2(view) {
  ia2SubViewAtual = view;
  const vSelecao = $("ia2ViewSelecao");
  const vGravacao = $("ia2ViewGravacao");
  const vEscrita = $("ia2ViewEscrita");

  if (vSelecao) vSelecao.style.display = (view === "selecao" ? "block" : "none");
  if (vGravacao) vGravacao.style.display = (view === "gravacao" ? "block" : "none");
  if (vEscrita) vEscrita.style.display = (view === "escrita" ? "block" : "none");

  // Atualizar botões de alternância rápida na barra superior do paciente
  const topBtnGravacao = $("ia2TopBtnGravacao");
  const topBtnEscrita = $("ia2TopBtnEscrita");
  if (topBtnGravacao) {
    topBtnGravacao.classList.toggle("active", view === "gravacao");
  }
  if (topBtnEscrita) {
    topBtnEscrita.classList.toggle("active", view === "escrita");
  }

  if (view === "gravacao") {
    const transStage = $("ia2GravacaoTransitionState");
    if (transStage) transStage.style.display = "none";

    const hasActiveContent = Boolean(
      ia2Gravando ||
      window.__ia2ColinhaAtivaNaTela ||
      window.__ia2DialogoRevelado ||
      (Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0) ||
      window.__ia2AudioBlobPendente ||
      window.__ia2JaTranscreveuOuRefinou
    );
    const heroScreen = $("ia2GravacaoEstadoInicial");
    const workScreen = $("ia2GravacaoWorkspaceAtivo");
    if (hasActiveContent) {
      if (heroScreen) heroScreen.style.display = "none";
      if (workScreen) {
        workScreen.style.display = "block";
        if (window.__ia2DialogoRevelado || window.__ia2JaTranscreveuOuRefinou) {
          workScreen.classList.remove("ia2-focus-colinha-mode");
          workScreen.classList.add("ia2-full-review-mode");
        } else {
          workScreen.classList.remove("ia2-full-review-mode");
          workScreen.classList.add("ia2-focus-colinha-mode");
        }
      }
      renderizarColinhaIA2();
      sincronizarBotaoFinalizarGravacaoIA2();
    } else {
      if (heroScreen) heroScreen.style.display = "flex";
      if (workScreen) workScreen.style.display = "none";
    }
    const tArea = $("ia2GravacaoTranscricao");
    if (tArea) {
      window._ia2BaseTextGravacao = (tArea.value || "").trim();
      analisarColinhaEmTempoReal(tArea.value || "");
      atualizarContadorGravacaoIA2();
      if (window.__ia2DialogoRevelado || window.__ia2JaTranscreveuOuRefinou) {
        atualizarVisualTranscricaoIA2(false);
      }
    }
    if (window.__ia2DialogoRevelado || window.__ia2JaTranscreveuOuRefinou) {
      atualizarGuiaPassosIA2(3);
    } else if (ia2Gravando) {
      atualizarGuiaPassosIA2(1);
    } else {
      atualizarGuiaPassosIA2(2);
    }
  } else if (view === "escrita") {
    if (typeof restaurarRascunhoEscritaIA2 === "function") restaurarRascunhoEscritaIA2();
    const tEsc = $("ia2EscritaText");
    if (tEsc) {
      window._ia2BaseTextEscrita = (tEsc.value || "").trim();
      atualizarContadorEscritaIA2();
      setTimeout(() => { try { tEsc.focus(); } catch (_) {} }, 100);
    }
  }
}

function sincronizarBotaoFinalizarGravacaoIA2() {
  const btnIcon = $("ia2BtnFinalizarIcon");
  const btnLabel = $("ia2BtnFinalizarLabel");
  const revelado = Boolean(window.__ia2DialogoRevelado || window.__ia2JaTranscreveuOuRefinou);
  if (revelado) {
    if (btnIcon) btnIcon.textContent = "🏁";
    if (btnLabel) btnLabel.textContent = "Concluir e Gerar Laudo ➜";
  } else {
    if (btnIcon) btnIcon.textContent = "✨";
    if (btnLabel) btnLabel.textContent = "Finalizar e Gerar Perguntas ➜";
  }
}

let _ia2InlineTransicaoTimer = null;
function configurarTransicaoInlineGravacaoIA2(modo) {
  const stage = $("ia2GravacaoTransitionState");
  const orb = $("ia2TransicaoIconOrb");
  const badge = $("ia2TransicaoBadge");
  const titulo = $("ia2TransicaoTitulo");
  const sub = $("ia2TransicaoSubtitulo");
  const fill = $("ia2TransicaoProgressFill");
  const stepLbl = $("ia2TransicaoStepLabel");
  const preview = $("ia2TransicaoPreviewContainer");

  if (!stage) return;
  if (_ia2InlineTransicaoTimer) {
    clearInterval(_ia2InlineTransicaoTimer);
    _ia2InlineTransicaoTimer = null;
  }

  if (modo === "colinha") {
    stage.className = "ia2-transition-stage mode-colinha";
    if (orb) orb.textContent = "📋";
    if (badge) badge.textContent = "ETAPA 1 • ROTEIRO INTELIGENTE";
    if (titulo) titulo.textContent = "Gerando colinha...";
    if (sub) {
      sub.textContent = "Preparando os 11 tópicos essenciais do roteiro pericial e ativando o microfone em modo limpo e sem distrações.";
    }
    if (fill) fill.style.width = "22%";
    if (stepLbl) stepLbl.textContent = "✨ Estruturando checklist pericial da consulta...";
    if (preview) {
      const sampleCols = COLINHA_IA2_CONFIG.slice(0, 6);
      preview.innerHTML = sampleCols.map((q, idx) => `
        <div class="ia2-skel-pill" style="animation-delay:${idx * 0.08}s">
          <span class="ia2-skel-pill-num">${q.numero}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(q.pergunta)}</span>
        </div>
      `).join("");
    }

    const fasesColinha = [
      { pct: 48, txt: "🎙️ Calibrando microfone com redução de ruído..." },
      { pct: 78, txt: "📋 Carregando os 11 itens do roteiro pericial..." },
      { pct: 96, txt: "✅ Colinha pronta! Abrindo tela focada..." }
    ];
    let fIdx = 0;
    _ia2InlineTransicaoTimer = setInterval(() => {
      if (fIdx < fasesColinha.length) {
        if (fill) fill.style.width = `${fasesColinha[fIdx].pct}%`;
        if (stepLbl) stepLbl.textContent = fasesColinha[fIdx].txt;
        fIdx++;
      }
    }, 320);
  } else {
    stage.className = "ia2-transition-stage mode-dialogo";
    if (orb) orb.textContent = "💬";
    if (badge) badge.textContent = "ETAPA 2 • ESTRUTURAÇÃO DE FALAS";
    if (titulo) titulo.textContent = "Gerando perguntas e respostas...";
    if (sub) {
      sub.textContent = "Analisando o atendimento, separando as falas (Médico Perito × Paciente) e montando os campos de fala estruturados.";
    }
    if (fill) fill.style.width = "20%";
    if (stepLbl) stepLbl.textContent = "🎙️ Processando áudio e identificando interlocutores...";
    if (preview) {
      preview.innerHTML = [0, 1, 2].map(idx => `
        <div class="ia2-skel-qa" style="animation-delay:${idx * 0.12}s">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span style="font-size:10.5px;font-weight:800;color:#1D4ED8;background:#EFF6FF;padding:2px 7px;border-radius:4px">👨‍⚕️ Médico Perito • Pergunta ${idx + 1}</span>
            <span style="font-size:10px;font-weight:700;color:#047857;background:#ECFDF5;padding:1px 6px;border-radius:4px">👤 Resposta do Paciente</span>
          </div>
          <div class="ia2-skel-qa-line" style="width:${85 - idx * 8}%"></div>
          <div class="ia2-skel-qa-line" style="width:${65 + idx * 7}%"></div>
        </div>
      `).join("");
    }

    const fasesDialogo = [
      { pct: 45, txt: "🗣️ Separando vozes: Médico Perito × Servidor Periciado..." },
      { pct: 72, txt: "💬 Montando campos de fala em Perguntas e Respostas..." },
      { pct: 92, txt: "📋 Validando itens respondidos na Colinha Pericial..." }
    ];
    let fIdx = 0;
    _ia2InlineTransicaoTimer = setInterval(() => {
      if (fIdx < fasesDialogo.length) {
        if (fill) fill.style.width = `${fasesDialogo[fIdx].pct}%`;
        if (stepLbl) stepLbl.textContent = fasesDialogo[fIdx].txt;
        fIdx++;
      }
    }, 420);
  }

  stage.style.display = "flex";
}

function ocultarTransicaoInlineGravacaoIA2() {
  if (_ia2InlineTransicaoTimer) {
    clearInterval(_ia2InlineTransicaoTimer);
    _ia2InlineTransicaoTimer = null;
  }
  const fill = $("ia2TransicaoProgressFill");
  if (fill) fill.style.width = "100%";
  const stage = $("ia2GravacaoTransitionState");
  if (stage) stage.style.display = "none";
}

function atualizarBannerCamposNaoPerguntadosIA2() {
  const container = $("ia2CamposNaoPerguntadosContainer");
  if (!container) return;

  const jaTranscreveu = Boolean(window.__ia2JaTranscreveuOuRefinou);
  if (!jaTranscreveu) {
    container.style.display = "none";
    container.innerHTML = "";
    return;
  }

  const pendentes = COLINHA_IA2_CONFIG.filter(q => {
    const st = ia2ColinhaStatus[q.id];
    const isChecked = (st?.manualState !== undefined && st?.manualState !== null) ? st.manualState : st?.matched;
    return !isChecked;
  });

  const total = COLINHA_IA2_CONFIG.length;
  const respondidas = total - pendentes.length;

  if (pendentes.length > 0) {
    container.style.display = "block";
    container.innerHTML = `
      <div style="background:#FFFBEB;border:1.5px solid #FDE68A;border-radius:12px;padding:12px 16px;box-shadow:0 1px 4px rgba(245,158,11,0.08);margin-bottom:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:18px">⚠️</span>
            <strong style="color:#92400E;font-size:13.5px">
              Campos / Perguntas que NÃO foram perguntadas no áudio (${pendentes.length} de ${total} pendentes)
            </strong>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:11px;color:#B45309;font-weight:800;background:#FEF3C7;padding:4px 10px;border-radius:12px;border:1px solid #FCD34D">
              ${respondidas} respondida(s) • ${pendentes.length} pendente(s)
            </span>
            <button type="button" class="btn btn-sm" onclick="iniciarGravacaoIA2()" style="background:#2563EB;color:#fff;border:none;font-size:11.5px;font-weight:800;padding:5px 12px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;box-shadow:0 2px 6px rgba(37,99,235,0.25)" title="Retomar microfone para fazer as perguntas faltantes">
              🎙️ Gravar Perguntas Faltantes
            </button>
          </div>
        </div>
        <div style="font-size:12px;color:#78350F;margin-bottom:10px;line-height:1.4">
          A IA transcreveu o áudio da consulta e organizou o diálogo. Os tópicos abaixo <strong>não foram relatados</strong> no áudio (se você já conferiu no atestado, clique em <em>"✓ Já conferi"</em>):
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${pendentes.map(p => `
            <div style="background:#FFFFFF;border:1px solid #FCD34D;border-radius:8px;padding:7px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 1px 2px rgba(0,0,0,0.03)">
              <div style="display:flex;align-items:center;gap:10px;min-width:0">
                <span style="background:#F59E0B;color:#FFFFFF;border-radius:6px;padding:2px 7px;font-size:11px;font-weight:900;flex-shrink:0">Item ${p.numero}</span>
                <span style="color:#1E293B;font-size:12.5px;font-weight:600">${esc(p.pergunta)}</span>
              </div>
              <button type="button" onclick="toggleColinhaItemManual(${p.id})" style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;border-radius:6px;padding:3px 9px;font-size:11px;font-weight:800;cursor:pointer;flex-shrink:0;white-space:nowrap" title="Marcar este item como já verificado pelo médico">
                ✓ Já conferi
              </button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  } else {
    container.style.display = "block";
    container.innerHTML = `
      <div style="background:#F0FDF4;border:1.5px solid #86EFAC;border-radius:12px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;color:#166534;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:22px">✅</span>
          <div>
            <strong style="font-size:13.5px;display:block">Excelente! Todas as 11 perguntas do Roteiro Pericial foram identificadas e respondidas.</strong>
            <span style="font-size:11.5px;color:#15803D">Clique no botão verde <strong>"Concluir Atendimento e Gerar Laudo"</strong> para escolher seu parecer e gerar a ficha.</span>
          </div>
        </div>
      </div>
    `;
  }
}

function renderizarColinhaIA2() {
  const container = $("ia2ColinhaItemsList");
  if (!container) return;

  let validadas = 0;
  let html = "";
  const jaTranscreveu = Boolean(window.__ia2JaTranscreveuOuRefinou);
  const now = Date.now();

  COLINHA_IA2_CONFIG.forEach(q => {
    const st = ia2ColinhaStatus[q.id] || { matched: false, snippet: "", manualState: null };
    const isChecked = (st.manualState !== undefined && st.manualState !== null) ? st.manualState : st.matched;
    if (isChecked) validadas++;

    const isRecentLiveHit = Boolean(isChecked && st.justMatchedAt && (now - st.justMatchedAt < 1800));

    let statusPill = "";
    if (isChecked) {
      statusPill = st.liveVoiceMatched && !jaTranscreveu
        ? `<span style="background:#DCFCE7;color:#047857;border:1px solid #6EE7B7;font-size:10px;font-weight:800;padding:1px 7px;border-radius:6px;white-space:nowrap">🎙️ Captado na fala</span>`
        : `<span style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;white-space:nowrap">✓ Respondido</span>`;
    } else if (jaTranscreveu) {
      statusPill = `<span style="background:#FEF3C7;color:#92400E;border:1px solid #FDE68A;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;white-space:nowrap">⚠️ Não perguntado</span>`;
    }

    html += `
      <div class="ia2-colinha-item ${isChecked ? 'checked' : (jaTranscreveu ? 'unanswered' : '')} ${isRecentLiveHit ? 'ia2-colinha-live-pulse' : ''}" onclick="toggleColinhaItemManual(${q.id})" id="ia2ColItem_${q.id}" title="Clique para alternar validação manual deste item">
        <div class="ia2-colinha-badge">${isChecked ? '✓' : q.numero}</div>
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px">
            <span class="ia2-colinha-text">${esc(q.pergunta)}</span>
            ${statusPill}
          </div>
          ${st.snippet ? `<div class="ia2-colinha-snippet">🎙️ "${esc(st.snippet)}"</div>` : ''}
        </div>
        <div style="margin-left:6px">
          ${isChecked ? '<span style="color:#10B981;font-size:16px;font-weight:900">✅</span>' : '<span style="color:#CBD5E1;font-size:16px">○</span>'}
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  if ($("ia2ColinhaValidadasCount")) $("ia2ColinhaValidadasCount").textContent = validadas;
  const pct = Math.round((validadas / COLINHA_IA2_CONFIG.length) * 100);
  const bar = $("ia2ColinhaProgressBar");
  if (bar) bar.style.width = `${pct}%`;

  const badge = $("ia2ColinhaCountBadge");
  if (badge) {
    if (validadas === 11) {
      badge.style.background = "#DCFCE7";
      badge.style.color = "#15803D";
    } else {
      badge.style.background = "#EFF6FF";
      badge.style.color = "#1D4ED8";
    }
  }
}

let _ia2AutoCheckPillTimeout = null;
function analisarColinhaEmTempoReal(texto, isLiveVoice = false) {
  let mudou = false;
  let ultimoItemCaptado = null;
  const t = (texto || "").trim();

  COLINHA_IA2_CONFIG.forEach(q => {
    const st = ia2ColinhaStatus[q.id];
    if (!st) return;
    const res = t ? q.validar(t) : { matched: false };
    // Preserva validação semântica da IA ou detecção ao vivo anterior
    const novoMatched = Boolean((res && res.matched) || st.aiMatched || (isLiveVoice && st.matched));
    const novoSnippet = (res && res.snippet) ? res.snippet : (st.aiSnippet || st.snippet || "");

    if (!st.matched && novoMatched) {
      st.justMatchedAt = Date.now();
      if (isLiveVoice) {
        st.liveVoiceMatched = true;
        ultimoItemCaptado = q;
      }
    }

    if (st.matched !== novoMatched || st.snippet !== novoSnippet) {
      st.matched = novoMatched;
      st.snippet = novoSnippet;
      mudou = true;
    }
  });

  if (mudou) {
    renderizarColinhaIA2();
    atualizarBannerCamposNaoPerguntadosIA2();

    if (ultimoItemCaptado) {
      const pill = $("ia2ColinhaLiveAutoCheckBadge");
      const pillTxt = $("ia2ColinhaLiveAutoCheckText");
      if (pill && pillTxt) {
        pill.classList.add("listening");
        pillTxt.textContent = `✓ Item ${ultimoItemCaptado.numero} captado na fala!`;
        if (_ia2AutoCheckPillTimeout) clearTimeout(_ia2AutoCheckPillTimeout);
        _ia2AutoCheckPillTimeout = setTimeout(() => {
          if (pillTxt) pillTxt.textContent = ia2Gravando ? "Escuta Ativa • Check Automático" : "Check Automático ao Vivo";
        }, 2400);
      }
    }
  }
}

function iniciarEscutaSilenciosaColinhaIA2() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return;

  if (ia2SpeechRecognition) {
    try { ia2SpeechRecognition.abort(); } catch (_) {}
    ia2SpeechRecognition = null;
  }

  try {
    const rec = new SpeechRec();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      const pill = $("ia2ColinhaLiveAutoCheckBadge");
      const pillTxt = $("ia2ColinhaLiveAutoCheckText");
      if (pill) pill.classList.add("listening");
      if (pillTxt) pillTxt.textContent = "Escuta Ativa • Check Automático";
    };

    rec.onresult = (event) => {
      if (!ia2Gravando) return;
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = (res[0]?.transcript || "").trim();
        if (!transcript) continue;
        if (res.isFinal) {
          finalChunk += (finalChunk ? " " : "") + transcript;
          if (typeof res[0].confidence === "number" && res[0].confidence > 0 && res[0].confidence < 0.80) {
            const words = transcript.split(/\s+/).filter(w => w.length >= 4);
            if (words.length > 0) {
              window._ia2DuvidasLowConfidence = window._ia2DuvidasLowConfidence || [];
              window._ia2DuvidasLowConfidence.push(words[words.length - 1]);
            }
          }
        } else {
          interimChunk += (interimChunk ? " " : "") + transcript;
        }
      }

      if (finalChunk) {
        window._ia2BaseTextGravacao = ((window._ia2BaseTextGravacao || "") + " " + finalChunk).trim();
        const tArea = $("ia2GravacaoTranscricao");
        if (tArea && !window.__ia2DialogoRevelado) {
          tArea.value = window._ia2BaseTextGravacao;
          atualizarContadorGravacaoIA2();
        }
      }

      const combinedLive = `${window._ia2BaseTextGravacao || ""} ${interimChunk}`.trim();
      if (combinedLive) {
        analisarColinhaEmTempoReal(combinedLive, true);
      }
    };

    rec.onerror = (ev) => {
      if (ev && ev.error !== "no-speech" && ev.error !== "aborted") {
        console.warn("Aviso no check automático silencioso:", ev.error);
      }
    };

    rec.onend = () => {
      if (ia2Gravando) {
        clearTimeout(ia2RestartTimeout);
        ia2RestartTimeout = setTimeout(() => {
          if (ia2Gravando) {
            try { rec.start(); } catch (_) {}
          }
        }, 250);
      }
    };

    ia2SpeechRecognition = rec;
    rec.start();
  } catch (err) {
    console.warn("Não foi possível iniciar escuta silenciosa da colinha:", err);
  }
}

function toggleColinhaItemManual(id) {
  const st = ia2ColinhaStatus[id];
  if (!st) return;
  const currentChecked = (st.manualState !== undefined && st.manualState !== null) ? st.manualState : st.matched;
  st.manualState = !currentChecked;
  renderizarColinhaIA2();
  atualizarBannerCamposNaoPerguntadosIA2();
}

function alternarGravacaoIA2() {
  if (ia2Gravando) {
    pausarGravacaoIA2();
  } else {
    iniciarGravacaoIA2();
  }
}

async function iniciarGravacaoIA2() {
  if (location.protocol === "file:") {
    alert("O microfone é bloqueado pelo navegador ao abrir arquivos locais diretamente (file:///). Por favor, acesse o sistema pelo servidor local: http://localhost:8000");
    return;
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    console.warn("Reconhecimento de voz do navegador indisponível. O áudio será gravado diretamente via MediaRecorder para transcrição completa com IA Gemini.");
  }

  const isFirstStart = !window.__ia2ColinhaAtivaNaTela && !window.__ia2DialogoRevelado && !window.__ia2JaTranscreveuOuRefinou;
  ia2Gravando = true;

  const heroScreen = $("ia2GravacaoEstadoInicial");
  const workScreen = $("ia2GravacaoWorkspaceAtivo");

  // DISPARAR GETUSERMEDIA EM SEGUNDO PLANO IMEDIATAMENTE PARA O VU METER E GRAVAÇÃO EM ALTA DEFINIÇÃO
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    }).then(stream => {
      if (!ia2Gravando) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (_) {}
        return;
      }
      ia2AudioStream = stream;
      window._ia2AudioStream = stream;

      // VU Meter via AudioContext
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!ia2AudioContext || ia2AudioContext.state === "closed") {
            ia2AudioContext = new AudioCtx();
          }
          if (ia2AudioContext.state === "suspended") {
            ia2AudioContext.resume();
          }
          const source = ia2AudioContext.createMediaStreamSource(stream);
          ia2Analyser = ia2AudioContext.createAnalyser();
          ia2Analyser.fftSize = 64;
          source.connect(ia2Analyser);

          const dataArray = new Uint8Array(ia2Analyser.frequencyBinCount);

          const animVU = () => {
            if (!ia2Gravando) return;
            ia2Analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const avg = sum / dataArray.length;

            const waveBars = document.querySelectorAll("#ia2WaveContainer .ia2-wave-bar");
            if (waveBars && waveBars.length) {
              waveBars.forEach((bar, idx) => {
                const val = dataArray[idx % dataArray.length] || avg;
                const h = Math.min(26, Math.max(5, Math.round((val / 255) * 26)));
                bar.style.height = `${h}px`;
                bar.style.background = avg > 6 ? "#10B981" : "#94A3B8";
              });
            }

            const b = $("ia2GravacaoStatusBadge");
            if (b && ia2Gravando) {
              if (avg > 7) {
                b.style.background = "#DCFCE7";
                b.style.color = "#15803D";
                b.style.borderColor = "#86EFAC";
                b.innerHTML = "🎙️ Captando voz da consulta...";
              } else {
                b.style.background = "#EFF6FF";
                b.style.color = "#1D4ED8";
                b.style.borderColor = "#BFDBFE";
                b.innerHTML = "🔴 Microfone ligado (aguardando fala...)";
              }
            }

            ia2AnimFrame = requestAnimationFrame(animVU);
          };
          ia2AnimFrame = requestAnimationFrame(animVU);
        }
      } catch (vuErr) {
        console.warn("AudioContext VU meter error:", vuErr);
      }

      // Gravação direta de áudio via MediaRecorder (Preserva chunks entre pausas)
      try {
        if (window.MediaRecorder) {
          const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : (MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "");
          if (!Array.isArray(ia2AudioChunks)) {
            ia2AudioChunks = [];
          }
          ia2MediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
          ia2MediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              ia2AudioChunks.push(e.data);
              window.__ia2JaTranscreveuOuRefinou = false;
              const mType = (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm";
              window.__ia2AudioBlobPendente = new Blob(ia2AudioChunks, { type: mType });
              const btnDl = $("ia2BtnDownloadAudio");
              if (btnDl) btnDl.style.display = "inline-flex";
            }
          };
          ia2MediaRecorder.start(250);
        }
      } catch (mrErr) {
        console.warn("MediaRecorder backup error:", mrErr);
      }
    }).catch(permErr => {
      console.warn("Permissão de áudio getUserMedia:", permErr);
      if (permErr.name === "NotAllowedError" || permErr.name === "PermissionDeniedError") {
        toast("⚠️ Acesso ao microfone recusado. Libere as permissões no navegador.");
      }
    });
  }

  // Se for o início do atendimento, exibe a animação "Gerando colinha..." antes de abrir o roteiro focado
  if (isFirstStart) {
    if (heroScreen) heroScreen.style.display = "none";
    if (workScreen) workScreen.style.display = "none";
    configurarTransicaoInlineGravacaoIA2("colinha");
    await new Promise(r => setTimeout(r, 1100));
    ocultarTransicaoInlineGravacaoIA2();
    window.__ia2ColinhaAtivaNaTela = true;
    window.__ia2DialogoRevelado = false;
  } else {
    if (heroScreen) heroScreen.style.display = "none";
    ocultarTransicaoInlineGravacaoIA2();
  }

  if (workScreen) {
    workScreen.style.display = "block";
    if (window.__ia2DialogoRevelado) {
      workScreen.classList.remove("ia2-focus-colinha-mode");
      workScreen.classList.add("ia2-full-review-mode");
    } else {
      workScreen.classList.remove("ia2-full-review-mode");
      workScreen.classList.add("ia2-focus-colinha-mode");
    }
  }

  atualizarGuiaPassosIA2(window.__ia2DialogoRevelado ? 3 : 1);
  renderizarColinhaIA2();
  sincronizarBotaoFinalizarGravacaoIA2();

  // Snapshot inicial do texto existente na textarea
  const tArea = $("ia2GravacaoTranscricao");
  window._ia2BaseTextGravacao = (tArea?.value || "").trim();

  // Iniciar reconhecimento silencioso em segundo plano para dar check automático na Colinha conforme fala
  iniciarEscutaSilenciosaColinhaIA2();

  // Iniciar timer visual
  clearInterval(ia2TimerInterval);
  ia2TimerInterval = setInterval(atualizarTimerDisplayIA2, 1000);

  // Atualizar botões e UI imediatamente
  const btnText = $("ia2BtnGravacaoText");
  const btnIcon = $("ia2BtnGravacaoIcon");
  const btn = $("ia2BtnGravacaoToggle");
  const badge = $("ia2GravacaoStatusBadge");
  const wave = $("ia2WaveContainer");
  const timerDot = $("ia2TimerDot");

  if (timerDot) timerDot.classList.remove("paused");
  if (btn) {
    btn.className = "btn btn-danger ia2-btn-main-record";
    btn.style.background = "#DC2626";
    btn.style.borderColor = "#B91C1C";
    btn.style.color = "#FFFFFF";
    btn.style.boxShadow = "0 4px 12px rgba(220,38,38,0.28)";
  }
  if (btnText) {
    btnText.textContent = "Pausar Áudio";
    btnText.style.color = "#FFFFFF";
  }
  if (btnIcon) btnIcon.textContent = "⏸️";
  if (badge) {
    badge.style.background = "#DCFCE7";
    badge.style.color = "#15803D";
    badge.style.borderColor = "#86EFAC";
    badge.innerHTML = "🔴 Gravando consulta... Siga a colinha abaixo";
  }
  if (wave) wave.classList.add("ia2-recording-active");

  // Ocultar banner de pendências enquanto grava
  const pendBanner = $("ia2CamposNaoPerguntadosContainer");
  if (pendBanner) pendBanner.style.display = "none";

  toast("🎙️ Colinha gerada e check automático ativo! Conduza o atendimento com tranquilidade.");
}

function pausarGravacaoIA2(skipAutoRefine = false) {
  ia2Gravando = false;
  clearInterval(ia2TimerInterval);
  clearTimeout(ia2RestartTimeout);
  if (ia2AnimFrame) {
    cancelAnimationFrame(ia2AnimFrame);
    ia2AnimFrame = null;
  }

  const pill = $("ia2ColinhaLiveAutoCheckBadge");
  const pillTxt = $("ia2ColinhaLiveAutoCheckText");
  if (pill) pill.classList.remove("listening");
  if (pillTxt) pillTxt.textContent = "Check Automático Pausado";

  const btnText = $("ia2BtnGravacaoText");
  const btnIcon = $("ia2BtnGravacaoIcon");
  const btn = $("ia2BtnGravacaoToggle");
  const badge = $("ia2GravacaoStatusBadge");
  const wave = $("ia2WaveContainer");
  const timerDot = $("ia2TimerDot");

  if (timerDot) timerDot.classList.add("paused");
  if (!window.__ia2DialogoRevelado) {
    atualizarGuiaPassosIA2(2);
  }

  // Em pausa, usa cor azul com texto branco nítido
  if (btn) {
    btn.className = "btn btn-primary ia2-btn-main-record";
    btn.style.background = "#2563EB";
    btn.style.borderColor = "#1D4ED8";
    btn.style.color = "#FFFFFF";
    btn.style.boxShadow = "0 3px 10px rgba(37,99,235,0.25)";
  }
  if (btnText) {
    btnText.textContent = "Continuar Gravação";
    btnText.style.color = "#FFFFFF";
  }
  if (btnIcon) btnIcon.textContent = "▶️";
  if (badge) {
    badge.style.background = "#FEF3C7";
    badge.style.color = "#92400E";
    badge.style.borderColor = "#FDE68A";
    badge.innerHTML = window.__ia2DialogoRevelado
      ? "⏸️ Áudio pausado • Confira as perguntas e respostas abaixo"
      : "⏸️ Gravação pausada • Clique em 'Finalizar e Gerar Perguntas' para ver as falas";
  }
  if (wave) wave.classList.remove("ia2-recording-active");
  const waveBars = document.querySelectorAll("#ia2WaveContainer .ia2-wave-bar");
  if (waveBars) {
    waveBars.forEach(b => { b.style.height = "8px"; b.style.background = "#10B981"; });
  }

  const bubble = $("ia2InterimBubble");
  if (bubble) bubble.style.display = "none";

  if (ia2SpeechRecognition) {
    try { ia2SpeechRecognition.stop(); } catch (_) {}
    ia2SpeechRecognition = null;
  }
  if (ia2MediaRecorder && ia2MediaRecorder.state !== "inactive") {
    try {
      if (typeof ia2MediaRecorder.requestData === "function") {
        ia2MediaRecorder.requestData();
      }
      ia2MediaRecorder.stop();
    } catch (_) {}
  }
  if (Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0) {
    const mType = (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm";
    window.__ia2AudioBlobPendente = new Blob(ia2AudioChunks, { type: mType });
    const btnDl = $("ia2BtnDownloadAudio");
    if (btnDl) btnDl.style.display = "inline-flex";
  }
}

function atualizarTimerDisplayIA2() {
  ia2SegundosDecorridos++;
  const h = String(Math.floor(ia2SegundosDecorridos / 3600)).padStart(2, "0");
  const m = String(Math.floor((ia2SegundosDecorridos % 3600) / 60)).padStart(2, "0");
  const s = String(ia2SegundosDecorridos % 60).padStart(2, "0");
  const display = $("ia2TimerDisplay");
  if (display) display.textContent = `${h}:${m}:${s}`;
}

function atualizarContadorGravacaoIA2() {
  const txt = ($("ia2GravacaoTranscricao")?.value || "").trim();
  const palavras = txt ? txt.split(/\s+/).length : 0;
  const chars = txt.length;
  const cont = $("ia2GravacaoContador");
  if (cont) cont.textContent = `${palavras} palavra(s) • ${chars} caractere(s)`;
}

function copiarTranscricaoIA2() {
  const txt = $("ia2GravacaoTranscricao")?.value || "";
  if (!txt.trim()) {
    toast("Nenhuma transcrição para copiar.");
    return;
  }
  navigator.clipboard.writeText(txt).then(() => {
    toast("Transcrição copiada para a área de transferência!");
  });
}

function limparTranscricaoIA2() {
  if (confirm("Deseja realmente limpar toda a transcrição e reiniciar o modo gravação?")) {
    if ($("ia2GravacaoTranscricao")) $("ia2GravacaoTranscricao").value = "";
    window._ia2BaseTextGravacao = "";
    window._ia2DuvidasLowConfidence = [];
    ia2AudioChunks = [];
    window.__ia2AudioBlobPendente = null;
    window.__ia2ColinhaAtivaNaTela = false;
    window.__ia2DialogoRevelado = false;
    window.__ia2JaTranscreveuOuRefinou = false;
    ia2SegundosDecorridos = 0;
    if ($("ia2TimerDisplay")) $("ia2TimerDisplay").textContent = "00:00:00";
    const btnDl = $("ia2BtnDownloadAudio");
    if (btnDl) btnDl.style.display = "none";
    if (typeof removerAudioImportadoIA2 === "function") {
      removerAudioImportadoIA2();
    }
    ocultarTransicaoInlineGravacaoIA2();
    atualizarGuiaPassosIA2(1);
    const heroScreen = $("ia2GravacaoEstadoInicial");
    const workScreen = $("ia2GravacaoWorkspaceAtivo");
    if (heroScreen && workScreen) {
      heroScreen.style.display = "flex";
      workScreen.style.display = "none";
      workScreen.classList.remove("ia2-full-review-mode");
      workScreen.classList.add("ia2-focus-colinha-mode");
    }
    sincronizarBotaoFinalizarGravacaoIA2();
    const pend = $("ia2CamposNaoPerguntadosContainer");
    if (pend) { pend.style.display = "none"; pend.innerHTML = ""; }
    COLINHA_IA2_CONFIG.forEach(q => {
      ia2ColinhaStatus[q.id].matched = false;
      ia2ColinhaStatus[q.id].aiMatched = false;
      ia2ColinhaStatus[q.id].liveVoiceMatched = false;
      ia2ColinhaStatus[q.id].justMatchedAt = 0;
      ia2ColinhaStatus[q.id].snippet = "";
      ia2ColinhaStatus[q.id].aiSnippet = "";
      ia2ColinhaStatus[q.id].manualState = null;
    });
    renderizarColinhaIA2();
    atualizarContadorGravacaoIA2();
    if (ia2Gravando && ia2SpeechRecognition) {
      try { ia2SpeechRecognition.abort(); } catch (_) {}
    }
  }
}

// Funções do Modo de Escrita / Ditado Guiado
let ia2EscritaColinhaStatus = {};
COLINHA_IA2_CONFIG.forEach(q => {
  ia2EscritaColinhaStatus[q.id] = { matched: false, snippet: "", manualState: null };
});

function extrairTextoUtilEscritaIA2(rawText) {
  if (!rawText) return "";
  const linhas = String(rawText).split(/\r?\n/);
  const linhasUteis = [];
  for (const linha of linhas) {
    const trimL = linha.trim();
    if (!trimL) continue;
    // Ignorar linhas de perguntas do roteiro que ficaram em branco após os dois-pontos ":"
    if (/^\d{2}\.\s+.*:\s*$/.test(trimL)) continue;
    if (/^Observa[çc][õo]es\s*(?:\/\s*Exame\s*F[íi]sico)?\s*:\s*$/i.test(trimL)) continue;
    linhasUteis.push(trimL);
  }
  return linhasUteis.join("\n").trim();
}

function atualizarGuiaPassosEscritaIA2(etapa) {
  const s1 = $("ia2EscritaGuideStep1");
  const s2 = $("ia2EscritaGuideStep2");
  const s3 = $("ia2EscritaGuideStep3");
  const btnFim = $("ia2BtnFinalizarEscrita");

  if (s1 && s2 && s3) {
    if (etapa === 1) {
      s1.className = "ia2-guide-step active";
      s2.className = "ia2-guide-step";
      s3.className = "ia2-guide-step";
    } else if (etapa === 2) {
      s1.className = "ia2-guide-step done";
      s2.className = "ia2-guide-step active";
      s3.className = "ia2-guide-step";
    } else if (etapa === 3) {
      s1.className = "ia2-guide-step done";
      s2.className = "ia2-guide-step done";
      s3.className = "ia2-guide-step active";
    }
  }

  if (btnFim) {
    if (etapa === 3) {
      btnFim.classList.add("ia2-btn-ready-pulse");
    } else {
      btnFim.classList.remove("ia2-btn-ready-pulse");
    }
  }
}

function analisarColinhaEscritaIA2(rawText) {
  const txt = String(rawText || "");
  const textoUtil = extrairTextoUtilEscritaIA2(txt);
  const linhas = txt.split(/\r?\n/);

  let respondidas = 0;

  COLINHA_IA2_CONFIG.forEach(q => {
    const st = ia2EscritaColinhaStatus[q.id] || (ia2EscritaColinhaStatus[q.id] = { matched: false, snippet: "", manualState: null });

    // 1. Verificar se existe a linha numerada "XX. Pergunta: Resposta" com resposta preenchida pelo médico
    const reLinhaNumerada = new RegExp(`^0?${q.id}\\.\\s+.*?:\\s*(.+)$`, "i");
    let respLinha = "";
    for (const l of linhas) {
      const m = l.trim().match(reLinhaNumerada);
      if (m && m[1] && m[1].trim().length > 0) {
        respLinha = m[1].trim();
        break;
      }
    }

    if (respLinha) {
      st.matched = true;
      st.snippet = respLinha.length > 48 ? respLinha.slice(0, 48) + "..." : respLinha;
    } else {
      // 2. Caso o médico esteja escrevendo livremente ou ditando, valida pelo texto útil
      const res = textoUtil ? q.validar(textoUtil) : { matched: false };
      st.matched = Boolean(res && res.matched);
      st.snippet = (res && res.snippet) ? res.snippet : "";
    }

    const isChecked = (st.manualState !== undefined && st.manualState !== null) ? st.manualState : st.matched;
    if (isChecked) respondidas++;
  });

  renderizarColinhaEscritaIA2(respondidas, textoUtil);
}

function renderizarColinhaEscritaIA2(respondidasCount, textoUtil = "") {
  const container = $("ia2EscritaColinhaItemsList");
  if (!container) return;

  let validadas = 0;
  let html = "";

  COLINHA_IA2_CONFIG.forEach(q => {
    const st = ia2EscritaColinhaStatus[q.id] || { matched: false, snippet: "", manualState: null };
    const isChecked = (st.manualState !== undefined && st.manualState !== null) ? st.manualState : st.matched;
    if (isChecked) validadas++;

    const statusPill = isChecked
      ? `<span style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;white-space:nowrap">✓ Preenchido</span>`
      : `<span style="background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;white-space:nowrap">➕ Responder</span>`;

    html += `
      <div class="ia2-colinha-item ${isChecked ? 'checked' : ''}" onclick="focarOuInserirPerguntaEscritaIA2(${q.id})" id="ia2EscColItem_${q.id}" title="Clique para ir direto a esta pergunta no texto e responder">
        <div class="ia2-colinha-badge">${isChecked ? '✓' : q.numero}</div>
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px">
            <span class="ia2-colinha-text">${esc(q.pergunta)}</span>
            ${statusPill}
          </div>
          ${st.snippet ? `<div class="ia2-colinha-snippet"> Informado: "${esc(st.snippet)}"</div>` : ''}
        </div>
        <div style="margin-left:6px" onclick="toggleColinhaEscritaManual(${q.id}, event)" title="Clique aqui para marcar ou desmarcar manualmente">
          ${isChecked ? '<span style="color:#10B981;font-size:16px;font-weight:900">✅</span>' : '<span style="color:#CBD5E1;font-size:16px">○</span>'}
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  if ($("ia2EscritaColinhaCount")) $("ia2EscritaColinhaCount").textContent = validadas;
  const pct = Math.round((validadas / COLINHA_IA2_CONFIG.length) * 100);
  const bar = $("ia2EscritaColinhaProgressBar");
  if (bar) bar.style.width = `${pct}%`;

  const badge = $("ia2EscritaColinhaBadge");
  if (badge) {
    if (validadas === 11) {
      badge.style.background = "#DCFCE7";
      badge.style.color = "#15803D";
    } else {
      badge.style.background = "#EFF6FF";
      badge.style.color = "#1D4ED8";
    }
  }

  // Atualizar passo ativo na Barra Guia do Modo Escrita
  const palavrasUteis = textoUtil ? textoUtil.split(/\s+/).filter(Boolean).length : 0;
  if (validadas >= 4 || palavrasUteis >= 15) {
    atualizarGuiaPassosEscritaIA2(3);
  } else if (validadas >= 1 || palavrasUteis >= 3 || ia2DitadoEscritaAtivo) {
    atualizarGuiaPassosEscritaIA2(2);
  } else {
    atualizarGuiaPassosEscritaIA2(1);
  }
}

function toggleColinhaEscritaManual(id, ev) {
  if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
  const st = ia2EscritaColinhaStatus[id];
  if (!st) return;
  const currentChecked = (st.manualState !== undefined && st.manualState !== null) ? st.manualState : st.matched;
  st.manualState = !currentChecked;
  analisarColinhaEscritaIA2($("ia2EscritaText")?.value || "");
}

function focarOuInserirPerguntaEscritaIA2(id) {
  const ta = $("ia2EscritaText");
  if (!ta) return;
  const q = COLINHA_IA2_CONFIG.find(item => item.id === id);
  if (!q) return;

  const val = ta.value || "";
  const reLinha = new RegExp(`(^|\\n)(0?${q.id}\\.\\s+[^\\n]*?:[^\\n]*)`, "i");
  const m = val.match(reLinha);

  if (m) {
    // A pergunta já está no texto: posiciona o cursor exatamente no final dessa linha para o médico digitar!
    const startIdx = m.index + (m[1] ? m[1].length : 0);
    const endOfLineIdx = startIdx + m[2].length;
    ta.focus();
    try {
      ta.setSelectionRange(endOfLineIdx, endOfLineIdx);
    } catch (_) {}
    toast(`✏️ Cursor posicionado no Item ${q.numero}. Digite a resposta!`);
  } else {
    // A pergunta não está no texto: adiciona no final e posiciona o cursor!
    const perguntaCurta = q.id === 10 ? "Qual a dosagem (anotar mg/dia)?" : q.pergunta;
    const novaLinha = `${q.numero}. ${perguntaCurta}: `;
    const prefix = val.trim().length > 0 ? (val.endsWith("\n") ? "" : "\n") : "";
    ta.value = val + prefix + novaLinha;
    window._ia2BaseTextEscrita = ta.value.trim();
    atualizarContadorEscritaIA2();
    ta.focus();
    try {
      const len = ta.value.length;
      ta.setSelectionRange(len, len);
      ta.scrollTop = ta.scrollHeight;
    } catch (_) {}
    toast(`➕ Pergunta ${q.numero} adicionada! Digite a resposta.`);
  }
}

function inserirPerguntasAuxiliaresEscritaIA2(silencioso = false) {
  const ta = $("ia2EscritaText");
  if (!ta) return;

  const utilAtual = extrairTextoUtilEscritaIA2(ta.value || "");
  let deveSubstituir = true;
  let deveAnexar = false;

  if (!silencioso && utilAtual && utilAtual.length > 20 && !window._ia2EscritaApenasCadastroInicial) {
    if (confirm("Você já possui anotações neste campo.\n\nDeseja substituir pelo roteiro de perguntas auxiliares?\n(Clique em 'OK' para substituir ou 'Cancelar' para anexar ao final do seu texto)")) {
      deveSubstituir = true;
    } else {
      deveSubstituir = false;
      deveAnexar = true;
    }
  }

  // Puxar idade e cargo já conhecidos do cadastro do servidor, se existirem
  const idadeCad = String(state.idade || state.aux?.idade || $("agilIdade")?.value || $("idade")?.value || "").trim();
  const cargoCad = String(state.cargo || state.aux?.cargo || $("agilCargo")?.value || $("cargo")?.value || "").trim();
  const tempoCad = String(state.tempoCargo || state.aux?.tempoCargo || $("agilTempoCargo")?.value || $("tempoCargo")?.value || "").trim();

  const resp01 = (idadeCad && idadeCad !== "—" && idadeCad !== "0") ? (/anos/i.test(idadeCad) ? idadeCad : `${idadeCad} anos`) : "";
  const resp02 = (cargoCad && cargoCad !== "—" && cargoCad.toLowerCase() !== "não informado") ? cargoCad : "";
  const resp03 = (tempoCad && tempoCad !== "—" && tempoCad !== "0") ? (/ano|m[êe]s/i.test(tempoCad) ? tempoCad : `${tempoCad} anos`) : "";

  const linhasRoteiro = [
    `01. Qual é a sua idade ?: ${resp01}`,
    `02. Qual é o seu cargo.: ${resp02}`,
    `03. Quanto tempo está no cargo ?: ${resp03}`,
    `04. É readaptado? Se sim, quais atividades exerce atualmente?: `,
    `05. Qual foi a data do diagnóstico da doença ?: `,
    `06. Qual doença está tratando que motivou o afastamento?: `,
    `07. Com que frequência comparece às consultas?: `,
    `08. Quais sintomas causam limitações para o trabalho?: `,
    `09. Faz o uso de quais medicações?: `,
    `10. Qual a dosagem (anotar mg/dia)?: `,
    `11. Faz psicoterapia ou fisioterapia?: `,
    ``,
    `Observações / Exame Físico: `
  ];

  const textoFormatado = linhasRoteiro.join("\n");
  if (deveAnexar && ta.value.trim()) {
    ta.value = ta.value.trim() + "\n\n--- PERGUNTAS AUXILIARES ---\n" + textoFormatado;
  } else {
    ta.value = textoFormatado;
  }
  window._ia2BaseTextEscrita = ta.value.trim();
  window._ia2EscritaApenasCadastroInicial = true;
  window._ia2EscritaLimpouManualmente = false;
  atualizarContadorEscritaIA2();
  if (typeof salvarRascunhoEscritaIA2 === "function") salvarRascunhoEscritaIA2();

  if (!silencioso) {
    toast("📝 Roteiro de 11 perguntas inserido! Basta completar as respostas na frente de cada item.");
    // Posicionar cursor na primeira pergunta em branco
    const firstEmptyMatch = ta.value.match(/^\d{2}\.\s+.*?:\s*$/m);
    if (firstEmptyMatch) {
      const pos = firstEmptyMatch.index + firstEmptyMatch[0].length;
      ta.focus();
      try { ta.setSelectionRange(pos, pos); } catch (_) {}
    } else {
      ta.focus();
    }
  }
}

function inserirRoteiroPerguntasEscritaIA2(silencioso = false) {
  return inserirPerguntasAuxiliaresEscritaIA2(silencioso);
}

window.inserirPerguntasAuxiliaresEscritaIA2 = inserirPerguntasAuxiliaresEscritaIA2;
window.inserirRoteiroPerguntasEscritaIA2 = inserirRoteiroPerguntasEscritaIA2;

function inserirFraseRapidaEscritaIA2(frase) {
  const ta = $("ia2EscritaText");
  if (!ta || !frase) return;

  let val = ta.value || "";
  window._ia2EscritaApenasCadastroInicial = false;

  // Identificar se a frase rápida pertence a um item específico do roteiro (04, 07 ou 11)
  let targetNum = null;
  if (/readaptad/i.test(frase)) targetNum = "04";
  else if (/consulta/i.test(frase)) targetNum = "07";
  else if (/fisioterapia|psicoterapia|fisio\/psico/i.test(frase)) targetNum = "11";

  if (targetNum) {
    const reLinhaVazia = new RegExp(`(^|\\n)(${targetNum}\\.\\s+[^\\n]*?:\\s*)($|\\n)`, "i");
    if (reLinhaVazia.test(val)) {
      val = val.replace(reLinhaVazia, `$1$2${frase}$3`);
      ta.value = val;
      window._ia2BaseTextEscrita = ta.value.trim();
      atualizarContadorEscritaIA2();
      if (typeof salvarRascunhoEscritaIA2 === "function") salvarRascunhoEscritaIA2();
      toast(`✅ Resposta preenchida automaticamente no Item ${targetNum}!`);
      return;
    }
  }

  // Caso contrário, adiciona de forma limpa ao final do texto
  const sep = val.trim().length > 0 ? (val.endsWith("\n") || val.endsWith(" ") ? "" : "\n") : "";
  ta.value = val + sep + frase;
  window._ia2BaseTextEscrita = ta.value.trim();
  atualizarContadorEscritaIA2();
  if (typeof salvarRascunhoEscritaIA2 === "function") salvarRascunhoEscritaIA2();
  toast("➕ Frase adicionada às anotações!");
}

function _ia2EscritaStorageKey() {
  const id = String(
    state?.atendimento ||
    state?.__serverId ||
    state?.protocolo ||
    state?.aux?.protocolo ||
    state?.aux?.agenda_protocolo ||
    $("atd")?.value ||
    "rascunho_atual"
  ).trim();
  return `ambiental.ia2.escrita.${id || "rascunho_atual"}`;
}

function _atualizarBadgeSaveEscritaIA2(status) {
  const pill = $("ia2EscritaSavePill");
  if (!pill) return;
  pill.classList.remove("saving", "saved", "local");
  if (status === "saving") {
    pill.classList.add("saving");
    pill.textContent = "⏳ Salvando rascunho...";
  } else if (status === "local") {
    pill.classList.add("local");
    pill.textContent = "💾 Salvo no aparelho";
  } else if (status === "empty") {
    pill.textContent = "✏️ Auto-salvamento ativo";
  } else {
    pill.classList.add("saved");
    pill.textContent = "✓ Rascunho salvo";
  }
}

let _ia2EscritaAutoSaveTimer = null;
function salvarRascunhoEscritaIA2(opts = {}) {
  const ta = $("ia2EscritaText");
  const gravTa = $("ia2GravacaoTranscricao");
  const texto = opts.clear ? "" : (ta ? String(ta.value || "") : String(state?.aux?.ia2EscritaTexto || ""));
  const gravacao = gravTa ? String(gravTa.value || "") : String(state?.aux?.ia2GravacaoTranscricao || "");
  const nowIso = new Date().toISOString();

  if (!state.aux || typeof state.aux !== "object") state.aux = {};
  state.aux.ia2EscritaTexto = texto;
  state.ia2EscritaTexto = texto;
  state.aux.ia2EscritaAtualizadoEm = texto.trim() ? nowIso : "";
  state.ia2EscritaAtualizadoEm = state.aux.ia2EscritaAtualizadoEm;
  if (texto.trim() || opts.clear) {
    state.aux.ia2TextoBruto = texto;
  }
  if (gravacao.trim()) {
    state.aux.ia2GravacaoTranscricao = gravacao;
  }

  // Camada 1: Backup instantâneo em localStorage por atendimento
  try {
    const key = _ia2EscritaStorageKey();
    if (opts.clear || (!texto.trim() && !gravacao.trim())) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify({
        texto,
        gravacao,
        updatedAt: nowIso,
        atendimento: state?.atendimento || state?.__serverId || ""
      }));
    }
  } catch (e) {
    console.warn("Falha ao gravar backup local do Modo Escrita IA 2.0:", e);
  }

  if (!texto.trim() && !gravacao.trim()) {
    _atualizarBadgeSaveEscritaIA2("empty");
  } else {
    _atualizarBadgeSaveEscritaIA2("saving");
  }

  // Camada 2: Sincronização com registro local e servidor (visível também ao administrativo)
  clearTimeout(_ia2EscritaAutoSaveTimer);
  const dispararPersist = () => {
    try {
      if (typeof autoSave === "function") {
        autoSave();
      }
      if (opts.immediate && typeof persistNow === "function" && state?.atendimento) {
        persistNow(false).catch(() => {});
      }
      _atualizarBadgeSaveEscritaIA2(state?.atendimento ? "saved" : "local");
    } catch (_) {
      _atualizarBadgeSaveEscritaIA2("local");
    }
  };

  if (opts.immediate) {
    dispararPersist();
  } else {
    _ia2EscritaAutoSaveTimer = setTimeout(dispararPersist, 550);
  }
}
window.salvarRascunhoEscritaIA2 = salvarRascunhoEscritaIA2;

function restaurarRascunhoEscritaIA2() {
  const ta = $("ia2EscritaText");
  if (!ta || window._ia2EscritaLimpouManualmente) return false;

  const atualTela = String(ta.value || "").trim();
  const stateTxt = String(state?.aux?.ia2EscritaTexto || state?.ia2EscritaTexto || state?.aux?.ia2TextoBruto || "").trim();
  const stateTs = Date.parse(state?.aux?.ia2EscritaAtualizadoEm || state?.ia2EscritaAtualizadoEm || "") || 0;

  let localTxt = "";
  let localTs = 0;
  try {
    const raw = localStorage.getItem(_ia2EscritaStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      localTxt = String(parsed?.texto || "").trim();
      localTs = Date.parse(parsed?.updatedAt || "") || 0;
    }
  } catch (_) {}

  let escolhido = "";
  if (localTxt && stateTxt) {
    escolhido = localTs >= stateTs ? localTxt : stateTxt;
  } else {
    escolhido = stateTxt || localTxt;
  }

  if (escolhido && (!atualTela || window._ia2EscritaApenasCadastroInicial)) {
    ta.value = escolhido;
    window._ia2BaseTextEscrita = escolhido;
    window._ia2EscritaApenasCadastroInicial = false;
    if (!state.aux || typeof state.aux !== "object") state.aux = {};
    state.aux.ia2EscritaTexto = escolhido;
    state.ia2EscritaTexto = escolhido;
    if (typeof atualizarContadorEscritaIA2 === "function") atualizarContadorEscritaIA2();
    _atualizarBadgeSaveEscritaIA2("saved");
    return true;
  }
  if (atualTela) {
    _atualizarBadgeSaveEscritaIA2("saved");
  } else {
    _atualizarBadgeSaveEscritaIA2("empty");
  }
  return false;
}
window.restaurarRascunhoEscritaIA2 = restaurarRascunhoEscritaIA2;

// Salvamento de emergência ao minimizar app no celular, trocar de aba ou fechar página
if (typeof document !== "undefined" && !window.__ia2EscritaUnloadHooked) {
  window.__ia2EscritaUnloadHooked = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      const ta = $("ia2EscritaText");
      if (ta && ta.value && ta.value.trim()) {
        salvarRascunhoEscritaIA2({ immediate: true });
      }
    }
  });
  window.addEventListener("pagehide", () => {
    const ta = $("ia2EscritaText");
    if (ta && ta.value && ta.value.trim()) {
      salvarRascunhoEscritaIA2({ immediate: true });
    }
  });
}

function limparTextoEscritaIA2() {
  const ta = $("ia2EscritaText");
  if (!ta) return;
  ta.value = "";
  window._ia2BaseTextEscrita = "";
  window._ia2EscritaApenasCadastroInicial = false;
  window._ia2EscritaLimpouManualmente = true;
  COLINHA_IA2_CONFIG.forEach(q => {
    if (ia2EscritaColinhaStatus[q.id]) {
      ia2EscritaColinhaStatus[q.id].matched = false;
      ia2EscritaColinhaStatus[q.id].snippet = "";
      ia2EscritaColinhaStatus[q.id].manualState = null;
    }
  });
  atualizarContadorEscritaIA2();
  salvarRascunhoEscritaIA2({ clear: true, immediate: true });
  ta.focus();
  toast("🗑️ Campo limpo! Você pode digitar livremente ou clicar em '+ Perguntas auxiliares'.");
}

function atualizarContadorEscritaIA2() {
  const raw = ($("ia2EscritaText")?.value || "").trim();
  const util = extrairTextoUtilEscritaIA2(raw);
  const palavras = util ? util.split(/\s+/).length : 0;
  const chars = util.length;
  const cont = $("ia2EscritaContador");
  if (cont) cont.textContent = `${palavras} palavra(s) preenchida(s) • ${chars} caractere(s)`;
  analisarColinhaEscritaIA2(raw);
}

$("ia2GravacaoTranscricao")?.addEventListener("input", function() {
  window._ia2BaseTextGravacao = this.value.trim();
  analisarColinhaEmTempoReal(this.value);
  atualizarContadorGravacaoIA2();
  atualizarVisualTranscricaoIA2(false);
  salvarRascunhoEscritaIA2();
  if (ia2Gravando && ia2SpeechRecognition) {
    try { ia2SpeechRecognition.abort(); } catch (_) {}
  }
});

$("ia2EscritaText")?.addEventListener("input", function() {
  window._ia2BaseTextEscrita = this.value.trim();
  window._ia2EscritaApenasCadastroInicial = false;
  window._ia2EscritaLimpouManualmente = false;
  atualizarContadorEscritaIA2();
  salvarRascunhoEscritaIA2();
  if (ia2DitadoEscritaAtivo && ia2DitadoEscritaRecognition) {
    try { ia2DitadoEscritaRecognition.abort(); } catch (_) {}
  }
});

async function colarTextoClipboardIA2() {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      const t = $("ia2EscritaText");
      if (t) {
        if (window._ia2EscritaApenasCadastroInicial) {
          t.value = text.trim();
        } else {
          t.value = (t.value ? t.value.trim() + "\n\n" : "") + text.trim();
        }
        window._ia2EscritaApenasCadastroInicial = false;
        window._ia2EscritaLimpouManualmente = false;
        window._ia2BaseTextEscrita = t.value.trim();
        atualizarContadorEscritaIA2();
        salvarRascunhoEscritaIA2();
        toast("📋 Texto colado e salvo no rascunho!");
      }
    }
  } catch (e) {
    alert("Não foi possível acessar a área de transferência automaticamente. Por favor, clique dentro do campo e aperte Ctrl + V no teclado.");
  }
}

async function alternarDitadoVozEscritaIA2() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    alert("Reconhecimento de voz não suportado neste navegador. Utilize o Google Chrome, Edge ou Brave.");
    return;
  }

  const btn = $("ia2BtnDitadoEscrita");
  const btnTxt = $("ia2DitadoEscritaText");
  const bubble = $("ia2EscritaInterimBubble");
  const bubbleTxt = $("ia2EscritaInterimText");

  if (ia2DitadoEscritaAtivo) {
    ia2DitadoEscritaAtivo = false;
    clearTimeout(ia2DitadoEscritaRestartTimeout);
    const tArea = $("ia2EscritaText");
    if (tArea) {
      window._ia2BaseTextEscrita = tArea.value.trim();
    }
    if (ia2DitadoEscritaRecognition) {
      try { ia2DitadoEscritaRecognition.stop(); } catch (_) {}
      ia2DitadoEscritaRecognition = null;
    }
    if (ia2DitadoEscritaStream) {
      try { ia2DitadoEscritaStream.getTracks().forEach(t => t.stop()); } catch(_) {}
      ia2DitadoEscritaStream = null;
    }
    if (btnTxt) btnTxt.textContent = "Ditar por Voz";
    if (btn) {
      btn.style.background = "#ECFDF5";
      btn.style.color = "#047857";
      btn.style.borderColor = "#10B981";
    }
    if (bubble) bubble.style.display = "none";
    atualizarContadorEscritaIA2();
    if (typeof salvarRascunhoEscritaIA2 === "function") salvarRascunhoEscritaIA2({ immediate: true });
    toast("✅ Ditado por voz pausado e salvo.");
  } else {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        ia2DitadoEscritaStream = stream;
      }).catch(err => {
        console.warn("Permissão microfone ditado escrita:", err);
      });
    }

    ia2DitadoEscritaAtivo = true;
    const tArea = $("ia2EscritaText");
    window._ia2EscritaApenasCadastroInicial = false;
    window._ia2BaseTextEscrita = (tArea?.value || "").trim();

    if (btnTxt) btnTxt.textContent = "🔴 Ouvindo sua Voz... (Clique p/ Parar)";
    if (btn) {
      btn.style.background = "#FEE2E2";
      btn.style.color = "#B91C1C";
      btn.style.borderColor = "#EF4444";
    }
    atualizarGuiaPassosEscritaIA2(2);

    function iniciarMotorDitadoEscrita() {
      if (!ia2DitadoEscritaAtivo) return;
      try {
        if (ia2DitadoEscritaRecognition) {
          try { ia2DitadoEscritaRecognition.abort(); } catch(_) {}
          ia2DitadoEscritaRecognition = null;
        }
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "pt-BR";
        rec.maxAlternatives = 1;

        rec.onresult = (ev) => {
          let sessionFinal = "";
          let sessionInterim = "";
          for (let i = 0; i < ev.results.length; ++i) {
            const item = ev.results[i];
            const transcript = item[0]?.transcript || "";
            if (item.isFinal) {
              sessionFinal += transcript + " ";
            } else {
              sessionInterim += transcript;
            }
          }

          const t = $("ia2EscritaText");
          if (t) {
            const base = (window._ia2BaseTextEscrita || "").trim();
            let fullComposed = base;
            if (sessionFinal.trim()) {
              fullComposed = fullComposed ? (fullComposed + " " + sessionFinal.trim()) : sessionFinal.trim();
            }
            if (sessionInterim.trim()) {
              fullComposed = fullComposed ? (fullComposed + " " + sessionInterim.trim()) : sessionInterim.trim();
            }
            t.value = fullComposed;
            atualizarContadorEscritaIA2();
            if (sessionFinal.trim() && typeof salvarRascunhoEscritaIA2 === "function") {
              salvarRascunhoEscritaIA2();
            }
          }

          if (bubble && bubbleTxt) {
            if (sessionInterim.trim()) {
              bubble.style.display = "flex";
              bubbleTxt.textContent = sessionInterim.trim();
            } else {
              bubble.style.display = "none";
            }
          }
        };

        rec.onend = () => {
          if (ia2DitadoEscritaAtivo) {
            const t = $("ia2EscritaText");
            if (t) {
              window._ia2BaseTextEscrita = t.value.trim();
            }
            clearTimeout(ia2DitadoEscritaRestartTimeout);
            ia2DitadoEscritaRestartTimeout = setTimeout(() => {
              if (ia2DitadoEscritaAtivo) {
                iniciarMotorDitadoEscrita();
              }
            }, 120);
          }
        };

        rec.onerror = (err) => {
          console.warn("Ditado escrita warning:", err.error, err);
          if (err.error === "no-speech") return;
          if (err.error === "not-allowed" || err.error === "service-not-allowed") {
            toast("⚠️ Permissão do microfone negada pelo navegador.");
            alternarDitadoVozEscritaIA2();
          }
        };

        rec.start();
        ia2DitadoEscritaRecognition = rec;
      } catch (err) {
        console.warn("Falha ao iniciar ditado escrita:", err);
      }
    }

    iniciarMotorDitadoEscrita();
    toast("🎙️ Microfone ativo! Fale normalmente para preencher as anotações.");
  }
}

function inserirExemploEscritaIA2() {
  const exemplo = `Servidora de 45 anos, professora de educação básica há 14 anos. Não é readaptada. Refere dor intensa em punho direito há 8 meses com piora ao escrever na lousa e corrigir provas. Diagnosticada com Síndrome do Túnel do Carpo (CID G56.0), realizando consultas mensalmente. Em uso de Ibuprofeno 600mg/dia e Paracetamol. Realiza fisioterapia 2 vezes por semana. Ao exame físico: Manobra de Phalen e sinal de Tinel positivos no punho direito, com dor à palpação do trajeto do nervo mediano. PA 120x80 mmHg. Sugiro afastamento de 30 dias para repouso articular e reabilitação funcional.`;
  const t = $("ia2EscritaText");
  if (t) {
    t.value = exemplo;
    window._ia2EscritaApenasCadastroInicial = false;
    window._ia2BaseTextEscrita = exemplo;
    atualizarContadorEscritaIA2();
    toast("📄 Exemplo pericial completo inserido!");
  }
}

// Variáveis de Controle da Decisão Pericial do Médico (Modo IA 2.0)
let ia2DecisaoParecerEscolhido = "FAVORÁVEL";
let ia2DecisaoExameEscolhido = "Alterado";
let ia2DecisaoDiasModo = "original";
let ia2DecisaoDiasValorOriginal = 0;
let ia2DecisaoOrigemPendente = null;
let ia2DecisaoTextoPendente = "";

// Modelos Clínicos Rápidos de Apoio para Modo Escrita
function inserirTemplateClinicoEscritaIA2(tipo) {
  const ta = $("ia2EscritaText");
  if (!ta) return;

  const templates = {
    lombar: `QUEIXA PRINCIPAL: Dor lombar intensa com irradiação para membro inferior e limitação funcional para flexão da coluna e esforço físico.
INÍCIO DOS SINTOMAS: Iniciou há 3 dias após movimentação atípica no trabalho.
TRATAMENTO: Em uso de anti-inflamatório (cetoprofeno 150mg) e analgésico potente, consultas regulares. Realiza fisioterapia.
EXAME FÍSICO: Marcha claudicante antiálgica, dor à palpação de musculatura paravertebral lombo-sacra com contratura muscular reflexa. Amplitude de movimento reduzida para flexão e rotação lombar. Teste de Lasègue negativo.
DOCUMENTOS: Apresentou atestado médico assistente recomendando repouso.`,

    respiratorio: `QUEIXA PRINCIPAL: Síndrome gripal com febre aferida, tosse produtiva, coriza hialina, cefaleia e mialgia generalizada.
INÍCIO DOS SINTOMAS: Iniciou há 2 dias com evolução aguda.
TRATAMENTO: Em uso de sintomáticos (dipirona 500mg, hidratação oral vigorosa e repouso domiciliar). Nega fisioterapia ou psicoterapia.
EXAME FÍSICO: Bom estado geral, corado, hidratado, afebril no momento da perícia. Ausculta pulmonar com murmúrio vesicular universalmente audível, sem ruídos adventícios. Orofaringe sem placas exsudativas.
DOCUMENTOS: Atestado emitido com indicação de afastamento temporário para recuperação.`,

    mental: `QUEIXA PRINCIPAL: Sintomas ansiosos e depressivos reativos, com insônia intermediária, fadiga mental e labilidade emocional no contexto ocupacional.
INÍCIO DOS SINTOMAS: Quadro insidioso com intensificação significativa nas últimas semanas.
TRATAMENTO: Acompanhamento psiquiátrico mensal com uso de antidepressivo (escitalopram 15mg/dia) e psicoterapia semanal.
EXAME DO ESTADO MENTAL: Vigil, orientado no tempo e no espaço, contato e afeto preservados, congruente com o humor hipotímico, sem delírios ou ideação suicida ativa.
DOCUMENTOS: Relatório médico detalhado emitido por médico psiquiatra assistente.`,

    retrospectivo: `QUEIXA PRINCIPAL: Perícia retrospectiva. Servidor comparece para homologação de atestado de período anterior já cumprido.
HISTÓRICO: Relata quadro incapacitante durante os dias do atestado, com melhora gradual após cumprimento do repouso domiciliar e uso das medicações prescritas.
EXAME FÍSICO PERICIAL: No presente ato pericial, apresenta exame físico sem alterações agudas em razão do tempo decorrido e da convalescença clínica.
DOCUMENTOS: Atestado médico tempestivo apresentado dentro do prazo regulamentar comprobatório da incapacidade à época.`
  };

  const texto = templates[tipo] || "";
  if (!texto) return;

  if (ta.value && ta.value.trim().length > 0 && !window._ia2EscritaApenasCadastroInicial) {
    if (!confirm("Deseja adicionar este modelo ao final do que você já escreveu? (Clique 'OK' para adicionar ao final, ou 'Cancelar' para substituir tudo)")) {
      ta.value = texto;
      window._ia2EscritaApenasCadastroInicial = false;
      atualizarContadorEscritaIA2();
      toast("Modelo clínico inserido com sucesso!");
      return;
    }
    ta.value = ta.value.trim() + "\n\n" + texto;
    window._ia2EscritaApenasCadastroInicial = false;
    atualizarContadorEscritaIA2();
    toast("📋 Modelo clínico adicionado ao final das suas anotações!");
    return;
  }

  // Se estava apenas com o roteiro inicial, preserva idade/cargo preenchidos e adiciona o modelo abaixo
  const utilInicial = extrairTextoUtilEscritaIA2(ta.value || "");
  ta.value = utilInicial ? (utilInicial + "\n\n" + texto) : texto;
  window._ia2EscritaApenasCadastroInicial = false;
  atualizarContadorEscritaIA2();
  toast("📋 Modelo clínico inserido com sucesso!");
}

// Funções de Gerenciamento de Áudio Externo e Download
function abrirSeletorAudioIA2() {
  const inp = $("ia2InputAudioFile");
  if (inp) {
    inp.value = "";
    inp.click();
  }
}

function processarArquivoAudioImportadoIA2(input) {
  if (!input || !input.files || !input.files[0]) return;
  const file = input.files[0];
  const maxBytes = 32 * 1024 * 1024; // 32MB
  if (file.size > maxBytes) {
    alert("O arquivo de áudio selecionado excede o limite máximo permitido de 32 MB.");
    input.value = "";
    return;
  }

  // Detectar MIME type correto e padronizado para navegadores e IA
  let detectedMime = (file.type || "").toLowerCase();
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!detectedMime || detectedMime === "application/octet-stream" || detectedMime === "audio/octet-stream") {
    if (ext === "mp3") detectedMime = "audio/mpeg";
    else if (ext === "wav") detectedMime = "audio/wav";
    else if (ext === "m4a" || ext === "mp4" || ext === "aac") detectedMime = "audio/mp4";
    else if (ext === "ogg" || ext === "opus") detectedMime = "audio/ogg";
    else if (ext === "webm") detectedMime = "audio/webm";
    else detectedMime = "audio/mpeg";
  } else if (detectedMime === "audio/mp3") {
    detectedMime = "audio/mpeg"; // audio/mpeg é o MIME padrão para decodificação em navegadores HTML5
  }

  // Cria Blob tipado garantindo que o player HTML5 e a API conheçam o container
  const audioBlob = (file.type === detectedMime) ? file : new Blob([file], { type: detectedMime });
  audioBlob.name = file.name;
  window.__ia2AudioBlobPendente = audioBlob;
  ia2AudioChunks = []; // substitui gravação anterior pelo arquivo importado

  // Atualizar Banner e Player
  const banner = $("ia2AudioBannerContainer");
  const titulo = $("ia2AudioBannerTitulo");
  const info = $("ia2AudioBannerInfo");
  const player = $("ia2AudioPlayerPreview");
  const badge = $("ia2GravacaoStatusBadge");

  if (banner) banner.style.display = "flex";
  if (titulo) titulo.textContent = `📁 ${file.name}`;
  const mb = (file.size / (1024 * 1024)).toFixed(2);
  if (info) info.textContent = `${ext.toUpperCase()} • ${mb} MB • Carregando áudio...`;

  if (player) {
    try {
      if (player._objectUrl) {
        URL.revokeObjectURL(player._objectUrl);
      }
      const url = URL.createObjectURL(audioBlob);
      player._objectUrl = url;
      player.src = url;
      player.preload = "auto";
      player.style.display = "inline-flex";
      player.load(); // ESSENCIAL: força o navegador a decodificar metadados e preparar o áudio

      player.onloadedmetadata = () => {
        const dur = Math.round(player.duration);
        if (dur && !isNaN(dur) && isFinite(dur)) {
          const min = Math.floor(dur / 60);
          const sec = String(dur % 60).padStart(2, "0");
          if (info) info.textContent = `${ext.toUpperCase()} • ${mb} MB (${min}:${sec}) • Pronto para transcrição com IA`;
        } else {
          if (info) info.textContent = `${ext.toUpperCase()} • ${mb} MB • Pronto para transcrição com IA`;
        }
      };

      player.onerror = () => {
        console.warn("Aviso na reprodução do áudio pelo navegador:", player.error);
        if (info) info.textContent = `${ext.toUpperCase()} • ${mb} MB • Pronto para envio à IA`;
      };
    } catch (e) {
      console.warn("Erro ao configurar player do áudio:", e);
    }
  }

  // Ao importar um arquivo de áudio, executa automaticamente a animação "Gerando perguntas e respostas..." e abre os campos de fala
  window.__ia2ColinhaAtivaNaTela = true;
  window.__ia2DialogoRevelado = false;
  window.__ia2JaTranscreveuOuRefinou = false;

  const btnDl = $("ia2BtnDownloadAudio");
  if (btnDl) btnDl.style.display = "none";

  toast(`🎵 Áudio "${file.name}" carregado! Gerando perguntas e respostas...`);
  encerrarGravacaoEGerarDialogoIA2();
}

function removerAudioImportadoIA2() {
  window.__ia2AudioBlobPendente = null;
  window.__ia2JaTranscreveuOuRefinou = false;
  const pend = $("ia2CamposNaoPerguntadosContainer");
  if (pend) { pend.style.display = "none"; pend.innerHTML = ""; }
  const banner = $("ia2AudioBannerContainer");
  if (banner) banner.style.display = "none";
  const player = $("ia2AudioPlayerPreview");
  if (player) {
    try {
      player.pause();
      if (player._objectUrl) {
        URL.revokeObjectURL(player._objectUrl);
        player._objectUrl = null;
      }
      player.removeAttribute("src");
      player.load();
    } catch (_) {}
  }
  const badge = $("ia2GravacaoStatusBadge");
  if (badge && !ia2Gravando) {
    badge.style.background = "#F1F5F9";
    badge.style.color = "#64748B";
    badge.innerHTML = "⏹️ Pronto para iniciar";
  }
  const inp = $("ia2InputAudioFile");
  if (inp) inp.value = "";
  toast("Arquivo de áudio removido.");
}

function baixarGravacaoAudioIA2() {
  const blob = window.__ia2AudioBlobPendente || (
    Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0
      ? new Blob(ia2AudioChunks, { type: (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm" })
      : null
  );
  if (!blob) {
    toast("Nenhuma gravação de áudio disponível para download.");
    return;
  }
  const atdId = state.atendimento || $("atd")?.value || "consulta";
  const d = new Date().toISOString().slice(0, 10);
  const ext = (blob.type && blob.type.includes("mp3")) ? "mp3" : "webm";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `atendimento_${atdId}_gravacao_${d}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  toast("Gravação baixada com sucesso!");
}

// Animação Inovadora ao Finalizar Gravação (Montagem de Perguntas e Respostas com IA)
let _ia2AnimInterval = null;
function mostrarAnimacaoMontandoDialogoIA2(ativo) {
  const overlay = $("ia2LoadingOverlay");
  if (!overlay) return;
  if (!ativo) {
    overlay.style.display = "none";
    if (_ia2AnimInterval) {
      clearInterval(_ia2AnimInterval);
      _ia2AnimInterval = null;
    }
    return;
  }

  const titleEl = $("ia2LoadingTitle");
  const subEl = $("ia2LoadingSubtitle");
  const pillEl = $("ia2LoadingPillText");
  const pBar = $("ia2ProgressBar");

  if (titleEl) titleEl.textContent = "🧠 IA Montando Perguntas e Respostas da Consulta";
  if (subEl) subEl.textContent = "Analisando áudio, identificando vozes (Médico Perito x Periciado) e estruturando o diálogo...";
  if (pBar) pBar.style.width = "25%";

  overlay.style.display = "flex";

  const etapas = [
    { pct: 25, msg: "🎙️ Processando áudio gravado e limpando ruídos..." },
    { pct: 50, msg: "🗣️ Identificando vozes: Médico Perito x Periciado..." },
    { pct: 75, msg: "💬 Montando diálogo em Perguntas e Respostas..." },
    { pct: 90, msg: "📋 Mapeando Roteiro Pericial e conferindo respostas..." }
  ];
  let stepIdx = 0;
  if (_ia2AnimInterval) clearInterval(_ia2AnimInterval);
  _ia2AnimInterval = setInterval(() => {
    stepIdx = (stepIdx + 1) % etapas.length;
    const item = etapas[stepIdx];
    if (pillEl) pillEl.textContent = item.msg;
    if (pBar) pBar.style.width = `${item.pct}%`;
    for (let i = 1; i <= 4; i++) {
      const stepEl = $(`ia2Step${i}`);
      if (!stepEl) continue;
      if (i <= stepIdx + 1) {
        stepEl.className = (i === stepIdx + 1) ? "ia2-step-item active" : "ia2-step-item done";
      } else {
        stepEl.className = "ia2-step-item pending";
      }
    }
  }, 850);
}

function abrirModalPerguntasNaoRespondidasIA2(pendentes) {
  const modalAviso = $("ia2ModalAvisoColinha");
  if (!modalAviso) return;

  const qtdEl = $("ia2QtdPerguntasPendentes");
  if (qtdEl) qtdEl.textContent = String(pendentes.length);

  const container = $("ia2ListaPerguntasPendentes");
  if (container) {
    container.innerHTML = pendentes.map(q => `
      <div class="ia2-pending-manual-card" style="background:#FFFFFF;border:1.5px solid #FCD34D;border-radius:14px;padding:14px 16px;box-shadow:0 2px 8px rgba(245,158,11,0.08)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="background:#FEF3C7;color:#92400E;font-weight:900;font-size:11.5px;padding:3px 8px;border-radius:6px">Pergunta ${String(q.numero || q.id).padStart(2, '0')}</span>
            <strong style="color:#0F172A;font-size:13.5px">${esc(q.pergunta)}</strong>
          </div>
          <span style="font-size:11px;color:#D97706;font-weight:700">Não detectada</span>
        </div>
        <span style="font-size:11.5px;color:#64748B;display:block;margin-bottom:8px">${esc(q.subtexto || '')}</span>
        <input type="text" id="ia2PendingManualInput_${q.id}" data-colinha-id="${q.id}" class="ia2-pending-input" style="width:100%;box-sizing:border-box;padding:9px 14px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:13px;color:#1E293B;outline:none;background:#FAFAFA;transition:border-color 0.2s" placeholder="Preencha a resposta do periciado ou observação do exame..." onfocus="this.style.borderColor='#3B82F6';this.style.background='#fff'" onblur="this.style.borderColor='#CBD5E1'">
      </div>
    `).join("");
  }

  modalAviso.style.display = "flex";
}

function fecharModalAvisoColinhaIA2() {
  const modalAviso = $("ia2ModalAvisoColinha");
  if (modalAviso) modalAviso.style.display = "none";
}

function confirmarFinalizacaoIA2MesmoComPendencias() {
  salvarEdicaoVisualIA2();
  let txt = ($("ia2GravacaoTranscricao")?.value || "").trim();

  // Coleta respostas digitadas nos inputs manuais de perguntas pendentes
  const manualInputs = document.querySelectorAll("#ia2ListaPerguntasPendentes input[data-colinha-id]");
  let respostasManuaisAdicionadas = 0;
  if (manualInputs && manualInputs.length > 0) {
    manualInputs.forEach(inp => {
      const qId = parseInt(inp.getAttribute("data-colinha-id"), 10);
      const val = (inp.value || "").trim();
      const qConfig = COLINHA_IA2_CONFIG.find(it => it.id === qId);
      if (val && qConfig) {
        if (ia2ColinhaStatus[qId]) {
          ia2ColinhaStatus[qId].matched = true;
          ia2ColinhaStatus[qId].snippet = val;
          ia2ColinhaStatus[qId].manualState = true;
        }
        txt += `\n\nMédico Perito: ${qConfig.pergunta}\nPericiado: ${val}`;
        respostasManuaisAdicionadas++;
      }
    });
  }

  if (respostasManuaisAdicionadas > 0) {
    const tArea = $("ia2GravacaoTranscricao");
    if (tArea) tArea.value = txt.trim();
    window._ia2BaseTextGravacao = txt.trim();
    renderizarColinhaIA2();
    atualizarContadorGravacaoIA2();
    atualizarVisualTranscricaoIA2(false);
  }

  fecharModalAvisoColinhaIA2();

  if (Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0 && !window.__ia2AudioBlobPendente) {
    const mime = (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm";
    window.__ia2AudioBlobPendente = new Blob(ia2AudioChunks, { type: mime });
  }

  abrirModalDecisaoMedicoIA2("gravacao", txt.trim());
}

// Garante que os campos de fala (Perguntas e Respostas) apareçam sempre estruturados após a animação
function garantirCamposDeFalaEstruturadosIA2() {
  const containerVisual = $("ia2GravacaoVisual");
  const tArea = $("ia2GravacaoTranscricao");
  if (!containerVisual || !tArea) return;

  const existingCards = containerVisual.querySelectorAll(".ia2-qa-card, .ia2-qa-note");
  if (existingCards && existingCards.length > 0 && (tArea.value || "").trim().length > 0) {
    return;
  }

  const rawTxt = (tArea.value || "").trim();
  if (rawTxt.length > 0) {
    atualizarVisualTranscricaoIA2(false);
    const afterCards = containerVisual.querySelectorAll(".ia2-qa-card, .ia2-qa-note");
    if (afterCards && afterCards.length > 0) return;
  }

  // Se não houve áudio captado (ex: teste silencioso ou microfone sem fala), monta os cartões de perguntas e respostas do roteiro
  const idadeCad = ($("idade")?.value || $("agilIdade")?.value || state.idade || "").toString().trim();
  const cargoCad = ($("cargo")?.value || $("agilCargo")?.value || state.cargo || state.aux?.cargo || "").toString().trim();
  const tempoCad = ($("tempoCargoUnidade")?.value || state.tempoCargoUnidade || "").toString().trim();

  let htmlCards = "";
  const lines = [];

  COLINHA_IA2_CONFIG.forEach((q, idx) => {
    const st = ia2ColinhaStatus[q.id] || {};
    let respInicial = (st.snippet || "").trim();
    if (!respInicial) {
      if (q.id === 1 && idadeCad) respInicial = `${idadeCad} anos`;
      else if (q.id === 2 && cargoCad && cargoCad !== "Não informado") respInicial = cargoCad;
      else if (q.id === 3 && tempoCad) respInicial = tempoCad;
    }

    if (respInicial) {
      st.matched = true;
      st.snippet = respInicial;
      lines.push(`Médico Perito: ${q.pergunta}\nPericiado: ${respInicial}`);
    }

    const badgeColinha = `<span class="badge" style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;margin-left:auto;white-space:nowrap">Item ${q.numero}</span>`;
    const displayResp = respInicial ? esc(respInicial) : `<span style="color:#94A3B8;font-style:italic">Clique para preencher a resposta do paciente...</span>`;

    htmlCards += `
      <div class="ia2-qa-card" data-colinha-id="${q.id}">
        <div class="ia2-qa-q-row">
          <span class="ia2-qa-badge-q">👨‍⚕️ Médico Perito</span>
          <span class="ia2-qa-q-text">${esc(q.pergunta)}</span>
          ${badgeColinha}
        </div>
        <div class="ia2-qa-a-row">
          <span class="ia2-qa-badge-a">👤 Paciente / Servidor</span>
          <div class="ia2-qa-a-text" contenteditable="true" data-idx="${idx}" data-placeholder="true" title="Clique para informar ou editar a resposta" onfocus="if(this.querySelector('span')){this.innerHTML='';}" onblur="salvarEdicaoVisualIA2()">${displayResp}</div>
        </div>
      </div>
    `;
  });

  htmlCards += `
    <div style="text-align:center;margin-top:10px">
      <button type="button" class="btn btn-outline btn-sm" onclick="adicionarNotaManualVisualIA2()" style="font-size:12px;font-weight:700;color:#2563EB;border-color:#BFDBFE;background:#EFF6FF;padding:6px 14px;border-radius:8px">
        ➕ Adicionar Observação ou Resposta Manual
      </button>
    </div>
  `;

  containerVisual.innerHTML = htmlCards;
  if (lines.length > 0 && !tArea.value.trim()) {
    tArea.value = lines.join("\n\n");
    window._ia2BaseTextGravacao = tArea.value;
    atualizarContadorGravacaoIA2();
  }
}

async function encerrarGravacaoEGerarDialogoIA2() {
  if (ia2Gravando) {
    pausarGravacaoIA2(true);
    await new Promise(r => setTimeout(r, 220));
  }

  if (Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0 && !window.__ia2AudioBlobPendente) {
    const mime = (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm";
    window.__ia2AudioBlobPendente = new Blob(ia2AudioChunks, { type: mime });
  }

  const heroScreen = $("ia2GravacaoEstadoInicial");
  const workScreen = $("ia2GravacaoWorkspaceAtivo");
  if (heroScreen) heroScreen.style.display = "none";
  if (workScreen) workScreen.style.display = "none";

  // Exibir segunda animação: "Gerando perguntas e respostas..."
  configurarTransicaoInlineGravacaoIA2("dialogo");
  const minAnimPromise = new Promise(r => setTimeout(r, 1350));

  const audioBlob = window.__ia2AudioBlobPendente;
  const hasAudio = Boolean(audioBlob && audioBlob.size > 200);
  const rawTxt = ($("ia2GravacaoTranscricao")?.value || "").trim();

  try {
    if (_ia2RefinandoAtivo && _ia2RefinandoPromise) {
      await Promise.all([_ia2RefinandoPromise, minAnimPromise]);
    } else if (hasAudio || rawTxt.length >= 5) {
      await Promise.all([refinarDialogoComIA2(true).catch(e => console.warn("Aviso no refinamento IA:", e)), minAnimPromise]);
    } else {
      await minAnimPromise;
    }
  } catch (err) {
    console.warn("Aviso durante geração de perguntas e respostas:", err);
    await minAnimPromise;
  } finally {
    ocultarTransicaoInlineGravacaoIA2();
  }

  window.__ia2ColinhaAtivaNaTela = true;
  window.__ia2DialogoRevelado = true;
  window.__ia2JaTranscreveuOuRefinou = true;

  garantirCamposDeFalaEstruturadosIA2();
  renderizarColinhaIA2();
  atualizarBannerCamposNaoPerguntadosIA2();
  atualizarGuiaPassosIA2(3);
  sincronizarBotaoFinalizarGravacaoIA2();

  const badgeStatus = $("ia2GravacaoStatusBadge");
  if (badgeStatus && !ia2Gravando) {
    badgeStatus.style.background = "#ECFDF5";
    badgeStatus.style.color = "#047857";
    badgeStatus.style.borderColor = "#A7F3D0";
    badgeStatus.innerHTML = "✅ Perguntas e respostas geradas! Confira os campos de fala abaixo";
  }

  if (workScreen) {
    workScreen.classList.remove("ia2-focus-colinha-mode");
    workScreen.classList.add("ia2-full-review-mode");
    workScreen.style.display = "block";
  }

  toast("✨ Perguntas e respostas geradas! Confira os campos de fala ao lado da colinha.");
}

function acaoBotaoPrincipalGravacaoIA2() {
  if (!window.__ia2DialogoRevelado) {
    encerrarGravacaoEGerarDialogoIA2();
  } else {
    prosseguirParaDecisaoIA2();
  }
}

async function prosseguirParaDecisaoIA2() {
  if (ia2Gravando) {
    pausarGravacaoIA2(true);
    await new Promise(r => setTimeout(r, 200));
  }
  salvarEdicaoVisualIA2();

  if (Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0 && !window.__ia2AudioBlobPendente) {
    const mime = (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm";
    window.__ia2AudioBlobPendente = new Blob(ia2AudioChunks, { type: mime });
  }

  let txt = ($("ia2GravacaoTranscricao")?.value || "").trim();

  // Verificar se há perguntas do roteiro pericial (colinha) pendentes
  const pendentes = COLINHA_IA2_CONFIG.filter(q => {
    const st = ia2ColinhaStatus[q.id];
    const isChecked = (st && st.manualState !== null && st.manualState !== undefined)
      ? st.manualState
      : (st && (st.matched || st.aiMatched));
    return !isChecked;
  });

  if (pendentes.length > 0) {
    abrirModalPerguntasNaoRespondidasIA2(pendentes);
  } else {
    abrirModalDecisaoMedicoIA2("gravacao", txt);
  }
}

// Finalização do Modo IA 2.0
async function finalizarAtendimentoIA2(origem) {
  if (origem === "gravacao") {
    if (!window.__ia2DialogoRevelado) {
      mostrarAnimacaoMontandoDialogoIA2(true);
      await refinarDialogoComIA2(true).catch(e => console.warn("Aviso no refinamento IA:", e));
    }
    await acaoBotaoPrincipalGravacaoIA2();
  } else {
    // Escrita Livre / Direto: Abre sempre o Modal de Finalização Moderno & Resumo do Laudo
    if (typeof ia2DitadoEscritaAtivo !== "undefined" && ia2DitadoEscritaAtivo) {
      try { alternarDitadoVozEscritaIA2(); } catch (_) {}
    }
    const rawTxt = ($("ia2EscritaText")?.value || "").trim();
    const txtUtil = extrairTextoUtilEscritaIA2(rawTxt) || rawTxt;

    if (txtUtil) {
      try {
        const preAtd = extrairDadosAtestadoTextoBrutoJS(txtUtil);
        if (!state.aux) state.aux = {};

        const isVinculado = (typeof hasFichaVinculada === "function") && hasFichaVinculada();
        if (!isVinculado) {
          if (preAtd.crmCro) {
            state.crmCro = preAtd.crmCro;
            state.aux.crmCro = preAtd.crmCro;
            if ($("agilCrmCro")) $("agilCrmCro").value = preAtd.crmCro;
            if ($("crmCro")) $("crmCro").value = preAtd.crmCro;
          }
          if (preAtd.nomeMedico) {
            state.aux.nomeMedicoAssistente = preAtd.nomeMedico;
            state.aux.medicoAssistenteNome = preAtd.nomeMedico;
          }
          if (preAtd.diasSolicitados) {
            state.diasSolicitados = preAtd.diasSolicitados;
            state.aux.diasSolicitados = preAtd.diasSolicitados;
            state.diasConcedidos = preAtd.diasSolicitados;
            state.aux.diasConcedidos = preAtd.diasSolicitados;
            if ($("agilDiasSolicitados")) $("agilDiasSolicitados").value = preAtd.diasSolicitados;
            if ($("diasSolicitados")) $("diasSolicitados").value = preAtd.diasSolicitados;
          }
          if (preAtd.dataDocumentoIso) {
            state.dataDocumento = preAtd.dataDocumentoIso;
            state.aux.dataDocumento = preAtd.dataDocumentoIso;
            if ($("agilDataDocumento")) $("agilDataDocumento").value = preAtd.dataDocumentoIso;
            if ($("dataDocumento")) $("dataDocumento").value = preAtd.dataDocumentoIso;
          }
          if (preAtd.dataExpedicaoIso) {
            state.dataExpedicao = preAtd.dataExpedicaoIso;
            state.aux.dataExpedicaoIso = preAtd.dataExpedicaoIso;
            state.aux.dataExpedicao = preAtd.dataExpedicaoBr || preAtd.dataExpedicaoIso;
            if ($("agilDataExpedicao")) $("agilDataExpedicao").value = preAtd.dataExpedicaoIso;
            if ($("dataExpedicao")) $("dataExpedicao").value = preAtd.dataExpedicaoIso;
          }
        }

        // CID
        const mCid = txtUtil.match(/\b([A-Z]\d{2}(?:\.\d{1,2})?)\b/i);
        if (mCid && (!state.cid || !state.aux?.cid || isVinculado === false)) {
          const cCode = mCid[1].toUpperCase();
          state.cid = cCode;
          state.aux.cid = cCode;
          if ($("agilCid")) $("agilCid").value = cCode;
          if ($("cid")) $("cid").value = cCode;
        }

        // Parecer apenas como dica prévia (decisão soberana vem do modal do perito)
        if (/\b(?:contr[aá]rio|desfavor[aá]vel|inapto|sem\s+incapacidade)\b/i.test(txtUtil)) {
          state.parecer = "CONTRÁRIO";
          state.aux.parecer = "CONTRÁRIO";
          state.parecerManualOverride = "CONTRÁRIO";
        } else if (/\b(?:favor[aá]vel|concedo|deferido|apto\s+com\s+restri[çc][ãa]o|incapaz\s+temporariamente)\b/i.test(txtUtil)) {
          state.parecer = "FAVORÁVEL";
          state.aux.parecer = "FAVORÁVEL";
          state.parecerManualOverride = "FAVORÁVEL";
        }
        // Limpa eventual rascunho pré-IA contaminado para que a estruturação pós-IA gere Queixa e Duração limpa
        state.aux._ia2ModoPendente = true;
      } catch (e) {
        console.warn("Aviso na extração de dados da escrita livre:", e);
      }
    }

    if (typeof recalcularRetroacaoAgil === "function") {
      try { recalcularRetroacaoAgil(); } catch (_) {}
    }
    syncState();

    abrirModalDecisaoMedicoIA2("escrita", txtUtil || rawTxt);
  }
}

// Modal de Decisão Discreta do Médico Perito
function converterNumeroExtensoDiasJS(expr) {
  if (!expr) return "";
  let s = String(expr).trim().toLowerCase().replace(/\s+/g, " ");
  s = s.replace(/\b(?:dias?)\b/g, "").trim();
  const mDig = s.match(/\b(\d{1,3})\b/);
  if (mDig) return mDig[1];
  const unidades = {
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, "três": 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
    quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19
  };
  const dezenas = {
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, "cinqüenta": 50,
    sessenta: 60, setenta: 70, oitenta: 80, noventa: 90
  };
  const centenas = { cem: 100, cento: 100 };
  const tokens = s.split(/\s+e\s+|\s+/).filter(Boolean);
  let total = 0;
  let matched = false;
  for (const tk of tokens) {
    if (centenas[tk] !== undefined) { total += centenas[tk]; matched = true; }
    else if (dezenas[tk] !== undefined) { total += dezenas[tk]; matched = true; }
    else if (unidades[tk] !== undefined) { total += unidades[tk]; matched = true; }
    else return "";
  }
  return matched && total > 0 ? String(total) : "";
}

function extrairDadosAtestadoTextoBrutoJS(texto) {
  const res = { crmCro: "", nomeMedico: "", diasSolicitados: "", dataDocumentoIso: "", dataExpedicaoIso: "", dataExpedicaoBr: "" };
  if (!texto) return res;
  const s = String(texto);

  // 1. CRM/CRO
  const mCrm = s.match(/\b(?:CRM|CRO)\s*(?:M[ée]dico|Dentista)?[:\s\-]+([0-9]{3,10}(?:\/[A-Za-z]{2})?)\b/i);
  if (mCrm) res.crmCro = mCrm[1].trim();

  // 2. Nome do Médico Assistente
  const mNome = s.match(/CRM[^\n\r]*?Nome:\s*([^\n\r]+)/i)
    || s.match(/Nome do M[ée]dico:\s*([^\n\r]+)/i)
    || s.match(/\b(?:atestado(?:\s+m[ée]dico)?\s+(?:emitido|assinado)\s+(?:por|pelo|pela)\s+)?(?:dr\.?|dra\.?|doutor|doutora)\s+([A-Za-zÀ-ÖØ-öø-ÿ]{2,}(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ]{2,}){0,4}?)(?=\s+(?:crm|cro|cid|solicitando|indicando|pedindo|concedendo|com|em|no\s+dia|a\s+partir|\d|,|\.)|$)/i);
  if (mNome) {
    let nm = mNome[1].replace(/\s+/g, " ").replace(/\s+(?:CID|CRM|CRO)\b.*$/i, "").trim().replace(/^[ ,.;:\-]+|[ ,.;:\-]+$/g, "");
    if (nm && nm === nm.toLowerCase()) {
      nm = nm.split(" ").map(w => w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(" ");
    }
    res.nomeMedico = nm;
  }

  // 3. Dias solicitados (dígitos ou extenso)
  const patsDig = [
    /(?:N[ºo°\ufffd]?\s*)?Dias:\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*Dias:/i,
    /\b(?:atestado(?:\s+m[ée]dico)?(?:\s+emitido[^\.\n\r]{0,90}?)?\s*(?:de|por|com|solicitando|indicando|pedindo|concedendo|sugerindo)|afastamento\s+de|repouso\s+de|licen[çc]a\s+de|solicita(?:ndo)?|indica(?:ndo)?|pede|pedindo|concede(?:ndo)?|sugere|sugerindo)\s+(\d{1,3})\s*(?:\([^)]+\)\s*)?dias\b/i,
    /\b(\d{1,3})\s*(?:\([^)]+\)\s*)?dias\s+(?:de\s+(?:afastamento|repouso|atestado|licen[çc]a)|a\s+partir)\b/i
  ];
  for (const rx of patsDig) {
    const m = s.match(rx);
    if (m) { res.diasSolicitados = m[1].trim(); break; }
  }
  if (!res.diasSolicitados) {
    const numWords = "(?:cem|cento|vinte|trinta|quarenta|cinquenta|cinqüenta|sessenta|setenta|oitenta|noventa|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove)";
    const rxExt1 = new RegExp(`\\b(?:atestado(?:\\s+m[ée]dico)?(?:\\s+emitido[^\\.\\n\\r]{0,90}?)?\\s*(?:de|por|com|solicitando|indicando|pedindo|concedendo|sugerindo)|afastamento\\s+de|repouso\\s+de|licen[çc]a\\s+de|solicita(?:ndo)?|indica(?:ndo)?|pede|pedindo|concede(?:ndo)?|sugere|sugerindo)\\s+(${numWords}(?:\\s+e\\s+${numWords}){0,2})\\s+dias\\b`, "i");
    const rxExt2 = new RegExp(`\\b(${numWords}(?:\\s+e\\s+${numWords}){0,2})\\s+dias\\s+(?:de\\s+(?:afastamento|repouso|atestado|licen[çc]a)|a\\s+partir)\\b`, "i");
    const mE = s.match(rxExt1) || s.match(rxExt2);
    if (mE) {
      res.diasSolicitados = converterNumeroExtensoDiasJS(mE[1]);
    }
  }

  // 4. Data de emissão do atestado
  const patsDoc = [
    /Data\s+(?:de\s+)?emiss[ãa\ufffd]?o\s+(?:do\s+)?atestado:\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i,
    /(?:Data\s+(?:do\s+)?(?:atestado|documento)|Atestado\s+(?:m[ée]dico\s+)?emitido\s+em)\s*[:\-]?\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i,
    /\b(?:solicitando|solicita|indicando|indica|concedendo|concede|pedindo|pede|afastamento\s+de|repouso\s+de)[^\.\n\r]{0,65}?dias\s+(?:a\s+partir\s+(?:do\s+dia|de)|em|no\s+dia|datado\s+de)\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i,
    /\batestado(?:\s+m[ée]dico)?[^\.\n\r]{0,120}?(?:emitido|datado|assinado|iniciando|a\s+partir)(?:\s+[a-zà-ú0-9\.]+){0,10}?\s+(?:em|no\s+dia|do\s+dia|de)\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i
  ];
  for (const rx of patsDoc) {
    const m = s.match(rx);
    if (m) {
      const d = m[1].padStart(2, "0"), mo = m[2].padStart(2, "0"), y = m[3];
      res.dataDocumentoIso = `${y}-${mo}-${d}`;
      break;
    }
  }

  // 5. Data de expedição da guia (suporta DD/MM/AAAA, YYYY-MM-DD e formato GPM por extenso ex: "06 Novembro 2026")
  const mExp = s.match(/(?:Data\s+(?:da\s+|de\s+)?Expedi[çc\ufffd]?[ãa\ufffd]?o(?:\s+da\s+Guia)?|Expedi[çc\ufffd]?[ãa\ufffd]?o\s+da\s+Guia|Expedi[çc\ufffd]?[ãa\ufffd]?o\s*[:\-]|Guia(?:\s+pericial)?\s+expedida(?:\s+[a-zà-ú]+){0,4}?\s+(?:em|no\s+dia)|expedida\s+pelo\s+setor\s+(?:em|no\s+dia))\s*[:\-]?\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i);
  if (mExp) {
    const d = mExp[1].padStart(2, "0"), mo = mExp[2].padStart(2, "0"), y = mExp[3];
    res.dataExpedicaoIso = `${y}-${mo}-${d}`;
    res.dataExpedicaoBr = `${d}/${mo}/${y}`;
  } else {
    const mExpIso = s.match(/(?:Data\s+(?:da\s+|de\s+)?Expedi[çc\ufffd]?[ãa\ufffd]?o(?:\s+da\s+Guia)?|Expedi[çc\ufffd]?[ãa\ufffd]?o\s+da\s+Guia|Expedi[çc\ufffd]?[ãa\ufffd]?o\s*[:\-]|Guia(?:\s+pericial)?\s+expedida(?:\s+[a-zà-ú]+){0,4}?\s+(?:em|no\s+dia)|expedida\s+pelo\s+setor\s+(?:em|no\s+dia))\s*[:\-]?\s*(\d{4})-(\d{2})-(\d{2})/i);
    if (mExpIso) {
      res.dataExpedicaoIso = `${mExpIso[1]}-${mExpIso[2]}-${mExpIso[3]}`;
      res.dataExpedicaoBr = `${mExpIso[3]}/${mExpIso[2]}/${mExpIso[1]}`;
    } else {
      const mesesPt = { janeiro: "01", fevereiro: "02", marco: "03", março: "03", abril: "04", maio: "05", junho: "06", julho: "07", agosto: "08", setembro: "09", outubro: "10", novembro: "11", dezembro: "12" };
      const idxSec = s.search(/Local\s+e\s+Data\s+(?:da\s+)?Expedi[çc\ufffd]?[ãa\ufffd]?o|V[áa\ufffd]lida\s+at[ée\ufffd]\s+o\s+final\s+do\s+expediente/i);
      const winStr = idxSec >= 0
        ? s.slice(Math.max(0, idxSec - 180), Math.min(s.length, idxSec + 280)).split(/Parecer\s+do\s+M|Data\s+(?:de\s+)?Emiss/i)[0]
        : s;
      const mExt = winStr.match(/(?:,\s*|[A-Za-zÀ-ÖØ-öø-ÿ\s]{2,35},\s*)?(\d{1,2})\s+(?:de\s+)?(janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:de\s+)?(\d{4})\s*,?/i);
      if (mExt && (idxSec >= 0 || /,|expedi/i.test(mExt[0]))) {
        const d = mExt[1].padStart(2, "0");
        const mo = mesesPt[mExt[2].toLowerCase()] || "01";
        const y = mExt[3];
        res.dataExpedicaoIso = `${y}-${mo}-${d}`;
        res.dataExpedicaoBr = `${d}/${mo}/${y}`;
      }
    }
  }

  // 6. Data de Ingresso e Tempo no Cargo
  const mIng = s.match(/(?:Data\s+de\s+)?Ingresso:?\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i)
    || s.match(/Ingresso:[\s\S]{0,250}?\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})\b/i);
  if (mIng) {
    const d = mIng[1].padStart(2, "0"), mo = mIng[2].padStart(2, "0"), y = mIng[3];
    res.dataIngresso = `${d}/${mo}/${y}`;
    if (typeof calcularTempoNoCargoPorIngresso === "function") {
      const calc = calcularTempoNoCargoPorIngresso(res.dataIngresso);
      if (calc) {
        res.tempoCargo = calc.tempo;
        res.tempoUnidade = calc.unidade;
      }
    }
  }

  return res;
}

function abrirModalDecisaoMedicoIA2(origem, texto) {
  ia2DecisaoOrigemPendente = origem;
  ia2DecisaoTextoPendente = texto || "";

  try {
    // Extrair preventivamente os dados do atestado e prazos do texto bruto antes de abrir o modal
    const preAtd = extrairDadosAtestadoTextoBrutoJS(ia2DecisaoTextoPendente);
    if (!state.aux) state.aux = {};
    const isVinculado = (typeof hasFichaVinculada === "function") && hasFichaVinculada();
    if (isVinculado) {
      if (typeof preservarDadosFichaVinculada === "function") preservarDadosFichaVinculada();
    } else {
      if (preAtd.crmCro) {
        state.crmCro = preAtd.crmCro;
        state.aux.crmCro = preAtd.crmCro;
        if ($("agilCrmCro")) $("agilCrmCro").value = preAtd.crmCro;
        if ($("crmCro")) $("crmCro").value = preAtd.crmCro;
      }
      if (preAtd.nomeMedico) {
        state.aux.nomeMedicoAssistente = preAtd.nomeMedico;
        state.aux.medicoAssistenteNome = preAtd.nomeMedico;
      }
      if (preAtd.diasSolicitados) {
        state.diasSolicitados = preAtd.diasSolicitados;
        state.aux.diasSolicitados = preAtd.diasSolicitados;
        if ($("agilDiasSolicitados")) $("agilDiasSolicitados").value = preAtd.diasSolicitados;
        if ($("diasSolicitados")) $("diasSolicitados").value = preAtd.diasSolicitados;
      }
      if (preAtd.dataDocumentoIso) {
        state.dataDocumento = preAtd.dataDocumentoIso;
        state.aux.dataDocumento = preAtd.dataDocumentoIso;
        if ($("agilDataDocumento")) $("agilDataDocumento").value = preAtd.dataDocumentoIso;
        if ($("dataDocumento")) $("dataDocumento").value = preAtd.dataDocumentoIso;
      }
      if (preAtd.dataExpedicaoIso) {
        state.dataExpedicao = preAtd.dataExpedicaoIso;
        state.aux.dataExpedicaoIso = preAtd.dataExpedicaoIso;
        state.aux.dataExpedicao = preAtd.dataExpedicaoBr || preAtd.dataExpedicaoIso;
        if ($("agilDataExpedicao")) $("agilDataExpedicao").value = preAtd.dataExpedicaoIso;
        if ($("dataExpedicao")) $("dataExpedicao").value = preAtd.dataExpedicaoIso;
      }
    }

    syncState();
    if (isVinculado && typeof preservarDadosFichaVinculada === "function") {
      preservarDadosFichaVinculada();
    }
    const v = values();
    const diasSolStr = (isVinculado ? (state.aux?.dadosFichaVinculada?.diasSolicitados || state.diasSolicitados || state.aux?.diasSolicitados) : (preAtd.diasSolicitados || state.diasSolicitados || state.aux?.diasSolicitados)) || v.diasSolicitados || $("agilDiasSolicitados")?.value || $("diasSolicitados")?.value || "0";
    const diasNum = parseInt(diasSolStr, 10) || 0;
    ia2DecisaoDiasValorOriginal = diasNum;

    const txtDiasOrig = $("ia2DecisaoDiasOriginalTexto");
    if (txtDiasOrig) {
      txtDiasOrig.textContent = diasNum > 0 ? String(diasNum) : "0";
    }

    const inputCustom = $("ia2DecisaoDiasInput");
    if (inputCustom) {
      inputCustom.value = diasNum > 0 ? String(diasNum) : "";
    }

    if (typeof calcularDatasAtestado === "function") {
      try { calcularDatasAtestado(); } catch (e) { /* ignore */ }
    }
    if (typeof recalcularRetroacaoAgil === "function") {
      try { recalcularRetroacaoAgil(); } catch (e) { /* ignore */ }
    }

    const isRetroInvalida = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
    const retroDias = state.aux?.retroacaoDias || state.retroacaoDias || 0;

    const alertRetro = $("ia2DecisaoRetroAlerta");
    const alertInfo = $("ia2DecisaoRetroInformativo");
    const cFavCard = $("ia2DecisaoCardFav");

    if (isRetroInvalida) {
      if (alertRetro) {
        alertRetro.style.display = "block";
        alertRetro.innerHTML = `
          <strong style="display:flex;align-items:center;gap:6px;font-size:13px;margin-bottom:4px">
            <span>⛔</span> Guia Expedida Fora do Prazo Regulamentar (${retroDias} dias de retroação, limite de 3 dias)
          </strong>
          <span>Parecer <strong>CONTRÁRIO</strong> obrigatório aplicado automaticamente por retroação inválida, mantendo todo o atendimento clínico, limitações e exame físico como favoráveis e aplicando o motivo na justificativa.</span>
        `;
      }
      if (alertInfo) alertInfo.style.display = "none";
      if (cFavCard) {
        cFavCard.style.opacity = "0.42";
        cFavCard.style.pointerEvents = "none";
        cFavCard.title = "Parecer Favorável bloqueado devido à retroação inválida da guia (> 3 dias)";
      }
      ia2DecisaoExameManual = false;
      selecionarDecisaoParecerIA2("CONTRÁRIO");
      selecionarDecisaoExameIA2("Alterado", true);
      atualizarDecisaoDiasIA2("original");
    } else {
      if (alertRetro) alertRetro.style.display = "none";
      if (alertInfo) alertInfo.style.display = "block";
      if (cFavCard) {
        cFavCard.style.opacity = "1";
        cFavCard.style.pointerEvents = "auto";
        cFavCard.title = "";
      }
      ia2DecisaoExameManual = false;
      selecionarDecisaoParecerIA2("FAVORÁVEL");
      selecionarDecisaoExameIA2("Alterado", true);
      atualizarDecisaoDiasIA2("original");
    }

    const obsEl = $("ia2DecisaoObsMedico");
    if (obsEl) obsEl.value = "";
  } catch (err) {
    console.error("Aviso ao preparar modal de decisão:", err);
  } finally {
    const modal = $("ia2ModalDecisaoMedico");
    if (modal) {
      if (modal.parentElement && modal.parentElement.id === "finalizeProgressOverlay" && document.body) {
        document.body.appendChild(modal);
      }
      modal.classList.add("show");
      modal.setAttribute("aria-hidden", "false");
      modal.style.display = "flex";
    }
  }
}

function fecharModalDecisaoMedicoIA2() {
  const modal = $("ia2ModalDecisaoMedico");
  if (modal) {
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    modal.style.display = "none";
  }
}

let ia2DecisaoExameManual = false;

function atualizarBannerModeloDecisaoIA2() {
  const alertInfo = $("ia2DecisaoRetroInformativo");
  if (!alertInfo) return;
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  if (isRetroInv) return;

  const par = ia2DecisaoParecerEscolhido || "FAVORÁVEL";
  const ex = ia2DecisaoExameEscolhido || "Alterado";

  if (par === "CONTRÁRIO" && ex === "Alterado") {
    alertInfo.innerHTML = `🧠 <strong>Modelo IA Sênior — Contrário + Exame Alterado:</strong> A IA descreverá os achados clínicos alterados constatados no exame físico/mental e fundamentará tecnicamente por que tais alterações estão compensadas e não configuram incapacidade laborativa para o cargo.`;
  } else if (par === "CONTRÁRIO" && ex === "Documental") {
    alertInfo.innerHTML = `🧠 <strong>Modelo IA Sênior — Contrário + Avaliação Documental:</strong> A IA fundamentará pela análise pericial e documental a ausência de descompensação aguda ou incapacidade laborativa para as atribuições do cargo.`;
  } else if (par === "CONTRÁRIO") {
    alertInfo.innerHTML = `🧠 <strong>Modelo IA Sênior — Contrário + Exame Normal:</strong> A IA redigirá propedêutica completa dentro da normalidade e fundamentará a capacidade laborativa preservada para o rol do cargo.`;
  } else if (par === "FAVORÁVEL" && ex === "Normal") {
    alertInfo.innerHTML = `🧠 <strong>Modelo IA Sênior — Favorável + Exame Normal (Perícia Retrospectiva):</strong> A IA descreverá a estabilidade clínica atual em convalescença e fundamentará a incapacidade temporária retrospectiva no período do atestado.`;
  } else if (par === "FAVORÁVEL" && ex === "Documental") {
    alertInfo.innerHTML = `🧠 <strong>Modelo IA Sênior — Favorável + Avaliação Documental:</strong> A IA fundamentará a incapacidade laborativa temporária com base na documentação médica comprobatória e nas demandas do cargo.`;
  } else {
    alertInfo.innerHTML = `🧠 <strong>Modelo IA Sênior — Favorável + Exame Alterado:</strong> A IA desenvolverá a propedêutica detalhada dos achados alterados, as limitações específicas no Rol de Atividades do cargo e a justificativa técnico-pericial.`;
  }
}

function selecionarDecisaoParecerIA2(parecer) {
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  if (isRetroInv) {
    parecer = "CONTRÁRIO";
  }
  ia2DecisaoParecerEscolhido = parecer;
  const cFav = $("ia2DecisaoCardFav");
  const cContr = $("ia2DecisaoCardContr");

  if (parecer === "FAVORÁVEL") {
    if (cFav) cFav.className = "ia2-decision-card selected-fav";
    if (cContr) cContr.className = "ia2-decision-card";
    if (ia2DecisaoDiasModo === "zero") {
      atualizarDecisaoDiasIA2("original");
    }
    if (!ia2DecisaoExameManual && ia2DecisaoExameEscolhido === "Normal") {
      selecionarDecisaoExameIA2("Alterado", true);
    }
  } else {
    if (cFav) cFav.className = "ia2-decision-card";
    if (cContr) cContr.className = "ia2-decision-card selected-contr";
    if (!isRetroInv) {
      atualizarDecisaoDiasIA2("zero");
      if (!ia2DecisaoExameManual && ia2DecisaoExameEscolhido === "Alterado") {
        selecionarDecisaoExameIA2("Normal", true);
      }
    } else {
      atualizarDecisaoDiasIA2("original");
    }
  }
  atualizarBannerModeloDecisaoIA2();
}

function selecionarDecisaoExameIA2(tipo, isAuto = false) {
  if (!isAuto) {
    ia2DecisaoExameManual = true;
  }
  ia2DecisaoExameEscolhido = tipo;
  const cAlt = $("ia2DecisaoExameAlterado");
  const cNorm = $("ia2DecisaoExameNormal");
  const cDoc = $("ia2DecisaoExameDoc");

  if (cAlt) cAlt.className = (tipo === "Alterado" ? "ia2-decision-card selected-opt" : "ia2-decision-card");
  if (cNorm) cNorm.className = (tipo === "Normal" ? "ia2-decision-card selected-opt" : "ia2-decision-card");
  if (cDoc) cDoc.className = (tipo === "Documental" ? "ia2-decision-card selected-opt" : "ia2-decision-card");
  atualizarBannerModeloDecisaoIA2();
}

function atualizarDecisaoDiasIA2(modo) {
  ia2DecisaoDiasModo = modo;
  const rOrig = $("ia2RadioDiasOriginal");
  const rCust = $("ia2RadioDiasCustom");
  const rZero = $("ia2RadioDiasZero");

  if (rOrig) rOrig.checked = (modo === "original");
  if (rCust) rCust.checked = (modo === "custom");
  if (rZero) rZero.checked = (modo === "zero");
}

function confirmarDecisaoEEstruturarIA2() {
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  let diasFinal = ia2DecisaoDiasValorOriginal;
  if (ia2DecisaoDiasModo === "zero" && !isRetroInv) {
    diasFinal = 0;
  } else if (ia2DecisaoDiasModo === "custom") {
    const val = parseInt($("ia2DecisaoDiasInput")?.value, 10);
    diasFinal = !isNaN(val) && val >= 0 ? val : ia2DecisaoDiasValorOriginal;
  }

  const decisaoMedico = {
    parecer: isRetroInv ? "CONTRÁRIO" : ia2DecisaoParecerEscolhido,
    exameFisicoResultado: ia2DecisaoExameEscolhido,
    diasConcedidos: diasFinal,
    diasModo: ia2DecisaoDiasModo === "custom" ? "reduzir" : ia2DecisaoDiasModo,
    observacoesMedico: ($("ia2DecisaoObsMedico")?.value || "").trim(),
    retroacaoInvalida: isRetroInv,
    retroacaoDias: state.aux?.retroacaoDias || state.retroacaoDias || null,
    parecerManualOverride: (!isRetroInv && ia2DecisaoParecerEscolhido) ? ia2DecisaoParecerEscolhido : ""
  };

  fecharModalDecisaoMedicoIA2();
  executarPreenchimentoIA2(ia2DecisaoTextoPendente, ia2DecisaoOrigemPendente, decisaoMedico);
}

function atualizarOverlayIA2Passo(passo, mensagem, porcentagem) {
  const overlay = $("ia2LoadingOverlay");
  if (overlay) {
    if (overlay.parentElement && overlay.parentElement.id === "finalizeProgressOverlay" && document.body) {
      document.body.appendChild(overlay);
    }
    if (overlay.style.display !== "flex") {
      overlay.style.display = "flex";
    }
  }
  const pBar = $("ia2ProgressBar");
  if (pBar && typeof porcentagem === "number") {
    pBar.style.width = `${Math.min(100, Math.max(0, porcentagem))}%`;
  }
  const pText = $("ia2LoadingPillText");
  if (pText && mensagem) {
    pText.textContent = mensagem;
  }
  for (let i = 1; i <= 4; i++) {
    const stepEl = $(`ia2Step${i}`);
    if (!stepEl) continue;
    const iconEl = stepEl.querySelector(".ia2-step-icon");
    if (i < passo) {
      stepEl.className = "ia2-step-item done";
      if (iconEl) iconEl.innerHTML = `<span style="color:#10B981;font-weight:900">✓</span>`;
    } else if (i === passo) {
      if (porcentagem === 100) {
        stepEl.className = "ia2-step-item done";
        if (iconEl) iconEl.innerHTML = `<span style="color:#10B981;font-weight:900">✓</span>`;
      } else {
        stepEl.className = "ia2-step-item active";
        if (iconEl) iconEl.innerHTML = `<span class="ia2-step-spinner"></span>`;
      }
    } else {
      stepEl.className = "ia2-step-item pending";
      if (iconEl) iconEl.innerHTML = `<span style="color:#94A3B8">•</span>`;
    }
  }
}

async function executarPreenchimentoIA2(texto, origem, decisaoMedico = {}) {
  if (ia2Gravando) {
    pausarGravacaoIA2(true);
  }
  if (ia2DitadoEscritaAtivo) {
    alternarDitadoVozEscritaIA2();
  }

  atualizarOverlayIA2Passo(1, "🎙️ Captando áudio e decisões clínicas do médico perito...", 20);

  try {
    if (origem === "gravacao") {
      salvarEdicaoVisualIA2();
      let textoAtual = ($("ia2GravacaoTranscricao")?.value || "").trim();

      // Se a transcrição ainda estiver rodando em background (iniciada no Pausar), aguarda concluir
      if (_ia2RefinandoAtivo && _ia2RefinandoPromise) {
        atualizarOverlayIA2Passo(2, "🧠 Concluindo transcrição do áudio em andamento...", 45);
        const refData = await _ia2RefinandoPromise;
        textoAtual = ($("ia2GravacaoTranscricao")?.value || "").trim() || (refData && refData.texto_formatado) || textoAtual;
      } else if (!window.__ia2JaTranscreveuOuRefinou || !textoAtual) {
        // Só transcreve agora caso ainda não tenha sido transcrito ao pausar/importar
        await new Promise(r => setTimeout(r, 200));

        const audioBlob = window.__ia2AudioBlobPendente || (
          Array.isArray(ia2AudioChunks) && ia2AudioChunks.length > 0
            ? new Blob(ia2AudioChunks, { type: (ia2MediaRecorder && ia2MediaRecorder.mimeType) || "audio/webm" })
            : null
        );
        const hasAudio = Boolean(audioBlob && audioBlob.size > 200);

        if (hasAudio) {
          atualizarOverlayIA2Passo(2, "🧠 IA Gemini analisando áudio, identificando vozes (Médica x Paciente) e limpando ruídos...", 45);
        } else {
          atualizarOverlayIA2Passo(2, "🧠 IA Médica estruturando diálogo (Médico x Paciente) e limpando ruídos...", 45);
        }

        const refData = await refinarDialogoComIA2(true);
        textoAtual = ($("ia2GravacaoTranscricao")?.value || "").trim() || (refData && refData.texto_formatado) || textoAtual;
      } else {
        // Já foi transcrito ao pausar ou importar! Reaproveita instantaneamente sem transcrever de novo
        atualizarOverlayIA2Passo(2, "✓ Transcrição já pronta! Reaproveitando diálogo estruturado...", 55);
      }

      atualizarOverlayIA2Passo(3, "📋 Integrando parecer pericial, diretrizes e exame clínico...", 70);

      if (textoAtual) {
        texto = textoAtual;
      }
    } else {
      atualizarOverlayIA2Passo(1, "📝 Analisando anotações clínicas periciais...", 25);
      await new Promise(r => setTimeout(r, 200));
      atualizarOverlayIA2Passo(2, "🧠 IA Médica estruturando termos periciais e dosagens...", 50);
      atualizarOverlayIA2Passo(3, "📋 Mapeando parâmetros clínicos e CIDs...", 70);
    }

    if (!texto || String(texto).trim() === "") {
      const v = typeof values === "function" ? values() : {};
      const doenca = state.aux?.doencaMotivo || state.doencaMotivo || v.doencaMotivo || "";
      const cid = state.cid || state.aux?.cid || v.cid || "";
      const queixa = state.aux?.queixaDuracao || state.queixaDuracao || v.queixaDuracao || "";
      const parecer = decisaoMedico?.parecer || state.parecer || "FAVORÁVEL";
      const dias = (typeof decisaoMedico?.diasConcedidos !== "undefined" && decisaoMedico.diasConcedidos !== null) ? decisaoMedico.diasConcedidos : (state.diasSolicitados || 0);
      const obsMed = decisaoMedico?.observacoesMedico || "";
      texto = [
        `Consulta pericial realizada em ${today()}.`,
        cid ? `CID: ${cid}.` : "",
        doenca ? `Motivo do afastamento: ${doenca}.` : "",
        queixa ? `Queixa informada: ${queixa}.` : "",
        `Parecer pericial definido: ${parecer}.`,
        dias ? `Dias concedidos: ${dias} dias.` : "",
        obsMed ? `Observações do perito: ${obsMed}.` : ""
      ].filter(Boolean).join(" ");
    }

    atualizarOverlayIA2Passo(4, "⚡ Preenchendo ficha e-SISLA com parecer e regras oficiais...", 88);
    window.__ia2UltimoTextoProcessado = texto;
    if (!state.aux || typeof state.aux !== "object") state.aux = {};
    if (texto && String(texto).trim()) {
      state.aux.ia2TextoBruto = String(texto).trim();
      if (!state.aux.ia2EscritaTexto) state.aux.ia2EscritaTexto = String(texto).trim();
      state.ia2EscritaTexto = state.aux.ia2EscritaTexto;
      state.aux.ia2EscritaAtualizadoEm = new Date().toISOString();
    }

    const reqBody = {
      texto_bruto: texto,
      atendimento: state.atendimento || $("atd")?.value || "",
      modo_ia2: true,
      origem_modo_ia2: origem,
      decisao_medico: decisaoMedico,
      impersonate_medico_id: (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ambiental.impersonate_medico_id') : null),
      ...(typeof montarContextoIA2ComFichaVinculada === "function"
        ? montarContextoIA2ComFichaVinculada()
        : {
            contexto_atual: {
              nomePaciente: state.nomePaciente || state.aux?.nomePaciente || "",
              cpfPaciente: state.cpfPaciente || state.aux?.cpfPaciente || "",
              rg: state.aux?.rgPaciente || state.aux?.rg || "",
              dataNascimento: state.aux?.dataNascimento || "",
              idade: state.idade || state.aux?.idade || "",
              sexo: state.sexo || state.aux?.sexo || "",
              cargo: state.cargo || state.aux?.cargo || "",
              tempoCargo: state.tempoCargo || state.aux?.tempoCargo || "",
              tempoUnidade: state.tempoUnidade || state.aux?.tempoUnidade || "Anos",
              readaptado: state.readaptado || state.aux?.readaptado || "Não",
              cid: state.cid || state.aux?.cid || "",
              crmCro: state.crmCro || state.aux?.crmCro || "",
              medicoAssistenteNome: state.aux?.nomeMedicoAssistente || state.aux?.medicoAssistenteNome || "",
              dataDocumento: state.dataDocumento || state.aux?.dataDocumento || "",
              dataExpedicao: state.aux?.dataExpedicao || state.dataExpedicao || "",
              dataExpedicaoIso: state.aux?.dataExpedicaoIso || state.dataExpedicao || "",
              diasSolicitados: state.diasSolicitados || state.aux?.diasSolicitados || "",
              retroacaoInvalida: Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida),
              retroacaoDias: state.aux?.retroacaoDias || state.retroacaoDias || null,
              parecerManualOverride: state.parecerManualOverride || ""
            }
          })
    };

    let res;
    if (window.AmbientalAPI?.ai?.preencherFicha) {
      res = await AmbientalAPI.ai.preencherFicha(reqBody);
    } else {
      const r = await (window.AmbientalAuth ? window.AmbientalAuth.authFetch : fetch)("/api/ai/preencher-ficha", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(reqBody)
      });
      res = await r.json();
      if (!r.ok) throw new Error(res?.detail || res?.error?.message || "Falha ao processar texto com IA.");
    }

    const dados = res?.dados || res;
    if (!dados || typeof dados !== "object") {
      throw new Error("A IA não retornou a estrutura esperada.");
    }

    // Preenchimento de forma oculta no prontuário
    aplicarPreenchimentoIAResultado(dados);

    // Assegurar aplicação soberana das escolhas do médico perito (respeitando bloqueio estrito da retroação inválida)
    const isRetroFinal = Boolean(dados.retroacao_invalida || state.retroacaoInvalida || state.aux?.retroacaoInvalida || decisaoMedico?.retroacaoInvalida);
    if (decisaoMedico) {
      const parecerEfetivo = isRetroFinal ? "CONTRÁRIO" : (decisaoMedico.parecer || state.parecer);
      if (parecerEfetivo) {
        state.parecer = parecerEfetivo;
        state.parecerManualOverride = isRetroFinal ? "" : parecerEfetivo;
        if (!state.aux) state.aux = {};
        state.aux.parecer = parecerEfetivo;
        if ($("parecer")) $("parecer").value = parecerEfetivo;
        if ($("agilParecer")) $("agilParecer").value = parecerEfetivo;
        if (typeof setRadio === "function") {
          setRadio("parecer", parecerEfetivo);
          setRadio("agilParecer", parecerEfetivo);
        }
        if (parecerEfetivo === "CONTRÁRIO" && !isRetroFinal) {
          state.limitacaoFuncional = "Não";
          state.limitacaoRol = "Não";
          state.capacidade = "Capacidade laborativa preservada";
          state.aux.limitacaoFuncional = "Não";
          state.aux.limitacaoRol = "Não";
          state.aux.capacidade = "Capacidade laborativa preservada";
          if (typeof setRadio === "function") {
            setRadio("limitacaoFuncional", "Não");
            setRadio("agilLimitacaoFuncional", "Não");
            setRadio("limitacaoRol", "Não");
            setRadio("agilLimitacaoRol", "Não");
          }
          if ($("capacidade")) $("capacidade").value = "Capacidade laborativa preservada";
        } else if (isRetroFinal) {
          state.limitacaoFuncional = "Sim";
          state.limitacaoRol = "Sim";
          state.capacidade = "Capacidade parcial e temporariamente prejudicada";
          state.aux.limitacaoFuncional = "Sim";
          state.aux.limitacaoRol = "Sim";
          state.aux.capacidade = "Capacidade parcial e temporariamente prejudicada";
          if (!state.atividadesComprometidas && (dados.atividades_comprometidas || state.descLimitacao)) {
            state.atividadesComprometidas = String(dados.atividades_comprometidas || state.descLimitacao || "").trim();
            state.aux.atividadesComprometidas = state.atividadesComprometidas;
          }
          if (typeof setRadio === "function") {
            setRadio("limitacaoFuncional", "Sim");
            setRadio("agilLimitacaoFuncional", "Sim");
            setRadio("limitacaoRol", "Sim");
            setRadio("agilLimitacaoRol", "Sim");
          }
          if ($("capacidade")) $("capacidade").value = "Capacidade parcial e temporariamente prejudicada";
          if ($("atividadesComprometidas") && state.atividadesComprometidas) $("atividadesComprometidas").value = state.atividadesComprometidas;
        }
        if (typeof ajustarQuesitosPorParecerEReadaptacao === "function") {
          ajustarQuesitosPorParecerEReadaptacao();
        }
      }
      if (typeof decisaoMedico.diasConcedidos !== "undefined" && decisaoMedico.diasConcedidos !== null) {
        const dStr = String(decisaoMedico.diasConcedidos).trim();
        state.diasConcedidos = dStr;
        if (!state.aux) state.aux = {};
        state.aux.diasConcedidos = dStr;

        const isVinculado = (typeof hasFichaVinculada === "function") && hasFichaVinculada();
        if (!isVinculado) {
          const iaDias = String(dados.dias_solicitados || state.diasSolicitados || "").trim();
          if (decisaoMedico.diasModo === "reduzir" || (!iaDias && dStr && dStr !== "0")) {
            state.diasSolicitados = dStr;
            state.aux.diasSolicitados = dStr;
            if ($("diasSolicitados")) $("diasSolicitados").value = dStr;
            if ($("agilDiasSolicitados")) $("agilDiasSolicitados").value = dStr;
          }
        } else if (typeof preservarDadosFichaVinculada === "function") {
          preservarDadosFichaVinculada();
        }
      }
    }

    if (!state.aux) state.aux = {};
    state.aux._ia2Estruturado = true;
    state.aux._ia2ModoPendente = false;

    if (typeof gerarNarrativaQueixaMelhoriaContinua === "function") {
      state.queixaDuracao = "";
      state.aux.queixaDuracao = "";
      if ($("queixaDuracao")) $("queixaDuracao").value = "";
      const valObjIA2 = typeof values === "function" ? values() : Object.assign({}, state.aux, state);
      const qNarrIA2 = gerarNarrativaQueixaMelhoriaContinua(state, valObjIA2);
      if (qNarrIA2) {
        state.queixaDuracao = qNarrIA2;
        state.aux.queixaDuracao = qNarrIA2;
        if ($("queixaDuracao")) $("queixaDuracao").value = qNarrIA2;
      }
    }

    if (typeof autoSave === "function") {
      autoSave();
    }

    // Sucesso final animado
    atualizarOverlayIA2Passo(4, "✅ Atendimento pericial finalizado com sucesso!", 100);
    await new Promise(r => setTimeout(r, 450));

    // Exibir tela de sucesso
    abrirModalSucessoIA2(dados);
  } catch (err) {
    console.error("Erro no preenchimento Modo IA 2.0:", err);
    alert("Falha no processamento com Inteligência Artificial: " + (err.message || "Erro de conexão."));
  } finally {
    const overlay = $("ia2LoadingOverlay");
    if (overlay) overlay.style.display = "none";
  }
}

function abrirModalSucessoIA2(dados) {
  const m = $("ia2ModalSucesso");
  if (!m) return;
  if (m.parentElement && m.parentElement.id === "finalizeProgressOverlay" && document.body) {
    document.body.appendChild(m);
  }

  const cid = state.cid || dados.cid || "—";
  const fCid = typeof findCID === "function" ? findCID(cid) : null;
  const cidDesc = fCid?.n || state.aux?.doencaMotivo || dados.doenca_motivo || "—";

  const parecer = state.parecer || dados.parecer || "Favorável";
  const dias = state.diasSolicitados || state.aux?.diasSolicitados || dados.dias_solicitados || "0";
  const exame = state.exameFisicoTipo || dados.exame_fisico_tipo || "Outros";

  const sis = state.aux?.pressaoSistolica || "—";
  const dia = state.aux?.pressaoDiastolica || "—";

  if ($("ia2SucessoCid")) $("ia2SucessoCid").textContent = cid;
  if ($("ia2SucessoCidDesc")) $("ia2SucessoCidDesc").textContent = cidDesc;
  if ($("ia2SucessoParecer")) {
    $("ia2SucessoParecer").textContent = parecer;
    $("ia2SucessoParecer").style.color = (String(parecer).toUpperCase().includes("CONT") ? "#DC2626" : "#059669");
  }
  if ($("ia2SucessoDias")) $("ia2SucessoDias").textContent = `${dias} dia(s) solicitado(s)`;
  if ($("ia2SucessoExameTipo")) $("ia2SucessoExameTipo").textContent = exame;
  if ($("ia2SucessoSinaisVitais")) $("ia2SucessoSinaisVitais").textContent = `PA: ${sis}/${dia} mmHg`;

  m.style.display = "flex";
}

function fecharModalSucessoIA2() {
  const m = $("ia2ModalSucesso");
  if (m) m.style.display = "none";
}

function sincronizarEsislaSucessoIA2() {
  copiarLaudoEsislaAtendimento();
}

function revisarProntuarioAbertoIA2() {
  fecharModalSucessoIA2();
  sairModoIA2();
}

async function finalizarAtendimentoDefinitivoIA2() {
  fecharModalSucessoIA2();
  sairModoIA2();

  // 1. Sincroniza o prontuário ao fundo com todos os dados gerados pela IA
  syncAgilToExtended();
  ensureAgileBackgroundDefaults();
  syncState();

  // 2. Finaliza e salva no sistema diretamente sem exigir duplo clique
  await confirmFinalize();
}

function salvarComoRascunhoIA2() {
  fecharModalSucessoIA2();
  sairModoIA2();
  syncAgilToExtended();
  ensureAgileBackgroundDefaults();
  syncState();
  if (typeof saveNow === "function") saveNow();
  setTimeout(() => {
    openManagement();
  }, 400);
}

function salvarEVoltarGestaoIA2() {
  salvarComoRascunhoIA2();
}

function abrirVisualizadorFichaEsislaIA2() {
  const viewer = $("ia2ModalFichaEsislaViewer");
  const content = $("ia2FichaEsislaConteudo");
  if (!viewer || !content) return;

  syncState();
  const v = values();
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const isFavOrRetro = String(state.parecer || "").toUpperCase().includes("FAV") || isRetroInv;
  const justFinal = isRetroInv && typeof aprimorarJustificativaRetroacaoEsislaJS === "function"
    ? aprimorarJustificativaRetroacaoEsislaJS(state, v)
    : (state.justificativa || state.aux?.justificativa || "Quadro clínico documentado em relatório com sintomatologia incapacitante temporária.");

  const texto = `FICHA DE AVALIAÇÃO MÉDICA PERICIAL — e-SISLA (DPME)
======================================================================
Servidor: ${state.aux?.nomePaciente || state.nomePaciente || v.nomePaciente || "Não informado"}
CPF: ${formatCPF(state.aux?.cpfPaciente || state.cpfPaciente || v.cpfPaciente || "")}
Cargo: ${state.aux?.cargo || state.cargo || v.cargo || "—"}
Atendimento Nº: ${state.atendimento || v.atendimento || "—"}
Data: ${state.aux?.dataAtd || v.dataAtendimento || today()}

(*) QUEIXA E DURAÇÃO:
----------------------------------------------------------------------
${state.aux?.queixaDuracao || v.queixaDuracao || state.aux?.doencaMotivo || "Em acompanhamento médico regular."}

(*) ANTECEDENTES MÓRBIDOS:
----------------------------------------------------------------------
${state.aux?.historicoPregresso || v.historicoPregresso || "Nega antecedentes mórbidos relevantes, cirurgias prévias e neoplasias."}

(*) ATESTADO / RELATÓRIO DO ASSISTENTE:
----------------------------------------------------------------------
${state.aux?.relatorioAssistente || "Em anexo."}

(*) EXAME FÍSICO GERAL / MENTAL:
----------------------------------------------------------------------
[${state.exameFisicoTipo || "Outros"}]
${state.exameFisicoDescricao || v.exameFisicoDescricao || "Bom estado geral, eupneico, orientado."}
Sinais Vitais: PA ${state.aux?.pressaoSistolica || "—"}/${state.aux?.pressaoDiastolica || "—"} mmHg | Pulso: ${state.aux?.pulso || "—"} bpm

(*) DESCRIÇÃO DAS LIMITAÇÕES FUNCIONAIS:
----------------------------------------------------------------------
${state.descLimitacao || state.aux?.sintomasLimitacao || v.sintomasLimitacao || "Limitações funcionais compatíveis com a sintomatologia referida."}

(*) QUESITOS OFICIAIS:
----------------------------------------------------------------------
1. Há doença ou sequela de doença prévia? Sim
2. A doença ou sequela gera limitações para o periciando? ${isFavOrRetro ? 'Sim' : 'Não'}
3. As limitações impedem o periciando de exercer alguma atividade do rol? ${isFavOrRetro ? 'Sim' : 'Não'}

(*) PARECER FINAL E JUSTIFICATIVA:
----------------------------------------------------------------------
Parecer: ${isRetroInv ? "CONTRÁRIO" : (state.parecer || "FAVORÁVEL")}
CID Principal: ${state.cid || "—"}
Dias Solicitados no Atestado: ${state.diasSolicitados || state.aux?.diasSolicitados || "0"} dia(s)
Justificativa: ${justFinal}
======================================================================`;

  content.textContent = texto;
  viewer.style.display = "flex";
}

function fecharVisualizadorFichaEsislaIA2() {
  const viewer = $("ia2ModalFichaEsislaViewer");
  if (viewer) viewer.style.display = "none";
}

function copiarTextoFichaEsislaIA2() {
  const content = $("ia2FichaEsislaConteudo")?.textContent || "";
  if (!content) return;
  navigator.clipboard.writeText(content).then(() => {
    toast("Texto completo da Ficha e-SISLA copiado!");
  });
}

function imprimirFichaEsislaIA2() {
  const content = $("ia2FichaEsislaConteudo")?.textContent || "";
  const w = window.open("", "_blank");
  if (!w) {
    toast("Pop-up bloqueado pelo navegador.");
    return;
  }
  w.document.open();
  w.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Ficha e-SISLA — Atendimento ${state.atendimento || ""}</title>
      <style>
        body { font-family: monospace; font-size: 13px; line-height: 1.6; padding: 30px; color: #111; }
        pre { white-space: pre-wrap; word-break: break-word; }
      </style>
    </head>
    <body onload="window.print()">
      <pre>${esc(content)}</pre>
    </body>
    </html>
  `);
  w.document.close();
}

window.abrirModoIA2 = abrirModoIA2;
window.sairModoIA2 = sairModoIA2;
window.trocarSubViewIA2 = trocarSubViewIA2;
window.alternarGravacaoIA2 = alternarGravacaoIA2;
window.toggleColinhaItemManual = toggleColinhaItemManual;
window.copiarTranscricaoIA2 = copiarTranscricaoIA2;
window.limparTranscricaoIA2 = limparTranscricaoIA2;
window.finalizarAtendimentoIA2 = finalizarAtendimentoIA2;
window.fecharModalAvisoColinhaIA2 = fecharModalAvisoColinhaIA2;
window.confirmarFinalizacaoIA2MesmoComPendencias = confirmarFinalizacaoIA2MesmoComPendencias;
window.abrirModalDecisaoMedicoIA2 = abrirModalDecisaoMedicoIA2;
window.fecharModalDecisaoMedicoIA2 = fecharModalDecisaoMedicoIA2;
window.selecionarDecisaoParecerIA2 = selecionarDecisaoParecerIA2;
window.selecionarDecisaoExameIA2 = selecionarDecisaoExameIA2;
window.atualizarDecisaoDiasIA2 = atualizarDecisaoDiasIA2;
window.confirmarDecisaoEEstruturarIA2 = confirmarDecisaoEEstruturarIA2;
window.inserirTemplateClinicoEscritaIA2 = inserirTemplateClinicoEscritaIA2;
window.sincronizarEsislaSucessoIA2 = sincronizarEsislaSucessoIA2;
window.fecharModalSucessoIA2 = fecharModalSucessoIA2;
window.revisarProntuarioAbertoIA2 = revisarProntuarioAbertoIA2;
window.salvarEVoltarGestaoIA2 = salvarEVoltarGestaoIA2;
window.abrirVisualizadorFichaEsislaIA2 = abrirVisualizadorFichaEsislaIA2;
window.fecharVisualizadorFichaEsislaIA2 = fecharVisualizadorFichaEsislaIA2;
window.copiarTextoFichaEsislaIA2 = copiarTextoFichaEsislaIA2;
window.imprimirFichaEsislaIA2 = imprimirFichaEsislaIA2;
window.colarTextoClipboardIA2 = colarTextoClipboardIA2;
window.alternarDitadoVozEscritaIA2 = alternarDitadoVozEscritaIA2;
window.inserirExemploEscritaIA2 = inserirExemploEscritaIA2;
window.atualizarContadorEscritaIA2 = atualizarContadorEscritaIA2;
window.refinarDialogoComIA2 = refinarDialogoComIA2;
window.organizarTranscricaoManualmenteIA2 = organizarTranscricaoManualmenteIA2;
window.trocarAbaTranscricaoIA2 = trocarAbaTranscricaoIA2;
window.atualizarOverlayIA2Passo = atualizarOverlayIA2Passo;

/* =========================================================
   PREENCHIMENTO INTELIGENTE COM IA (ANOTAÇÕES / SISTEMA)
   ========================================================= */
function isAdmInDoctorLogin() {
  const isAdm = Boolean(
    (currentProfile?.perfilOriginal === 'Administrador') ||
    (currentProfile?.perfil === 'Administrador') ||
    (currentProfile?.real_user_role === 'Administrador')
  );
  if (!isAdm) return false;

  const isImp = Boolean(
    (currentProfile && currentProfile.is_impersonating) ||
    (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ambiental.impersonate_medico_id')) ||
    new URLSearchParams(window.location.search).get('impersonate_medico_id') ||
    (currentProfile?.perfil === 'Médico' && isAdm) ||
    (currentProfile?.perfil === 'Administrador')
  );
  return isAdm && isImp;
}
window.isAdmInDoctorLogin = isAdmInDoctorLogin;

function calcularTempoNoCargoPorIngresso(dataIngresso, dataRef = new Date()) {
  if (!dataIngresso) return null;
  let d, m, y;
  const s = String(dataIngresso).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const parts = s.split("-");
    y = parseInt(parts[0], 10);
    m = parseInt(parts[1], 10);
    d = parseInt(parts[2], 10);
  } else {
    const match = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
    if (!match) return null;
    d = parseInt(match[1], 10);
    m = parseInt(match[2], 10);
    y = parseInt(match[3], 10);
  }
  if (!d || !m || !y || y < 1900 || y > 2100) return null;

  const today = (dataRef instanceof Date && !isNaN(dataRef)) ? dataRef : new Date();
  const curY = today.getFullYear();
  const curM = today.getMonth() + 1;
  const curD = today.getDate();

  let years = curY - y;
  if (curM < m || (curM === m && curD < d)) {
    years--;
  }

  if (years >= 1) {
    return { tempo: String(years), unidade: "Anos" };
  } else {
    let months = (curY - y) * 12 + (curM - m);
    if (curD < d) months--;
    months = Math.max(1, months);
    return { tempo: String(months), unidade: "Meses" };
  }
}
window.calcularTempoNoCargoPorIngresso = calcularTempoNoCargoPorIngresso;

function hasFichaVinculada() {
  if (!state) return false;
  const aux = state.aux || {};
  return Boolean(
    aux.fichaVinculada ||
    aux.ficha_vinculada ||
    aux.origemCriacao === "IMPORTACAO_ESISLA_AGENDA_BATCH" ||
    aux.origemCriacao === "IMPORTACAO_ESISLA" ||
    state.origemCriacao === "IMPORTACAO_ESISLA_AGENDA_BATCH" ||
    state.origemCriacao === "IMPORTACAO_ESISLA" ||
    (aux.protocolo && aux.dataExpedicao) ||
    (aux.agenda_protocolo && aux.dataExpedicao) ||
    (state.dataExpedicao && (state.dataDocumento || aux.dataDocumento)) ||
    aux.dadosFichaVinculada ||
    state.dadosFichaVinculada
  );
}
window.hasFichaVinculada = hasFichaVinculada;

function coletarCamposTravadosDaFicha(v) {
  if (!v || typeof v !== "object") return [];
  const chaves = [
    "nomePaciente", "cpfPaciente", "rg", "dataNascimento", "idade", "sexo",
    "cargo", "tempoCargo", "tempoUnidade", "readaptado", "cid",
    "dataDocumento", "dataExpedicao", "diasSolicitados", "crmCro", "medicoAssistenteNome"
  ];
  return chaves.filter(k => {
    const val = v[k];
    if (val === undefined || val === null) return false;
    const s = String(val).trim();
    return Boolean(s && s !== "-" && s !== "—");
  });
}

function garantirEstiloTravaVinculo() {
  if (typeof document === "undefined" || document.getElementById("vinculoTravaStyle")) return;
  const stEl = document.createElement("style");
  stEl.id = "vinculoTravaStyle";
  stEl.textContent = `
    .vinculo-locked {
      background-color: #F1F5F9 !important;
      border-color: #94A3B8 !important;
      color: #334155 !important;
      cursor: not-allowed !important;
    }
    .vinculo-lock-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding: 8px 14px;
      margin: 8px 0 12px 0;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 600;
      border: 1.5px solid #93C5FD;
      background: #EFF6FF;
      color: #1E3A8A;
    }
    .vinculo-lock-bar.unlocked {
      border-color: #FCD34D;
      background: #FFFBEB;
      color: #92400E;
    }
    .vinculo-lock-btn {
      padding: 4px 10px;
      border-radius: 7px;
      border: 1px solid currentColor;
      background: #FFFFFF;
      color: inherit;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
  `;
  document.head.appendChild(stEl);
}

const _MAPA_IDS_TRAVA_VINCULO = {
  nomePaciente: ["nomePaciente", "agilNomePaciente"],
  cpfPaciente: ["cpfPaciente", "agilCpfPaciente"],
  idade: ["idade", "agilIdade"],
  cargo: ["cargo", "agilCargo"],
  tempoCargo: ["tempoCargo", "agilTempoCargo"],
  tempoUnidade: ["tempoUnidade", "agilTempoUnidade"],
  cid: ["cid", "agilCid"],
  dataDocumento: ["dataDocumento", "agilDataDocumento"],
  dataExpedicao: ["dataExpedicao", "agilDataExpedicao"],
  diasSolicitados: ["diasSolicitados", "agilDiasSolicitados"],
  crmCro: ["crmCro", "agilCrmCro"]
};

function _guardTravaSelectOuRadio(ev) {
  if (ev.currentTarget && ev.currentTarget.dataset.vinculoLocked === "1") {
    ev.preventDefault();
    ev.stopPropagation();
    const orig = ev.currentTarget.dataset.vinculoOrigVal;
    if (ev.currentTarget.tagName === "SELECT" && orig !== undefined) {
      ev.currentTarget.value = orig;
    } else if (ev.currentTarget.type === "radio") {
      const name = ev.currentTarget.name;
      if (name && orig !== undefined) {
        document.querySelectorAll(`input[name="${name}"]`).forEach(r => { r.checked = (r.value === orig); });
      }
    }
    if (typeof toast === "function") toast("🔒 Campo travado pela ficha vinculada. Clique em 'Destravar campos' se precisar corrigir.");
  }
}

function aplicarTravaCamposVinculados(forcarEstado) {
  if (typeof document === "undefined" || !state || !state.aux) return;
  const vinculado = hasFichaVinculada();
  if (!vinculado) {
    const oldBar = document.getElementById("vinculoTravaBar");
    if (oldBar) oldBar.remove();
    return;
  }
  garantirEstiloTravaVinculo();
  if (typeof forcarEstado === "boolean") {
    state.aux.travaVinculoAtiva = forcarEstado;
  } else if (typeof state.aux.travaVinculoAtiva !== "boolean") {
    state.aux.travaVinculoAtiva = true;
  }
  const v = state.aux.dadosFichaVinculada || {};
  if (!Array.isArray(state.aux.camposTravadosVinculo) || state.aux.camposTravadosVinculo.length === 0) {
    state.aux.camposTravadosVinculo = coletarCamposTravadosDaFicha(v);
  }
  const camposTravados = state.aux.camposTravadosVinculo || [];
  const travaAtiva = Boolean(state.aux.travaVinculoAtiva);

  Object.entries(_MAPA_IDS_TRAVA_VINCULO).forEach(([chave, ids]) => {
    const deveTravar = travaAtiva && camposTravados.includes(chave);
    ids.forEach(elId => {
      const el = document.getElementById(elId);
      if (!el) return;
      if (el.tagName === "SELECT") {
        el.dataset.vinculoLocked = deveTravar ? "1" : "0";
        el.dataset.vinculoOrigVal = String(v[chave] || el.value || "");
        el.classList.toggle("vinculo-locked", deveTravar);
        el.title = deveTravar ? "🔒 Campo travado pela ficha vinculada" : "";
        el.removeEventListener("change", _guardTravaSelectOuRadio);
        if (deveTravar) el.addEventListener("change", _guardTravaSelectOuRadio);
      } else {
        el.readOnly = deveTravar;
        el.dataset.vinculoLocked = deveTravar ? "1" : "0";
        el.classList.toggle("vinculo-locked", deveTravar);
        el.title = deveTravar ? "🔒 Campo travado pela ficha vinculada" : "";
      }
    });
  });

  // Radios de readaptação
  const travarReadap = travaAtiva && camposTravados.includes("readaptado") && Boolean(v.readaptado);
  ["readaptado", "agilReadaptado"].forEach(rName => {
    document.querySelectorAll(`input[name="${rName}"]`).forEach(r => {
      r.dataset.vinculoLocked = travarReadap ? "1" : "0";
      r.dataset.vinculoOrigVal = String(v.readaptado || "");
      r.removeEventListener("click", _guardTravaSelectOuRadio);
      if (travarReadap) r.addEventListener("click", _guardTravaSelectOuRadio);
    });
  });

  // Barra discreta com botão Destravar / Travar novamente
  let bar = document.getElementById("vinculoTravaBar");
  const cidPrimarioInfo = v.cid ? ` · CID primário ${v.cid} protegido (IA pode sugerir CID secundário)` : "";
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "vinculoTravaBar";
    const anchor = document.getElementById("agilForm") || document.getElementById("mainForm") || document.querySelector("main") || document.body;
    if (anchor && anchor.firstChild) anchor.insertBefore(bar, anchor.firstChild);
    else if (anchor) anchor.appendChild(bar);
  }
  bar.className = "vinculo-lock-bar" + (travaAtiva ? "" : " unlocked");
  bar.innerHTML = travaAtiva
    ? `<span>🔒 <strong>Ficha vinculada ativa:</strong> ${camposTravados.length} campo(s) oficial(is) travado(s)${cidPrimarioInfo}</span>
       <button type="button" id="btnToggleTravaVinculo" class="vinculo-lock-btn" onclick="toggleTravaCamposVinculados()">🔓 Destravar campos</button>`
    : `<span>🔓 <strong>Edição manual liberada:</strong> campos da ficha vinculada estão destravados temporariamente.</span>
       <button type="button" id="btnToggleTravaVinculo" class="vinculo-lock-btn" onclick="toggleTravaCamposVinculados()">🔒 Travar novamente</button>`;
}

function toggleTravaCamposVinculados() {
  if (!state || !state.aux) return;
  const novoEstado = state.aux.travaVinculoAtiva === false;
  if (novoEstado) {
    preservarDadosFichaVinculada();
  }
  aplicarTravaCamposVinculados(novoEstado);
  if (typeof toast === "function") {
    toast(novoEstado ? "🔒 Campos oficiais da ficha vinculada travados novamente." : "🔓 Campos da ficha vinculada destravados para edição manual.");
  }
}

function montarContextoIA2ComFichaVinculada() {
  const isVinc = hasFichaVinculada();
  const travaAtiva = Boolean(isVinc && state.aux?.travaVinculoAtiva !== false);
  const v = state.aux?.dadosFichaVinculada || {};
  const cidTela = String(state.cid || state.aux?.cid || $("agilCid")?.value || $("cid")?.value || "").trim().toUpperCase();
  const cidPrimarioAncora = (travaAtiva && v.cid) ? String(v.cid).trim().toUpperCase() : cidTela;

  const contexto_atual = {
    nomePaciente: (travaAtiva && v.nomePaciente) || state.nomePaciente || state.aux?.nomePaciente || "",
    cpfPaciente: (travaAtiva && v.cpfPaciente) || state.cpfPaciente || state.aux?.cpfPaciente || "",
    rg: (travaAtiva && v.rg) || state.aux?.rgPaciente || state.aux?.rg || "",
    dataNascimento: (travaAtiva && v.dataNascimento) || state.aux?.dataNascimento || "",
    idade: (travaAtiva && v.idade) || state.idade || state.aux?.idade || "",
    sexo: (travaAtiva && v.sexo) || state.sexo || state.aux?.sexo || "",
    cargo: (travaAtiva && v.cargo) || state.cargo || state.aux?.cargo || "",
    tempoCargo: (travaAtiva && v.tempoCargo) || state.tempoCargo || state.aux?.tempoCargo || "",
    tempoUnidade: (travaAtiva && v.tempoUnidade) || state.tempoUnidade || state.aux?.tempoUnidade || "Anos",
    readaptado: (travaAtiva && v.readaptado) || state.readaptado || state.aux?.readaptado || "Não",
    atividadesReadaptado: state.aux?.atividadesReadaptado || $("agilAtividadesReadaptado")?.value || "",
    cid: cidPrimarioAncora,
    cidAncoraConfirmado: Boolean(cidPrimarioAncora),
    fichaVinculada: isVinc,
    crmCro: (travaAtiva && v.crmCro) || state.crmCro || state.aux?.crmCro || "",
    medicoAssistenteNome: (travaAtiva && v.medicoAssistenteNome) || state.aux?.nomeMedicoAssistente || state.aux?.medicoAssistenteNome || "",
    dataDocumento: (travaAtiva && v.dataDocumento) || state.dataDocumento || state.aux?.dataDocumento || "",
    dataExpedicao: (travaAtiva && v.dataExpedicao) || state.aux?.dataExpedicao || state.dataExpedicao || "",
    dataExpedicaoIso: (travaAtiva && v.dataExpedicaoIso) || state.aux?.dataExpedicaoIso || state.dataExpedicao || "",
    diasSolicitados: (travaAtiva && v.diasSolicitados) || state.diasSolicitados || state.aux?.diasSolicitados || "",
    retroacaoInvalida: Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida),
    retroacaoDias: state.aux?.retroacaoDias || state.retroacaoDias || null,
    parecerManualOverride: state.parecerManualOverride || ""
  };

  const ficha_vinculada = {
    ativa: isVinc,
    trava_ativa: travaAtiva,
    campos_travados: Array.isArray(state.aux?.camposTravadosVinculo) ? state.aux.camposTravadosVinculo : coletarCamposTravadosDaFicha(v),
    cid_primario_travado: cidPrimarioAncora,
    dados: { ...v },
    motivo_pericia: state.aux?.motivoPericia || v.motivoPericia || "",
    tipo_pericia: state.aux?.tipoPericia || v.tipoPericia || "",
    finalidade: state.aux?.finalidade || v.finalidade || "",
    ultima_licenca_dias: state.aux?.ultimaLicencaDias || v.ultimaLicencaDias || "",
    ultima_licenca_inicio: state.aux?.ultimaLicencaInicio || v.ultimaLicencaInicio || "",
    ultima_licenca_fim: state.aux?.ultimaLicencaFim || v.ultimaLicencaFim || "",
    atividades_readaptado: state.aux?.atividadesReadaptado || v.atividadesReadaptado || "",
    cids_secundarios_existentes: Array.isArray(state.cidsSecundarios) ? state.cidsSecundarios : []
  };

  return { contexto_atual, ficha_vinculada };
}

function preservarDadosFichaVinculada() {
  if (!state || !state.aux) return;
  if (!hasFichaVinculada()) return;
  const v = state.aux.dadosFichaVinculada || {
    nomePaciente: state.nomePaciente || state.aux.nomePaciente || "",
    cpfPaciente: state.cpfPaciente || state.aux.cpfPaciente || "",
    rg: state.aux.rg || state.aux.rgPaciente || "",
    dataNascimento: state.aux.dataNascimento || "",
    idade: state.idade || state.aux.idade || "",
    sexo: state.sexo || state.aux.sexo || "",
    cargo: state.cargo || state.aux.cargo || "",
    readaptado: state.readaptado || state.aux.readaptado || "",
    cidReadaptacao: state.aux.cidReadaptacao || state.aux.readaptacaoCid1 || "",
    cidReadaptacaoDescricao: state.aux.cidReadaptacaoDescricao || "",
    dataReadaptacao: state.aux.dataReadaptacao || "",
    cid: state.cid || state.aux.cid || "",
    dataDocumento: state.dataDocumento || state.aux.dataDocumento || "",
    dataExpedicao: state.aux.dataExpedicao || state.dataExpedicao || "",
    dataExpedicaoIso: state.aux.dataExpedicaoIso || state.dataExpedicao || "",
    diasSolicitados: state.diasSolicitados || state.aux.diasSolicitados || "",
    crmCro: state.crmCro || state.aux.crmCro || "",
    medicoAssistenteNome: state.aux.nomeMedicoAssistente || state.aux.medicoAssistenteNome || "",
    tempoCargo: state.tempoCargo || state.aux.tempoCargo || "",
    tempoUnidade: state.tempoUnidade || state.aux.tempoUnidade || "Anos",
    dataIngresso: state.aux.dataIngresso || state.aux.ingresso || ""
  };
  state.aux.fichaVinculada = true;
  state.aux.dadosFichaVinculada = v;
  if (!Array.isArray(state.aux.camposTravadosVinculo) || state.aux.camposTravadosVinculo.length === 0) {
    state.aux.camposTravadosVinculo = coletarCamposTravadosDaFicha(v);
  }
  if (state.aux.travaVinculoAtiva === false) return;

  const toIso = (val) => {
    if (!val) return "";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s;
  };

  if (v.nomePaciente) {
    state.nomePaciente = v.nomePaciente;
    state.aux.nomePaciente = v.nomePaciente;
    if ($("nomePaciente")) $("nomePaciente").value = v.nomePaciente;
    if ($("agilNomePaciente")) $("agilNomePaciente").value = v.nomePaciente;
  }
  if (v.cpfPaciente) {
    state.cpfPaciente = v.cpfPaciente;
    state.aux.cpfPaciente = v.cpfPaciente;
    if ($("cpfPaciente")) $("cpfPaciente").value = v.cpfPaciente;
    if ($("agilCpfPaciente")) $("agilCpfPaciente").value = v.cpfPaciente;
  }
  if (v.idade) {
    state.idade = String(v.idade);
    state.aux.idade = String(v.idade);
    if ($("idade")) $("idade").value = String(v.idade);
    if ($("agilIdade")) $("agilIdade").value = String(v.idade);
  }
  if (v.sexo) {
    state.sexo = v.sexo;
    state.aux.sexo = v.sexo;
  }
  if (v.cargo) {
    state.cargo = v.cargo;
    state.aux.cargo = v.cargo;
    if ($("cargo")) $("cargo").value = v.cargo;
    if ($("agilCargo")) $("agilCargo").value = v.cargo;
  }
  if (v.cid) {
    state.cid = v.cid;
    state.aux.cid = v.cid;
    if ($("cid")) $("cid").value = v.cid;
    if ($("agilCid")) $("agilCid").value = v.cid;
  }
  if (v.dataDocumento) {
    const docIso = toIso(v.dataDocumento);
    state.dataDocumento = docIso;
    state.aux.dataDocumento = docIso;
    if ($("dataDocumento")) $("dataDocumento").value = docIso;
    if ($("agilDataDocumento")) $("agilDataDocumento").value = docIso;
  }
  if (v.dataExpedicao || v.dataExpedicaoIso) {
    const exp = toIso(v.dataExpedicaoIso || v.dataExpedicao);
    state.dataExpedicao = exp;
    state.aux.dataExpedicao = v.dataExpedicao || exp;
    state.aux.dataExpedicaoIso = exp;
    if ($("dataExpedicao")) $("dataExpedicao").value = exp;
    if ($("agilDataExpedicao")) $("agilDataExpedicao").value = exp;
  }
  if (v.diasSolicitados) {
    state.diasSolicitados = v.diasSolicitados;
    state.aux.diasSolicitados = v.diasSolicitados;
    if ($("diasSolicitados")) $("diasSolicitados").value = v.diasSolicitados;
    if ($("agilDiasSolicitados")) $("agilDiasSolicitados").value = v.diasSolicitados;
  }
  if (v.crmCro) {
    state.crmCro = v.crmCro;
    state.aux.crmCro = v.crmCro;
    if ($("crmCro")) $("crmCro").value = v.crmCro;
    if ($("agilCrmCro")) $("agilCrmCro").value = v.crmCro;
  }
  if (v.medicoAssistenteNome) {
    state.aux.medicoAssistenteNome = v.medicoAssistenteNome;
    state.aux.nomeMedicoAssistente = v.medicoAssistenteNome;
  }
  if (v.tempoCargo) {
    state.tempoCargo = v.tempoCargo;
    state.aux.tempoCargo = v.tempoCargo;
    state.tempoUnidade = v.tempoUnidade || "Anos";
    state.aux.tempoUnidade = v.tempoUnidade || "Anos";
    if ($("tempoCargo")) $("tempoCargo").value = v.tempoCargo;
    if ($("agilTempoCargo")) $("agilTempoCargo").value = v.tempoCargo;
    if ($("tempoUnidade")) $("tempoUnidade").value = v.tempoUnidade || "Anos";
    if ($("agilTempoUnidade")) $("agilTempoUnidade").value = v.tempoUnidade || "Anos";
  }
  if (v.dataIngresso) {
    state.aux.dataIngresso = v.dataIngresso;
    state.aux.ingresso = v.dataIngresso;
  }
  if (v.cidReadaptacao) {
    state.aux.cidReadaptacao = v.cidReadaptacao;
    state.aux.readaptacaoCid1 = v.cidReadaptacao;
  }
  if (v.cidReadaptacaoDescricao) state.aux.cidReadaptacaoDescricao = v.cidReadaptacaoDescricao;
  if (v.dataReadaptacao) state.aux.dataReadaptacao = v.dataReadaptacao;
  aplicarTravaCamposVinculados();
  if (typeof atualizarBannerReadaptado === "function") atualizarBannerReadaptado();
}
window.preservarDadosFichaVinculada = preservarDadosFichaVinculada;
window.aplicarTravaCamposVinculados = aplicarTravaCamposVinculados;
window.toggleTravaCamposVinculados = toggleTravaCamposVinculados;
window.montarContextoIA2ComFichaVinculada = montarContextoIA2ComFichaVinculada;

function isModoIA2Habilitado() {
  const isImpersonating = Boolean(
    currentProfile?.is_impersonating ||
    (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ambiental.impersonate_medico_id'))
  );

  const docMode = String(
    currentProfile?.modo_atendimento ||
    (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ambiental.impersonate_medico_modo')) ||
    ''
  ).trim().toLowerCase();

  // No contexto de atendimento do médico (login direto de médico ou impersonação de médico)
  if (currentProfile?.perfil === 'Médico' || isImpersonating) {
    return docMode === 'ia' || docMode === 'ia2';
  }

  // Administrador em ambiente geral sem médico selecionado
  const isAdm = Boolean(
    (currentProfile?.perfilOriginal === 'Administrador') ||
    (currentProfile?.perfil === 'Administrador')
  );
  if (isAdm) return true;

  return docMode === 'ia' || docMode === 'ia2';
}
window.isModoIA2Habilitado = isModoIA2Habilitado;

function aplicarVisibilidadeModoIA2() {
  const isAdmDoctor = (typeof isAdmInDoctorLogin === "function") ? isAdmInDoctorLogin() : false;
  const hudBtn = $("hudBtnModoIA2");
  const hdrBtn = $("headerBtnModoIA2");
  const bnrBtn = $("bannerBtnModoIA2");
  const hdrPreencherBtn = $("headerBtnPreencherIA") || document.querySelector('.header-actions button[onclick*="abrirModalPreenchimentoIA"]');
  const hudPreencherBtn = $("hudBtnPreencherIA") || $("stickyDoctorHUD")?.querySelector('button[onclick*="abrirModalPreenchimentoIA"]');

  // "Não precisa mostrar em cima 🚀 Modo IA 2.0 e ✨ Preencher com IA. Deixe apenas para adm que entrar no login médico."
  if (hdrBtn) hdrBtn.style.display = isAdmDoctor ? "inline-flex" : "none";
  if (hdrPreencherBtn) hdrPreencherBtn.style.display = isAdmDoctor ? "inline-flex" : "none";

  if (hudBtn) hudBtn.style.display = isAdmDoctor ? "inline-flex" : "none";
  if (hudPreencherBtn) hudPreencherBtn.style.display = isAdmDoctor ? "inline-flex" : "none";
  if (bnrBtn) bnrBtn.style.display = isAdmDoctor ? "inline-flex" : "none";

  if (!isModoIA2Habilitado() && document.body.classList.contains("modo-ia2-active")) {
    const container = $("containerModoIA2");
    if (container) container.style.display = "none";
    document.body.classList.remove("modo-ia2-active");
  }
}
window.aplicarVisibilidadeModoIA2 = aplicarVisibilidadeModoIA2;

function aplicarPermissoesBannerIA() {
  const banner = $("bannerPreenchimentoIA");
  if (banner) {
    const permitir = isAdmInDoctorLogin();
    banner.style.display = permitir ? "flex" : "none";
  }
  aplicarVisibilidadeModoIA2();
}
window.aplicarPermissoesBannerIA = aplicarPermissoesBannerIA;
try { aplicarPermissoesBannerIA(); } catch(_) {}
if (typeof document !== 'undefined') {
  document.addEventListener("DOMContentLoaded", aplicarPermissoesBannerIA);
}

function abrirModalPreenchimentoIA() {
  if (!isAdmInDoctorLogin()) {
    toast("Acesso restrito: O Preenchimento Inteligente com IA está disponível apenas para Administrador ou Login Médico via Admin.");
    return;
  }
  const modal = $("modalPreenchimentoIA");
  if (!modal) {
    console.error("Modal modalPreenchimentoIA não encontrado no DOM!");
    return;
  }
  modal.classList.add("show");
  modal.style.display = "flex";
  const loading = $("aiPreencherLoading");
  if (loading) loading.style.display = "none";
  const btn = $("btnProcessarPreenchimentoIA");
  if (btn) btn.disabled = false;

  const isAdm = isAdmInDoctorLogin();
  const badge = $("badgeStatusAdmDoctorLogin");
  const tagAdm = $("badgeIaAdmPermissaoTag");

  if (badge) {
    badge.style.display = "block";
    if (isAdm) {
      badge.innerHTML = `
        <div style="background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:9px 13px;color:#166534;font-size:12px;display:flex;align-items:center;gap:8px">
          <span style="font-size:16px">🛡️</span>
          <div>
            <strong>Modo Administrador em Login Médico Ativo:</strong>
            <span>O conteúdo digitado no Texto Bruto é tratado como afirmação do médico perito. A IA preencherá os demais campos clínicos com redação formal e robusta, sem acrescentar dados além do afirmado.</span>
          </div>
        </div>`;
      if (tagAdm) {
        tagAdm.textContent = "🛡️ ADM em Login Médico: IA Habilitada";
        tagAdm.style.background = "#DCFCE7";
        tagAdm.style.color = "#15803D";
        tagAdm.style.borderColor = "#86EFAC";
      }
      if (btn) {
        btn.innerHTML = "<span>✨</span> Processar Anotações do Médico e Preencher Ficha";
        btn.style.opacity = "1";
        btn.title = "Processar anotações do médico e preencher todos os demais campos clínicos";
      }
    } else {
      badge.innerHTML = `
        <div style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:8px;padding:9px 13px;color:#92400E;font-size:12px;display:flex;align-items:center;gap:8px">
          <span style="font-size:16px">ℹ️</span>
          <div>
            <strong>Recurso de Uso Exclusivo:</strong>
            <span>O preenchimento automático de campos clínicos via IA a partir do Texto Bruto é habilitado apenas para Administradores ao entrar em login médico. Você pode importar o PDF do e-SISLA acima normalmente.</span>
          </div>
        </div>`;
      if (tagAdm) {
        tagAdm.textContent = "🔒 Restrito a ADM em Login Médico";
        tagAdm.style.background = "#FEF3C7";
        tagAdm.style.color = "#92400E";
        tagAdm.style.borderColor = "#FCD34D";
      }
      if (btn) {
        btn.innerHTML = "<span>🔒</span> Preenchimento de Anotações Restrito a ADM";
        btn.title = "Habilitado apenas para Administrador ao entrar em login médico";
      }
    }
  }

  setTimeout(() => { $("txtPreenchimentoIABruto")?.focus(); }, 150);
}

function fecharModalPreenchimentoIA() {
  const modal = $("modalPreenchimentoIA");
  if (modal) {
    modal.classList.remove("show");
    modal.style.display = "none";
  }
  const loading = $("aiPreencherLoading");
  if (loading) loading.style.display = "none";
  const btn = $("btnProcessarPreenchimentoIA");
  if (btn) btn.disabled = false;
}

window.abrirModalPreenchimentoIA = abrirModalPreenchimentoIA;
window.fecharModalPreenchimentoIA = fecharModalPreenchimentoIA;
window.isAdmInDoctorLogin = isAdmInDoctorLogin;

async function executarPreenchimentoIA() {
  const txt = ($("txtPreenchimentoIABruto")?.value || "").trim();
  if (!txt) {
    alert("Por favor, cole as anotações do médico ou os dados do atendimento no campo de texto.");
    return;
  }

  if (!isAdmInDoctorLogin()) {
    alert("O preenchimento automático de campos clínicos via IA a partir do Texto Bruto é habilitado apenas para Administradores ao entrar em login médico.");
    return;
  }

  const loading = $("aiPreencherLoading");
  const btn = $("btnProcessarPreenchimentoIA");
  if (loading) loading.style.display = "flex";
  if (btn) btn.disabled = true;

  try {
    let res;
    const reqBody = {
      texto_bruto: txt,
      atendimento: state.atendimento || $("atd")?.value || "",
      impersonate_medico_id: (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ambiental.impersonate_medico_id') : null),
      ...(typeof montarContextoIA2ComFichaVinculada === "function"
        ? montarContextoIA2ComFichaVinculada()
        : {
            contexto_atual: {
              nomePaciente: state.nomePaciente || state.aux?.nomePaciente || "",
              cpfPaciente: state.cpfPaciente || state.aux?.cpfPaciente || "",
              rg: state.aux?.rgPaciente || state.aux?.rg || "",
              dataNascimento: state.aux?.dataNascimento || "",
              idade: state.idade || state.aux?.idade || "",
              sexo: state.sexo || state.aux?.sexo || "",
              cargo: state.cargo || state.aux?.cargo || "",
              tempoCargo: state.tempoCargo || state.aux?.tempoCargo || "",
              tempoUnidade: state.tempoUnidade || state.aux?.tempoUnidade || "Anos",
              readaptado: state.readaptado || state.aux?.readaptado || "Não",
              cid: state.cid || state.aux?.cid || "",
              crmCro: state.crmCro || state.aux?.crmCro || "",
              medicoAssistenteNome: state.aux?.nomeMedicoAssistente || state.aux?.medicoAssistenteNome || "",
              dataDocumento: state.dataDocumento || state.aux?.dataDocumento || "",
              dataExpedicao: state.aux?.dataExpedicao || state.dataExpedicao || "",
              dataExpedicaoIso: state.aux?.dataExpedicaoIso || state.dataExpedicao || "",
              diasSolicitados: state.diasSolicitados || state.aux?.diasSolicitados || ""
            }
          })
    };
    if (window.AmbientalAPI?.ai?.preencherFicha) {
      res = await AmbientalAPI.ai.preencherFicha(reqBody);
    } else {
      const r = await (window.AmbientalAuth ? window.AmbientalAuth.authFetch : fetch)("/api/ai/preencher-ficha", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(reqBody)
      });
      res = await r.json();
      if (!r.ok) throw new Error(res?.detail || res?.error?.message || "Falha ao processar texto com IA.");
    }
    const dados = res?.dados || res;
    if (!dados || typeof dados !== "object") {
      throw new Error("A IA não retornou os dados estruturados esperados.");
    }
    aplicarPreenchimentoIAResultado(dados);
    fecharModalPreenchimentoIA();
    if ($("fisioterapia")) $("fisioterapia").checked = !!state.fisioterapia;
    if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!state.fisioterapia;
    if ($("psicoterapia")) $("psicoterapia").checked = !!state.psicoterapia;
    if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!state.psicoterapia;
    setTimeout(() => {
      if ($("fisioterapia")) $("fisioterapia").checked = !!state.fisioterapia;
      if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!state.fisioterapia;
      if ($("psicoterapia")) $("psicoterapia").checked = !!state.psicoterapia;
      if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!state.psicoterapia;
    }, 60);
    toast("✨ Campos clínicos preenchidos com IA a partir das anotações do médico! Redação formal e robusta em Rascunho.");
  } catch (err) {
    console.error("Erro no preenchimento com IA:", err);
    alert("Não foi possível preencher com IA: " + (err.message || "Erro de conexão com o servidor."));
  } finally {
    if (loading) loading.style.display = "none";
    if (btn) btn.disabled = false;
  }
}

/* =========================================================
   DITADO CLÍNICO POR VOZ E TRANSCRIÇÃO IA (GEMINI 3.8 FLASH)
   ========================================================= */
let mediaRecorderVoz = null;
let speechRecognitionVoz = null;
let gravacaoAudioChunks = [];
let gravacaoTimerInterval = null;
let gravacaoSegundos = 0;
let arquivoAudioSelecionado = null;
let ultimoBenchmarkCidCarregado = null;
let gravacaoVozAtiva = false;

function abrirModalGravadorVozIA() {
  const modal = $("modalGravadorVozIA");
  if (!modal) return;
  modal.classList.add("show");
  modal.style.display = "flex";
  descartarGravacaoVozIA();
  
  // Exibir a caixa de transcrição imediatamente
  const resBox = $("gravadorVozResultadoBox");
  if (resBox) resBox.style.display = "block";
  const txtBox = $("gravadorVozTranscricaoTexto");
  if (txtBox) txtBox.textContent = "🎙️ Microfone sendo ativado... Permita o microfone se solicitado pelo navegador e comece a falar.";

  // Dispara a gravação imediatamente para abrir a solicitação de permissão nativa do navegador
  setTimeout(() => {
    alternarGravacaoVozIA(true);
  }, 120);
}

function fecharModalGravadorVozIA() {
  pararGravacaoVozIA();
  const modal = $("modalGravadorVozIA");
  if (modal) {
    modal.classList.remove("show");
    modal.style.display = "none";
  }
}

function atualizarTimerGravacao() {
  gravacaoSegundos++;
  const m = String(Math.floor(gravacaoSegundos / 60)).padStart(2, "0");
  const s = String(gravacaoSegundos % 60).padStart(2, "0");
  const timerEl = $("gravadorVozTimer");
  if (timerEl) timerEl.textContent = `${m}:${s}`;
}

function pararGravacaoVozIA() {
  gravacaoVozAtiva = false;
  if (speechRecognitionVoz) {
    try { speechRecognitionVoz.stop(); } catch(_) {}
    speechRecognitionVoz = null;
  }
  if (mediaRecorderVoz && mediaRecorderVoz.state === "recording") {
    try { mediaRecorderVoz.stop(); } catch(_) {}
  }
  clearInterval(gravacaoTimerInterval);
  gravacaoTimerInterval = null;

  if ($("btnToggleGravacaoIcone")) $("btnToggleGravacaoIcone").textContent = "🎙️";
  if ($("btnToggleGravacaoTexto")) $("btnToggleGravacaoTexto").textContent = "Gravar Novamente";
  if ($("btnToggleGravacaoVoz")) $("btnToggleGravacaoVoz").style.background = "#2563EB";
  if ($("gravadorVozDot")) $("gravadorVozDot").style.background = "#10B981";
  if ($("gravadorVozStatusTexto")) $("gravadorVozStatusTexto").textContent = "Ditado finalizado! Pronto para estruturar com IA.";
  if ($("btnDescartarGravacao")) $("btnDescartarGravacao").style.display = "inline-flex";
  if ($("btnProcessarGravacaoVoz")) $("btnProcessarGravacaoVoz").disabled = false;
}

async function alternarGravacaoVozIA(forceStart = false) {
  if (gravacaoVozAtiva && !forceStart) {
    pararGravacaoVozIA();
    return;
  }

  // Verificação de protocolo file:///
  if (location.protocol === "file:") {
    toast("O navegador bloqueia o microfone em arquivos abertos diretamente (file:///). Inicie o sistema via servidor local (http://localhost:8000).");
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  gravacaoVozAtiva = true;
  gravacaoAudioChunks = [];
  arquivoAudioSelecionado = null;
  if ($("gravadorVozArquivoNome")) $("gravadorVozArquivoNome").style.display = "none";
  if ($("gravadorVozResultadoBox")) $("gravadorVozResultadoBox").style.display = "block";

  gravacaoSegundos = 0;
  if ($("gravadorVozTimer")) $("gravadorVozTimer").textContent = "00:00";
  clearInterval(gravacaoTimerInterval);
  gravacaoTimerInterval = setInterval(atualizarTimerGravacao, 1000);

  if ($("btnToggleGravacaoIcone")) $("btnToggleGravacaoIcone").textContent = "⏹️";
  if ($("btnToggleGravacaoTexto")) $("btnToggleGravacaoTexto").textContent = "Concluir Ditado";
  if ($("btnToggleGravacaoVoz")) $("btnToggleGravacaoVoz").style.background = "#EF4444";
  if ($("gravadorVozDot")) $("gravadorVozDot").style.background = "#EF4444";
  if ($("gravadorVozStatusTexto")) $("gravadorVozStatusTexto").textContent = "🔴 Gravando... Fale os achados da consulta";
  if ($("btnDescartarGravacao")) $("btnDescartarGravacao").style.display = "none";
  if ($("btnProcessarGravacaoVoz")) $("btnProcessarGravacaoVoz").disabled = false;

  // 1. INICIAR SPEECH RECOGNITION (Web Speech API) - dispara imediatamente a permissão nativa de microfone no Chrome/Edge
  if (SpeechRecognition) {
    try {
      if (speechRecognitionVoz) {
        try { speechRecognitionVoz.abort(); } catch(_) {}
        speechRecognitionVoz = null;
      }
      speechRecognitionVoz = new SpeechRecognition();
      speechRecognitionVoz.lang = "pt-BR";
      speechRecognitionVoz.continuous = true;
      speechRecognitionVoz.interimResults = true;
      speechRecognitionVoz.maxAlternatives = 1;

      speechRecognitionVoz.onresult = (event) => {
        let finalSegment = "";
        let interimSegment = "";
        for (let i = 0; i < event.results.length; ++i) {
          const item = event.results[i];
          if (item.isFinal) finalSegment += item[0].transcript + " ";
          else interimSegment += item[0].transcript;
        }

        const liveWords = (finalSegment + interimSegment).trim();
        if (liveWords) {
          const txtBox = $("gravadorVozTranscricaoTexto");
          if (txtBox) {
            txtBox.textContent = liveWords;
            txtBox.scrollTop = txtBox.scrollHeight;
          }
          const txtBruto = $("txtPreenchimentoIABruto");
          if (txtBruto) txtBruto.value = liveWords;
          if ($("btnProcessarGravacaoVoz")) $("btnProcessarGravacaoVoz").disabled = false;
        }
      };

      speechRecognitionVoz.onerror = (event) => {
        console.warn("SpeechRecognition erro:", event.error);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          gravacaoVozAtiva = false;
          pararGravacaoVozIA();
          toast("Permissão do microfone negada. Clique no ícone de cadeado/microfone na barra de endereços para permitir.");
        }
      };

      speechRecognitionVoz.onend = () => {
        if (gravacaoVozAtiva) {
          try { speechRecognitionVoz.start(); } catch(_) {}
        }
      };

      speechRecognitionVoz.start();
      toast("Microfone ativo! Fale seus achados periciais com clareza.");
    } catch (srErr) {
      console.warn("Falha ao iniciar SpeechRecognition:", srErr);
    }
  }

  // 2. EM PARALELO: CAPTURA DO FLUXO DE ÁUDIO VIA GETUSERMEDIA E MEDIARECORDER (Permite envio para Gemini Multimodal)
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(err => {
        console.warn("getUserMedia não concedido ou erro:", err);
        return null;
      });

      if (stream) {
        window._voiceAudioStreamGlobal = stream;
        try {
          const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : (MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "");
          mediaRecorderVoz = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
          mediaRecorderVoz.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) gravacaoAudioChunks.push(e.data);
          };
          mediaRecorderVoz.onstop = () => {
            try { stream.getTracks().forEach(t => t.stop()); } catch(_) {}
          };
          mediaRecorderVoz.start(250);
        } catch (mrErr) {
          console.warn("MediaRecorder falhou:", mrErr);
        }
      }
    } catch (e) {
      console.warn("Erro ao iniciar getUserMedia:", e);
    }
  }
}

function descartarGravacaoVozIA() {
  pararGravacaoVozIA();
  gravacaoSegundos = 0;
  gravacaoAudioChunks = [];
  arquivoAudioSelecionado = null;

  if ($("gravadorVozTimer")) $("gravadorVozTimer").textContent = "00:00";
  if ($("gravadorVozDot")) $("gravadorVozDot").style.background = "#94A3B8";
  if ($("gravadorVozStatusTexto")) $("gravadorVozStatusTexto").textContent = "Microfone pronto para gravação";
  if ($("btnToggleGravacaoIcone")) $("btnToggleGravacaoIcone").textContent = "🎙️";
  if ($("btnToggleGravacaoTexto")) $("btnToggleGravacaoTexto").textContent = "Iniciar Gravação";
  if ($("btnToggleGravacaoVoz")) $("btnToggleGravacaoVoz").style.background = "#10B981";
  if ($("btnDescartarGravacao")) $("btnDescartarGravacao").style.display = "none";
  if ($("btnProcessarGravacaoVoz")) $("btnProcessarGravacaoVoz").disabled = true;
  if ($("gravadorVozArquivoNome")) $("gravadorVozArquivoNome").style.display = "none";
  const txtBox = $("gravadorVozTranscricaoTexto");
  if (txtBox) txtBox.textContent = "";
}

function aoSelecionarArquivoAudio(file) {
  if (!file) return;
  pararGravacaoVozIA();
  arquivoAudioSelecionado = file;
  gravacaoAudioChunks = [];
  
  if ($("gravadorVozArquivoNome")) {
    $("gravadorVozArquivoNome").textContent = `📁 Arquivo selecionado: ${file.name} (${Math.round(file.size / 1024)} KB)`;
    $("gravadorVozArquivoNome").style.display = "block";
  }
  if ($("gravadorVozStatusTexto")) $("gravadorVozStatusTexto").textContent = "Arquivo de áudio pronto para envio!";
  if ($("gravadorVozDot")) $("gravadorVozDot").style.background = "#10B981";
  if ($("btnDescartarGravacao")) $("btnDescartarGravacao").style.display = "inline-flex";
  if ($("btnProcessarGravacaoVoz")) $("btnProcessarGravacaoVoz").disabled = false;
}

async function processarAudioGravadoIA() {
  pararGravacaoVozIA();

  let blobParaEnvio = null;
  if (arquivoAudioSelecionado) {
    blobParaEnvio = arquivoAudioSelecionado;
  } else if (gravacaoAudioChunks.length > 0) {
    const mime = (mediaRecorderVoz && mediaRecorderVoz.mimeType) || "audio/webm";
    blobParaEnvio = new Blob(gravacaoAudioChunks, { type: mime });
  }

  const transcricaoLocal = ($("gravadorVozTranscricaoTexto")?.textContent || $("txtPreenchimentoIABruto")?.value || "").replace(/^🎙️ Microfone sendo ativado.*$/, "").trim();

  if (!blobParaEnvio && !transcricaoLocal) {
    alert("Nenhum áudio gravado ou fala detectada para processamento.");
    return;
  }

  const loading = $("gravadorVozLoading");
  const btnProcessar = $("btnProcessarGravacaoVoz");
  if (loading) loading.style.display = "flex";
  if (btnProcessar) btnProcessar.disabled = true;

  try {
    let dados = null;
    let transcricao = transcricaoLocal;

    const atdId = state.atendimento || $("atd")?.value || "";
    const impId = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ambiental.impersonate_medico_id') : null);

    // Se temos o áudio binário, enviamos para o endpoint multimodal Gemini 3.8 Flash
    if (blobParaEnvio) {
      const formData = new FormData();
      formData.append("audio", blobParaEnvio, arquivoAudioSelecionado ? arquivoAudioSelecionado.name : "ditado_clinico.webm");
      if (atdId) formData.append("atendimento", atdId);
      if (impId) formData.append("impersonate_medico_id", impId);

      let res;
      if (window.AmbientalAPI?.ai?.transcreverAtendimento) {
        res = await AmbientalAPI.ai.transcreverAtendimento(formData, atdId, impId);
      } else {
        const token = (typeof AmbientalAuth !== 'undefined') ? await AmbientalAuth.getAccessToken().catch(()=>null) : null;
        const headers = token ? { "Authorization": `Bearer ${token}` } : {};
        const r = await fetch("/api/ai/transcrever-atendimento", {
          method: "POST",
          headers,
          body: formData
        });
        res = await r.json();
        if (!r.ok) throw new Error(res?.detail || res?.error?.message || "Falha ao processar áudio.");
      }

      transcricao = res?.transcricao || transcricao;
      dados = res?.dados_extraidos || {};
    }

    // Se não gerou dados estruturados via áudio mas temos transcrição via SpeechRecognition:
    if ((!dados || Object.keys(dados).length === 0) && transcricao) {
      const reqBody = {
        texto_bruto: transcricao,
        atendimento: atdId,
        impersonate_medico_id: impId,
        ...(typeof montarContextoIA2ComFichaVinculada === "function" ? montarContextoIA2ComFichaVinculada() : {})
      };
      let resIa;
      if (window.AmbientalAPI?.ai?.preencherFicha) {
        resIa = await AmbientalAPI.ai.preencherFicha(reqBody);
      } else {
        const token = (typeof AmbientalAuth !== 'undefined') ? await AmbientalAuth.getAccessToken().catch(()=>null) : null;
        const r = await fetch("/api/ai/preencher-ficha", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { "Authorization": `Bearer ${token}` } : {}) },
          body: JSON.stringify(reqBody)
        });
        resIa = await r.json();
      }
      dados = resIa?.dados || resIa;
    }

    if (transcricao) {
      const box = $("gravadorVozResultadoBox");
      const txtBox = $("gravadorVozTranscricaoTexto");
      if (box && txtBox) {
        txtBox.textContent = transcricao;
        box.style.display = "block";
      }
      const txtBruto = $("txtPreenchimentoIABruto");
      if (txtBruto) txtBruto.value = transcricao;
    }

    if (dados && Object.keys(dados).length > 0) {
      aplicarPreenchimentoIAResultado(dados);
      toast("✨ Ditado médico transcrito e ficha preenchida via Gemini 3.8 Flash!");
    } else if (transcricao) {
      toast("📝 Áudio transcrito com sucesso! Revise o texto.");
    }

    setTimeout(() => {
      fecharModalGravadorVozIA();
    }, 1200);

  } catch (err) {
    console.error("Erro na transcrição e estruturação do áudio:", err);
    alert("Não foi possível processar o áudio com IA: " + (err.message || "Erro de conexão."));
  } finally {
    if (loading) loading.style.display = "none";
    if (btnProcessar) btnProcessar.disabled = false;
  }
}

/* =========================================================
   BENCHMARK CLÍNICO E LIMITES DPME / JUNTA MÉDICA
   ========================================================= */
async function consultarBenchmarkCID(cidParam) {
  const cidCode = String(cidParam || $("cid")?.value || "").trim().toUpperCase();
  if (!cidCode) {
    alert("Informe um código CID no campo antes de consultar os parâmetros.");
    return;
  }

  const box = $("cidBenchmarkBox");
  const btn = $("btnBenchmarkCID");
  if (btn) btn.disabled = true;

  try {
    let res;
    if (window.AmbientalAPI?.ai?.benchmarkCid) {
      res = await AmbientalAPI.ai.benchmarkCid(cidCode);
    } else {
      const r = await fetch(`/api/ai/benchmark-cid/${encodeURIComponent(cidCode)}`);
      res = await r.json();
      if (!r.ok) throw new Error(res?.detail || "Falha ao consultar parâmetros.");
    }

    ultimoBenchmarkCidCarregado = res?.data || res;
    const b = ultimoBenchmarkCidCarregado;

    if (box) {
      box.style.display = "block";
      if ($("cidBenchmarkPill")) $("cidBenchmarkPill").textContent = b.cid || cidCode;
      if ($("cidBenchmarkNome")) $("cidBenchmarkNome").textContent = b.descricao || "Descrição não cadastrada";
      if ($("cidBenchmarkGrupo")) $("cidBenchmarkGrupo").textContent = b.grupo || "Capítulo clínico padrão";
      if ($("cidBenchmarkMedia")) $("cidBenchmarkMedia").textContent = b.dias_medio ? `${b.dias_medio} dias` : "—";
      if ($("cidBenchmarkFaixa")) $("cidBenchmarkFaixa").textContent = b.faixa_usual || "—";
      if ($("cidBenchmarkJunta")) $("cidBenchmarkJunta").textContent = b.limite_junta_medica ? `${b.limite_junta_medica} dias` : "Critério pericial";
      if ($("cidBenchmarkEsp")) $("cidBenchmarkEsp").textContent = b.especialidade || "Medicina Pericial";
      
      const infoEl = $("cidBenchmarkInfo");
      if (infoEl) {
        let txtInfo = `<strong>Diretrizes Clínico-Periciais DPME/SP:</strong> `;
        if (b.diretrizes) txtInfo += `${b.diretrizes} `;
        if (b.regras_dpme && b.regras_dpme.length) {
          txtInfo += `<br>• ${b.regras_dpme.join('<br>• ')}`;
        }
        infoEl.innerHTML = txtInfo;
      }
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch (err) {
    console.error("Erro ao consultar benchmark:", err);
    alert("Não foi possível consultar os parâmetros do CID: " + (err.message || "Erro de conexão."));
  } finally {
    if (btn) btn.disabled = false;
  }
}

function aplicarBenchmarkJustificativa() {
  if (!ultimoBenchmarkCidCarregado) return;
  const b = ultimoBenchmarkCidCarregado;
  const justEl = $("justificativa") || $("parecerJustificativa");
  if (!justEl) return;

  const textoBenchmark = `[Parâmetros de Referência DPME/SP - CID ${b.cid}]: Faixa usual de afastamento: ${b.faixa_usual || 'critério pericial'} (média de ${b.dias_medio || '—'} dias). Limite para convocação em Junta Médica: ${b.limite_junta_medica ? b.limite_junta_medica + ' dias' : 'avaliação singular'}. Especialidade de referência: ${b.especialidade || 'Clínica Médica'}.`;

  const anterior = (justEl.value || "").trim();
  if (anterior.includes(`CID ${b.cid}`)) {
    toast("Os parâmetros deste CID já estão presentes na Justificativa.");
    return;
  }

  justEl.value = anterior ? `${anterior}\n\n${textoBenchmark}` : textoBenchmark;
  justEl.dispatchEvent(new Event("input", { bubbles: true }));
  toast("⚖️ Parâmetros de referência e diretrizes DPME inseridos na Justificativa (Etapa 8)!");
}

window.abrirModalGravadorVozIA = abrirModalGravadorVozIA;
window.fecharModalGravadorVozIA = fecharModalGravadorVozIA;
window.alternarGravacaoVozIA = alternarGravacaoVozIA;
window.descartarGravacaoVozIA = descartarGravacaoVozIA;
window.aoSelecionarArquivoAudio = aoSelecionarArquivoAudio;
window.processarAudioGravadoIA = processarAudioGravadoIA;
window.consultarBenchmarkCID = consultarBenchmarkCID;
window.aplicarBenchmarkJustificativa = aplicarBenchmarkJustificativa;

/* =========================================================
   IMPORTAÇÃO DIRETA DE CONSULTA E-SISLA (PDF / DADOS)
   ========================================================= */
function aplicarDadosEsisla(dados) {
  if (!dados) return;
  if (!state.aux) state.aux = {};

  const prevAutoSaving = typeof __isAutoSaving !== "undefined" ? __isAutoSaving : false;
  window.__isAutoSaving = true;
  window.__isBulkApplyingIA = true;

  try {
    state.workflowStatus = "RASCUNHO";
    state.finalizado = false;

    const toIsoDate = (dStr) => {
      if (!dStr) return "";
      const s = String(dStr).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
      if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return s;
    };

    const toFormattedCpf = (cStr) => {
      const clean = String(cStr || "").replace(/\D/g, "");
      if (clean.length === 11 && typeof formatCPF === "function") return formatCPF(clean);
      return cStr || "";
    };

    // 1. Identificação
    if (dados.nome_paciente) {
      state.nomePaciente = dados.nome_paciente;
      state.aux.nomePaciente = dados.nome_paciente;
      if ($("nomePaciente")) $("nomePaciente").value = dados.nome_paciente;
      if ($("agilNomePaciente")) $("agilNomePaciente").value = dados.nome_paciente;
    }

    if (dados.cpf_paciente) {
      const formattedCpf = toFormattedCpf(dados.cpf_paciente);
      state.cpfPaciente = formattedCpf;
      state.aux.cpfPaciente = formattedCpf;
      if ($("cpfPaciente")) $("cpfPaciente").value = formattedCpf;
      if ($("agilCpfPaciente")) $("agilCpfPaciente").value = formattedCpf;
    }

    if (dados.rg_paciente) state.aux.rg = dados.rg_paciente;
    if (dados.data_nascimento) state.aux.dataNascimento = dados.data_nascimento;
    if (dados.sexo) state.aux.sexo = dados.sexo;
    if (dados.ni) state.aux.ni = dados.ni;

    if (dados.cargo) {
      state.cargo = dados.cargo;
      state.aux.cargo = dados.cargo;
      if ($("cargo")) $("cargo").value = dados.cargo;
      if ($("agilCargo")) $("agilCargo").value = dados.cargo;
    }

    // Tempo no Cargo calculado a partir do Ingresso
    let tempoCargoVal = dados.tempo_cargo || dados.tempoCargo || "";
    let tempoUnidadeVal = dados.tempo_unidade || dados.tempoUnidade || "Anos";
    const dataIngresso = dados.data_ingresso || dados.dataIngresso || dados.ingresso || "";
    if (!tempoCargoVal && dataIngresso && typeof calcularTempoNoCargoPorIngresso === "function") {
      const calc = calcularTempoNoCargoPorIngresso(dataIngresso);
      if (calc) {
        tempoCargoVal = calc.tempo;
        tempoUnidadeVal = calc.unidade;
      }
    }
    if (tempoCargoVal) {
      state.tempoCargo = String(tempoCargoVal);
      state.aux.tempoCargo = String(tempoCargoVal);
      state.tempoUnidade = String(tempoUnidadeVal || "Anos");
      state.aux.tempoUnidade = String(tempoUnidadeVal || "Anos");
      if ($("tempoCargo")) $("tempoCargo").value = String(tempoCargoVal);
      if ($("agilTempoCargo")) $("agilTempoCargo").value = String(tempoCargoVal);
      if ($("tempoUnidade")) $("tempoUnidade").value = String(tempoUnidadeVal || "Anos");
      if ($("agilTempoUnidade")) $("agilTempoUnidade").value = String(tempoUnidadeVal || "Anos");
    }
    if (dataIngresso) {
      state.aux.dataIngresso = dataIngresso;
      state.aux.ingresso = dataIngresso;
    }

    if (dados.idade) {
      state.idade = String(dados.idade);
      state.aux.idade = String(dados.idade);
      if ($("idade")) $("idade").value = dados.idade;
      if ($("agilIdade")) $("agilIdade").value = dados.idade;
    }

    if (dados.readaptado) {
      const rVal = dados.readaptado.toLowerCase().includes("sim") ? "Sim" : "Não";
      state.readaptado = rVal;
      state.aux.readaptado = rVal;
      setRadio("readaptado", rVal);
      setRadio("agilReadaptado", rVal);
      if ($("readaptadoPanel")) $("readaptadoPanel").classList.toggle("hidden", rVal !== "Sim");
      if ($("agilReadaptadoPanel")) $("agilReadaptadoPanel").classList.toggle("hidden", rVal !== "Sim");
    }
    const cidReadapImp = String(dados.cid_readaptacao || dados.readaptacao_cid1 || "").trim().toUpperCase();
    if (cidReadapImp) {
      state.aux.cidReadaptacao = cidReadapImp;
      state.aux.readaptacaoCid1 = cidReadapImp;
    }
    if (dados.cid_readaptacao_descricao) {
      state.aux.cidReadaptacaoDescricao = String(dados.cid_readaptacao_descricao).trim();
    }
    if (dados.data_readaptacao) {
      state.aux.dataReadaptacao = String(dados.data_readaptacao).trim();
    }

    // 2. Funcional & Órgão
    if (dados.orgao) state.aux.orgao = dados.orgao;
    if (dados.unidade) { state.aux.unidade = dados.unidade; state.aux.ua = dados.unidade; }
    if (dados.municipio) state.aux.municipio = dados.municipio;
    if (dados.regime_juridico) state.aux.regimeJuridico = dados.regime_juridico;
    if (dados.situacao) state.aux.situacao = dados.situacao;
    if (dados.protocolo) { state.aux.protocolo = dados.protocolo; state.aux.agenda_protocolo = dados.protocolo; }

    // 3. CID e Acompanhante / Familiar (Art. 199 Lei Estadual 10.261/68)
    const isAcomp = !!(dados.is_acompanhante || (dados.pessoa && !dados.pessoa.toUpperCase().includes("PRÓPRIO") && !dados.pessoa.toUpperCase().includes("PROPRIO")));
    if (isAcomp) {
      state.isAcompanhante = true;
      state.aux.isAcompanhante = true;
      state.pessoa = dados.pessoa || "";
      state.aux.pessoa = dados.pessoa || "";
      state.nomeDependente = dados.nome_dependente || "";
      state.aux.nomeDependente = dados.nome_dependente || "";

      // O primeiro CID de perícia de acompanhante no e-SISLA é SEMPRE Z763
      const cidAcomp = "Z763";
      state.cid = cidAcomp;
      state.aux.cid = cidAcomp;
      if ($("cid")) $("cid").value = cidAcomp;
      if ($("agilCid")) $("agilCid").value = cidAcomp;
      if (typeof selectAgilCID === "function") selectAgilCID(cidAcomp);
      else if (typeof selectCID === "function") selectCID(cidAcomp);

      // Preserva a enfermidade do familiar nos CIDs secundários
      if (Array.isArray(dados.cids_secundarios) && dados.cids_secundarios.length > 0) {
        state.cidsSecundarios = [...dados.cids_secundarios];
      } else if (dados.cid && dados.cid !== "Z763") {
        state.cidsSecundarios = [{ cid: dados.cid, descricao: dados.cid_descricao || '' }];
      }

      state.doencaMotivo = `Perícia de acompanhante de familiar enfermo (Art. 199 da Lei Estadual nº 10.261/68) — Dependente: ${dados.nome_dependente || "Familiar"}`;
      state.aux.doencaMotivo = state.doencaMotivo;
      if ($("doencaMotivo")) $("doencaMotivo").value = state.doencaMotivo;
      if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = state.doencaMotivo;

      if (typeof atualizarBannerAcompanhante === "function") atualizarBannerAcompanhante();
    } else {
      state.isAcompanhante = false;
      state.aux.isAcompanhante = false;
      if (typeof atualizarBannerAcompanhante === "function") atualizarBannerAcompanhante();

      if (dados.cid) {
        state.cid = dados.cid;
        state.aux.cid = dados.cid;
        if ($("cid")) $("cid").value = dados.cid;
        if ($("agilCid")) $("agilCid").value = dados.cid;
        if (typeof selectAgilCID === "function") selectAgilCID(dados.cid);
        else if (typeof selectCID === "function") selectCID(dados.cid);
      }
    }

    if (dados.crm_cro) {
      state.aux.crmCro = dados.crm_cro;
      if ($("crmCro")) $("crmCro").value = dados.crm_cro;
      if ($("agilCrmCro")) $("agilCrmCro").value = dados.crm_cro;
    }

    if (dados.nome_medico_assistente) state.aux.medicoAssistenteNome = dados.nome_medico_assistente;

    const isoExp = toIsoDate(dados.data_expedicao_iso || dados.data_expedicao);
    if (isoExp) {
      state.aux.dataExpedicao = dados.data_expedicao || isoExp;
      state.aux.dataExpedicaoIso = isoExp;
      state.dataExpedicao = isoExp;
      if ($("dataExpedicao")) $("dataExpedicao").value = isoExp;
      if ($("agilDataExpedicao")) $("agilDataExpedicao").value = isoExp;
    } else if (dados.data_expedicao) {
      state.aux.dataExpedicao = dados.data_expedicao;
      state.dataExpedicao = dados.data_expedicao;
    }

    const isoDoc = toIsoDate(dados.data_documento || dados.data_documento_br);
    if (isoDoc) {
      state.dataDocumento = isoDoc;
      state.aux.dataDocumento = isoDoc;
      if ($("dataDocumento")) $("dataDocumento").value = isoDoc;
      if ($("agilDataDocumento")) $("agilDataDocumento").value = isoDoc;
    }

    if (dados.dias_solicitados) {
      const diasVal = String(dados.dias_solicitados);
      state.diasSolicitados = diasVal;
      state.diasConcedidos = diasVal;
      state.aux.diasSolicitados = diasVal;
      state.aux.diasConcedidos = diasVal;
      if ($("diasSolicitados")) $("diasSolicitados").value = diasVal;
      if ($("agilDiasSolicitados")) $("agilDiasSolicitados").value = diasVal;
    }

    if (isoExp || isoDoc || dados.dias_solicitados || dados.nome_paciente || dados.cpf_paciente || dados.cid) {
      state.aux.fichaVinculada = true;
      state.aux.esislaReimportado = true;
      state.aux.dadosFichaVinculada = {
        ...(state.aux.dadosFichaVinculada || {}),
        nomePaciente: dados.nome_paciente || state.nomePaciente || state.aux.nomePaciente || "",
        cpfPaciente: state.cpfPaciente || state.aux.cpfPaciente || "",
        rg: dados.rg_paciente || state.aux.rg || "",
        dataNascimento: dados.data_nascimento || state.aux.dataNascimento || "",
        idade: dados.idade ? String(dados.idade) : (state.idade || state.aux.idade || ""),
        sexo: dados.sexo || state.sexo || state.aux.sexo || "",
        cargo: dados.cargo || state.cargo || state.aux.cargo || "",
        readaptado: dados.readaptado ? (dados.readaptado.toLowerCase().includes("sim") ? "Sim" : "Não") : (state.readaptado || state.aux.readaptado || ""),
        cidReadaptacao: cidReadapImp || state.aux.cidReadaptacao || "",
        cidReadaptacaoDescricao: dados.cid_readaptacao_descricao || state.aux.cidReadaptacaoDescricao || "",
        dataReadaptacao: dados.data_readaptacao || state.aux.dataReadaptacao || "",
        cid: isAcomp ? "Z763" : (dados.cid || state.cid || state.aux.cid || ""),
        dataDocumento: isoDoc || state.dataDocumento || state.aux.dataDocumento || "",
        dataExpedicao: dados.data_expedicao || isoExp || state.aux.dataExpedicao || "",
        dataExpedicaoIso: isoExp || state.aux.dataExpedicaoIso || "",
        diasSolicitados: dados.dias_solicitados ? String(dados.dias_solicitados) : (state.diasSolicitados || state.aux.diasSolicitados || ""),
        crmCro: dados.crm_cro || state.crmCro || state.aux.crmCro || "",
        medicoAssistenteNome: dados.nome_medico_assistente || state.aux.medicoAssistenteNome || "",
        tempoCargo: state.tempoCargo || state.aux.tempoCargo || "",
        tempoUnidade: state.tempoUnidade || state.aux.tempoUnidade || "Anos",
        dataIngresso: state.aux.dataIngresso || state.aux.ingresso || "",
        motivoPericia: dados.motivo_pericia || state.aux.motivoPericia || "",
        tipoPericia: dados.tipo_pericia || state.aux.tipoPericia || "",
        finalidade: dados.finalidade || state.aux.finalidade || "",
        ultimaLicencaDias: dados.ultima_licenca_dias || state.aux.ultimaLicencaDias || "",
        ultimaLicencaInicio: dados.ultima_licenca_inicio || state.aux.ultimaLicencaInicio || "",
        ultimaLicencaFim: dados.ultima_licenca_fim || state.aux.ultimaLicencaFim || ""
      };
      state.aux.camposTravadosVinculo = coletarCamposTravadosDaFicha(state.aux.dadosFichaVinculada);
      state.aux.travaVinculoAtiva = true;
      if (typeof aplicarTravaCamposVinculados === "function") aplicarTravaCamposVinculados(true);
    } else if ((typeof hasFichaVinculada === "function") && hasFichaVinculada()) {
      if (typeof preservarDadosFichaVinculada === "function") preservarDadosFichaVinculada();
    }

    // Abrir o subpainel de atestado do assistente e calcular as datas
    const chk = $("agilCheckAtestadoAssistente");
    if (chk) {
      chk.checked = true;
      if (typeof toggleAtestadoAssistente === "function") toggleAtestadoAssistente(true);
      if (typeof calcularDatasAtestado === "function") calcularDatasAtestado();
    }

    // 4. Histórico de licença e motivo
    if (dados.motivo_pericia) state.aux.motivoPericia = dados.motivo_pericia;
    if (dados.tipo_pericia) state.aux.tipoPericia = dados.tipo_pericia;
    if (dados.finalidade) state.aux.finalidade = dados.finalidade;
    if (dados.ultima_licenca_dias) state.aux.ultimaLicencaDias = dados.ultima_licenca_dias;
    if (dados.ultima_licenca_inicio) state.aux.ultimaLicencaInicio = dados.ultima_licenca_inicio;
    if (dados.ultima_licenca_fim) state.aux.ultimaLicencaFim = dados.ultima_licenca_fim;
    if (typeof atualizarBannerReadaptado === "function") atualizarBannerReadaptado();

    // Doença motivo (apenas para acompanhante art. 199; para periciado titular, mantém limpo para o relato clínico)
    if (isAcomp && dados.doenca_motivo) {
      state.doencaMotivo = dados.doenca_motivo;
      state.aux.doencaMotivo = dados.doenca_motivo;
      if ($("doencaMotivo")) $("doencaMotivo").value = dados.doenca_motivo;
      if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = dados.doenca_motivo;
    }

    // 5. Configurar parecer ou limpar campos clínicos conforme regra de retroação DPME
    state.exameFisicoTipo = "";
    state.exameFisicoDescricao = "";
    state.exameMentalResultado = "";
    state.alteracoesClinicasExames = "";
    state.limitacoes = "";
    state.descLimitacao = "";
    state.outrosSubtipo = "";
    state.outrosResultado = "";
    state.areaExameClinico = "";
    if (state.aux) {
      state.aux.exameFisicoTipo = "";
      state.aux.exameFisicoDescricao = "";
      state.aux.exameMentalResultado = "";
      state.aux.alteracoesClinicasExames = "";
      state.aux.descLimitacao = "";
      state.aux.outrosSubtipo = "";
      state.aux.outrosResultado = "";
    }
    if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "";
    if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "";
    if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = "";
    if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = "";
    if ($("exameMentalResultado")) $("exameMentalResultado").value = "";
    if ($("agilExameMentalResultado")) $("agilExameMentalResultado").value = "";
    if ($("outrosSubtipo")) $("outrosSubtipo").value = "";
    if ($("agilOutrosSubtipo")) $("agilOutrosSubtipo").value = "";
    if ($("agilOutrosSelector")) $("agilOutrosSelector").style.display = "none";
    if ($("agilMentalWrap")) $("agilMentalWrap").style.display = "none";
    if ($("agilOsteoWrap")) $("agilOsteoWrap").style.display = "none";
    if ($("agilOutrosWrap")) $("agilOutrosWrap").style.display = "none";
    if ($("btnIaJustificativa")) $("btnIaJustificativa").style.display = "none";

    // Regra DPME: Se a retroação entre Local e Data da Expedição e Data de Emissão for > 3 dias, definir Parecer CONTRÁRIO mantendo limitações favoráveis
    const isRetroInvalida = Boolean(dados.retroacao_invalida || (dados.retroacao_dias && dados.retroacao_dias > 3));
    if (isRetroInvalida) {
      const retroJust = dados.justificativa || "Guia com mais de 3 dias de retroação, não havendo comprovação de internamento hospitalar ou impedimento absoluto do servidor para emissão da guia, ensejando parecer CONTRÁRIO.";
      state.parecer = "CONTRÁRIO";
      state.justificativa = retroJust;
      state.retroacaoInvalida = true;
      state.retroacaoDias = dados.retroacao_dias;
      if (!state.aux) state.aux = {};
      state.aux.parecer = "CONTRÁRIO";
      state.aux.justificativa = retroJust;
      state.aux.retroacaoInvalida = true;
      state.aux.retroacaoDias = dados.retroacao_dias;
      if ($("parecer")) $("parecer").value = "CONTRÁRIO";
      if ($("agilParecer")) $("agilParecer").value = "CONTRÁRIO";
      setRadio("parecer", "CONTRÁRIO");
      setRadio("agilParecer", "CONTRÁRIO");
      if ($("justificativa")) $("justificativa").value = retroJust;
      if ($("agilJustificativa")) $("agilJustificativa").value = retroJust;
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      setRadio("limitacaoFuncional", "Sim");
      setRadio("limitacaoRol", "Sim");
      if (typeof QuesitoService !== "undefined") {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, "Sim");
        QuesitoService.set(2, "Sim");
        if (typeof renderQuesitos === "function") renderQuesitos();
      }
    } else {
      state.parecer = "";
      state.justificativa = "";
      if (state.aux) {
        state.aux.parecer = "";
        state.aux.justificativa = "";
      }
      if ($("justificativa")) $("justificativa").value = "";
      if ($("agilJustificativa")) $("agilJustificativa").value = "";
      if ($("parecer")) $("parecer").value = "";
      if ($("agilParecer")) $("agilParecer").value = "";
    }

    syncExtendedToAgil();
    applyState();
    autoSave();
  } finally {
    window.__isAutoSaving = prevAutoSaving;
    window.__isBulkApplyingIA = false;
  }
}

function atualizarBannerReadaptado() {
  const banners = [$("ia2BannerReadaptado"), $("bannerReadaptadoPericia")].filter(Boolean);
  if (!banners.length) return;

  const v = state?.aux?.dadosFichaVinculada || {};
  const cidReadap = String(
    state?.aux?.cidReadaptacao ||
    v.cidReadaptacao ||
    state?.aux?.readaptacaoCid1 ||
    ""
  ).trim().toUpperCase();
  const isReadap =
    String(state?.readaptado || state?.aux?.readaptado || v.readaptado || "").trim().toLowerCase() === "sim" ||
    Boolean(cidReadap);

  if (!isReadap) {
    banners.forEach(b => { b.style.display = "none"; b.innerHTML = ""; });
    return;
  }

  let cidDesc = String(state?.aux?.cidReadaptacaoDescricao || v.cidReadaptacaoDescricao || "").trim();
  if (!cidDesc && cidReadap && typeof findCID === "function") {
    const found = findCID(cidReadap);
    if (found && found.n) cidDesc = found.n;
  }
  const dataReadap = String(state?.aux?.dataReadaptacao || v.dataReadaptacao || "").trim();
  const cidLicenca = String(state?.cid || state?.aux?.cid || v.cid || "").trim().toUpperCase();

  const sexoRaw = String(state?.sexo || state?.aux?.sexo || v.sexo || "").toLowerCase();
  const isFem = sexoRaw === "f" || sexoRaw === "feminino" || (typeof inferIsFemininoJS === "function" && inferIsFemininoJS(state, state.aux, v));
  const tituloBase = isFem ? "Servidora Readaptada" : "Servidor Readaptado";

  let tituloHtml = "";
  if (cidReadap) {
    const descPart = cidDesc ? ` — ${esc(cidDesc)}` : "";
    tituloHtml = `${tituloBase} pelo CID <span class="banner-readaptado-cid-pill">${esc(cidReadap)}</span>${descPart}`;
  } else {
    tituloHtml = `${tituloBase} (Readaptação funcional vigente)`;
  }

  const metaParts = [];
  if (dataReadap) metaParts.push(`Data da readaptação: <strong>${esc(dataReadap)}</strong>`);
  metaParts.push("Atenção: o CID acima refere-se à readaptação prévia (não confundir com o CID da licença atual).");

  const licChipHtml = (cidLicenca && cidLicenca.replace(".", "") !== cidReadap.replace(".", ""))
    ? `<span class="banner-readaptado-lic-chip" title="CID da licença atual informado pelo médico assistente">🩺 CID da licença atual: <strong>${esc(cidLicenca)}</strong></span>`
    : "";

  const html = `
    <div class="banner-readaptado-main">
      <span class="banner-readaptado-ico">⚠️</span>
      <div>
        <div class="banner-readaptado-title">${tituloHtml}</div>
        <div class="banner-readaptado-meta">${metaParts.join(" · ")}</div>
      </div>
    </div>
    ${licChipHtml}
  `;

  banners.forEach(b => {
    b.innerHTML = html;
    b.style.display = "flex";
  });
}
window.atualizarBannerReadaptado = atualizarBannerReadaptado;

function atualizarBannerAcompanhante() {
  const b = $("bannerAcompanhantePericia");
  const isAcomp = !!(state.isAcompanhante || state.aux?.isAcompanhante || state.cid === "Z763" || state.aux?.cid === "Z763");
  if (!b) return;
  if (isAcomp) {
    b.style.display = "block";
    const txt = $("bannerAcompanhanteDependenteTexto");
    const depNome = state.nomeDependente || state.aux?.nomeDependente || state.pessoa || "Familiar";
    if (txt) {
      txt.innerHTML = `Dependente em tratamento: <strong>${esc(depNome)}</strong>`;
    }
  } else {
    b.style.display = "none";
  }
}

function aplicarModeloTextoAcompanhante() {
  const rawDep = (state.nomeDependente || state.aux?.nomeDependente || state.pessoa || "").trim();
  const isGenericDep = !rawDep || /^(?:familiar(?:\s+dependente)?|dependente|o\s+próprio|próprio|a\s+pedido)$/i.test(rawDep);
  const depNome = isGenericDep ? "" : rawDep;
  const sexo = String(state.sexo || state.aux?.sexo || "").toLowerCase();
  const isFem = sexo === "f" || sexo === "feminino" || /servidora|periciada|professora/i.test(state.cargo || state.aux?.cargo || "");
  const termoServ = isFem ? "Servidora" : "Servidor";
  const higidoTerm = isFem ? "hígida" : "hígido";
  const cargoNome = state.cargo || state.aux?.cargo || "servidor";
  
  // 1. Exame físico geral padrão para servidor hígido acompanhante
  const efTexto = isFem
    ? "Servidora em bom estado geral, lúcida, orientada no tempo e espaço, eupneica, corada, hidratada, acianótica, sem sinais de descompensação clínica ou alterações psicomotoras. Exame físico geral sem anormalidades incapacitantes, encontrando-se apta física e psiquicamente para exercer os cuidados e assistência necessária ao familiar."
    : "Servidor em bom estado geral, lúcido, orientado no tempo e espaço, eupneico, corado, hidratado, acianótico, sem sinais de descompensação clínica ou alterações psicomotoras. Exame físico geral sem anormalidades incapacitantes, encontrando-se apto físico e psiquicamente para exercer os cuidados e assistência necessária ao familiar.";
  
  state.exameFisicoTipo = "Outros";
  state.outrosSubtipo = "Exame Físico Geral";
  state.outrosResultado = "Normal";
  state.exameFisicoDescricao = efTexto;
  if (!state.aux) state.aux = {};
  state.aux.exameFisicoTipo = "Outros";
  state.aux.outrosSubtipo = "Exame Físico Geral";
  state.aux.outrosResultado = "Normal";
  state.aux.exameFisicoDescricao = efTexto;

  if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "Outros";
  if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "Outros";
  if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = efTexto;
  if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = efTexto;
  
  if (typeof renderOutrosUI === "function") renderOutrosUI();

  // 2. Parecer e Justificativa DPME (Art. 199 Lei 10.261/68)
  const depClause = depNome ? `ao dependente ${depNome}` : "ao familiar dependente";
  const justTexto = `Capacidade laborativa própria preservada, sendo o parecer FAVORÁVEL à concessão de licença por motivo de doença em pessoa da família nos termos do Artigo 199 da Lei Estadual nº 10.261/1968, comprovada a necessidade de assistência direta e contínua ${depClause} pelo período concedido.`;
  
  state.parecer = "FAVORÁVEL";
  state.parecerManualOverride = "FAVORÁVEL";
  state.justificativa = justTexto;
  state.aux.parecer = "FAVORÁVEL";
  state.aux.justificativa = justTexto;

  if ($("parecer")) $("parecer").value = "FAVORÁVEL";
  if ($("agilParecer")) $("agilParecer").value = "FAVORÁVEL";
  setRadio("parecer", "FAVORÁVEL");
  setRadio("agilParecer", "FAVORÁVEL");
  if ($("justificativa")) $("justificativa").value = justTexto;
  if ($("agilJustificativa")) $("agilJustificativa").value = justTexto;

  // 3. Respostas aos quesitos e limitações (Lei 10.261/68 - Acompanhante Favorable)
  state.quesitos = [
    { numero: 1, pergunta: "1) Há doença(s) ou seqüela(s) decorrente(s) de acidente de trabalho?", resposta: "Sim" },
    { numero: 2, pergunta: "2) A(s) doença(s) ou seqüela(s) determina(m) limitação funcional?", resposta: "Sim" },
    { numero: 3, pergunta: "3) A(s) limitação(ões) impede(m) o exercício das funções habituais do cargo?", resposta: "Sim" }
  ];
  state.limitacaoFuncional = "Sim";
  state.limitacaoRol = "Sim";
  state.capacidade = "Capacidade laborativa própria preservada";
  setRadio("limitacaoFuncional", "Sim");
  setRadio("limitacaoRol", "Sim");
  setRadio("capacidade", state.capacidade);
  const limTexto = `${termoServ} ${higidoTerm}, sem limitação funcional própria. Necessidade de afastamento temporário decorrente da assistência imprescindível ao familiar dependente sob tratamento, impossibilitando a conciliação com as atribuições constantes no Rol de Atividades do cargo de ${cargoNome} (artigo 199 da Lei Estadual nº 10.261/1968).`;
  state.descLimitacao = limTexto;
  state.aux.descLimitacao = limTexto;
  if ($("descLimitacao")) $("descLimitacao").value = limTexto;
  if (typeof renderQuesitos === "function") renderQuesitos();

  autoSave();
  toast("✅ Modelos de laudo pericial para acompanhante aplicados com sucesso!");
}

window.aplicarDadosEsisla = aplicarDadosEsisla;

window.processarArquivoEsislaNaTela = async function(file) {
  if (!file) return;
  const loading = $("aiPreencherLoading");
  if (loading) {
    loading.style.display = "flex";
    const strong = loading.querySelector("strong");
    if (strong) strong.textContent = "Lendo e processando arquivo PDF do e-SISLA...";
  }

  try {
    const formData = new FormData();
    formData.append("file", file);

    let res;
    if (window.AmbientalAPI?.esisla?.parsePdf) {
      res = await AmbientalAPI.esisla.parsePdf(formData);
    } else {
      const r = await (window.AmbientalAuth ? window.AmbientalAuth.authFetch : fetch)("/api/esisla/parse-pdf", {
        method: "POST", body: formData
      });
      res = await r.json();
      if (!r.ok) throw new Error(res?.error?.message || res?.detail || "Erro ao processar arquivo do e-SISLA.");
    }

    const dados = res.data?.dados || res.dados;
    if (!dados) throw new Error("Nenhum dado retornado do documento.");

    aplicarDadosEsisla(dados);
    fecharModalPreenchimentoIA();
    toast(`📄 e-SISLA importado: ${dados.nome_paciente || 'Colaborador'} (CID ${dados.cid || '—'})`);
  } catch (err) {
    alert(err.message || "Não foi possível importar o arquivo do e-SISLA.");
  } finally {
    if (loading) loading.style.display = "none";
  }
};

// Setup global window drag-and-drop para arquivos PDF do e-SISLA
(function setupEsislaWindowDrop() {
  let dragCounter = 0;
  const getOverlay = () => document.getElementById("esislaGlobalDragOverlay");

  window.addEventListener("dragenter", (e) => {
    if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes("Files")) {
      dragCounter++;
      const ov = getOverlay();
      if (ov) ov.style.display = "flex";
    }
  });

  window.addEventListener("dragleave", (e) => {
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      const ov = getOverlay();
      if (ov) ov.style.display = "none";
    }
  });

  window.addEventListener("dragover", (e) => {
    e.preventDefault();
  });

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragCounter = 0;
    const ov = getOverlay();
    if (ov) ov.style.display = "none";
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
        if (typeof window.processarArquivoEsislaNaTela === "function") {
          window.processarArquivoEsislaNaTela(file);
        }
      }
    }
  });

  const wireDropzone = () => {
    const dz = document.getElementById("dropzoneEsislaModal");
    if (dz && !dz.__wired) {
      dz.__wired = true;
      dz.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.stopPropagation();
        dz.style.background = "#E0F2FE";
        dz.style.borderColor = "#0284C7";
      });
      dz.addEventListener("dragleave", () => {
        dz.style.background = "#F0F9FF";
        dz.style.borderColor = "#3B82F6";
      });
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        dz.style.background = "#F0F9FF";
        dz.style.borderColor = "#3B82F6";
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          if (typeof window.processarArquivoEsislaNaTela === "function") {
            window.processarArquivoEsislaNaTela(files[0]);
          }
        }
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireDropzone);
  } else {
    wireDropzone();
  }
})();

function detectarTodasRegioesOsteomusculares(cid, textoBruto, doencaMotivo, exameDesc, cidsSecundarios) {
  const secStr = Array.isArray(cidsSecundarios)
    ? cidsSecundarios.map(x => typeof x === "object" ? (x.cid || x.codigo || "") : String(x || "")).join(" ")
    : "";
  const combined = `${cid || ""} ${secStr} ${textoBruto || ""} ${doencaMotivo || ""} ${exameDesc || ""}`.toLowerCase();
  const cidsAll = [String(cid || "").toUpperCase().trim()]
    .concat(Array.isArray(cidsSecundarios) ? cidsSecundarios.map(x => (typeof x === "object" ? (x.cid || x.codigo || "") : String(x || "")).toUpperCase().trim()) : []);

  const isEsqGlobal = /\b(?:esquerdo|esquerda|esq|membro\s+inferior\s+esquerdo|membro\s+superior\s+esquerdo|mie|mse)\b/i.test(combined);
  const isDirGlobal = /\b(?:direito|direita|dir|membro\s+inferior\s+direito|membro\s+superior\s+direito|mid|msd)\b/i.test(combined);

  function checkSides(patternStr) {
    const rx = new RegExp(`(?:${patternStr})[^\\.\\n\\r]{0,60}\\b(esquerd[oa]|esq|mse|mie|direit[oa]|dir|msd|mid|bilateral)\\b|\\b(esquerd[oa]|esq|mse|mie|direit[oa]|dir|msd|mid|bilateral)\\b[^\\.\\n\\r]{0,60}(?:${patternStr})`, "i");
    const m = combined.match(rx);
    if (m) {
      const s = (m[1] || m[2] || "").toLowerCase();
      if (s.includes("bilateral") || (s.includes("esq") && s.includes("dir"))) return ["esquerdo", "direito"];
      if (s.includes("esq") || s.includes("mse") || s.includes("mie")) return ["esquerdo"];
      if (s.includes("dir") || s.includes("msd") || s.includes("mid")) return ["direito"];
    }
    if (isEsqGlobal && !isDirGlobal) return ["esquerdo"];
    if (isDirGlobal && !isEsqGlobal) return ["direito"];
    if (isEsqGlobal && isDirGlobal) return ["esquerdo", "direito"];
    return ["direito"];
  }

  const regioes = [];

  // 1. Mão / Dedos / Síndrome do Túnel do Carpo / Quirodáctilos
  const hasMaoCid = cidsAll.some(c => c.startsWith("G56.0") || c.startsWith("M65.3") || c.startsWith("M18"));
  const hasMaoTxt = /\b(?:m[ãa]o|m[ãa]os|dedo|dedos|quirod[áa]ctilo|quirod[áa]ctilos|palmar|polegar|t[úu]nel\s+do\s+carpo|canal\s+c[áa]rpico|carpo|tinel|phalen|digita[çc][ãa]o|digitar|teclado|preens[ãa]o|gatilho)\b/i.test(combined);
  if (hasMaoCid || hasMaoTxt) {
    checkSides('m[ãa]o|m[ãa]os|dedo|dedos|punho|punhos|carpo|tinel|phalen|quirod[áa]ctilo|digita[çc][ãa]o|digitar').forEach(s => {
      const rName = s === "esquerdo" ? "mao_esquerda" : "mao_direita";
      if (!regioes.includes(rName)) regioes.push(rName);
    });
  }

  // 2. Cotovelo / Epicondilite
  const hasCotCid = cidsAll.some(c => c.startsWith("M77.0") || c.startsWith("M77.1") || c.startsWith("M77.2"));
  const hasCotTxt = /\b(?:cotovelo|epicondilite|epic[ôo]ndilo|cozen|mill)\b/i.test(combined);
  if (hasCotCid || hasCotTxt) {
    checkSides('cotovelo|epicondilite|epic[ôo]ndilo|cozen').forEach(s => {
      const rName = s === "esquerdo" ? "cotovelo_esquerdo" : "cotovelo_direito";
      if (!regioes.includes(rName)) regioes.push(rName);
    });
  }

  // 3. Ombro / Manguito rotador
  const hasOmbCid = cidsAll.some(c => c.startsWith("M75"));
  const hasOmbTxt = /\b(?:ombro|ombros|manguito|supraespinhal|supraespinhoso|bicipital|escapul[ao]r|neer|jobe|hawkins)\b/i.test(combined);
  if (hasOmbCid || hasOmbTxt) {
    checkSides('ombro|ombros|manguito|supraespinhal|supraespinhoso|bicipital|escapul[ao]r').forEach(s => {
      const rName = s === "esquerdo" ? "ombro_esquerdo" : "ombro_direito";
      if (!regioes.includes(rName)) regioes.push(rName);
    });
  }

  // 4. Antebraço / Punho (não-carpo / De Quervain)
  const hasAntCid = cidsAll.some(c => c.startsWith("M65.4"));
  const hasAntTxt = /\b(?:antebraco|antebra[çc]o|de\s+quervain|estil[oó]ide|estiloide)\b/i.test(combined);
  if (hasAntCid || hasAntTxt) {
    checkSides('antebraco|antebra[çc]o|de\s+quervain').forEach(s => {
      const rName = s === "esquerdo" ? "antebraco_esquerdo" : "antebraco_direito";
      if (!regioes.includes(rName)) regioes.push(rName);
    });
  }

  // 5. Coluna Lombar / Lombociatalgia
  const hasLomCid = cidsAll.some(c => c.startsWith("M54.4") || c.startsWith("M54.5") || c.startsWith("M51") || c.startsWith("M48") || c.startsWith("M43") || c.startsWith("M47"));
  const hasLomTxt = /\b(?:lombar|lombociatalgia|lumbago|dorsolombalgia|ci[áa]tico|ci[áa]tica|l4|l5|s1|paravertebral\s+lombar|las[èe]gue)\b/i.test(combined);
  if (hasLomCid || hasLomTxt) {
    if (!regioes.includes("lombar")) regioes.push("lombar");
  }

  // 6. Cervical
  const hasCerCid = cidsAll.some(c => c.startsWith("M54.2") || c.startsWith("M50") || c.startsWith("M53.0") || c.startsWith("M53.1"));
  const hasCerTxt = /\b(?:cervical|cervicobraquialgia|pesco[çc]o|trap[ée]zio|c5|c6|c7)\b/i.test(combined);
  if (hasCerCid || hasCerTxt) {
    if (!regioes.includes("cervical")) regioes.push("cervical");
  }

  // 7. Quadril
  const hasQuaCid = cidsAll.some(c => c.startsWith("M16") || c.startsWith("M70.6") || c.startsWith("M76.0"));
  const hasQuaTxt = /\b(?:quadril|coxartrose|coxofemoral|troc[âa]nter|bursite\s+trocant[ée]rica)\b/i.test(combined);
  if (hasQuaCid || hasQuaTxt) {
    if (!regioes.includes("quadril")) regioes.push("quadril");
  }

  // 8. Joelho
  const hasJoeCid = cidsAll.some(c => c.startsWith("M17") || c.startsWith("M22") || c.startsWith("M23"));
  const hasJoeTxt = /\b(?:joelho|gonartrose|menisco|patelar|ligamento\s+cruzado|lca)\b/i.test(combined);
  if (hasJoeCid || hasJoeTxt) {
    checkSides('joelho|menisco|patelar|gonartrose').forEach(s => {
      const rName = s === "esquerdo" ? "joelho_esquerdo" : "joelho_direito";
      if (!regioes.includes(rName)) regioes.push(rName);
    });
  }

  // 9. Tornozelo / Pé
  const hasTorCid = cidsAll.some(c => c.startsWith("M72.2") || c.startsWith("M76.6") || c.startsWith("M77.3"));
  const hasTorTxt = /\b(?:tornozelo|p[ée]|fascite\s+plantar|calc[âa]neo|aquileu)\b/i.test(combined);
  if (hasTorCid || hasTorTxt) {
    checkSides('tornozelo|p[ée]|fascite|calc[âa]neo').forEach(s => {
      const rName = s === "esquerdo" ? "tornozelo_esquerdo" : "tornozelo_direito";
      if (!regioes.includes(rName)) regioes.push(rName);
    });
  }

  if (regioes.length === 0) regioes.push("lombar");
  return regioes;
}

function detectarRegiaoOsteomuscular(cid, textoBruto, doencaMotivo, exameDesc, cidsSecundarios) {
  const all = detectarTodasRegioesOsteomusculares(cid, textoBruto, doencaMotivo, exameDesc, cidsSecundarios);
  return all[0] || "lombar";
}

function aplicarPreenchimentoIAResultado(dados) {
  if (!dados) return;
  if (!state.aux) state.aux = {};

  // Travar autoSave temporariamente durante o preenchimento em lote para evitar race conditions / wipes
  const prevAutoSaving = typeof __isAutoSaving !== "undefined" ? __isAutoSaving : false;
  __isAutoSaving = true;
  window.__isAutoSaving = true;
  window.__isBulkApplyingIA = true;

  try {
    // 1. Status do atendimento
    state.workflowStatus = "RASCUNHO";
    state.finalizado = false;

    // Helper para converter data para YYYY-MM-DD (compatível com input[type="date"])
    const toIsoDate = (dStr) => {
      if (!dStr) return "";
      const s = String(dStr).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
      if (m) {
        return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      }
      return s;
    };

    // Helper para formatar CPF
    const toFormattedCpf = (cStr) => {
      const clean = String(cStr || "").replace(/\D/g, "");
      if (clean.length === 11 && typeof formatCPF === "function") {
        return formatCPF(clean);
      }
      return cStr || "";
    };

    // Helper para normalizar unidade de tempo
    const toTempoUnidade = (uStr) => {
      const s = String(uStr || "").trim().toLowerCase();
      if (/^m/i.test(s)) return "Meses";
      if (/^d/i.test(s)) return "Dias";
      return "Anos";
    };

    // 2. Normalização de Dados Principais (preserva dados cadastrais oficiais do e-SISLA se já preenchidos e ignora placeholders da IA)
    const isPlaceholderVal = (v) => /^(?:0{11}|1{11}|000\.000\.000-00|000000|servidor[a]?\s+de\s+oliveira|servidor[a]?|paciente|m[ée]dico\s+assistente|n[ãa]o\s+informad[oa]|n\/a|-+)$/i.test(String(v || "").trim());

    const esislaNome = (state.nomePaciente || state.aux?.nomePaciente || $("nomePaciente")?.value || "").trim();
    const iaNome = !isPlaceholderVal(dados.nome_paciente) ? String(dados.nome_paciente || "").trim() : "";
    state.nomePaciente = esislaNome || iaNome || state.nomePaciente || "";

    const esislaCpf = (state.cpfPaciente || state.aux?.cpfPaciente || $("cpfPaciente")?.value || "").trim();
    const iaCpf = !isPlaceholderVal(dados.cpf_paciente) ? String(dados.cpf_paciente || "").trim() : "";
    state.cpfPaciente = esislaCpf ? toFormattedCpf(esislaCpf) : (iaCpf ? toFormattedCpf(iaCpf) : (state.cpfPaciente || ""));

    const esislaCargo = (state.cargo || state.aux?.cargo || $("cargo")?.value || "").trim();
    state.cargo = esislaCargo || dados.cargo || state.cargo || "";

    const esislaTempoCargo = (state.tempoCargo || state.aux?.tempoCargo || $("tempoCargo")?.value || "").trim();
    state.tempoCargo = esislaTempoCargo || ((dados.tempo_cargo !== undefined && dados.tempo_cargo !== null && String(dados.tempo_cargo).trim()) ? String(dados.tempo_cargo) : (state.tempoCargo || ""));

    const esislaTempoUnidade = (state.tempoUnidade || state.aux?.tempoUnidade || $("tempoUnidade")?.value || "").trim();
    state.tempoUnidade = esislaTempoUnidade ? toTempoUnidade(esislaTempoUnidade) : toTempoUnidade(dados.tempo_unidade || state.tempoUnidade);

    const esislaIdade = (state.idade || state.aux?.idade || $("idade")?.value || "").trim();
    state.idade = esislaIdade || ((dados.idade !== undefined && dados.idade !== null && String(dados.idade).trim()) ? String(dados.idade) : (state.idade || ""));

    const esislaSexo = (state.aux?.sexo || "").trim();
    const iaSexo = String(dados.sexo || "").trim();
    state.sexo = esislaSexo || iaSexo || state.sexo || "Feminino";

    const esislaReadaptado = (state.readaptado || state.aux?.readaptado || "").trim();
    const rawReadapTxt = String(dados.texto_bruto || dados.texto || $("txtPreenchimentoIABruto")?.value || $("ia2EscritaText")?.value || $("ia2GravacaoTranscricao")?.value || window.__ia2UltimoTextoProcessado || "");
    const dadosReadapSim = String(dados.readaptado || "").trim().toLowerCase() === "sim";
    const rawReadapSim = /\b(?:sou|é|e|está|esta|relatou\s+ser|servidora?|periciad[oa])\s+readaptad[oa]\b/i.test(rawReadapTxt) && !/\bn[ãa]o\s+(?:sou|é|e|ser|estar)?\s*readaptad[oa]\b/i.test(rawReadapTxt);
    if (esislaReadaptado.toLowerCase() === "sim" || dadosReadapSim || rawReadapSim) {
      state.readaptado = "Sim";
    } else {
      state.readaptado = esislaReadaptado || dados.readaptado || state.readaptado || "Não";
    }
    if (!state.aux) state.aux = {};
    state.aux.readaptado = state.readaptado;

    state.alteracaoMed = dados.alteracao_med || state.alteracaoMed || "Não";
    state.outrasDoencas = dados.outras_doencas || state.outrasDoencas || "Não";
    const parseBool = (v) => {
      if (typeof v === "boolean") return v;
      if (typeof v === "string") {
        const s = v.trim().toLowerCase();
        if (s === "true" || s === "sim" || s === "1") return true;
        if (s === "false" || s === "não" || s === "nao" || s === "0") return false;
      }
      return !!v;
    };

    const obsTerStr = String(dados.obs_terapias || dados.obsTerapias || "").toLowerCase();
    const rawTxtStrOrig = String(dados.texto_bruto || dados.texto || $("txtPreenchimentoIABruto")?.value || $("ia2EscritaText")?.value || $("ia2GravacaoTranscricao")?.value || window.__ia2UltimoTextoProcessado || "").toLowerCase();
    const rawTxtStr = rawTxtStrOrig
      .replace(/\d+[\.\)\-]\s*(?:faz|realiza)\s+psicoterapia\s+ou\s+fisioterapia\??\s*:?/gi, " ")
      .replace(/(?:faz|realiza)\s+psicoterapia\s+ou\s+fisioterapia\??\s*:?/gi, " ")
      .replace(/(?:faz|realiza)\s+fisioterapia\s+ou\s+psicoterapia\??\s*:?/gi, " ");

    // 1. Avaliar rawTxtStr (texto original do médico/paciente) de forma primária e soberana (suporta 1ª e 3ª pessoa, antes ou depois do termo)
    const rawTxtPos = rawTxtStr
      .replace(/\b(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|n[ãa]o\s+realiza|n[ãa]o\s+realizo|n[ãa]o\s+alegou|n[ãa]o\s+est[áa]\s+fazendo|n[ãa]o\s+estou\s+fazendo|n[ãa]o\s+t[áa]\s+fazendo|n[ãa]o\s+t[ôo]\s+fazendo|sem|nunca\s+fez|nunca\s+fiz|recusa|n[ãa]o\s+iniciou|n[ãa]o\s+iniciei|parou|parei|suspendeu|suspendi)\s+(?:de\s+)?(?:fazer\s+|realizar\s+)?(?:tratamento\s+de\s+|acompanhamento\s+de\s+|sess[õo]es\s+de\s+)?(?:fisioterapia|fisio|cinesioterapia|reabilita[çc][ãa]o\s+motora|fst|psicoterapia|psico|terapia\s+psicol[óo]gica|psic[oó]log[ao]|acompanhamento\s+psicol[óo]gico|pst)(?:\s+(?:e|ou|nem)\s+(?:fisioterapia|fisio|psicoterapia|psico))?\b/gi, " ");

    let afirmFisioRaw =
      /\b(?:iniciou|inicia|iniciando|iniciei|comecei|come[çc]ou|realiza|realizando|realizo|faz|fazendo|fa[çc]o|fiz|t[áa]\s+fazendo|est[áa]\s+fazendo|t[ôo]\s+fazendo|estou\s+fazendo|em|sess[õo]es\s+de|frequenta|frequentando|frequento|passo\s+(?:na|no|em|com)|passa\s+(?:na|no|em|com)|vou\s+(?:na|no|[àa])|vai\s+(?:na|no|[àa])|encaminhad[oa]\s+para|prescrit[oa]|indica[çc][ãa]o\s+de|mant[ée]m|mantenho)\s+(?:de\s+|as\s+|os\s+)?(?:tratamento\s+(?:de|com)\s+|acompanhamento\s+(?:de|em|com)\s+|sess[õo]es\s+de\s+)?(?:fisioterapia|fisioterapeuta|fisio|cinesioterapia|reabilita[çc][ãa]o\s+motora|fst)\b/i.test(rawTxtPos) ||
      /\b(?:fisioterapia|fisioterapeuta|fisio|cinesioterapia|fst)\s*[,:\-]?\s*(?:em\s+curso|motora|respirat[óo]ria|analg[ée]sica|p[ée]lvica|ortop[ée]dica|para\b|nas?\b|nos?\b|em\b|h[áa]\b|desde\b|com\b|pela\b|pelo\b|[0-9]+\s*(?:x|vez|vezes)|uma\s+vez|duas\s+vezes|tr[êe]s\s+vezes|quatro\s+vezes|semanal|quinzenal|mensal|por\s+semana|por\s+m[êe]s|ambulatorial|di[áa]ria|faz|fazendo|fa[çc]o|t[áa]\s+fazendo|est[áa]\s+fazendo|t[ôo]\s+fazendo|estou\s+fazendo|realiza|realizando|realizo|iniciou|iniciei|sim)\b/i.test(rawTxtPos) ||
      /\b(?:faz|fa[çc]o|em|realiza|realizo)\s+fisio\b/i.test(rawTxtPos);

    let negFisioRaw =
      /\b(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|n[ãa]o\s+realiza|n[ãa]o\s+realizo|n[ãa]o\s+alegou|n[ãa]o\s+est[áa]\s+fazendo|n[ãa]o\s+estou\s+fazendo|n[ãa]o\s+t[áa]\s+fazendo|n[ãa]o\s+t[ôo]\s+fazendo|sem|nunca\s+fez|nunca\s+fiz|recusa|n[ãa]o\s+iniciou|n[ãa]o\s+iniciei|parou|parei|suspendeu|suspendi)\s+(?:de\s+)?(?:fazer\s+|realizar\s+)?(?:tratamento\s+de\s+|acompanhamento\s+de\s+|sess[õo]es\s+de\s+)?(?:fisioterapia|fisio|cinesioterapia|reabilita[çc][ãa]o\s+motora|fst)\b/i.test(rawTxtStr) ||
      /\b(?:fisioterapia|fisio|cinesioterapia|reabilita[çc][ãa]o\s+motora|fst)\s*[,:\-]?\s*(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|n[ãa]o\s+realiza|n[ãa]o\s+realizo|n[ãa]o\s+alegou|n[ãa]o\s+est[áa]\s+fazendo|n[ãa]o\s+estou\s+fazendo|n[ãa]o\s+t[áa]\s+fazendo|n[ãa]o\s+t[ôo]\s+fazendo|sem\s+fazer|nunca\s+fez|nunca\s+fiz|recusa|n[ãa]o\s+iniciou|n[ãa]o\s+iniciei|parou|parei|suspendeu|suspendi|n[ãa]o)\b/i.test(rawTxtStr);

    let afirmPsicoRaw =
      /\b(?:iniciou|inicia|iniciando|iniciei|comecei|come[çc]ou|realiza|realizando|realizo|faz|fazendo|fa[çc]o|fiz|t[áa]\s+fazendo|est[áa]\s+fazendo|t[ôo]\s+fazendo|estou\s+fazendo|em|sess[õo]es\s+de|frequenta|frequentando|frequento|passo\s+(?:na|no|em|com)|passa\s+(?:na|no|em|com)|vou\s+(?:na|no|[àa])|vai\s+(?:na|no|[àa])|encaminhad[oa]\s+para|prescrit[oa]|indica[çc][ãa]o\s+de|mant[ée]m|mantenho)\s+(?:de\s+)?(?:tratamento\s+de\s+|acompanhamento\s+de\s+|sess[õo]es\s+de\s+)?(?:psicoterapia|psico|terapia\s+psicol[óo]gica|psic[oó]log[ao]|acompanhamento\s+psicol[óo]gico|pst)\b/i.test(rawTxtPos) ||
      /\b(?:psicoterapia|psico|terapia\s+psicol[óo]gica|psic[oó]log[ao]|acompanhamento\s+psicol[óo]gico|pst)\s*[,:\-]?\s*(?:em\s+curso|para\b|h[áa]\b|desde\b|com\b|pela\b|pelo\b|semanal|quinzenal|mensal|por\s+semana|por\s+m[êe]s|[0-9]+\s*(?:x|vez|vezes)|uma\s+vez|duas\s+vezes|tr[êe]s\s+vezes|ambulatorial|faz|fazendo|fa[çc]o|t[áa]\s+fazendo|est[áa]\s+fazendo|t[ôo]\s+fazendo|estou\s+fazendo|realiza|realizando|realizo|iniciou|iniciei|sim)\b/i.test(rawTxtPos) ||
      /\b(?:faz|fa[çc]o|em|realiza|realizo)\s+psico\b/i.test(rawTxtPos);

    let negPsicoRaw =
      /\b(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|n[ãa]o\s+realiza|n[ãa]o\s+realizo|n[ãa]o\s+alegou|n[ãa]o\s+est[áa]\s+fazendo|n[ãa]o\s+estou\s+fazendo|n[ãa]o\s+t[áa]\s+fazendo|n[ãa]o\s+t[ôo]\s+fazendo|sem|nunca\s+fez|nunca\s+fiz|recusa|n[ãa]o\s+iniciou|n[ãa]o\s+iniciei|parou|parei|suspendeu|suspendi)\s+(?:de\s+)?(?:fazer\s+|realizar\s+)?(?:tratamento\s+de\s+|acompanhamento\s+de\s+|sess[õo]es\s+de\s+)?(?:psicoterapia|psico|psic[oó]log[ao]|terapia\s+psicol[óo]gica|acompanhamento\s+psicol[óo]gico|pst)\b/i.test(rawTxtStr) ||
      /\b(?:psicoterapia|psico|psic[oó]log[ao]|terapia\s+psicol[óo]gica|acompanhamento\s+psicol[óo]gico|pst)\s*[,:\-]?\s*(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|n[ãa]o\s+realiza|n[ãa]o\s+realizo|n[ãa]o\s+alegou|n[ãa]o\s+est[áa]\s+fazendo|n[ãa]o\s+estou\s+fazendo|n[ãa]o\s+t[áa]\s+fazendo|n[ãa]o\s+t[ôo]\s+fazendo|sem\s+fazer|nunca\s+fez|nunca\s+fiz|recusa|n[ãa]o\s+iniciou|n[ãa]o\s+iniciei|parou|parei|suspendeu|suspendi|n[ãa]o)\b/i.test(rawTxtStr);

    if (/\b(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|sem)\s+(?:fazer\s+|realizar\s+)?(?:fisioterapia|fisio)\s+(?:e|ou|nem)\s+(?:psicoterapia|psico)\b|\b(?:nega|nego|n[ãa]o\s+faz|n[ãa]o\s+fa[çc]o|sem)\s+(?:fazer\s+|realizar\s+)?(?:psicoterapia|psico)\s+(?:e|ou|nem)\s+(?:fisioterapia|fisio)\b/i.test(rawTxtStr)) {
      negFisioRaw = true;
      negPsicoRaw = true;
      afirmFisioRaw = false;
      afirmPsicoRaw = false;
    }

    let fisio;
    if (negFisioRaw && !afirmFisioRaw) {
      fisio = false;
    } else if (afirmFisioRaw) {
      fisio = true;
    } else if (dados.fisioterapia !== undefined && dados.fisioterapia !== null) {
      fisio = parseBool(dados.fisioterapia);
    } else {
      fisio = /\b(?:realiza|faz|em)\s+fisioterapia\b/i.test(obsTerStr) && !/\b(?:nega|n[ãa]o\s+faz|n[ãa]o\s+alegou)\b/i.test(obsTerStr);
    }

    let psico;
    if (negPsicoRaw && !afirmPsicoRaw) {
      psico = false;
    } else if (afirmPsicoRaw) {
      psico = true;
    } else if (dados.psicoterapia !== undefined && dados.psicoterapia !== null) {
      psico = parseBool(dados.psicoterapia);
    } else {
      psico = /\b(?:realiza|faz|em)\s+psicoterapia\b/i.test(obsTerStr) && !/\b(?:nega|n[ãa]o\s+faz|n[ãa]o\s+alegou)\b/i.test(obsTerStr);
    }

    state.psicoterapia = !!psico;
    state.fisioterapia = !!fisio;
    if (!state.aux) state.aux = {};
    state.aux.psicoterapia = !!psico;
    state.aux.fisioterapia = !!fisio;

    let obsTerapiasFinal = String(dados.obs_terapias || dados.obsTerapias || "").trim();
    if (state.fisioterapia && !state.psicoterapia) {
      if (!obsTerapiasFinal || /realiza\s+psicoterapia/i.test(obsTerapiasFinal) || /n[ãa]o\s+alegou\s+realizar\s+fisioterapia/i.test(obsTerapiasFinal)) {
        obsTerapiasFinal = "Realiza fisioterapia. Não realiza psicoterapia.";
      }
    } else if (state.psicoterapia && !state.fisioterapia) {
      if (!obsTerapiasFinal || /realiza\s+fisioterapia/i.test(obsTerapiasFinal) || /n[ãa]o\s+alegou\s+realizar\s+psicoterapia/i.test(obsTerapiasFinal)) {
        obsTerapiasFinal = "Realiza psicoterapia. Não realiza fisioterapia.";
      }
    } else if (state.fisioterapia && state.psicoterapia) {
      if (!obsTerapiasFinal || /n[ãa]o\s+alegou/i.test(obsTerapiasFinal)) {
        obsTerapiasFinal = "Realiza psicoterapia e fisioterapia em acompanhamento multidisciplinar.";
      }
    } else {
      if (!obsTerapiasFinal || /\brealiza\s+(?:fisioterapia|psicoterapia)\b/i.test(obsTerapiasFinal)) {
        obsTerapiasFinal = "Não realiza psicoterapia ou fisioterapia no momento.";
      }
    }
    dados.obs_terapias = obsTerapiasFinal;

    const doencaParaPreencher = (dados.doenca_motivo || dados.doencaMotivo || state.doencaMotivo || state.aux?.doencaMotivo || "").trim();
    if (doencaParaPreencher) {
      state.doencaMotivo = doencaParaPreencher;
      if (!state.aux) state.aux = {};
      state.aux.doencaMotivo = doencaParaPreencher;
    }

    const inicioTratParaPreencher = (dados.inicio_tratamento || dados.inicioTratamento || state.inicioTratamento || state.aux?.inicioTratamento || "2026").trim();
    state.inicioTratamento = inicioTratParaPreencher;
    if (!state.aux) state.aux = {};
    state.aux.inicioTratamento = inicioTratParaPreencher;

    const freqConsParaPreencher = (dados.freq_consultas || dados.freqConsultas || state.freqConsultas || state.aux?.freqConsultas || "Mensal").trim();
    state.freqConsultas = freqConsParaPreencher;
    if (!state.aux) state.aux = {};
    state.aux.freqConsultas = freqConsParaPreencher;

    const sintomasParaPreencher = (dados.sintomas_limitacao || dados.sintomasLimitacao || state.sintomasLimitacao || state.aux?.sintomasLimitacao || dados.desc_limitacao || "").trim();
    state.sintomasLimitacao = sintomasParaPreencher;
    if (!state.aux) state.aux = {};
    state.aux.sintomasLimitacao = sintomasParaPreencher;

    const PADRAO_NEGA_ANTECEDENTES = "Nega antecedentes mórbidos relevantes, cirurgias prévias, neoplasias ou hábitos tabágicos e etilistas.";
    let antParaPreencher = (
      dados.historico_pregresso ||
      dados.historicoPregresso ||
      dados.antecedentes ||
      dados.antecedentes_morbidos ||
      state.historicoPregresso ||
      state.aux?.historicoPregresso ||
      ""
    ).trim();

    // Se houver condições/comorbidades em tratamento mas o antecedente veio vazio ou com a negativa genérica
    const hasConds = Array.isArray(dados.conditions) && dados.conditions.length > 0;
    if (hasConds && (!antParaPreencher || antParaPreencher === PADRAO_NEGA_ANTECEDENTES || antParaPreencher.startsWith("Nega antecedentes") || antParaPreencher.length < 25)) {
      if (typeof gerarNarrativaAntecedentesMelhoriaContinua === "function") {
        antParaPreencher = gerarNarrativaAntecedentesMelhoriaContinua(state, dados);
      } else {
        const condsStr = dados.conditions.map(c => `${c.nome || c.doenca}${c.tratamento ? ` em uso de ${c.tratamento}` : ""}`).join("; ");
        antParaPreencher = `Refere histórico de comorbidades: ${condsStr}. Nega demais antecedentes mórbidos relevantes, cirurgias prévias e neoplasias.`;
      }
    } else if (!antParaPreencher || /^(?:nega\.?|n[ãa]o\s+refere\.?|nada\s+consta\.?|sem\s+antecedentes.*|nenhum.*|-)$/i.test(antParaPreencher) || antParaPreencher.length < 10) {
      if (dados.is_acompanhante || String(dados.cid || state.cid).toUpperCase().startsWith("Z76")) {
        antParaPreencher = "Nega comorbidades próprias, cirurgias prévias e neoplasias.";
      } else {
        antParaPreencher = PADRAO_NEGA_ANTECEDENTES;
      }
    }

    state.historicoPregresso = antParaPreencher;
    if (!state.aux) state.aux = {};
    state.aux.historicoPregresso = antParaPreencher;
    state.descLimitacao = dados.desc_limitacao || state.descLimitacao || "";
    state.atividadesComprometidas = dados.atividades_comprometidas || state.atividadesComprometidas || "";

    const cidPrevioTela = String(state.cid || state.aux?.cid || $("agilCid")?.value || $("cid")?.value || "").trim().toUpperCase();
    const isVincTrava = typeof hasFichaVinculada === "function" && hasFichaVinculada() && state.aux?.travaVinculoAtiva !== false;
    const cidVinc = String(state.aux?.dadosFichaVinculada?.cid || "").trim().toUpperCase();
    const cidAncoraPrimario = (isVincTrava && cidVinc) ? cidVinc : cidPrevioTela;
    const iaCidRetornado = String(dados.cid || "").trim().toUpperCase();

    if (cidAncoraPrimario) {
      state.cid = cidAncoraPrimario;
    } else {
      state.cid = iaCidRetornado || state.cid || "";
    }

    // CIDs secundários estruturados e integrados (se IA sugeriu outro CID diferente do primário âncora, entra como secundário correlacionado)
    let rawSecList = Array.isArray(state.cidsSecundarios) ? [...state.cidsSecundarios] : [];
    const _pushSecUnique = (codeRaw, descRaw) => {
      let c = String(codeRaw || "").trim().toUpperCase();
      if (!c) return;
      if (c.length === 4 && !c.includes(".")) c = `${c.slice(0, 3)}.${c.slice(3)}`;
      const pNorm = (state.cid || "").toUpperCase().replace(".", "");
      const cNorm = c.replace(".", "");
      if (cNorm === pNorm) return;
      if (!rawSecList.some(item => (item.cid || "").toUpperCase().replace(".", "") === cNorm)) {
        const f = typeof findCID === "function" ? findCID(c) : null;
        rawSecList.push({ cid: c, descricao: descRaw || (f ? f.n : "") });
      }
    };
    if (cidAncoraPrimario && iaCidRetornado && iaCidRetornado.replace(".", "") !== cidAncoraPrimario.replace(".", "")) {
      _pushSecUnique(iaCidRetornado, dados.cid_descricao || "");
    }
    if (Array.isArray(dados.cidsSecundarios) && dados.cidsSecundarios.length > 0) {
      dados.cidsSecundarios.forEach(item => {
        _pushSecUnique(
          typeof item === "object" ? (item.cid || item.codigo || "") : String(item || ""),
          typeof item === "object" ? (item.descricao || item.nome || "") : ""
        );
      });
    } else if (Array.isArray(dados.cids_secundarios) && dados.cids_secundarios.length > 0) {
      dados.cids_secundarios.forEach(code => _pushSecUnique(code, ""));
    }

    // Fallback por regex no texto bruto para garantir que NENHUM CID informado fique de fora
    const rawTxtInput = dados.texto_bruto || dados.texto || $("txtPreenchimentoIABruto")?.value || $("ia2EscritaText")?.value || $("ia2GravacaoTranscricao")?.value || window.__ia2UltimoTextoProcessado || "";
    if (rawTxtInput) {
      const allFoundCids = rawTxtInput.match(/\b([A-Z]\d{2}(?:\.\d{1,2})?)\b/gi) || [];
      const primaryCidNorm = (state.cid || "").toUpperCase().replace(".", "");
      allFoundCids.forEach(found => {
        let fCode = found.toUpperCase();
        if (fCode.length === 4 && !fCode.includes(".")) {
          fCode = `${fCode.slice(0, 3)}.${fCode.slice(3)}`;
        }
        const fNorm = fCode.replace(".", "");
        if (fNorm !== primaryCidNorm && !rawSecList.some(item => (item.cid || "").toUpperCase().replace(".", "") === fNorm)) {
          const fInfo = typeof findCID === "function" ? findCID(fCode) : null;
          rawSecList.push({ cid: fCode, descricao: fInfo ? fInfo.n : "" });
        }
      });
    }

    state.cidsSecundarios = rawSecList;
    if (!state.aux) state.aux = {};
    state.aux.cidsSecundarios = rawSecList;

    state.exameFisicoTipo = dados.exame_fisico_tipo || state.exameFisicoTipo || "Outros";
    if (state.exameFisicoTipo === "Exame Mental") {
      state.exameMentalResultado = dados.exame_mental_resultado || dados.outros_resultado || state.exameMentalResultado || "";
    } else {
      state.exameMentalResultado = "";
    }
    state.exameFisicoDescricao = dados.exame_fisico_descricao || state.exameFisicoDescricao || "";

    // Higienização e sanitização dos Sinais Vitais (evitar que inputs type="number" rejeitem strings com unidades ou texto)
    let sist = "";
    let diast = "";
    let pulsoVal = "";
    let altVal = "";
    let pesoVal = "";

    const rawSistStr = String(dados.pressao_sistolica || "").trim();
    const rawDiastStr = String(dados.pressao_diastolica || "").trim();

    // 1. Prefixo explícito de PA (ex: PA: 135/85, P.A. 120x80, Pressão Arterial: 140/90, Pressão: 130 por 80)
    const mPref = rawTxtInput.match(/\b(?:PA|P\.A\.|Press[ãa]o\s+Arterial|Press[ãa]o)[:\s=de]*([89]\d|1\d{2}|2[0-5]\d)\s*(?:[/xX\*\-]|por)\s*([4-9]\d|1[0-4]\d)\b/i);
    if (mPref) {
      sist = mPref[1];
      diast = mPref[2];
    } else {
      // 2. Notação em cmHg (ex: PA 12x8, PA 13/8, PA 14x9)
      const mCm = rawTxtInput.match(/\b(?:PA|P\.A\.|Press[ãa]o\s+Arterial|Press[ãa]o)[:\s=de]*([89]|1\d|2[0-5])\s*(?:[/xX\*\-]|por)\s*([4-9]|1[0-4])\b/i);
      if (mCm) {
        sist = String(parseInt(mCm[1], 10) * 10);
        diast = String(parseInt(mCm[2], 10) * 10);
      } else {
        // 3. Sufixo mmHg no texto bruto (ex: 135/85 mmHg)
        const mMmhg = rawTxtInput.match(/\b([89]\d|1\d{2}|2[0-5]\d)\s*(?:[/xX\*\-]|por)\s*([4-9]\d|1[0-4]\d)\s*mmHg\b/i);
        if (mMmhg) {
          sist = mMmhg[1];
          diast = mMmhg[2];
        } else {
          // 4. Validar valores vindos do backend
          const mBoth = (rawSistStr + " " + rawDiastStr).match(/([89]\d|1\d{2}|2[0-5]\d)\s*[/xX\*\-por\s]+\s*([4-9]\d|1[0-4]\d)/i);
          if (mBoth) {
            sist = mBoth[1];
            diast = mBoth[2];
          } else {
            const mS = rawSistStr.match(/\b([89]\d|1\d{2}|2[0-5]\d)\b/);
            const mD = rawDiastStr.match(/\b([4-9]\d|1[0-4]\d)\b/);
            if (mS && mD) {
              sist = mS[1];
              diast = mD[1];
            } else {
              sist = state.pressaoSistolica || "120";
              diast = state.pressaoDiastolica || "80";
            }
          }
        }
      }
    }

    const rawPulsoStr = String(dados.pulso || "").trim();
    const mPulso = rawTxtInput.match(/\b(?:Pulso|FC|Freq[uü][êe]ncia\s+Card[íi]aca)[:\s=de]*([4-9]\d|1\d{2})\b/i)
      || rawTxtInput.match(/\b([4-9]\d|1\d{2})\s*bpm\b/i)
      || rawPulsoStr.match(/\b([4-9]\d|1\d{2})\b/);
    pulsoVal = mPulso ? mPulso[1] : (state.pulso || "80");

    const rawAltStr = String(dados.altura || "").trim();
    let mAlt = null;
    if (rawAltStr && rawAltStr !== "0" && rawAltStr !== "00" && !rawAltStr.toLowerCase().includes("não")) {
      mAlt = rawAltStr.match(/\d[,\.]\d{1,2}/);
    }
    if (!mAlt) {
      mAlt = rawTxtInput.match(/\b(?:altura|alt)[:\s]*(\d[,\.]\d{1,2})\s*m?\b/i)
        || rawTxtInput.match(/\b(\d[,\.]\d{2})\s*m\b/i);
    }
    if (mAlt) {
      altVal = (mAlt[1] || mAlt[0]).replace(",", ".");
    } else {
      altVal = "00";
    }

    const rawPesoStr = String(dados.peso || "").trim();
    let mPeso = null;
    if (rawPesoStr && rawPesoStr !== "0" && rawPesoStr !== "00" && !rawPesoStr.toLowerCase().includes("não")) {
      mPeso = rawPesoStr.match(/\d{2,3}(?:[,\.]\d{1,2})?/);
    }
    if (!mPeso) {
      mPeso = rawTxtInput.match(/\b(?:peso)[:\s]*(\d{2,3}(?:[,\.]\d{1,2})?)\s*(?:kg)?\b/i)
        || rawTxtInput.match(/\b(\d{2,3}(?:[,\.]\d{1,2})?)\s*kg\b/i);
    }
    if (mPeso) {
      let pStr = (mPeso[1] || mPeso[0]).replace(",", ".");
      let fPeso = parseFloat(pStr);
      if (!isNaN(fPeso) && fPeso > 0) {
        if (fPeso >= 300 && fPeso <= 2500) fPeso = fPeso / 10.0;
        if (fPeso <= 250) {
          pesoVal = fPeso % 1 === 0 ? String(Math.round(fPeso)) : String(fPeso.toFixed(1));
        } else {
          pesoVal = "00";
        }
      } else {
        pesoVal = "00";
      }
    } else {
      pesoVal = "00";
    }

    state.pressaoSistolica = sist || "120";
    state.pressaoDiastolica = diast || "80";
    state.pulso = pulsoVal || "80";
    state.altura = altVal || "00";
    state.peso = pesoVal || "00";

    state.aux.pressaoSistolica = state.pressaoSistolica;
    state.aux.pressaoDiastolica = state.pressaoDiastolica;
    state.aux.pulso = state.pulso;
    state.aux.altura = state.altura;
    state.aux.peso = state.peso;

    // Extração determinística complementar para Dados do Atestado do Médico Assistente & Prazos
    const extAtestado = typeof extrairDadosAtestadoTextoBrutoJS === "function" ? extrairDadosAtestadoTextoBrutoJS(rawTxtInput) : {};
    if (!state.tempoCargo && extAtestado.tempoCargo) {
      state.tempoCargo = String(extAtestado.tempoCargo);
      state.tempoUnidade = toTempoUnidade(extAtestado.tempoUnidade || state.tempoUnidade);
    }

    const extDocDate = extAtestado.dataDocumentoIso || extAtestado.data_documento || "";
    const extExpDate = extAtestado.dataExpedicaoIso || extAtestado.dataExpedicaoBr || extAtestado.data_expedicao || "";
    const extCrmCro = extAtestado.crmCro || extAtestado.crm_cro || "";
    const extNomeMed = extAtestado.nomeMedico || extAtestado.nome_medico_assistente || "";
    const extDiasRaw = extAtestado.diasSolicitados ?? extAtestado.dias_solicitados ?? "";

    const isoDoc = toIsoDate(dados.data_documento || extDocDate || state.dataDocumento || state.aux?.dataDocumento || $("dataDocumento")?.value || $("agilDataDocumento")?.value || "");
    const rawExpVal = dados.data_expedicao_iso || dados.data_expedicao || dados.dataExpedicaoIso || dados.dataExpedicao || extExpDate || state.dataExpedicao || state.aux?.dataExpedicaoIso || state.aux?.dataExpedicao || $("dataExpedicao")?.value || $("agilDataExpedicao")?.value || "";
    const isoExp = toIsoDate(rawExpVal);
    const brExp = dados.data_expedicao_br || (isoExp && /^\d{4}-\d{2}-\d{2}$/.test(isoExp) ? isoExp.split("-").reverse().join("/") : rawExpVal);
    const isoNasc = toIsoDate(dados.data_nascimento) || state.aux?.dataNascimento || "";
    const isoAltMed = state.alteracaoMed === "Sim" ? (toIsoDate(dados.data_alteracao_med) || state.aux?.dataAlteracaoMed || "") : "";

    const iaCrmCro = !isPlaceholderVal(dados.crm_cro) ? String(dados.crm_cro || "").trim() : "";
    const iaNomeMed = !isPlaceholderVal(dados.nome_medico_assistente) ? String(dados.nome_medico_assistente || "").trim() : "";
    const crmCroVal = String(iaCrmCro || extCrmCro || state.crmCro || state.aux?.crmCro || $("crmCro")?.value || $("agilCrmCro")?.value || "").trim();
    const nomeMedAssistVal = String(iaNomeMed || extNomeMed || state.aux?.nomeMedicoAssistente || state.aux?.medicoAssistenteNome || "").trim();

    const diasBackend = String(dados.dias_solicitados ?? "").trim().replace(/\D/g, "");
    const diasExt = String(extDiasRaw).trim().replace(/\D/g, "");
    const diasState = String(state.diasSolicitados || state.aux?.diasSolicitados || $("diasSolicitados")?.value || $("agilDiasSolicitados")?.value || "").trim().replace(/\D/g, "");
    let diasSolVal = "";
    if (diasExt && parseInt(diasExt, 10) > 0 && (!diasBackend || diasBackend === "1") && parseInt(diasExt, 10) > 1) {
      diasSolVal = diasExt;
    } else if (diasBackend && parseInt(diasBackend, 10) > 0) {
      diasSolVal = diasBackend;
    } else if (diasExt && parseInt(diasExt, 10) > 0) {
      diasSolVal = diasExt;
    } else if (diasState && parseInt(diasState, 10) > 0) {
      diasSolVal = diasState;
    }

    let calcRetroDias = (dados.retroacao_dias !== undefined && dados.retroacao_dias !== null) ? Number(dados.retroacao_dias) : null;
    if (calcRetroDias === null && isoDoc && isoExp && /^\d{4}-\d{2}-\d{2}$/.test(isoDoc) && /^\d{4}-\d{2}-\d{2}$/.test(isoExp)) {
      const dtD = new Date(isoDoc + "T12:00:00");
      const dtE = new Date(isoExp + "T12:00:00");
      if (!isNaN(dtD.getTime()) && !isNaN(dtE.getTime())) {
        calcRetroDias = Math.round((dtE - dtD) / (1000 * 60 * 60 * 24));
      }
    }
    const isRetroInv = (calcRetroDias !== null && !isNaN(calcRetroDias))
      ? Boolean(dados.retroacao_invalida || calcRetroDias > 3)
      : Boolean(dados.retroacao_invalida || state.aux?.retroacaoInvalida || state.retroacaoInvalida);
    state.retroacaoInvalida = isRetroInv;
    if (!state.aux) state.aux = {};
    state.aux.retroacaoInvalida = isRetroInv;
    if (calcRetroDias !== null && !isNaN(calcRetroDias)) {
      state.retroacaoDias = calcRetroDias;
      state.aux.retroacaoDias = calcRetroDias;
    }

    state.limitacaoFuncional = isRetroInv ? "Sim" : (dados.limitacao_funcional || state.limitacaoFuncional || "Sim");
    state.limitacaoRol = isRetroInv ? "Sim" : (dados.limitacao_rol || state.limitacaoRol || "Sim");
    state.capacidade = dados.capacidade || state.capacidade || "Capacidade laborativa parcial e temporariamente prejudicada";
    state.parecer = isRetroInv ? "CONTRÁRIO" : (dados.parecer || state.parecer || "FAVORÁVEL");
    if (isRetroInv) {
      state.parecerManualOverride = "CONTRÁRIO";
      state.aux._retroacaoAplicadaAutomaticamente = true;
    }
    const justDaIA = String(dados.justificativa || "").trim();
    if (justDaIA && typeof isTextoJustificativaRetroacao === "function" && !isTextoJustificativaRetroacao(justDaIA)) {
      state.aux._preRetroJustificativa = justDaIA;
      state.aux._preRetroParecer = (dados.parecer && String(dados.parecer).toUpperCase() !== "CONTRÁRIO") ? dados.parecer : "FAVORÁVEL";
    }
    state.justificativa = dados.justificativa || state.justificativa || "";

    // Subtipo e Resultado do Exame Físico "Outros"
    const parecerFavoravel = String(state.parecer).toUpperCase().includes("FAVOR") || isRetroInv;
    let subtipoOutros = state.exameFisicoTipo === "Outros" ? (dados.outros_subtipo || state.outrosSubtipo || "Exame Físico Geral") : "";
    if (subtipoOutros && (subtipoOutros.toLowerCase() === "outros" || subtipoOutros.toLowerCase() === "none")) {
      subtipoOutros = "Exame Físico Geral";
    }
    const resultadoOutros = dados.outros_resultado || state.outrosResultado || (parecerFavoravel ? "Alterado" : "Normal");
    state.outrosSubtipo = subtipoOutros;
    state.outrosResultado = resultadoOutros;

    // Medicações e Condições
    if (Array.isArray(dados.medications)) {
      state.medications = dados.medications.map(m => ({
        medicamento: m.medicamento || "",
        dosagem: m.dosagem || "",
        frequencia: m.frequencia || "",
        observacao: m.observacao || ""
      }));
    }
    if (Array.isArray(dados.conditions)) {
      state.conditions = dados.conditions.map(c => ({
        nome: c.nome || "",
        tratamento: c.tratamento || ""
      }));
    }

    const obsDocsVal = (dados.obs_documentos || state.aux?.obsDocumentos || $("obsDocumentos")?.value || "").trim();
    const altClinExamesVal = (dados.alteracoes_clinicas_exames || state.alteracoesClinicasExames || state.aux?.alteracoesClinicasExames || "").trim();

    state.crmCro = crmCroVal;
    state.dataDocumento = isoDoc;
    state.dataExpedicao = isoExp;
    state.diasSolicitados = diasSolVal;
    state.alteracoesClinicasExames = altClinExamesVal;
    const diasConcedidosVal = state.parecer === "CONTRÁRIO" ? "0" : (diasSolVal || state.aux?.diasConcedidos || "");

    // 3. Atualizar state.aux completo
    Object.assign(state.aux, {
      nomePaciente: state.nomePaciente,
      cpfPaciente: state.cpfPaciente,
      rgPaciente: dados.rg_paciente || state.aux?.rgPaciente || state.aux?.rg || "",
      dataNascimento: isoNasc,
      cargo: state.cargo,
      tempoCargo: state.tempoCargo,
      tempoUnidade: state.tempoUnidade,
      idade: state.idade,
      sexo: state.sexo,
      readaptado: state.readaptado,
      atividadesReadaptado: dados.atividades_readaptado || state.aux?.atividadesReadaptado || "",
      doencaMotivo: doencaParaPreencher || dados.doenca_motivo || "",
      inicioTratamento: state.inicioTratamento,
      freqConsultas: state.freqConsultas,
      sintomasLimitacao: state.sintomasLimitacao,
      alteracaoMed: state.alteracaoMed,
      dataAlteracaoMed: isoAltMed,
      obsAlteracaoMed: dados.obs_alteracao_med || state.aux?.obsAlteracaoMed || "",
      psicoterapia: state.psicoterapia,
      fisioterapia: state.fisioterapia,
      obsTerapias: obsTerapiasFinal,
      outrasDoencas: state.outrasDoencas,
      historicoPregresso: state.historicoPregresso,
      cid: state.cid,
      crmCro: crmCroVal,
      nomeMedicoAssistente: nomeMedAssistVal,
      medicoAssistenteNome: nomeMedAssistVal,
      dataDocumento: isoDoc,
      dataExpedicao: brExp || isoExp,
      dataExpedicaoIso: isoExp,
      diasSolicitados: diasSolVal,
      diasConcedidos: diasConcedidosVal,
      obsDocumentos: obsDocsVal,
      alteracoesClinicasExames: altClinExamesVal,
      exameFisicoTipo: state.exameFisicoTipo,
      exameMentalResultado: state.exameMentalResultado,
      exameFisicoDescricao: state.exameFisicoDescricao,
      outrosSubtipo: state.outrosSubtipo,
      areaExameClinico: state.outrosSubtipo,
      outrosResultado: state.outrosResultado,
      resultadoAvaliacao: state.outrosResultado,
      pressaoSistolica: state.pressaoSistolica,
      pressaoDiastolica: state.pressaoDiastolica,
      pulso: state.pulso,
      altura: state.altura || "",
      peso: state.peso || "",
      limitacaoFuncional: state.limitacaoFuncional,
      limitacaoRol: state.limitacaoRol,
      descLimitacao: dados.desc_limitacao || state.descLimitacao || "",
      atividadesComprometidas: dados.atividades_comprometidas || state.atividadesComprometidas || "",
      capacidade: state.capacidade,
      parecer: state.parecer,
      justificativa: state.justificativa
    });
    if (calcRetroDias !== null && !isNaN(calcRetroDias)) {
      state.aux.retroacaoDias = calcRetroDias;
      state.aux.retroacaoInvalida = isRetroInv;
      if (dados.retroacao_motivo) state.aux.retroacaoMotivo = dados.retroacao_motivo;
    }

    // 4. Atualizar Quesitos (se retroação inválida, manter Sim, Sim, Sim)
    if (typeof QuesitoService !== "undefined") {
      if (isRetroInv) {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, "Sim");
        QuesitoService.set(2, "Sim");
        state.quesitos = QuesitoService.get();
      } else if (Array.isArray(dados.quesitos)) {
        const hasCidNow = Boolean(String(dados.cid || state.cid || "").trim());
        dados.quesitos.forEach((q, idx) => {
          const resp = (idx === 0 && hasCidNow) ? "Sim" : (q.resposta || "Sim");
          QuesitoService.set(idx, resp);
        });
        state.quesitos = QuesitoService.get();
      }
    }

    // 5. Preencher DOM diretamente (sem disparar eventos reativos intermediários)
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) {
        el.value = val;
      }
    };
    const setCheck = (id, checked) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!checked;
    };
    const setRadioDirect = (name, val) => {
      document.querySelectorAll(`input[name="${name}"]`).forEach(r => {
        r.checked = (r.value === val);
      });
    };

    // Bloco 1 - Identificação
    setVal("nomePaciente", state.nomePaciente);
    setVal("agilNomePaciente", state.nomePaciente);
    setVal("cpfPaciente", state.cpfPaciente);
    setVal("agilCpfPaciente", state.cpfPaciente);
    setVal("cargo", state.cargo);
    setVal("agilCargo", state.cargo);
    setVal("tempoCargo", state.tempoCargo);
    setVal("agilTempoCargo", state.tempoCargo);
    setVal("tempoUnidade", state.tempoUnidade);
    setVal("agilTempoUnidade", state.tempoUnidade);
    setVal("idade", state.idade);
    setVal("agilIdade", state.idade);
    setRadioDirect("readaptado", state.readaptado);
    setRadioDirect("agilReadaptado", state.readaptado);
    if (typeof syncAgilReadaptado === "function") syncAgilReadaptado(state.readaptado);
    const ativReadapVal = state.readaptado === "Sim" ? String(dados.atividades_readaptado || state.aux?.atividadesReadaptado || "").trim() : "";
    setVal("atividadesReadaptado", ativReadapVal);
    setVal("agilAtividadesReadaptado", ativReadapVal);

    // Bloco 2 - Queixa e Antecedentes: Qual a doença está tratando que motivou o afastamento?
    if (doencaParaPreencher) {
      setVal("doencaMotivo", doencaParaPreencher);
      setVal("agilDoencaMotivo", doencaParaPreencher);
    }
    if (inicioTratParaPreencher) {
      setVal("inicioTratamento", inicioTratParaPreencher);
      setVal("agilInicioTratamento", inicioTratParaPreencher);
    }
    if (freqConsParaPreencher) {
      setVal("freqConsultas", freqConsParaPreencher);
      setVal("agilFreqConsultas", freqConsParaPreencher);
    }
    if (sintomasParaPreencher) {
      setVal("sintomasLimitacao", sintomasParaPreencher);
      setVal("agilSintomasLimitacao", sintomasParaPreencher);
    }
    setRadioDirect("alteracaoMed", state.alteracaoMed);
    setRadioDirect("agilAlteracaoMed", state.alteracaoMed);
    if ($("alteracaoPanel")) $("alteracaoPanel").classList.toggle("hidden", state.alteracaoMed !== "Sim");
    if ($("agilAlteracaoPanel")) $("agilAlteracaoPanel").classList.toggle("hidden", state.alteracaoMed !== "Sim");
    setVal("dataAlteracaoMed", isoAltMed);
    setVal("agilDataAlteracaoMed", isoAltMed);
    const obsAltMedVal = state.alteracaoMed === "Sim" ? String(dados.obs_alteracao_med || "").trim() : "";
    setVal("obsAlteracaoMed", obsAltMedVal);
    setVal("agilObsAlteracaoMed", obsAltMedVal);
    setCheck("psicoterapia", state.psicoterapia);
    setCheck("agilPsicoterapia", state.psicoterapia);
    setCheck("fisioterapia", state.fisioterapia);
    setCheck("agilFisioterapia", state.fisioterapia);
    if ($("psicoterapia")) $("psicoterapia").checked = !!state.psicoterapia;
    if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!state.psicoterapia;
    if ($("fisioterapia")) $("fisioterapia").checked = !!state.fisioterapia;
    if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!state.fisioterapia;
    setVal("obsTerapias", obsTerapiasFinal);
    setVal("agilObsTerapias", obsTerapiasFinal);
    setRadioDirect("outrasDoencas", state.outrasDoencas);
    setRadioDirect("agilOutrasDoencas", state.outrasDoencas);
    if ($("doencasPanel")) $("doencasPanel").classList.toggle("hidden", state.outrasDoencas !== "Sim");
    if ($("agilDoencasPanel")) $("agilDoencasPanel").classList.toggle("hidden", state.outrasDoencas !== "Sim");
    setVal("historicoPregresso", state.historicoPregresso);
    setVal("agilHistoricoPregresso", state.historicoPregresso);

    // Bloco 3 - Atestado, Data de Expedição e Exame
    setVal("cid", state.cid);
    setVal("agilCid", state.cid);
    if (state.cid) {
      const f = typeof findCID === "function" ? findCID(state.cid) : null;
      const badge = $("agilCidBadge");
      if (badge && f) {
        badge.style.display = "inline-flex";
        badge.innerHTML = `<strong>${esc(f.c)}</strong> — ${esc(f.n)}`;
      }
    }
    setVal("crmCro", crmCroVal);
    setVal("agilCrmCro", crmCroVal);
    setVal("dataExpedicao", isoExp);
    setVal("agilDataExpedicao", isoExp);
    setVal("dataDocumento", isoDoc);
    setVal("agilDataDocumento", isoDoc);
    setVal("diasSolicitados", diasSolVal);
    setVal("agilDiasSolicitados", diasSolVal);
    setVal("diasConcedidos", diasConcedidosVal);
    setVal("agilDiasConcedidos", diasConcedidosVal);
    setVal("obsDocumentos", obsDocsVal);
    setVal("alteracoesClinicasExames", altClinExamesVal || "");

    // Abrir painel do atestado se houver dados
    if (typeof toggleAtestadoAssistente === "function") {
      toggleAtestadoAssistente(true);
    }
    if (typeof calcularDatasAtestado === "function") {
      calcularDatasAtestado();
    }
    // Reforçar valores do atestado após calcularDatasAtestado para evitar sobrescrita acidental
    if (diasSolVal) {
      state.diasSolicitados = diasSolVal;
      if (state.aux) state.aux.diasSolicitados = diasSolVal;
      setVal("diasSolicitados", diasSolVal);
      setVal("agilDiasSolicitados", diasSolVal);
    }

    // Sinais vitais
    setVal("pressaoSistolica", state.pressaoSistolica);
    setVal("agilPressaoSistolica", state.pressaoSistolica);
    setVal("pressaoDiastolica", state.pressaoDiastolica);
    setVal("agilPressaoDiastolica", state.pressaoDiastolica);
    setVal("pulso", state.pulso);
    setVal("agilPulso", state.pulso);
    if (state.altura) {
      setVal("altura", state.altura);
      setVal("agilAltura", state.altura);
    }
    if (state.peso) {
      setVal("peso", state.peso);
      setVal("agilPeso", state.peso);
    }
    const isPadraoVitals = (state.pressaoSistolica === "120" && state.pressaoDiastolica === "80" && state.pulso === "80");
    setCheck("agilVitalsPadraoCheck", isPadraoVitals);

    // Exame Físico / Mental
    const mapSubtipoParaSelectExt = (sub) => {
      const s = String(sub || "").trim();
      if (!s || /^e\s+outros$/i.test(s)) return "Outros";
      if (/^aparelho\s+geniturin/i.test(s)) return "Aparelho Genitourinário";
      if (/^aparelho\s+hemolinfo/i.test(s)) return "Aparelho Hemolinfopoiético";
      return s;
    };
    const extExamSelectVal = state.exameFisicoTipo === "Outros"
      ? mapSubtipoParaSelectExt(state.outrosSubtipo)
      : state.exameFisicoTipo;
    setVal("exameFisicoTipo", extExamSelectVal);
    setVal("agilExameFisicoTipo", state.exameFisicoTipo);
    setVal("exameFisicoDescricao", state.exameFisicoDescricao);
    setVal("agilExameFisicoDescricao", state.exameFisicoDescricao);

    // Configurar Tipo de Exame e subseletores
    try {
      if (typeof onAgilExameTipoChange === "function") {
        onAgilExameTipoChange(state.exameFisicoTipo);
      }
      setVal("exameFisicoTipo", extExamSelectVal);
    } catch (e) {
      console.warn("onAgilExameTipoChange:", e);
    }
    if (state.exameFisicoTipo === "Outros") {
      if (typeof renderOutrosUI === "function") renderOutrosUI();
    } else if (state.exameFisicoTipo === "Exame Mental") {
      if (isRetroInv && !state.exameMentalResultado) {
        state.exameMentalResultado = "Alterado";
      }
      const btnNormal = $("btnAgilMentalNormal");
      const btnAlterado = $("btnAgilMentalAlterado");
      if (btnNormal) btnNormal.classList.toggle("selected-normal", state.exameMentalResultado === "Normal");
      if (btnAlterado) btnAlterado.classList.toggle("selected-alterado", state.exameMentalResultado === "Alterado");
    } else if (state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo") {
      const parecerFav = String(state.parecer || dados.parecer || "").toUpperCase().includes("FAVOR") || isRetroInv;
      const rawTxt = dados.texto_bruto || dados.texto || $("txtPreenchimentoIABruto")?.value || $("ia2EscritaText")?.value || $("ia2GravacaoTranscricao")?.value || window.__ia2UltimoTextoProcessado || "";
      let regioesAfetadas = Array.isArray(dados.regioes_osteomusculares) && dados.regioes_osteomusculares.length > 0
        ? dados.regioes_osteomusculares
        : (typeof detectarTodasRegioesOsteomusculares === "function"
            ? detectarTodasRegioesOsteomusculares(state.cid, rawTxt, state.doencaMotivo, state.exameFisicoDescricao, state.cidsSecundarios)
            : [dados.regiao_osteomuscular || (typeof detectarRegiaoOsteomuscular === "function" ? detectarRegiaoOsteomuscular(state.cid, rawTxt, state.doencaMotivo, state.exameFisicoDescricao) : "lombar")]);

      if (!Array.isArray(regioesAfetadas) || regioesAfetadas.length === 0) {
        regioesAfetadas = ["lombar"];
      }

      const rawResOsteo = String(dados.outros_resultado || "").trim().toLowerCase();
      const statusOsteo = rawResOsteo === "alterado"
        ? "Alterado"
        : (rawResOsteo === "normal" ? "Normal" : (parecerFav ? "Alterado" : "Normal"));

      state.osteomuscularRegioes = {};
      regioesAfetadas.forEach(r => {
        if (r) state.osteomuscularRegioes[r] = statusOsteo;
      });
      state.osteomuscularResultado = statusOsteo;
      if (typeof updateOsteoUI === "function") {
        updateOsteoUI();
      }
    }

    // Bloco 4 - Conclusão e Parecer
    setRadioDirect("limitacaoFuncional", state.limitacaoFuncional);
    setRadioDirect("agilLimitacaoFuncional", state.limitacaoFuncional);
    setRadioDirect("limitacaoRol", state.limitacaoRol);
    setRadioDirect("agilLimitacaoRol", state.limitacaoRol);
    if ($("limitacao1Panel")) $("limitacao1Panel").classList.toggle("hidden", state.limitacaoFuncional !== "Sim");
    if ($("limitacao2Panel")) $("limitacao2Panel").classList.toggle("hidden", state.limitacaoRol !== "Sim");
    setVal("descLimitacao", dados.desc_limitacao || "");
    setVal("agilDescLimitacao", dados.desc_limitacao || "");
    setVal("atividadesComprometidas", dados.atividades_comprometidas || "");
    const capRadioVal = /^capacidade\s+parcial\s+e\s+temporariamente\s+prejudicada$/i.test(String(state.capacidade || "").trim())
      ? "Capacidade laborativa parcial e temporariamente prejudicada"
      : state.capacidade;
    setRadioDirect("capacidade", capRadioVal);
    setRadioDirect("parecer", state.parecer);
    setRadioDirect("agilParecer", state.parecer);
    setVal("justificativa", state.justificativa);
    setVal("agilJustificativa", state.justificativa);

    // 6. Re-renderizar componentes dinâmicos
    if (typeof renderMedications === "function") renderMedications();
    if (typeof renderConditions === "function") renderConditions();
    if (typeof renderQuesitos === "function") renderQuesitos();
    if (typeof renderSecondaryCIDs === "function") renderSecondaryCIDs();
    if (typeof togglePanelsOnly === "function") togglePanelsOnly();
    if (typeof syncExtendedToAgil === "function") syncExtendedToAgil();

    // 7. Salvaguarda final para doencaMotivo, inicioTratamento, freqConsultas, sintomasLimitacao, terapias, atestado e exameFisicoDescricao
    if (doencaParaPreencher) {
      state.doencaMotivo = doencaParaPreencher;
      if (!state.aux) state.aux = {};
      state.aux.doencaMotivo = doencaParaPreencher;
      if ($("doencaMotivo")) $("doencaMotivo").value = doencaParaPreencher;
      if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = doencaParaPreencher;
    }
    if (inicioTratParaPreencher) {
      state.inicioTratamento = inicioTratParaPreencher;
      if (!state.aux) state.aux = {};
      state.aux.inicioTratamento = inicioTratParaPreencher;
      if ($("inicioTratamento")) $("inicioTratamento").value = inicioTratParaPreencher;
      if ($("agilInicioTratamento")) $("agilInicioTratamento").value = inicioTratParaPreencher;
    }
    if (freqConsParaPreencher) {
      state.freqConsultas = freqConsParaPreencher;
      if (!state.aux) state.aux = {};
      state.aux.freqConsultas = freqConsParaPreencher;
      if ($("freqConsultas")) $("freqConsultas").value = freqConsParaPreencher;
      if ($("agilFreqConsultas")) $("agilFreqConsultas").value = freqConsParaPreencher;
    }
    if (sintomasParaPreencher) {
      state.sintomasLimitacao = sintomasParaPreencher;
      if (!state.aux) state.aux = {};
      state.aux.sintomasLimitacao = sintomasParaPreencher;
      if ($("sintomasLimitacao")) $("sintomasLimitacao").value = sintomasParaPreencher;
      if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = sintomasParaPreencher;
    }
    if (state.exameFisicoDescricao) {
      if (!state.aux) state.aux = {};
      state.aux.exameFisicoDescricao = state.exameFisicoDescricao;
      if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = state.exameFisicoDescricao;
      if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = state.exameFisicoDescricao;
    }
    if (state.descLimitacao) {
      if (!state.aux) state.aux = {};
      state.aux.descLimitacao = state.descLimitacao;
      if ($("descLimitacao")) $("descLimitacao").value = state.descLimitacao;
      if ($("agilDescLimitacao")) $("agilDescLimitacao").value = state.descLimitacao;
    }
    if (state.justificativa) {
      if (!state.aux) state.aux = {};
      state.aux.justificativa = state.justificativa;
      if ($("justificativa")) $("justificativa").value = state.justificativa;
      if ($("agilJustificativa")) $("agilJustificativa").value = state.justificativa;
    }
    if (antParaPreencher) {
      state.historicoPregresso = antParaPreencher;
      if (!state.aux) state.aux = {};
      state.aux.historicoPregresso = antParaPreencher;
      if ($("historicoPregresso")) $("historicoPregresso").value = antParaPreencher;
      if ($("agilHistoricoPregresso")) $("agilHistoricoPregresso").value = antParaPreencher;
    }
    if ($("fisioterapia")) $("fisioterapia").checked = !!state.fisioterapia;
    if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!state.fisioterapia;
    if ($("psicoterapia")) $("psicoterapia").checked = !!state.psicoterapia;
    if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!state.psicoterapia;
    setVal("obsTerapias", obsTerapiasFinal);
    setVal("agilObsTerapias", obsTerapiasFinal);

    if (!state.aux) state.aux = {};
    state.aux._ia2Estruturado = true;
    state.aux._ia2ModoPendente = false;
    state.aux._ia2StructuredAt = new Date().toISOString();

    // Garantir preservação e trava visual dos campos oficiais da ficha vinculada antes de montar a Queixa final
    if (typeof hasFichaVinculada === "function" && hasFichaVinculada()) {
      if (typeof preservarDadosFichaVinculada === "function") {
        preservarDadosFichaVinculada();
      } else if (typeof aplicarTravaCamposVinculados === "function") {
        aplicarTravaCamposVinculados();
      }
    }

    if (typeof gerarNarrativaQueixaMelhoriaContinua === "function") {
      state.queixaDuracao = "";
      state.aux.queixaDuracao = "";
      if ($("queixaDuracao")) $("queixaDuracao").value = "";
      const valObjQ = typeof values === "function" ? values() : Object.assign({}, state.aux, state);
      const qNarr = gerarNarrativaQueixaMelhoriaContinua(state, valObjQ);
      if (qNarr) {
        state.queixaDuracao = qNarr;
        state.aux.queixaDuracao = qNarr;
        if ($("queixaDuracao")) $("queixaDuracao").value = qNarr;
      }
    }

    // 8. Se for Outros, reforçar o destaque do chip e resultado selecionado
    if (state.exameFisicoTipo === "Outros" && typeof renderOutrosUI === "function") {
      renderOutrosUI();
    }

    // 9. Atualizar contadores do e-SISLA e progresso ágil
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (typeof atualizarContadorEsisla === "function") {
      ["nomePaciente", "cpfPaciente", "cargo", "doencaMotivo", "inicioTratamento", "freqConsultas", "sintomasLimitacao", "historicoPregresso", "crmCro", "diasSolicitados", "exameFisicoDescricao", "justificativa"].forEach(k => {
        atualizarContadorEsisla(k);
        atualizarContadorEsisla("agil" + k.charAt(0).toUpperCase() + k.slice(1));
      });
    }
    ["doencaMotivo", "agilDoencaMotivo", "inicioTratamento", "agilInicioTratamento", "freqConsultas", "agilFreqConsultas", "sintomasLimitacao", "agilSintomasLimitacao", "historicoPregresso", "agilHistoricoPregresso"].forEach(id => {
      $(id)?.dispatchEvent(new Event("input", { bubbles: true }));
    });

  } finally {
    __isAutoSaving = prevAutoSaving;
    window.__isAutoSaving = prevAutoSaving;
    window.__isBulkApplyingIA = false;
  }

  if ($("fisioterapia")) $("fisioterapia").checked = !!state.fisioterapia;
  if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!state.fisioterapia;
  if ($("psicoterapia")) $("psicoterapia").checked = !!state.psicoterapia;
  if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!state.psicoterapia;
  if (typeof autoSave === "function") autoSave();
  if ($("fisioterapia")) $("fisioterapia").checked = !!state.fisioterapia;
  if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!state.fisioterapia;
  if ($("psicoterapia")) $("psicoterapia").checked = !!state.psicoterapia;
  if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!state.psicoterapia;
  toast("✨ Ficha preenchida com sucesso pela IA no Modo Rascunho!");
}
window.executarPreenchimentoIA = executarPreenchimentoIA;
window.aplicarPreenchimentoIAResultado = aplicarPreenchimentoIAResultado;

function openManagement() {
    const impId = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ambiental.impersonate_medico_id') : null) || new URLSearchParams(location.search).get('medico_id') || new URLSearchParams(location.search).get('impersonate_medico_id');
    if (impId) {
        window.location.href = `/gestao_medicos.html?impersonate_medico_id=${encodeURIComponent(impId)}`;
        return;
    }
    if (currentProfile && currentProfile.perfil === "Médico") window.location.href = "/gestao_medicos.html";
    else window.location.href = "/gestao";
}
function workflowStatus(){return String(state.workflowStatus||(state.finalizado?"FINALIZADO":"RASCUNHO")).toUpperCase();}
function setPersistStatus(kind,text){if($("saveDot"))$("saveDot").className=`save-dot ${kind||""}`;if($("saveText"))$("saveText").textContent=text;}
async function tryServerLoad(id){
  if(!id) return false;
  try{
    const d=await AmbientalAPI.atendimento.get(id);
    if(d?.payload){
      Object.keys(state).forEach(k=>delete state[k]);
      Object.assign(state,JSON.parse(JSON.stringify(d.payload)));
      state.__serverId=d.id;
      state.__serverVersion=Number(d.versao||1);
      state.workflowStatus=d.status||state.workflowStatus||"RASCUNHO";
      state.finalizado=state.workflowStatus==="FINALIZADO";
      if (!state.aux || typeof state.aux !== "object") state.aux = {};
      const isVinculado = (typeof hasFichaVinculada === "function") && hasFichaVinculada();
      if (isVinculado) {
        state.aux.fichaVinculada = true;
        if (!state.aux.dadosFichaVinculada) {
          state.aux.dadosFichaVinculada = {
            nomePaciente: state.nomePaciente || state.aux.nomePaciente || d.paciente_nome || d.paciente || "",
            cpfPaciente: state.cpfPaciente || state.aux.cpfPaciente || d.paciente_cpf || d.cpf || "",
            idade: state.idade || state.aux.idade || d.idade || "",
            sexo: state.sexo || state.aux.sexo || "",
            cargo: state.cargo || state.aux.cargo || d.cargo || "",
            tempoCargo: state.tempoCargo || state.aux.tempoCargo || d.tempo_cargo || "",
            tempoUnidade: state.tempoUnidade || state.aux.tempoUnidade || d.tempo_unidade || "Anos",
            readaptado: state.readaptado || state.aux.readaptado || "",
            dataDocumento: state.dataDocumento || state.aux.dataDocumento || "",
            dataExpedicao: state.aux.dataExpedicao || state.dataExpedicao || "",
            dataExpedicaoIso: state.aux.dataExpedicaoIso || state.dataExpedicao || "",
            diasSolicitados: state.diasSolicitados || state.aux.diasSolicitados || "",
            crmCro: state.crmCro || state.aux.crmCro || "",
            medicoAssistenteNome: state.aux.nomeMedicoAssistente || state.aux.medicoAssistenteNome || "",
            cid: state.cid || state.aux.cid || ""
          };
        }
        if (typeof preservarDadosFichaVinculada === "function") preservarDadosFichaVinculada();
      }
      const isUuidStr = (val) => Boolean(val && /^[0-9a-fA-F-]{36}$/.test(String(val).trim()));
      const protoFromData = d.protocolo || d.payload?.protocolo || d.payload?.aux?.protocolo || d.payload?.aux?.agenda_protocolo || state.protocolo || state.aux?.protocolo || state.aux?.agenda_protocolo || (new URLSearchParams(location.search).get("protocolo")) || "";
      if (protoFromData && (!d.atendimento || isUuidStr(d.atendimento) || d.atendimento === d.id || isUuidStr(state.atendimento))) {
        state.atendimento = protoFromData;
      } else {
        state.atendimento = d.atendimento || d.id || id || state.atendimento;
      }
      if (protoFromData) {
        state.protocolo = protoFromData;
        if (!state.aux || typeof state.aux !== "object") state.aux = {};
        state.aux.protocolo = protoFromData;
        state.aux.agenda_protocolo = protoFromData;
      }
      const pacienteNome = state.nomePaciente || state.aux.nomePaciente || d.paciente_nome || d.paciente || "";
      if (pacienteNome) { state.nomePaciente = pacienteNome; state.aux.nomePaciente = pacienteNome; }
      const pacienteCpf = state.cpfPaciente || state.aux.cpfPaciente || d.paciente_cpf || d.cpf || "";
      if (pacienteCpf) { state.cpfPaciente = pacienteCpf; state.aux.cpfPaciente = pacienteCpf; }
      const cargo = state.cargo || state.aux.cargo || d.cargo || "";
      if (cargo) { state.cargo = cargo; state.aux.cargo = cargo; }
      const idade = state.idade || state.aux.idade || d.idade || "";
      if (idade) { state.idade = idade; state.aux.idade = idade; }

      // Tempo no Cargo e Ingresso
      let tempoCargo = state.tempoCargo || state.aux?.tempoCargo || d.tempo_cargo || "";
      let tempoUnidade = state.tempoUnidade || state.aux?.tempoUnidade || d.tempo_unidade || "Anos";
      const dataIngresso = state.dataIngresso || state.aux?.dataIngresso || state.aux?.ingresso || d.data_ingresso || "";
      if (!tempoCargo && dataIngresso && typeof calcularTempoNoCargoPorIngresso === "function") {
        const c = calcularTempoNoCargoPorIngresso(dataIngresso);
        if (c) {
          tempoCargo = c.tempo;
          tempoUnidade = c.unidade;
        }
      }
      if (tempoCargo) {
        state.tempoCargo = String(tempoCargo);
        if (!state.aux) state.aux = {};
        state.aux.tempoCargo = String(tempoCargo);
        state.tempoUnidade = String(tempoUnidade || "Anos");
        state.aux.tempoUnidade = String(tempoUnidade || "Anos");
      }
      if (dataIngresso) {
        if (!state.aux) state.aux = {};
        state.aux.dataIngresso = dataIngresso;
        state.aux.ingresso = dataIngresso;
      }
      applyState();
      syncExtendedToAgil();
      if (typeof hasFichaVinculada === "function" && hasFichaVinculada() && typeof aplicarTravaCamposVinculados === "function") {
        aplicarTravaCamposVinculados();
      }
      setPersistStatus("ok","Atendimento sincronizado com o servidor");
      return true;
    }
  }catch(e){
    console.warn("Falha ao carregar atendimento",e);
  }
  return false;
}
async function syncToServer(manual=false){
  if(isFinalizedReadOnly()){
    console.log("Atendimento em modo leitura. Sincronização de background ignorada.");
    return {ok: true, readonly: true};
  }
  
  if (typeof preservarDadosFichaVinculada === "function") {
    preservarDadosFichaVinculada();
  }
  
  try{
    const payload=JSON.parse(JSON.stringify(state));
    payload.quesitos=QuesitoService.get();
    payload.validation=ValidationEngine.get();
    delete payload.__serverSyncedAt;
    delete payload.__serverId;
    if(state.__serverVersion!=null && state.__serverId){ payload.__serverVersion=Number(state.__serverVersion); }
    
    const hasServerId=!!state.__serverId;
    let url=hasServerId?`${getApiBase()}/api/atendimentos/${encodeURIComponent(state.__serverId)}`:`${getApiBase()}/api/atendimentos`;
    let method=hasServerId?"PUT":"POST";
    
    let r=await AmbientalAuth.authFetch(url,{
    method,
    headers:{
        "Content-Type":"application/json",
        "Accept":"application/json"
    },
    body:JSON.stringify(payload)
});
    let d=await r.json().catch(()=>null);
    
    if(!r.ok&&r.status===404&&hasServerId){
      r=await AmbientalAuth.authFetch(`${getApiBase()}/api/atendimentos`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(payload)});
      d=await r.json().catch(()=>null);
    }
    
    if(!r.ok&&r.status===409&&d?.error?.code==="DUPLICATE_ATENDIMENTO"){
      if(state.__serverId && String(state.atendimento) !== String(state.__serverId)){
        state.atendimento = state.__serverId;
        payload.atendimento = state.__serverId;
        const retryR = await AmbientalAuth.authFetch(`${getApiBase()}/api/atendimentos/${encodeURIComponent(state.__serverId)}`,{
          method: "PUT",
          headers: {"Content-Type":"application/json","Accept":"application/json"},
          body: JSON.stringify(payload)
        });
        const retryD = await retryR.json().catch(()=>null);
        if(retryR.ok && retryD?.success){
          r = retryR;
          d = retryD;
        }
      } else if(!hasServerId){
        r=await AmbientalAuth.authFetch(`${getApiBase()}/api/atendimentos/${encodeURIComponent(state.atendimento)}`,{method:"PUT",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(payload)});
        d=await r.json().catch(()=>null);
      }
    }
    
    // --- AUTO-CORREÇÃO DE CONFLITO (SEM MENSAGEM / SEM BLOQUEIO) ---
    if(!r.ok || !d?.success){
      if(r.status === 409 && d?.error?.code === "VERSION_CONFLICT") {
         await syncToRegistry();
         // Múltiplos acessos no mesmo login: atualiza a versão conhecida e sincroniza silenciosamente sem modal
         const versaoServidor = d?.error?.details?.versao_servidor;
         if(versaoServidor){
           state.__serverVersion = Number(versaoServidor);
           payload.__serverVersion = state.__serverVersion;
         }
         try {
           const retryR = await AmbientalAuth.authFetch(url, {
             method,
             headers: {"Content-Type":"application/json","Accept":"application/json"},
             body: JSON.stringify(payload)
           });
           const retryD = await retryR.json().catch(()=>null);
           if(retryR.ok && retryD?.success){
             r = retryR;
             d = retryD;
           } else {
             return {ok: true, backgroundSynced: false};
           }
         } catch(_) {
           return {ok: true, backgroundSynced: false};
         }
      }
      // Se o banco retornar 409 avisando que o estado oficial é outro (ex: já está finalizado)
      if(r.status === 409 && d?.error?.details?.estado_oficial) {
         const estadoReal = d.error.details.estado_oficial;
         
         // Atualiza o estado local persistido em IndexedDB para refletir a nuvem
         state.workflowStatus = estadoReal;
         state.finalizado = (estadoReal === "FINALIZADO");
         
         applyFinalizedLock(); // Trava a interface do usuário
         renderReview(); // Remove os avisos de pendência
         toast(`Sincronizado: o atendimento já consta como ${estadoReal} no banco de dados.`);
         
         return {ok: true, readonly: true};
      }
      
      const msg=d?.error?.message||d?.detail||"Falha na persistência no servidor";
      throw new Error(msg);
    }
    // ----------------------------------------------
    
    state.__serverSyncedAt=new Date().toISOString();
    state.__serverId=d?.data?.id||state.__serverId;
    state.__serverVersion=Number(d?.data?.versao||state.__serverVersion||1);
    state.workflowStatus=d?.data?.status||workflowStatus();
    state.finalizado=state.workflowStatus==="FINALIZADO";
    setPersistStatus("ok",manual?"Sincronizado com o servidor":`Salvo às ${timeNow()}`);
    
    return {ok:true,data:d.data};
    
  } catch(e) {
    console.warn("Persistência API indisponível",e);
    setPersistStatus("","Offline — salvo localmente");
    if(manual)toast(e.message||"Falha ao salvar no servidor.");
    return {ok:false,error:e,offline:true};
  }
}
async function flushOfflineQueue(){
  const queue=window.AmbientalUtils?.SyncQueue;
  if(!queue) return false;
  const items=await queue.list();
  if(!items.length) return true;
  let changed=false;
  for(const item of items){
    try{
      const payload=item?.payload;
      if(!payload || !payload.atendimento) { await queue.remove(item.key); continue; }
      const serverId=payload.__serverId||null;
      const url=serverId?`${getApiBase()}/api/atendimentos/${encodeURIComponent(serverId)}`:`${getApiBase()}/api/atendimentos`;
      const method=serverId?"PUT":"POST";
      const r=await AmbientalAuth.authFetch(url,{method,headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(payload)});
      const d=await r.json().catch(()=>null);
      if(r.ok && d?.success){
        await queue.remove(item.key);
        changed=true;
        if(String(state.atendimento)===String(payload.atendimento)){
          state.__serverId=d?.data?.id||state.__serverId;
          state.__serverVersion=Number(d?.data?.versao||state.__serverVersion||1);
          state.__serverSyncedAt=new Date().toISOString();
          setPersistStatus("ok","Sincronizado com o servidor");
        }
      }else if(r.status===409 && (d?.error?.code==="VERSION_CONFLICT" || d?.error?.code==="DUPLICATE_ATENDIMENTO")) {
        await queue.remove(item.key);
        continue;
      }
    }catch(error){
      console.warn("Falha ao esvaziar fila offline:", error?.message||error);
    }
  }
  return changed || (await queue.count())===0;
}
let __isAutoSaving = false;
function autoSave(){
  if(__isAutoSaving || window.__isAutoSaving || window.__isBulkApplyingIA) return;
  __isAutoSaving = true;
  try {
    if (typeof ensureDefaultQuesitos === "function") ensureDefaultQuesitos();
    syncState();
    state.quesitos = QuesitoService.get();
    updateProgress();
    invalidateAICache();
    if(!state.atendimento){
      setPersistStatus("","Não salvo — clique em Salvar rascunho");
      clearTimeout(window.__saveTimer);
      return;
    }
    setPersistStatus("saving","Salvando...");
    clearTimeout(window.__saveTimer);
    window.__saveTimer=setTimeout(()=>persistNow(true),650);
  } finally {
    __isAutoSaving = false;
  }
}
async function persistNow(updateStatus=false){
  try{
    const localOk=await syncToRegistry();
    if(!localOk) throw new Error("Não foi possível salvar o rascunho local.");
    window.AmbientalUtils?.legacyStorage?.remove?.(STORAGE_KEY);
    const queue = window.AmbientalUtils?.SyncQueue;
    const snapshot = JSON.parse(JSON.stringify(state));
    if(updateStatus){
      setPersistStatus("saving","Sincronizando...");
      const result = await syncToServer(false);
      if(!result.ok && !result.readonly && queue){
        await queue.put(`atendimento:${state.atendimento}`, snapshot, {endpoint:"/api/atendimentos", lastError:result.error?.message||"Falha de sincronização"});
        setPersistStatus("","Offline — salvo localmente");
      }
      return result;
    }
    clearTimeout(window.__serverSaveTimer);
    window.__serverSaveTimer=setTimeout(async()=>{
      const result=await syncToServer(false);
      if(!result.ok && !result.readonly && queue){
        await queue.put(`atendimento:${state.atendimento}`, JSON.parse(JSON.stringify(state)), {endpoint:"/api/atendimentos", lastError:result.error?.message||"Falha de sincronização"});
        setPersistStatus("","Offline — salvo localmente");
      }
    },50);
    return {ok:true,local:true};
  }catch(error){
    console.warn("Falha no armazenamento local:", error?.name || "StorageError");
    setPersistStatus("","Erro ao salvar");
    return {ok:false,error};
  }
}
async function saveNow(){
  if(isFinalizedReadOnly()){toast("Atendimento finalizado: edição bloqueada. Use a Gestão para reabrir.");return false;}
  if(typeof currentAttendanceMode !== "undefined" && currentAttendanceMode === "agil"){
    syncAgilToExtended();
  }
  syncState();
  if(!state.atendimento){
    state.atendimento=generateId();
    if($("atd")) $("atd").value=state.atendimento;
    if($("atdDisplay")) $("atdDisplay").textContent="Identificação registrada";
    if($("atdNumber")) $("atdNumber").textContent=state.atendimento;
  }
  setPersistStatus("saving","Salvando rascunho...");
  const result=await persistNow(true);
  if(result?.ok){
    toast("Rascunho salvo com sucesso.");
    return true;
  } else {
    toast(result?.error?.message || "Erro ao salvar rascunho no servidor.");
    return false;
  }
}

function toggleReadaptado(){
  const val = getRadio("readaptado") || getRadio("agilReadaptado");
  state.readaptado = val;
  if (!state.aux) state.aux = {};
  state.aux.readaptado = val;
  $("readaptadoPanel")?.classList.toggle("hidden", val !== "Sim");
  $("agilReadaptadoPanel")?.classList.toggle("hidden", val !== "Sim");
  if (typeof ajustarQuesitosPorParecerEReadaptacao === "function") ajustarQuesitosPorParecerEReadaptacao();
}
function toggleAlteracaoMed(){
  const val = getRadio("alteracaoMed") || getRadio("agilAlteracaoMed");
  $("alteracaoPanel")?.classList.toggle("hidden", val !== "Sim");
  $("agilAlteracaoPanel")?.classList.toggle("hidden", val !== "Sim");
}
function toggleDoencas(){
  const val = getRadio("outrasDoencas") || getRadio("agilOutrasDoencas");
  $("doencasPanel")?.classList.toggle("hidden", val !== "Sim");
  $("agilDoencasPanel")?.classList.toggle("hidden", val !== "Sim");
}
function updateLimitacaoStatus(){
  const checks=[
    ["limitacaoFuncional","limitacaoFunctionalStatus","Limitação funcional"],
    ["limitacaoRol","limitacaoRolStatus","Limitação das atividades do Rol"]
  ];
  checks.forEach(([name,id,label])=>{ const el=$(id); if(!el)return; const stateValue=name==="limitacaoFuncional"?state.limitacaoFuncional:state.limitacaoRol; const v=isYesNoAnswer(getRadio(name))?getRadio(name):normalizeLegacyYesNo(stateValue); if(v){setRadio(name,v);el.className="field-status ok";el.textContent=`✓ ${label}: ${v} registrado`;} else {el.className="field-status pending";el.textContent=`! ${label}: selecione Sim ou Não`;} });
}
function toggleLimitacao1(){ $("limitacao1Panel").classList.toggle("hidden",getRadio("limitacaoFuncional")!=="Sim"); updateLimitacaoStatus(); autoSave(); }
function toggleLimitacao2(){ $("limitacao2Panel").classList.toggle("hidden",getRadio("limitacaoRol")!=="Sim"); updateLimitacaoStatus(); autoSave(); }
function addMedication(data={}){
  state.medications.push({medicamento:data.medicamento||"",dosagem:data.dosagem||"",frequencia:data.frequencia||"",observacao:data.observacao||""});
  renderMedications(); autoSave();
}
function addDocumentRecord(data={}){
  state.documentosComplementares=Array.isArray(state.documentosComplementares)?state.documentosComplementares:[];
  state.documentosComplementares.push({tipo:data.tipo||"",data:data.data||"",resultado:data.resultado||""});
  renderDocumentRecords();autoSave();
}
function renderDocumentRecords(){
  const box=$("documentRows"); if(!box)return;
  const docs=Array.isArray(state.documentosComplementares)?state.documentosComplementares:[];
  if(!docs.length){box.innerHTML='<div class="empty">Nenhum documento ou exame complementar adicionado.</div>';return;}
  box.innerHTML=docs.map((d,i)=>`<div class="med-row" style="grid-template-columns:1.1fr .7fr 2fr auto;margin-bottom:8px"><select class="select small-input" onchange="editDocumentRecord(${i},'tipo',this.value)"><option value="">Tipo</option>${["Atestado","Relatório médico","Exame complementar","Outro"].map(x=>`<option ${d.tipo===x?"selected":""}>${x}</option>`).join("")}</select><input class="input small-input" type="date" value="${esc(d.data)}" onchange="editDocumentRecord(${i},'data',this.value)"><input class="input small-input" placeholder="Resultado / conclusão informada" value="${esc(d.resultado)}" oninput="editDocumentRecord(${i},'resultado',this.value)"><button class="remove" onclick="removeDocumentRecord(${i})" title="Remover">×</button></div>`).join("");
}
function editDocumentRecord(i,k,v){state.documentosComplementares[i][k]=v;autoSave()}
function removeDocumentRecord(i){state.documentosComplementares.splice(i,1);renderDocumentRecords();autoSave()}

/* =========================================================
   BASE BRUTA DE MEDICAMENTOS PERICIAIS (FÓRMULAS & POSOLOGIAS)
   ========================================================= */
const BASE_MEDICAMENTOS = [
  // --- Saúde Mental: Antidepressivos / ISRS / Duais ---
  { nome: "Sertralina 50mg", formula: "Cloridrato de Sertralina", principio: "Sertralina", classe: "ISRS", dosagem: "50 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Sertralina 100mg", formula: "Cloridrato de Sertralina", principio: "Sertralina", classe: "ISRS", dosagem: "100 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 100 mg/dia" },
  { nome: "Escitalopram 10mg", formula: "Oxalato de Escitalopram", principio: "Escitalopram", classe: "ISRS", dosagem: "10 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Escitalopram 20mg", formula: "Oxalato de Escitalopram", principio: "Escitalopram", classe: "ISRS", dosagem: "20 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Fluoxetina 20mg", formula: "Cloridrato de Fluoxetina", principio: "Fluoxetina", classe: "ISRS", dosagem: "20 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Fluoxetina 40mg", formula: "Cloridrato de Fluoxetina", principio: "Fluoxetina", classe: "ISRS", dosagem: "40 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 40 mg/dia" },
  { nome: "Paroxetina 20mg", formula: "Cloridrato de Paroxetina", principio: "Paroxetina", classe: "ISRS", dosagem: "20 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Citalopram 20mg", formula: "Bromidrato de Citalopram", principio: "Citalopram", classe: "ISRS", dosagem: "20 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Venlafaxina 75mg", formula: "Cloridrato de Venlafaxina", principio: "Venlafaxina", classe: "Dual (IRSN)", dosagem: "75 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 75 mg/dia" },
  { nome: "Venlafaxina 150mg", formula: "Cloridrato de Venlafaxina", principio: "Venlafaxina", classe: "Dual (IRSN)", dosagem: "150 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 150 mg/dia" },
  { nome: "Desvenlafaxina 50mg", formula: "Succinato de Desvenlafaxina", principio: "Desvenlafaxina", classe: "Dual (IRSN)", dosagem: "50 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Desvenlafaxina 100mg", formula: "Succinato de Desvenlafaxina", principio: "Desvenlafaxina", classe: "Dual (IRSN)", dosagem: "100 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 100 mg/dia" },
  { nome: "Duloxetina 30mg", formula: "Cloridrato de Duloxetina", principio: "Duloxetina", classe: "Dual (IRSN)", dosagem: "30 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 30 mg/dia" },
  { nome: "Duloxetina 60mg", formula: "Cloridrato de Duloxetina", principio: "Duloxetina", classe: "Dual (IRSN)", dosagem: "60 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 60 mg/dia" },
  { nome: "Bupropiona 150mg", formula: "Cloridrato de Bupropiona XL", principio: "Bupropiona", classe: "NDRI", dosagem: "150 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 150 mg/dia" },
  { nome: "Bupropiona 300mg", formula: "Cloridrato de Bupropiona XL", principio: "Bupropiona", classe: "NDRI", dosagem: "300 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 300 mg/dia" },
  { nome: "Mirtazapina 15mg", formula: "Mirtazapina", principio: "Mirtazapina", classe: "NaSSA", dosagem: "15 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 15 mg/dia" },
  { nome: "Mirtazapina 30mg", formula: "Mirtazapina", principio: "Mirtazapina", classe: "NaSSA", dosagem: "30 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 30 mg/dia" },
  { nome: "Amitriptilina 25mg", formula: "Cloridrato de Amitriptilina", principio: "Amitriptilina", classe: "Tricíclico", dosagem: "25 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Amitriptilina 75mg", formula: "Cloridrato de Amitriptilina", principio: "Amitriptilina", classe: "Tricíclico", dosagem: "75 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 75 mg/dia" },
  { nome: "Nortriptilina 25mg", formula: "Cloridrato de Nortriptilina", principio: "Nortriptilina", classe: "Tricíclico", dosagem: "25 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Trazodona 50mg", formula: "Cloridrato de Trazodona", principio: "Trazodona", classe: "SARI", dosagem: "50 mg", frequencia: "1x/dia ao deitar", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Trazodona 100mg", formula: "Cloridrato de Trazodona", principio: "Trazodona", classe: "SARI", dosagem: "100 mg", frequencia: "1x/dia ao deitar", observacao: "Dose diária: 100 mg/dia" },
  { nome: "Vortioxetina 10mg", formula: "Bromidrato de Vortioxetina", principio: "Vortioxetina", classe: "Modulador", dosagem: "10 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 10 mg/dia" },

  // --- Ansiolíticos, Hipnóticos & Estabilizadores de Humor ---
  { nome: "Clonazepam 0,5mg", formula: "Clonazepam", principio: "Clonazepam", classe: "Benzodiazepínico", dosagem: "0,5 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 0,5 mg/dia" },
  { nome: "Clonazepam 2mg", formula: "Clonazepam", principio: "Clonazepam", classe: "Benzodiazepínico", dosagem: "2 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 2 mg/dia" },
  { nome: "Alprazolam 0,5mg", formula: "Alprazolam", principio: "Alprazolam", classe: "Benzodiazepínico", dosagem: "0,5 mg", frequencia: "até 2x/dia s/n", observacao: "Dose diária: 1 mg/dia" },
  { nome: "Alprazolam 1mg", formula: "Alprazolam", principio: "Alprazolam", classe: "Benzodiazepínico", dosagem: "1 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 1 mg/dia" },
  { nome: "Diazepam 10mg", formula: "Diazepam", principio: "Diazepam", classe: "Benzodiazepínico", dosagem: "10 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Lorazepam 2mg", formula: "Lorazepam", principio: "Lorazepam", classe: "Benzodiazepínico", dosagem: "2 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 2 mg/dia" },
  { nome: "Zolpidem 10mg", formula: "Hemitartarato de Zolpidem", principio: "Zolpidem", classe: "Hipnótico Z", dosagem: "10 mg", frequencia: "1x/dia ao deitar", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Quetiapina 25mg", formula: "Hemifumarato de Quetiapina", principio: "Quetiapina", classe: "Antipsicótico Atípico", dosagem: "25 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Quetiapina 100mg", formula: "Hemifumarato de Quetiapina", principio: "Quetiapina", classe: "Antipsicótico Atípico", dosagem: "100 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 100 mg/dia" },
  { nome: "Quetiapina 200mg", formula: "Hemifumarato de Quetiapina", principio: "Quetiapina", classe: "Antipsicótico Atípico", dosagem: "200 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 200 mg/dia" },
  { nome: "Risperidona 1mg", formula: "Risperidona", principio: "Risperidona", classe: "Antipsicótico Atípico", dosagem: "1 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 1 mg/dia" },
  { nome: "Risperidona 2mg", formula: "Risperidona", principio: "Risperidona", classe: "Antipsicótico Atípico", dosagem: "2 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 2 mg/dia" },
  { nome: "Olanzapina 5mg", formula: "Olanzapina", principio: "Olanzapina", classe: "Antipsicótico Atípico", dosagem: "5 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 5 mg/dia" },
  { nome: "Olanzapina 10mg", formula: "Olanzapina", principio: "Olanzapina", classe: "Antipsicótico Atípico", dosagem: "10 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Aripiprazol 10mg", formula: "Aripiprazol", principio: "Aripiprazol", classe: "Antipsicótico Atípico", dosagem: "10 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Carbonato de Lítio 300mg", formula: "Carbonato de Lítio", principio: "Lítio", classe: "Estabilizador", dosagem: "300 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 600 mg/dia" },
  { nome: "Ácido Valproico 500mg", formula: "Divalproato de Sódio", principio: "Valproato", classe: "Estabilizador", dosagem: "500 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 1000 mg/dia" },
  { nome: "Lamotrigina 25mg", formula: "Lamotrigina", principio: "Lamotrigina", classe: "Estabilizador", dosagem: "25 mg", frequencia: "1x/dia", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Lamotrigina 50mg", formula: "Lamotrigina", principio: "Lamotrigina", classe: "Estabilizador", dosagem: "50 mg", frequencia: "1x/dia", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Lamotrigina 100mg", formula: "Lamotrigina", principio: "Lamotrigina", classe: "Estabilizador", dosagem: "100 mg", frequencia: "1x/dia", observacao: "Dose diária: 100 mg/dia" },

  // --- Ortopedia, Reumatologia & Dor Neuropática ---
  { nome: "Pregabalina 75mg", formula: "Pregabalina", principio: "Pregabalina", classe: "Gabapentinoide", dosagem: "75 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 150 mg/dia" },
  { nome: "Pregabalina 150mg", formula: "Pregabalina", principio: "Pregabalina", classe: "Gabapentinoide", dosagem: "150 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 300 mg/dia" },
  { nome: "Gabapentina 300mg", formula: "Gabapentina", principio: "Gabapentina", classe: "Gabapentinoide", dosagem: "300 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 300 mg/dia" },
  { nome: "Gabapentina 600mg", formula: "Gabapentina", principio: "Gabapentina", classe: "Gabapentinoide", dosagem: "600 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 1200 mg/dia" },
  { nome: "Ciclobenzaprina 5mg", formula: "Cloridrato de Ciclobenzaprina", principio: "Ciclobenzaprina", classe: "Relaxante Muscular", dosagem: "5 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 5 mg/dia" },
  { nome: "Ciclobenzaprina 10mg", formula: "Cloridrato de Ciclobenzaprina", principio: "Ciclobenzaprina", classe: "Relaxante Muscular", dosagem: "10 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Tizanidina 2mg", formula: "Cloridrato de Tizanidina", principio: "Tizanidina", classe: "Relaxante Muscular", dosagem: "2 mg", frequencia: "1x/dia ao deitar", observacao: "Dose diária: 2 mg/dia" },
  { nome: "Baclofeno 10mg", formula: "Baclofeno", principio: "Baclofeno", classe: "Antiespástico", dosagem: "10 mg", frequencia: "2x/dia", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Dipirona 1g", formula: "Dipirona Monoidratada", principio: "Dipirona", classe: "Analgésico", dosagem: "1 g", frequencia: "se dor até 6/6h", observacao: "Uso sintomático s/n" },
  { nome: "Dipirona 500mg", formula: "Dipirona Monoidratada", principio: "Dipirona", classe: "Analgésico", dosagem: "500 mg", frequencia: "se dor até 6/6h", observacao: "Uso sintomático s/n" },
  { nome: "Paracetamol 750mg", formula: "Paracetamol", principio: "Paracetamol", classe: "Analgésico", dosagem: "750 mg", frequencia: "se dor até 6/6h", observacao: "Uso sintomático s/n" },
  { nome: "Ibuprofeno 600mg", formula: "Ibuprofeno", principio: "Ibuprofeno", classe: "AINE", dosagem: "600 mg", frequencia: "a cada 8h após refeição", observacao: "Dose diária: 1800 mg/dia" },
  { nome: "Meloxicam 15mg", formula: "Meloxicam", principio: "Meloxicam", classe: "AINE", dosagem: "15 mg", frequencia: "1x/dia após almoço", observacao: "Dose diária: 15 mg/dia" },
  { nome: "Cetoprofeno 150mg", formula: "Cetoprofeno LP", principio: "Cetoprofeno", classe: "AINE", dosagem: "150 mg", frequencia: "1x/dia", observacao: "Dose diária: 150 mg/dia" },
  { nome: "Naproxeno 500mg", formula: "Naproxeno Sódico", principio: "Naproxeno", classe: "AINE", dosagem: "500 mg", frequencia: "12/12h após refeições", observacao: "Dose diária: 1000 mg/dia" },
  { nome: "Diclofenaco Sódico 50mg", formula: "Diclofenaco Sódico", principio: "Diclofenaco", classe: "AINE", dosagem: "50 mg", frequencia: "8/8h", observacao: "Dose diária: 150 mg/dia" },
  { nome: "Celecoxibe 200mg", formula: "Celecoxibe", principio: "Celecoxibe", classe: "Inibidor COX-2", dosagem: "200 mg", frequencia: "1x/dia", observacao: "Dose diária: 200 mg/dia" },
  { nome: "Etoricoxibe 90mg", formula: "Etoricoxibe", principio: "Etoricoxibe", classe: "Inibidor COX-2", dosagem: "90 mg", frequencia: "1x/dia", observacao: "Dose diária: 90 mg/dia" },
  { nome: "Tramadol 50mg", formula: "Cloridrato de Tramadol", principio: "Tramadol", classe: "Opioide Fraco", dosagem: "50 mg", frequencia: "se dor intensa até 8/8h", observacao: "Uso sob demanda" },
  { nome: "Codeína + Paracetamol 30/500mg", formula: "Fosfato de Codeína + Paracetamol", principio: "Codeína + Paracetamol", classe: "Opioide + Analgésico", dosagem: "30/500 mg", frequencia: "até 8/8h se dor", observacao: "Uso analgésico s/n" },
  { nome: "Prednisona 20mg", formula: "Prednisona", principio: "Prednisona", classe: "Corticoide Oral", dosagem: "20 mg", frequencia: "1x/dia pela manhã", observacao: "Uso anti-inflamatório" },
  { nome: "Prednisona 5mg", formula: "Prednisona", principio: "Prednisona", classe: "Corticoide Oral", dosagem: "5 mg", frequencia: "1x/dia pela manhã", observacao: "Manutenção corticoide" },
  { nome: "Dexametasona 4mg", formula: "Acetato de Dexametasona", principio: "Dexametasona", classe: "Corticoide", dosagem: "4 mg", frequencia: "1x/dia pela manhã", observacao: "Fase aguda inflamatória" },

  // --- Cardiologia, Hipertensão & Dislipidemia ---
  { nome: "Losartana Potássica 50mg", formula: "Losartana Potássica", principio: "Losartana", classe: "BRA", dosagem: "50 mg", frequencia: "1x/dia", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Losartana Potássica 100mg", formula: "Losartana Potássica", principio: "Losartana", classe: "BRA", dosagem: "100 mg", frequencia: "1x/dia", observacao: "Dose diária: 100 mg/dia" },
  { nome: "Enalapril 10mg", formula: "Maleato de Enalapril", principio: "Enalapril", classe: "IECA", dosagem: "10 mg", frequencia: "1x/dia", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Enalapril 20mg", formula: "Maleato de Enalapril", principio: "Enalapril", classe: "IECA", dosagem: "20 mg", frequencia: "1x/dia", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Hidroclorotiazida 25mg", formula: "Hidroclorotiazida", principio: "Hidroclorotiazida", classe: "Diurético Tiazídico", dosagem: "25 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Amlodipino 5mg", formula: "Besilato de Anlodipino", principio: "Anlodipino", classe: "BCC", dosagem: "5 mg", frequencia: "1x/dia", observacao: "Dose diária: 5 mg/dia" },
  { nome: "Amlodipino 10mg", formula: "Besilato de Anlodipino", principio: "Anlodipino", classe: "BCC", dosagem: "10 mg", frequencia: "1x/dia", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Atenolol 50mg", formula: "Atenolol", principio: "Atenolol", classe: "Betabloqueador", dosagem: "50 mg", frequencia: "1x/dia", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Metoprolol 50mg", formula: "Succinato de Metoprolol", principio: "Metoprolol", classe: "Betabloqueador", dosagem: "50 mg", frequencia: "1x/dia", observacao: "Dose diária: 50 mg/dia" },
  { nome: "Carvedilol 6,25mg", formula: "Carvedilol", principio: "Carvedilol", classe: "Betabloqueador", dosagem: "6,25 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 12,5 mg/dia" },
  { nome: "Carvedilol 12,5mg", formula: "Carvedilol", principio: "Carvedilol", classe: "Betabloqueador", dosagem: "12,5 mg", frequencia: "2x/dia (12/12h)", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Sinvastatina 20mg", formula: "Sinvastatina", principio: "Sinvastatina", classe: "Estatina", dosagem: "20 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Sinvastatina 40mg", formula: "Sinvastatina", principio: "Sinvastatina", classe: "Estatina", dosagem: "40 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 40 mg/dia" },
  { nome: "Atorvastatina 20mg", formula: "Atorvastatina Cálcica", principio: "Atorvastatina", classe: "Estatina", dosagem: "20 mg", frequencia: "1x/dia à noite", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Rosuvastatina 10mg", formula: "Rosuvastatina Cálcica", principio: "Rosuvastatina", classe: "Estatina", dosagem: "10 mg", frequencia: "1x/dia", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Espironolactona 25mg", formula: "Espironolactona", principio: "Espironolactona", classe: "Diurético Poupador", dosagem: "25 mg", frequencia: "1x/dia", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Furosemida 40mg", formula: "Furosemida", principio: "Furosemida", classe: "Diurético de Alça", dosagem: "40 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 40 mg/dia" },
  { nome: "Ácido Acetilsalicílico (AAS) 100mg", formula: "Ácido Acetilsalicílico", principio: "AAS", classe: "Antiagregante", dosagem: "100 mg", frequencia: "1x/dia após almoço", observacao: "Dose diária: 100 mg/dia" },

  // --- Diabetes, Tireoide & Metabolismo ---
  { nome: "Metformina 850mg", formula: "Cloridrato de Metformina", principio: "Metformina", classe: "Antidiabético Biguanida", dosagem: "850 mg", frequencia: "2x/dia após refeições", observacao: "Dose diária: 1700 mg/dia" },
  { nome: "Metformina XR 500mg", formula: "Cloridrato de Metformina XR", principio: "Metformina", classe: "Antidiabético Biguanida", dosagem: "500 mg", frequencia: "1x/dia ao jantar", observacao: "Dose diária: 500 mg/dia" },
  { nome: "Glibenclamida 5mg", formula: "Glibenclamida", principio: "Glibenclamida", classe: "Sulfonilureia", dosagem: "5 mg", frequencia: "1x/dia antes do café", observacao: "Dose diária: 5 mg/dia" },
  { nome: "Gliclazida MR 30mg", formula: "Gliclazida MR", principio: "Gliclazida", classe: "Sulfonilureia", dosagem: "30 mg", frequencia: "1x/dia no café da manhã", observacao: "Dose diária: 30 mg/dia" },
  { nome: "Dapagliflozina 10mg", formula: "Dapagliflozina", principio: "Dapagliflozina", classe: "iSGLT2", dosagem: "10 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 10 mg/dia" },
  { nome: "Empagliflozina 25mg", formula: "Empagliflozina", principio: "Empagliflozina", classe: "iSGLT2", dosagem: "25 mg", frequencia: "1x/dia pela manhã", observacao: "Dose diária: 25 mg/dia" },
  { nome: "Levotiroxina 50mcg", formula: "Levotiroxina Sódica", principio: "Levotiroxina", classe: "Hormônio Tireoidiano", dosagem: "50 mcg", frequencia: "1x/dia em jejum", observacao: "Dose diária: 50 mcg/dia" },
  { nome: "Levotiroxina 75mcg", formula: "Levotiroxina Sódica", principio: "Levotiroxina", classe: "Hormônio Tireoidiano", dosagem: "75 mcg", frequencia: "1x/dia em jejum", observacao: "Dose diária: 75 mcg/dia" },
  { nome: "Levotiroxina 100mcg", formula: "Levotiroxina Sódica", principio: "Levotiroxina", classe: "Hormônio Tireoidiano", dosagem: "100 mcg", frequencia: "1x/dia em jejum", observacao: "Dose diária: 100 mcg/dia" },
  { nome: "Insulina NPH", formula: "Insulina Humana NPH", principio: "Insulina", classe: "Insulina", dosagem: "Conforme prescrição", frequencia: "Antes do café e ao deitar", observacao: "Controle glicêmico contínuo" },

  // --- Gastro & Pneumo ---
  { nome: "Omeprazol 20mg", formula: "Omeprazol", principio: "Omeprazol", classe: "IBP", dosagem: "20 mg", frequencia: "1x/dia em jejum", observacao: "Dose diária: 20 mg/dia" },
  { nome: "Pantoprazol 40mg", formula: "Pantoprazol Sódico", principio: "Pantoprazol", classe: "IBP", dosagem: "40 mg", frequencia: "1x/dia em jejum", observacao: "Dose diária: 40 mg/dia" },
  { nome: "Esomeprazol 40mg", formula: "Esomeprazol Magnésico", principio: "Esomeprazol", classe: "IBP", dosagem: "40 mg", frequencia: "1x/dia em jejum", observacao: "Dose diária: 40 mg/dia" },
  { nome: "Salbutamol Spray 100mcg", formula: "Sulfato de Salbutamol", principio: "Salbutamol", classe: "Broncodilatador SABA", dosagem: "100 mcg/puff", frequencia: "2 puffs se falta de ar", observacao: "Uso sob demanda" },
  { nome: "Budesonida Spray 200mcg", formula: "Budesonida", principio: "Budesonida", classe: "Corticoide Inalatório", dosagem: "200 mcg", frequencia: "1 inalação 12/12h", observacao: "Uso de manutenção" },
  { nome: "Formoterol + Budesonida 6/200mcg", formula: "Fumarato de Formoterol + Budesonida", principio: "Formoterol + Budesonida", classe: "LABA + Corticoide", dosagem: "6/200 mcg", frequencia: "1 inalação 12/12h", observacao: "Manutenção pulmonar" }
];

function searchMedicamentos(query, limit = 8) {
  if (!query) return [];
  const q = String(query).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (q.length < 1) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  
  return BASE_MEDICAMENTOS.filter(item => {
    const hay = `${item.nome} ${item.formula} ${item.principio} ${item.classe} ${item.dosagem}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return terms.every(t => hay.includes(t));
  }).slice(0, limit);
}

function renderMedications(){
  const boxes=[$("medRows"),$("agilMedRows")].filter(Boolean);
  boxes.forEach(box=>{
    const prefix = box.id === "agilMedRows" ? "agilMed" : "normMed";
    if(!state.medications.length){box.innerHTML='<div class="empty">Nenhuma medicação adicionada.</div>';return;}
    box.innerHTML=state.medications.map((m,i)=>`
      <div class="med-row">
        <div class="med-autocomplete-wrap">
          <input class="input small-input field-span med-input-nome" id="${prefix}_nome_${i}" placeholder="Medicamento / Fórmula..." value="${esc(m.medicamento)}" autocomplete="off" oninput="onMedicationInput(${i}, this.value, '${prefix}')" onfocus="onMedicationFocus(${i}, this.value, '${prefix}')">
          <div id="${prefix}_sug_${i}" class="med-suggestions-dropdown"></div>
        </div>
        <input class="input small-input" id="${prefix}_dose_${i}" placeholder="Dosagem" value="${esc(m.dosagem)}" oninput="editMedication(${i},'dosagem',this.value)">
        <input class="input small-input" id="${prefix}_freq_${i}" placeholder="Frequência" value="${esc(m.frequencia)}" oninput="editMedication(${i},'frequencia',this.value)">
        <input class="input small-input field-span" id="${prefix}_obs_${i}" placeholder="Observação" value="${esc(m.observacao)}" oninput="editMedication(${i},'observacao',this.value)">
        <button type="button" class="remove" onclick="removeMedication(${i})" title="Remover">×</button>
      </div>`).join("");
  });
}

function onMedicationInput(i, val, prefix) {
  editMedication(i, 'medicamento', val);
  const box = $(`${prefix}_sug_${i}`);
  const row = box?.closest(".med-row");
  if (!box) return;

  if (!val || val.trim().length < 1) {
    box.classList.remove("show");
    box.innerHTML = "";
    if (row) row.style.zIndex = "";
    return;
  }

  const results = searchMedicamentos(val, 8);
  if (!results.length) {
    box.classList.remove("show");
    box.innerHTML = "";
    if (row) row.style.zIndex = "";
    return;
  }

  if (row) row.style.zIndex = "250";

  box.innerHTML = results.map(x => `
    <div class="med-option" onmousedown="selectMedicationSuggestion(${i}, '${esc(x.nome)}', '${prefix}'); event.preventDefault();" onclick="selectMedicationSuggestion(${i}, '${esc(x.nome)}', '${prefix}')">
      <span class="med-tag">${esc(x.classe || 'Fármaco')}</span>
      <span style="flex:1">
        <div style="font-weight:700;font-size:12.5px;color:#1E293B">${esc(x.nome)}</div>
        <div style="font-size:11px;color:#64748B">${esc(x.dosagem)} • ${esc(x.frequencia)} ${x.observacao ? `• ${esc(x.observacao)}` : ''}</div>
      </span>
    </div>
  `).join("");
  box.classList.add("show");
}

function onMedicationFocus(i, val, prefix) {
  if (val && val.trim().length >= 1) {
    onMedicationInput(i, val, prefix);
  }
}

function selectMedicationSuggestion(i, nome, prefix) {
  const med = BASE_MEDICAMENTOS.find(x => x.nome === nome);
  if (!med || !state.medications[i]) return;

  const formulaFinal = med.formula || med.nome;
  state.medications[i].medicamento = formulaFinal;
  state.medications[i].dosagem = med.dosagem;
  state.medications[i].frequencia = med.frequencia;
  state.medications[i].observacao = med.observacao;

  const box = $(`${prefix}_sug_${i}`);
  if (box) {
    box.classList.remove("show");
    box.innerHTML = "";
    const row = box.closest(".med-row");
    if (row) row.style.zIndex = "";
  }

  ["agilMed", "normMed"].forEach(pfx => {
    const elNome = $(`${pfx}_nome_${i}`);
    const elDose = $(`${pfx}_dose_${i}`);
    const elFreq = $(`${pfx}_freq_${i}`);
    const elObs = $(`${pfx}_obs_${i}`);
    if (elNome) { elNome.value = formulaFinal; elNome.classList.add("field-autofilled"); setTimeout(() => elNome.classList.remove("field-autofilled"), 1200); }
    if (elDose) { elDose.value = med.dosagem; elDose.classList.add("field-autofilled"); setTimeout(() => elDose.classList.remove("field-autofilled"), 1200); }
    if (elFreq) { elFreq.value = med.frequencia; elFreq.classList.add("field-autofilled"); setTimeout(() => elFreq.classList.remove("field-autofilled"), 1200); }
    if (elObs) { elObs.value = med.observacao; elObs.classList.add("field-autofilled"); setTimeout(() => elObs.classList.remove("field-autofilled"), 1200); }
  });

  toast(`Medicamento autopreenchido: ${formulaFinal} (${med.dosagem})`);
  autoSave();
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
}

function editMedication(i,k,v){
  if (state.medications[i]) {
    state.medications[i][k]=v;
    autoSave();
  }
}
function removeMedication(i){state.medications.splice(i,1);renderMedications();autoSave()}

function addCondition(data={}){
  state.conditions.push({nome:data.nome||"",tratamento:data.tratamento||""});
  renderConditions(); autoSave();
}
function renderConditions(){
  const boxes=[$("condRows"),$("agilCondRows")].filter(Boolean);
  boxes.forEach(box=>{
    if(!state.conditions.length){box.innerHTML='<div class="empty">Nenhuma condição adicionada.</div>';return;}
    box.innerHTML=state.conditions.map((c,i)=>`
      <div class="med-row" style="grid-template-columns:1fr 1.5fr auto">
        <input class="input small-input" placeholder="Doença / condição" value="${esc(c.nome)}" oninput="editCondition(${i},'nome',this.value)">
        <input class="input small-input" placeholder="Tratamento" value="${esc(c.tratamento)}" oninput="editCondition(${i},'tratamento',this.value)">
        <button class="remove" onclick="removeCondition(${i})">×</button>
      </div>`).join("");
  });
}
function editCondition(i,k,v){state.conditions[i][k]=v;autoSave()}
function removeCondition(i){state.conditions.splice(i,1);renderConditions();autoSave()}

function renderExam(){
  const sel=$("exameFisicoTipo");
  let chosen=state.exameFisicoTipo||"";
  // migrate legacy exam object by taking the first answered criterion
  if(!chosen&&state.exam&&typeof state.exam==="object"){
    const legacyIndex=Object.keys(state.exam).map(Number).find(i=>Number.isFinite(i)&&state.exam[i]?.value);
    if(Number.isFinite(legacyIndex)) chosen=examItems[legacyIndex]?.[0]||"";
  }
  state.exameFisicoTipo=chosen;
  if(sel)sel.value=chosen;
  const desc=$("alteracoesClinicasExames");if(desc)desc.value=state.alteracoesClinicasExames||state.examDescription||"";
  const answered=chosen?1:0;
  const prog=$("examProgress");if(prog)prog.textContent=`${answered}/1 categoria selecionada`;
}
function setExamType(v){state.exameFisicoTipo=v;state.exam={selected:v};autoSave();renderExam()}
function setExamDescription(v){state.alteracoesClinicasExames=v;state.examDescription=v;autoSave()}

const FIXED_QUESITOS=[
  {id:1,pergunta:"Há doença(s) ou sequela(s) de doença(s) prévia(s)?"},
  {id:2,pergunta:"A(s) doença(s) ou sequela(s) de doença(s) prévia(s) gera(m) limitação(ões) para periciando(a)?"},
  {id:3,pergunta:"A(s) limitação(ões) impede(m) o(a) periciando(a) de exercer alguma atividade do rol?"}
];
const QuesitoService={
  normalize(value){ const v=String(value??"").trim().toLowerCase(); if(v==="sim") return "Sim"; if(v==="não"||v==="nao") return "Não"; return ""; },
  ensure(){ const old=Array.isArray(state.quesitos)?state.quesitos:[]; return FIXED_QUESITOS.map((q,i)=>{const byId=old.find(x=>Number(x?.id)===q.id); const resposta=this.normalize(old[i]?.resposta ?? byId?.resposta); return {id:q.id,pergunta:q.pergunta,resposta};}); },
  get(){ state.quesitos=this.ensure(); return JSON.parse(JSON.stringify(state.quesitos)); },
  getAnswer(i){ return this.normalize(this.get()[i]?.resposta); },
  set(i,value){ state.quesitos=this.ensure(); if(i<0||i>2)return false; const normalized=this.normalize(value); state.quesitos[i].resposta=normalized; return !!normalized; },
  validate(){ const qs=this.get(); const answers=qs.map(q=>this.normalize(q.resposta)); const invalid=answers.filter(v=>v!==""&&v!=="Sim"&&v!=="Não").length; const answered=answers.filter(Boolean).length; const allSame=answered===3&&new Set(answers).size===1; const blocking=answered<3?[`Quesitos: ${3-answered} resposta(s) ausente(s).`]:[]; const warnings=allSame?["As três respostas estão iguais; revisar consistência com os achados registrados."]:[]; return {valid:blocking.length===0&&invalid===0,answers,answered,invalid,allSame,mixed:answered===3&&!allSame,blocking,warnings,status:answered===3?"CONCLUIDA":"PENDENTE"}; },
  persist(){ return this.get(); },
  restore(){ state.quesitos=this.ensure(); return this.get(); },
  status(){ const v=this.validate(); return {respondidos:`${v.answered}/3`,status:v.status,concluida:v.valid,blocking:v.blocking,warnings:v.warnings}; }
};
function ensureFixedQuesitos(){QuesitoService.restore();}
function syncQuesitoStateFromDOM(){
  QuesitoService.restore();
  FIXED_QUESITOS.forEach((q,i)=>{const checked=document.querySelector(`input[name="quesito-${i}"]:checked`); if(checked) QuesitoService.set(i,checked.value);});
  state.quesitos=QuesitoService.get();
  return state.quesitos.map(q=>q.resposta);
}
function getQuesitoAnswers(){ return QuesitoService.validate().answers; }
function getQuesitoValidation(){ return QuesitoService.validate(); }
function renderAgilQuesitos() {
  const box = $("agilQuesitosList");
  if (!box) return;
  const qs = QuesitoService.get();
  box.innerHTML = qs.map((q, i) => {
    const isSim = q.resposta === "Sim";
    const isNao = q.resposta === "Não";
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;background:#fff;border:1px solid #E2E8F0;border-radius:6px;gap:8px">
        <span style="font-size:12px;color:#334155;font-weight:600;flex:1">${i+1}) ${esc(q.pergunta)}</span>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn" style="padding:3px 12px;font-size:11.5px;font-weight:700;border-radius:5px;cursor:pointer;border:1.5px solid ${isSim ? '#059669' : '#CBD5E1'};background:${isSim ? '#DEF7EC' : '#fff'};color:${isSim ? '#03543F' : '#64748B'}" onclick="setQuesitoAnswer(${i},'Sim')">Sim</button>
          <button type="button" class="btn" style="padding:3px 12px;font-size:11.5px;font-weight:700;border-radius:5px;cursor:pointer;border:1.5px solid ${isNao ? '#DC2626' : '#CBD5E1'};background:${isNao ? '#FDE8E8' : '#fff'};color:${isNao ? '#9B1C1C' : '#64748B'}" onclick="setQuesitoAnswer(${i},'Não')">Não</button>
        </div>
      </div>
    `;
  }).join("");

  const badge = $("agilQuesitosStatusBadge");
  if (badge) {
    const ans = QuesitoService.validate().answered;
    if (ans === 3) {
      badge.textContent = "3/3 Respondidos";
      badge.style.background = "#DCFCE7";
      badge.style.color = "#15803D";
    } else {
      badge.textContent = `${ans}/3 Respondidos`;
      badge.style.background = "#FEF3C7";
      badge.style.color = "#92400E";
    }
  }
}

function ajustarQuesitosPorParecerEReadaptacao() {
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const p = String(state.parecer || getRadio("parecer") || "FAVORÁVEL").toUpperCase();
  const isFav = p.includes("FAV") || isRetroInv;
  const isReadap = String(state.readaptado || state.aux?.readaptado || (typeof getRadio === 'function' ? (getRadio("readaptado") || getRadio("agilReadaptado")) : "") || "").trim().toLowerCase() === "sim";

  QuesitoService.set(0, "Sim");
  if (isFav) {
    QuesitoService.set(1, "Sim");
    QuesitoService.set(2, "Sim");
  } else {
    // Parecer CONTRÁRIO (com expedição em dia):
    // Se colaborador for readaptado: 1) Sim, 2) Sim, 3) Não
    // Se NÃO for readaptado: 1) Sim, 2) Não, 3) Não
    QuesitoService.set(1, isReadap ? "Sim" : "Não");
    QuesitoService.set(2, "Não");
  }
  state.quesitos = QuesitoService.get();
  renderQuesitos();
}

function ensureDefaultQuesitos(force) {
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const p = String(state.parecer || getRadio("parecer") || "FAVORÁVEL").toUpperCase();
  const isFav = p.includes("FAV") || isRetroInv;
  const isReadap = String(state.readaptado || state.aux?.readaptado || (typeof getRadio === 'function' ? (getRadio("readaptado") || getRadio("agilReadaptado")) : "") || "").trim().toLowerCase() === "sim";
  const isAgil = !document.body.classList.contains("extended-mode");
  if (isAgil || force || QuesitoService.validate().answered < 3) {
    QuesitoService.set(0, "Sim");
    if (isFav) {
      QuesitoService.set(1, "Sim");
      QuesitoService.set(2, "Sim");
    } else {
      QuesitoService.set(1, isReadap ? "Sim" : "Não");
      QuesitoService.set(2, "Não");
    }
  }
  state.quesitos = QuesitoService.get();
}

function renderQuesitos(){
  ensureFixedQuesitos(); const box=$("quesitos");
  if(box) {
    box.innerHTML=QuesitoService.get().map((q,i)=>`<div class="quesito-fixed ${q.resposta?"answered":"unanswered"}"><div class="q-title"><span>${i+1}) ${esc(q.pergunta)}</span><span class="q-state">${q.resposta?`✓ ${esc(q.resposta)}`:"Pendente"}</span></div><div class="q-answer"><label class="choice"><input type="radio" name="quesito-${i}" value="Sim" ${q.resposta==="Sim"?"checked":""} onchange="setQuesitoAnswer(${i},'Sim')"><span>Sim</span></label><label class="choice"><input type="radio" name="quesito-${i}" value="Não" ${q.resposta==="Não"?"checked":""} onchange="setQuesitoAnswer(${i},'Não')"><span>Não</span></label></div></div>`).join("");
  }
  renderAgilQuesitos();
  updateQuesitoWarning();
}
function setQuesitoAnswer(i,v){
  QuesitoService.set(i,v); const card=document.querySelectorAll(".quesito-fixed")[i]; if(card){card.classList.toggle("answered",!!QuesitoService.getAnswer(i));card.classList.toggle("unanswered",!QuesitoService.getAnswer(i));const st=card.querySelector(".q-state");if(st)st.textContent=QuesitoService.getAnswer(i)?`✓ ${QuesitoService.getAnswer(i)}`:"Pendente";}
  renderAgilQuesitos(); updateQuesitoWarning(); updateStepValidation(); if (typeof verificarCoerenciaPericial === "function") verificarCoerenciaPericial(); if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil(); autoSave();
}
function updateQuesitoWarning(){
  const box=$("quesitosWarning");if(!box)return; const qv=QuesitoService.validate();
  if(qv.answered<3) box.innerHTML=`<div class="q-warning"><strong>Quesitos incompletos</strong><br>${qv.answered}/3 respondidos. Responda os três quesitos para concluir esta etapa.</div>`;
  else if(qv.allSame) box.innerHTML='<div class="q-warning"><strong>Revisão recomendada</strong><br>As três respostas estão iguais. Isso não significa pendência: as três respostas estão registradas.</div>';
  else box.innerHTML='<div class="notice" style="margin-top:10px;background:var(--green-soft);border-color:#B8E7C8;color:#176B3B"><strong>✓ Etapa concluída</strong><br>3/3 quesitos respondidos (Sim/Não).</div>';
}

const ValidationEngine={
  get(){
    syncState();
    const q=QuesitoService.validate();
    // Índice de etapas é 1-based em todo o produto. Isso evita o bug em que
    // um bloqueio da etapa 2 aparecia como etapa 3 e assim por diante.
    const by={};
    for(let i=1;i<=9;i++) by[i]=[];
    const required=[
      [2,"Cargo",state.aux.cargo],
      [2,"Idade",state.aux.idade],
      [2,"Readaptado",state.readaptado],
      [2,"Doença que motivou o afastamento",state.aux.doencaMotivo],
      [2,"Sintomas / limitações referidos",state.aux.sintomasLimitacao],
      [4,"CID",state.aux.cid],
      [5,"Tipo de exame físico/mental",state.exameFisicoTipo],
      [6,"Limitação funcional",state.limitacaoFuncional],
      [6,"Limitação das atividades do Rol",state.limitacaoRol],
      [7,"Quesitos",q.answered===3?"respondido":""],
      [8,"Capacidade laborativa",state.capacidade],
      [8,"Justificativa Parecer Final",state.aux.justificativa],
      [8,"Parecer",state.parecer]
    ];
    required.forEach(([step,label,v])=>{
      const ok=(step===6 ? isYesNoAnswer(v) : String(v??"").trim()!=="");
      if(!ok)by[step].push(label);
    });
    if (String(state.exameFisicoTipo || "").trim().toLowerCase() === "outros") {
      const descExame = state.exameFisicoDescricao || $("exameFisicoDescricao")?.value || "";
      if (!String(descExame).trim()) {
        by[5].push("Exame Físico Geral — achados observados");
      }
    }
    const blocking=[...Object.values(by).flat(), ...q.blocking.filter(x=>!String(x).startsWith("Quesitos:"))];
    const warnings=[...q.warnings];
    const recommendations=[];
    if(q.answered===3&&q.allSame) recommendations.push("Revisar as três respostas dos quesitos com base nos achados registrados.");

    // 🛡️ Regras de Ouro e-SISLA / DPME — Coerência Pericial
    const pFinal = String(state.parecer || getRadio("parecer") || "").toUpperCase();
    const q1Ans = QuesitoService.getAnswer(0);
    const q2Ans = QuesitoService.getAnswer(1);
    const q3Ans = QuesitoService.getAnswer(2);
    
    if (pFinal === "FAVORÁVEL") {
      if (q3Ans === "Não") {
        warnings.push("🛡️ Incoerência Grave e-SISLA: Parecer FAVORÁVEL com Quesito 3 respondido como 'Não' (limitação não impede atividades). Isso gera nulidade técnica do laudo.");
      }
      if (q1Ans === "Não") {
        warnings.push("🛡️ Incoerência e-SISLA: Parecer FAVORÁVEL com Quesito 1 respondido como 'Não' (sem comprovação de doença/sequela prévia).");
      }
      if (q2Ans === "Não") {
        warnings.push("🛡️ Incoerência e-SISLA: Parecer FAVORÁVEL com Quesito 2 respondido como 'Não' (a doença não gera limitações).");
      }
    } else if (pFinal === "CONTRÁRIO" && !Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida)) {
      if (q3Ans === "Sim") {
        warnings.push("🛡️ Incoerência Grave e-SISLA: Parecer CONTRÁRIO com Quesito 3 respondido como 'Sim' (afirma impedimento para o cargo). Contradição manifesta passível de recurso pericial.");
      }
    }

    // 📏 Limite de Caracteres e-SISLA (2.000 caracteres no Oracle do Estado)
    const checagensTexto = [
      { nome: "Queixa e Duração", texto: state.aux?.doencaMotivo || state.doencaMotivo },
      { nome: "Antecedentes Mórbidos", texto: state.aux?.historicoPregresso || state.historicoPregresso },
      { nome: "Atestado / Relatórios", texto: state.aux?.obsDocumentos || $("obsDocumentos")?.value },
      { nome: "Exame Físico Geral", texto: state.exameFisicoDescricao || $("exameFisicoDescricao")?.value },
      { nome: "Alterações Clínicas / Exames Complementares", texto: state.alteracoesClinicasExames || $("alteracoesClinicasExames")?.value },
      { nome: "Limitações / Atividades", texto: state.aux?.sintomasLimitacao || state.aux?.atividadesComprometidas || state.aux?.descLimitacao },
      { nome: "Justificativa Parecer Final", texto: state.aux?.justificativa || state.justificativa }
    ];
    checagensTexto.forEach(ct => {
      const len = String(ct.texto || "").length;
      if (len > 2000) {
        warnings.push(`📏 Limite e-SISLA Excedido: O campo '${ct.nome}' possui ${len.toLocaleString('pt-BR')} caracteres (máximo permitido: 2.000). O texto será cortado no e-SISLA.`);
      }
    });

    // 🏛️ Regra dos 90 / 180 dias de afastamento (Junta Médica / Readaptação)
    const diasAtuaisVal = parseInt(state.aux?.diasConcedidos || state.aux?.diasSolicitados || $("agilDiasSolicitados")?.value || $("diasSolicitados")?.value || 0, 10) || 0;
    const diasHistVal = window._diasHistoricoAcumulado || 0;
    const totalAfastamento = diasAtuaisVal + diasHistVal;
    if (totalAfastamento >= 180) {
      warnings.push(`🚨 Alerta DPME / Lei 10.261/68: Afastamento acumulado de ${totalAfastamento} dias (≥ 180 dias). Avaliação obrigatória por Junta Médica para Readaptação Funcional.`);
    } else if (totalAfastamento >= 90) {
      recommendations.push(`🏛️ Diretriz DPME (Afastamento ≥ 90 dias): Servidor acumula ${totalAfastamento} dias de afastamento. Recomenda-se registrar sugestão de Junta Médica para Readaptação.`);
    }
    const stepData=Object.fromEntries(Object.entries(by).map(([step,items])=>[step,{status:items.length?"PENDENTE":"CONCLUIDA",pending:items,count:items.length}]));
    return {valid:blocking.length===0,blocking,warnings,recommendations,steps:stepData,quesitos:q,score:Math.max(0,Math.round((13-blocking.length)/13*100))};
  },
  summary(){ return this.get(); }
};
function getMissingByStep(){
  const result=ValidationEngine.get();
  const out=Array.from({length:10},()=>[]);
  Object.entries(result.steps||{}).forEach(([step,data])=>{ out[Number(step)]=data.pending||[]; });
  return out;
}
function focusValidationItem(step,label){
  go(Number(step));
  const labels={
    "CRM/CRO do médico assistente":"crmCro",
    "CID":"cid",
    "Data do atestado/relatório":"dataDocumento",
    "Dias solicitados":"diasSolicitados",
    "Cargo":"cargo",
    "Idade":"idade",
    "Doença que motivou o afastamento":"doencaMotivo",
    "Início do tratamento":"inicioTratamento",
    "Sintomas / limitações referidos":"sintomasLimitacao",
    "Tipo de exame físico/mental":"exameFisicoTipo",
    "Exame Físico Geral — achados observados":"exameFisicoDescricao",
    "Alterações clínicas / exames complementares":"alteracoesClinicasExames",
    "Limitação funcional":"limitacaoFuncional",
    "Limitação das atividades do Rol":"limitacaoRol",
    "Capacidade laborativa":"capacidade",
    "Justificativa Parecer Final":"justificativa",
    "Parecer":"parecer"
  };
  const id=labels[label];
  if(id){ setTimeout(()=>{ const el=$(id); if(el){el.scrollIntoView({block:"center",behavior:"smooth"}); try{el.focus({preventScroll:true});}catch(_){} } },80); return; }
  if(label==="Readaptado"){setTimeout(()=>$("readaptado")?.scrollIntoView({block:"center",behavior:"smooth"}),80);}
  if(label==="Quesitos"){setTimeout(()=>$("quesitos")?.scrollIntoView({block:"center",behavior:"smooth"}),80);}
}

function renderParecerHint(){
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  let p = getRadio("parecer");
  if (isRetroInv && p === "FAVORÁVEL") {
    p = "CONTRÁRIO";
    setRadio("parecer", "CONTRÁRIO");
    setRadio("agilParecer", "CONTRÁRIO");
    if (typeof toast === "function") {
      toast("⚠️ Retroação inválida (> 3 dias): o Parecer deve permanecer CONTRÁRIO conforme norma administrativa.");
    }
  }
  if (p === "FAVORÁVEL" || p === "CONTRÁRIO") {
    state.parecer = p;
    state.parecerManualOverride = p;
    if (!state.aux) state.aux = {};
    state.aux.parecer = p;
    setRadio("agilParecer", p);
    if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") {
      atualizarEstiloBotoesParecerDataAntiga();
    }
  }

  $("parecerHint").textContent = p === "CONTRÁRIO"
    ? "Parecer CONTRÁRIO selecionado. Garanta que a justificativa esteja preenchida e coerente com os achados."
    : p === "FAVORÁVEL"
      ? (state.outrosResultado === "Normal" ? "Parecer FAVORÁVEL selecionado (Homologação Retrospectiva com Exame Físico Normal)." : "Parecer FAVORÁVEL selecionado. Garanta que a justificativa esteja preenchida e coerente com os achados.")
      : "Selecione o parecer definido pelo médico.";

  if (p === "FAVORÁVEL") {
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    setRadio("limitacaoFuncional", "Sim");
    setRadio("limitacaoRol", "Sim");
    state.capacidade = "Capacidade parcial e temporariamente prejudicada";
    setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
    if (typeof QuesitoService !== "undefined") {
      QuesitoService.set(0, "Sim");
      QuesitoService.set(1, "Sim");
      QuesitoService.set(2, "Sim");
      if (typeof renderQuesitos === "function") renderQuesitos();
    }
    const curLim = state.descLimitacao || state.aux?.descLimitacao || "";
    if (!curLim || isContraryLimitationText(curLim)) {
      const novaLim = (typeof gerarNarrativaLimitacoesMelhoriaContinua === "function") ? gerarNarrativaLimitacoesMelhoriaContinua(state, values()) : "";
      if (novaLim) {
        state.descLimitacao = novaLim;
        if (!state.aux) state.aux = {};
        state.aux.descLimitacao = novaLim;
        if ($("descLimitacao")) $("descLimitacao").value = novaLim;
        if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = novaLim;
      }
    }
    if (state.outrosResultado === "Normal") {
      if (typeof concederMesmosDiasAtestado === "function") concederMesmosDiasAtestado();
    }
  }
}

function values(){
  syncState();
  const a = state.aux || {};
  return {
    atendimento: state.atendimento,
    dataAtendimento: a.dataAtd,
    horaInicio: a.horaAtd,
    medicoResponsavel: state.medico,
    crmResponsavel: a.crmResponsavel,
    nomePaciente: a.nomePaciente || state.nomePaciente || "",
    cpfPaciente: a.cpfPaciente || state.cpfPaciente || "",
    cargo: a.cargo,
    tempoCargo: a.tempoCargo,
    unidadeTempo: a.tempoUnidade,
    idade: a.idade,
    readaptado: state.readaptado,
    atividadesReadaptado: a.atividadesReadaptado,
    queixaDuracao: a.queixaDuracao || state.queixaDuracao || "",
    doencaMotivo: a.doencaMotivo,
    inicioTratamento: a.inicioTratamento,
    frequenciaConsultas: a.freqConsultas,
    sintomasLimitacao: a.sintomasLimitacao,
    medicamentos: state.medications,
    alteracaoDosagem: state.alteracaoMed,
    dataAlteracaoMed: a.dataAlteracaoMed,
    obsAlteracaoMed: a.obsAlteracaoMed,
    psicoterapia: state.psicoterapia,
    fisioterapia: state.fisioterapia,
    obsTerapias: a.obsTerapias,
    outrasDoencas: state.outrasDoencas,
    condicoes: state.conditions,
    historicoPregresso: a.historicoPregresso || state.historicoPregresso || "",
    crmCro: a.crmCro,
    cid: a.cid || state.cid || "",
    cidsSecundarios: state.cidsSecundarios || [],
    dataDocumento: a.dataDocumento,
    diasSolicitados: a.diasSolicitados,
    obsDocumentos: a.obsDocumentos,
    documentosComplementares: state.documentosComplementares,
    exame: state.exam,
    exameFisicoTipo: state.exameFisicoTipo || a.exameFisicoTipo || "",
    outrosSubtipo: state.outrosSubtipo || a.outrosSubtipo || state.areaExameClinico || a.areaExameClinico || "",
    outrosResultado: state.outrosResultado || a.outrosResultado || state.resultadoAvaliacao || a.resultadoAvaliacao || "",
    areaExameClinico: state.areaExameClinico || a.areaExameClinico || state.outrosSubtipo || a.outrosSubtipo || "",
    resultadoAvaliacao: state.resultadoAvaliacao || a.resultadoAvaliacao || state.outrosResultado || a.outrosResultado || "",
    exameMentalResultado: state.exameMentalResultado || a.exameMentalResultado || "",
    osteomuscularResultado: state.osteomuscularResultado || a.osteomuscularResultado || "",
    osteomuscularRegioes: state.osteomuscularRegioes || a.osteomuscularRegioes || {},
    altura: state.altura || a.altura || state.agilAltura || a.agilAltura || state.biotipoAltura || "",
    peso: state.peso || a.peso || state.agilPeso || a.agilPeso || state.biotipoPeso || "",
    exameFisicoDescricao: state.exameFisicoDescricao || a.exameFisicoDescricao || "",
    pressaoSistolica: a.pressaoSistolica || state.pressaoSistolica || "",
    pressaoDiastolica: a.pressaoDiastolica || state.pressaoDiastolica || "",
    pulso: a.pulso || state.pulso || "",
    alteracoesClinicasExames: state.alteracoesClinicasExames || a.alteracoesClinicasExames || "",
    limitacaoFuncional: state.limitacaoFuncional,
    descLimitacao: a.descLimitacao || state.descLimitacao || "",
    limitacaoRol: state.limitacaoRol,
    atividadesComprometidas: a.atividadesComprometidas || state.atividadesComprometidas || "",
    obsLimitacoes: a.obsLimitacoes || state.obsLimitacoes || "",
    quesitos: state.quesitos,
    capacidade: state.capacidade,
    justificativa: a.justificativa || state.justificativa || "",
    parecer: state.parecer,
    finalizado: !!state.finalizado,
    finalizadoEm: state.finalizadoEm || "",
    aux: a
  };
}

function missingFields(){return ValidationEngine.get().blocking;}
function renderReview(){
  syncState();
  syncQuesitoStateFromDOM();
  const validation=ValidationEngine.get();
  const byStep=validation.steps;
  if($("reviewWarnings") && isFinalizedReadOnly()){
    const lockedNotice='<div class="notice" style="margin-bottom:8px;background:#F4F7FB;border-color:#C9D7E8;color:#33526E"><strong>Modo leitura.</strong><br>Este atendimento está finalizado. A prévia, exportação e análises de apoio permanecem disponíveis; alterações exigem reabertura pela Gestão.</div>';
    $("reviewWarnings").innerHTML=lockedNotice+($("reviewWarnings").innerHTML||"");
  }
  const miss=validation.blocking;const rs=$("reviewStatus");if(rs){rs.className=`review-status ${miss.length?"error":"ok"}`;rs.innerHTML=`<span class="review-symbol">${miss.length?"🔴":"🟢"}</span><span>${miss.length?`Existem ${miss.length} pendência(s) que impedem a finalização.`:"Sem pendências críticas nos campos obrigatórios."}</span>`;}
  $("reviewWarnings").innerHTML=(miss.length?`<div class="notice warning"><strong>Bloqueios de finalização: ${miss.length}</strong><div style="margin-top:7px">${Object.entries(byStep).slice(0).flatMap(([step,item])=>(item.pending||[]).map(x=>`<button type="button" class="btn btn-outline" style="margin:3px 6px 3px 0;padding:5px 8px;font-size:10px" onclick="focusValidationItem(${step},${JSON.stringify(x)})">Etapa ${step}: ${esc(x)}</button>`)).join("")}</div></div>`:`<div class="notice" style="background:var(--green-soft);border-color:#B8E7C8;color:#176B3B"><strong>✓ Nenhum bloqueio estrutural.</strong></div>`)+((validation.warnings||[]).length?`<div class="notice warning" style="margin-top:8px"><strong>Alertas:</strong><ul style="margin:6px 0 0 18px">${validation.warnings.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:"")+((validation.recommendations||[]).length?`<div class="notice" style="margin-top:8px"><strong>Revisões recomendadas:</strong><ul style="margin:6px 0 0 18px">${validation.recommendations.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:"");

  const qv=getQuesitoValidation();
  const qSummary=qv.answered===3 ? (qv.allSame ? "Revisão necessária: as três respostas estão iguais." : "Quesitos respondidos: respostas Sim/Não registradas.") : `Quesitos respondidos: ${qv.answered}/3.`;
  const qSummaryBox=$("quesitosReviewSummary"); if(qSummaryBox) qSummaryBox.textContent=qSummary;
  const v=values();
  const ex = Object.values(v.exame||{}).filter(x=>x?.value).map(x=>x.value).join(" | ");
  const cards = [
    ["Identificação",[
      ["Atendimento",v.atendimento],["Data",formatDate(v.dataAtendimento)],["Médico",v.medico],["CRM/CRO responsável",v.crmResponsavel]
    ]],
    ["Queixa e duração",[
      ["Cargo",v.cargo],["Tempo no cargo",v.tempoCargo?`${v.tempoCargo} ${v.unidadeTempo}`:""],["Idade",v.idade],["Readaptado",v.readaptado],
      ["Atividades atuais",v.atividadesReadaptado],["Queixa e duração",v.queixaDuracao],["Doença",v.doencaMotivo],["Início do tratamento",formatDate(v.inicioTratamento)],
      ["Frequência das consultas",v.frequenciaConsultas],["Sintomas",v.sintomasLimitacao]
    ]],
    ["Antecedentes / documentação",[
      ["Outras doenças",v.outrasDoencas],["Condições",v.condicoes.map(c=>`${c.nome} — ${c.tratamento}`).join("; ")], ["Antecedentes mórbidos",v.historicoPregresso],
      ["CRM/CRO assistente",v.crmCro],["CID",v.cid + (v.cidsSecundarios && v.cidsSecundarios.length ? " (Outros CIDs: " + v.cidsSecundarios.map(s => typeof s === "object" ? `${s.cid}${s.descricao ? " - " + s.descricao : ""}` : s).join(", ") + ")" : "")],["Data documento",formatDate(v.dataDocumento)],["Dias",v.diasSolicitados]
    ]],
    ["Limitações",[
      ["Limitação funcional",v.limitacaoFuncional],["Descrição da limitação",v.descLimitacao],["Alterações clínicas / exames",v.alteracoesClinicasExames],["Limitação no Rol",v.limitacaoRol],["Atividades comprometidas",v.atividadesComprometidas],["Observações",v.obsLimitacoes]
    ]],
    ["Justificativa / parecer",[
      ["Capacidade",v.capacidade],["Justificativa",v.justificativa],["Parecer",v.parecer]
    ]],
    ["Exame físico/mental",[
      ["Categoria selecionada",v.exameFisicoTipo||"—"],
      ["Descrição",v.exameFisicoDescricao||v.alteracoesClinicasExames||"—"]
    ]],
    ["Resposta aos quesitos",(v.quesitos||[]).slice(0,3).map((q,i)=>[`Q${i+1}`,q.resposta||"Pendente"])],
    ["Documentação",(v.documentosComplementares||[]).map((d,i)=>[`Documento ${i+1}`,[d.tipo,d.data, d.resultado].filter(Boolean).join(" — ")]).slice(0,5)]
  ];
  $("reviewGrid").innerHTML=cards.map(c=>`<div class="review-card"><h3>${c[0]}</h3>${c[1].map(r=>`<div class="review-row"><b>${esc(r[0])}</b><span>${esc(r[1]||"—")}</span></div>`).join("")}</div>`).join("");
}

function openHistory(){
  $("historyDraft").value=$("historicoPregresso").value||"";
  $("historyModal").classList.add("show");
}
function closeModal(id){$(id).classList.remove("show")}
function applyHistory(){
  $("historicoPregresso").value=$("historyDraft").value;
  closeModal("historyModal");autoSave();toast("Histórico aplicado ao formulário.");
}

function exportJSON(){
  const data=values();
  data.exportadoEm=new Date().toISOString();
  data.finalizado=state.finalizado||false;
  download(`ATD-${data.atendimento||"sem-numero"}.json`,JSON.stringify(data,null,2),"application/json;charset=utf-8");
}
function download(name,content,type){
  const blob=new Blob([content],{type}); const url=URL.createObjectURL(blob);
  const a=document.createElement("a"); a.href=url; a.download=name; document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

function printText(v){
  const t=String(v??"").trim();
  return t ? esc(t).replace(/\n/g,"<br>") : "—";
}
function printField(label,value,opts={}){
  const t=String(value??"").trim();
  if(!t && !opts.showEmpty) return "";
  const cls=opts.emphasis?" print-field emphasis":" print-field";
  return `<div class="${cls}"><span class="print-label">${esc(label)}</span><span class="print-value">${t?printText(t):"—"}</span></div>`;
}
function printBullet(text){
  const t=String(text??"").trim();
  return t?`<li>${printText(t)}</li>`:"";
}
function printSection(title,body,opts={}){
  if(!body || !String(body).replace(/<[^>]*>/g,"").trim()) return "";
  return `<section class="print-section${opts.highlight?" highlight":""}"><h2>${esc(title)}</h2>${body}</section>`;
}
function buildPrint(){
  const v=values();
  const compact=(value)=>String(value??"").trim();
  const meds=(v.medicamentos||[]).filter(m=>compact(m.medicamento)).map(m=>{
    const base=[compact(m.medicamento),compact(m.dosagem),compact(m.frequencia)].filter(Boolean).join(" • ");
    return base + (compact(m.observacao)?` — ${esc(m.observacao)}`:"");
  });
  const cond=(v.condicoes||[]).filter(c=>compact(c.nome)).map(c=>`${esc(c.nome)}${compact(c.tratamento)?` — ${esc(c.tratamento)}`:""}`);
  const examType=v.exameFisicoTipo||v.exame?.selected||"";
  const examHtml=examType?`<div class="print-exam-single"><b>${esc(examType)}</b>${(v.exameFisicoDescricao||v.alteracoesClinicasExames)?`<div style="margin-top:3px">${printText(v.exameFisicoDescricao||v.alteracoesClinicasExames)}</div>`:""}</div>`:'<p class="print-muted">Nenhum tipo de exame selecionado.</p>';
  const ques=(v.quesitos||[]).filter(q=>compact(q.pergunta)||compact(q.resposta));
  const quesHtml=ques.length?`<div class="print-quesitos">${ques.map((q,i)=>`<div class="print-quesito"><strong>${i+1}.</strong><div><b>Quesito</b><div>${printText(q.pergunta||"—")}</div>${compact(q.resposta)?`<b class="answer-label">Resposta</b><div>${printText(q.resposta)}</div>`:""}</div></div>`).join("")}</div>`:'<p class="print-muted">Nenhum quesito registrado.</p>';

  const synthesis=[
    printField("Idade",v.idade),
    printField("Cargo",v.cargo),
    printField("CID",v.cid + (v.cidsSecundarios && v.cidsSecundarios.length ? " (Outros CIDs: " + v.cidsSecundarios.map(s => typeof s === "object" ? `${s.cid}${s.descricao ? " - " + s.descricao : ""}` : s).join(", ") + ")" : "")),
    printField("Dias solicitados",v.diasSolicitados),
    printField("Capacidade laborativa",v.capacidade,{emphasis:true}),
    printField("Parecer",v.parecer,{emphasis:true})
  ].join("");

  const context=[
    printField("Doença / motivo",v.doencaMotivo),
    printField("Sintomas e limitações",v.sintomasLimitacao),
    printField("Início do tratamento",formatDate(v.inicioTratamento)),
    printField("Frequência das consultas",v.frequenciaConsultas),
    printField("Medicações",meds.join("\n")),
    printField("Terapias",[
      v.psicoterapia?"Psicoterapia":"",
      v.fisioterapia?"Fisioterapia":""
    ].filter(Boolean).join(" • ")),
    printField("Outras condições",cond.join("\n")),
    printField("Histórico pregresso",v.historicoPregresso)
  ].join("");

  const limitation=[
    printField("Limitação funcional",v.limitacaoFuncional),
    printField("Descrição",v.descLimitacao),
    printField("Limitação no rol",v.limitacaoRol),
    printField("Atividades comprometidas",v.atividadesComprometidas),
    printField("Observações",v.obsLimitacoes)
  ].join("");

  const docsHtml=(v.documentosComplementares||[]).filter(d=>compact(d.tipo)||compact(d.data)||compact(d.resultado)).map(d=>`<div class="print-field"><span class="print-label">${esc([compact(d.tipo),formatDate(d.data)].filter(Boolean).join(" — "))}</span><span class="print-value">${printText(d.resultado||"—")}</span></div>`).join("");
  const doc=[
    printField("Médico assistente",v.crmCro),
    printField("Data do documento",formatDate(v.dataDocumento)),
    docsHtml,
    printField("Observações",v.obsDocumentos)
  ].join("");

  const justification=printField("Justificativa pericial",v.justificativa,{emphasis:true});
  const administrative=[
    printField("Atendimento",v.atendimento),
    printField("Data",formatDate(v.dataAtendimento)),
    printField("Horário",v.horaInicio),
    printField("Médico responsável",v.medicoResponsavel),
    printField("Tempo no cargo",[v.tempoCargo,v.unidadeTempo].filter(Boolean).join(" ")),
    printField("Readaptado",v.readaptado),
    printField("Atividades atuais",v.atividadesReadaptado)
  ].join("");

  const aiNote=`<div class="print-disclaimer"><b>Nota:</b> O documento reproduz as informações registradas no atendimento. O CID é elemento de contextualização clínica e não determina, isoladamente, incapacidade laborativa ou nexo causal.</div>`;

  $("printArea").innerHTML=`
    <div class="print-document">
      <header class="print-header">
        <div class="print-brand">
          <img src="${LOGO_DATA}" alt="Ambiental">
          <div><div class="print-kicker">AMBIENTAL</div><h1>Avaliação Médica Pericial — LTS</h1><p>Documento de síntese pericial</p></div>
        </div>
        <div class="print-doc-id"><b>${esc(v.atendimento||"—")}</b><span>${esc(formatDate(v.dataAtendimento)||"—")}</span></div>
      </header>

      <div class="print-summary">${synthesis}</div>

      ${printSection("1 — Identificação e contexto do atendimento",administrative)}
      ${printSection("2 — Antecedentes mórbidos",`${printField("Paciente",v.nomePaciente)}${printField("CPF",v.cpfPaciente)}<div class="print-field"><span class="print-label">Queixa e duração</span><span class="print-value">${printText(v.queixaDuracao)}</span></div>${context}`)}
      ${printSection("3 — Atestado / Relatório / Exames Complementares",doc)}
      ${printSection("4 — Exame Físico Geral / Mental",examHtml)}
      ${printSection("5 — Descrição das Alterações Clínicas encontradas e Relato dos Exames Complementares",printField("Descrição",v.alteracoesClinicasExames))}
      ${printSection("6 — Descrição da(s) Limitação(ções) Física(s) e/ou Mental(is) encontrada(s)",limitation)}
      ${printSection("7 — Resposta aos quesitos",quesHtml)}
      ${printSection("8 — Justificativa Parecer Final",`${justification}<div class="print-verdict"><span>Capacidade</span><strong>${esc(v.capacidade||"—")}</strong><span>Parecer</span><strong>${esc(v.parecer||"—")}</strong></div><div class="print-legal">Parecer emitido pelo Coordenador de Ingresso, Licenças, Readaptação e Aposentadoria, à vista do que prevê o artigo 32, do Decreto nº 69.234, de 23/12/2024 c/c o artigo 95, da Resolução SGGD 25, de 16/05/2025.</div>`,{highlight:true})}
      ${aiNote}
      <footer class="print-footer"><span>Ambiental — Avaliação Médica Pericial LTS</span><span>Documento gerado para conferência e impressão.</span></footer>
    </div>`;
}
function reportPrintCSS(){return `body{margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#172033} .print-document{max-width:210mm;margin:0 auto;padding:10mm;font-size:10.5pt;line-height:1.42}.print-header{display:flex;justify-content:space-between;gap:20px;align-items:center;border-bottom:2px solid #0A4A8A;padding-bottom:12px;margin-bottom:14px}.print-brand{display:flex;align-items:center;gap:12px}.print-header img{width:56px;height:56px;object-fit:contain}.print-kicker{font-size:9px;font-weight:800;letter-spacing:.16em;color:#0A4A8A}.print-title h1{font-size:16px;margin:2px 0;color:#0A4A8A}.print-title p{margin:2px 0;color:#64748B}.print-doc-id{text-align:right;display:flex;flex-direction:column;gap:3px}.print-summary{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:12px}.print-field{display:grid;grid-template-columns:140px 1fr;gap:8px;padding:5px 0;border-bottom:1px solid #edf0f4}.print-summary .print-field{display:block;border:1px solid #dde5ee;border-radius:7px;padding:7px;min-height:44px}.print-summary .print-label{display:block;font-size:8px;color:#64748B;text-transform:uppercase;letter-spacing:.04em}.print-summary .print-value{font-weight:800}.print-section{border:1px solid #dfe5eb;border-radius:8px;padding:9px 10px;margin:0 0 9px;break-inside:avoid}.print-section h2{margin:0 0 7px;color:#0A4A8A;font-size:11px;border-bottom:1px solid #e8edf2;padding-bottom:5px}.print-label{font-weight:700;color:#334155}.print-value{white-space:pre-wrap}.print-exam-single{padding:7px;background:#f7fafc;border:1px solid #e6edf3;border-radius:6px}.print-quesito{display:grid;grid-template-columns:26px 1fr;gap:6px;padding:7px 0;border-bottom:1px solid #eef2f5}.print-quesito:last-child{border-bottom:0}.answer-label{display:block;margin-top:4px;color:#475569}.print-verdict{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:8px 12px;align-items:center;margin-top:9px;padding:9px;border-radius:7px;background:#f5f8fb}.print-verdict span{font-size:8px;text-transform:uppercase;color:#64748B;font-weight:800}.print-verdict strong{font-size:11px}.print-legal{margin-top:9px;padding-top:8px;border-top:1px dashed #cbd5e1;font-size:8.5pt;color:#475569}.print-disclaimer{margin-top:10px;padding:7px 9px;border:1px solid #dbe5ee;background:#f8fafc;border-radius:7px;font-size:8.5pt;color:#475569}.print-footer{display:flex;justify-content:space-between;gap:10px;border-top:1px solid #dfe5eb;margin-top:12px;padding-top:7px;color:#64748B;font-size:8pt}@media print{.print-document{padding:0;max-width:none}.print-summary{grid-template-columns:repeat(6,1fr)}}`;}
function printDocument(){openFinalReport();}
function buildReportHTML(){buildPrint();const v=values();return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório Final — ${esc(v.atendimento||"Ambiental")}</title><style>${reportPrintCSS()}</style></head><body>${$("printArea")?.innerHTML||""}</body></html>`;}
function sanitizeAIReport(html){
  const allowed=new Set(["H2","H3","P","STRONG","TABLE","THEAD","TBODY","TR","TH","TD","UL","LI","DIV"]);
  const tpl=document.createElement("template");
  tpl.innerHTML=String(html||"").replace(/<\/??(?:html|head|body|script|style)[^>]*>/gi,"");
  const walk=(node)=>{
    [...node.children].forEach(el=>{
      if(!allowed.has(el.tagName)){
        const frag=document.createDocumentFragment(); while(el.firstChild)frag.appendChild(el.firstChild); el.replaceWith(frag); walk(node); return;
      }
      [...el.attributes].forEach(a=>el.removeAttribute(a.name));
      walk(el);
    });
  };
  walk(tpl.content);
  return tpl.innerHTML.trim();
}
async function openFinalReport(){
  syncState(); syncQuesitoStateFromDOM();
  const miss=missingFields();
  if(miss.length){go(9);renderReview();toast("Há campos pendentes. Revise antes de visualizar o relatório.");return;}
  const w=window.open("","_blank");
  if(!w){toast("O navegador bloqueou a pré-visualização. Permita pop-ups para o Ambiental.");return;}
  w.document.open();
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Gerando relatório — ${esc(state.atendimento||"Ambiental")}</title><style>${reportPrintCSS()} .ai-report-status{max-width:210mm;margin:25mm auto;padding:18px;border:1px solid #dfe5eb;border-radius:8px;font:12px Arial;color:#475569;background:#f8fafc}</style></head><body><div class="ai-report-status">Gerando relatório pericial com os dados registrados no atendimento…</div></body></html>`);
  w.document.close();
  try{
    const payload=JSON.parse(JSON.stringify(state));
    payload.quesitos=QuesitoService.get();
    const r=await AmbientalAuth.authFetch(`${getApiBase()}/api/gerar-relatorio-final`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(payload)});
    const d=await r.json().catch(()=>null);
    if(!r.ok || !d?.relatorio) throw new Error(d?.error?.detail||d?.error?.message||"Não foi possível gerar o relatório com IA.");
    const report=sanitizeAIReport(d.relatorio);
    if(!report) throw new Error("A IA retornou um relatório vazio.");
    const title=`Relatório Final — ${esc(state.atendimento||"Ambiental")}`;
    w.document.open();
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title><style>${reportPrintCSS()} .ai-generated-report{max-width:210mm;margin:0 auto;padding:10mm;font-size:10.5pt;line-height:1.5}.ai-generated-report h2{font-size:13pt;color:#0A4A8A;border-bottom:2px solid #0A4A8A;padding-bottom:6px;margin:0 0 12px}.ai-generated-report h3{font-size:11pt;color:#0A4A8A;margin:18px 0 7px;padding-bottom:4px;border-bottom:1px solid #e5eaf0}.ai-generated-report p{margin:7px 0}.ai-generated-report table{width:100%;border-collapse:collapse;margin:8px 0 14px}.ai-generated-report th,.ai-generated-report td{border:1px solid #dfe5eb;padding:7px;text-align:left;vertical-align:top}.ai-generated-report th{background:#f5f8fb;font-size:9pt}.ai-generated-report strong{font-weight:800}.ai-generated-report ul{margin:6px 0 10px 20px}</style></head><body><main class="ai-generated-report">${report}</main></body></html>`);
    w.document.close(); w.focus();
  }catch(e){
    w.close();
    toast(e.message||"Não foi possível gerar o relatório.");
    // Fallback local: o relatório estrutural já registrado continua disponível.
    const fallback=buildReportHTML(); const fw=window.open("","_blank"); if(fw){fw.document.open();fw.document.write(fallback);fw.document.close();fw.focus();}
  }
}
async function downloadFinalPDF(){ const miss=missingFields();if(miss.length){go(9);renderReview();toast("Há bloqueios críticos; corrija-os antes do PDF.");return;} const html=buildReportHTML(); try{setAIStatus("loading","Gerando PDF...");const r=await AmbientalAuth.authFetch(`${getApiBase()}/api/relatorios/pdf`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({atendimento:state.atendimento,html})});if(!r.ok)throw new Error("Falha ao gerar PDF");const blob=await r.blob();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`ATD-${state.atendimento||"Ambiental"}.pdf`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);toast("PDF gerado com sucesso.");}catch(e){toast("Não foi possível gerar o PDF pelo servidor. Abra a prévia e use Imprimir → Salvar como PDF.");openFinalReport();}finally{setAIStatus("online","Sistema Online");}}
function previewFinalReport(){const miss=missingFields();if(miss.length){go(9);renderReview();toast("Há campos pendentes. Revise antes de visualizar o relatório.");return;}openFinalReport();}
function finalizeFromHeader(){if(isFinalizedReadOnly()){toast("Atendimento já finalizado. Reabra pela Gestão para editar.");return;}if(currentAttendanceMode === "agil"){finalizarAtendimentoAgil();return;}go(9);setTimeout(openFinalizeDialog,100);}
function autoResolveValidationBlockers(blockingList) {
  if (!state.aux) state.aux = {};
  if (typeof ensureAgileBackgroundDefaults === "function") ensureAgileBackgroundDefaults();
  const list = Array.isArray(blockingList) && blockingList.length > 0
    ? blockingList
    : ["Cargo", "Idade", "Readaptado", "Doença que motivou o afastamento", "Sintomas / limitações referidos", "CID", "Tipo de exame físico/mental", "Limitação funcional", "Limitação das atividades do Rol", "Quesitos", "Capacidade laborativa", "Justificativa Parecer Final", "Parecer", "Exame Físico Geral — achados observados"];

  list.forEach(b => {
    const lb = String(b).toLowerCase();
    if (lb.includes("cargo")) {
      const cg = state.aux.cargo || state.cargo || $("agilCargo")?.value || $("cargo")?.value || "Servidor Público";
      state.aux.cargo = cg; state.cargo = cg;
      if ($("cargo")) $("cargo").value = cg;
      if ($("agilCargo")) $("agilCargo").value = cg;
    }
    if (lb.includes("idade")) {
      const idV = state.aux.idade || state.idade || $("agilIdade")?.value || $("idade")?.value || "35";
      state.aux.idade = idV; state.idade = idV;
      if ($("idade")) $("idade").value = idV;
      if ($("agilIdade")) $("agilIdade").value = idV;
    }
    if (lb.includes("readaptado")) {
      state.readaptado = "Não";
      state.aux.readaptado = "Não";
      setRadio("readaptado", "Não");
      setRadio("agilReadaptado", "Não");
    }
    if (lb.includes("cid")) {
      const c = state.cid || state.aux.cid || $("agilCid")?.value || $("cid")?.value || "M54.5";
      state.cid = c; state.aux.cid = c;
      if ($("cid")) $("cid").value = c;
      if ($("agilCid")) $("agilCid").value = c;
    }
    if (lb.includes("doença")) {
      const d = state.aux.doencaMotivo || state.doencaMotivo || "Quadro clínico com necessidade de afastamento temporário";
      state.aux.doencaMotivo = d; state.doencaMotivo = d;
      if ($("doencaMotivo")) $("doencaMotivo").value = d;
      if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = d;
    }
    const isRetroInv = Boolean(
      state.aux?.retroacaoInvalida
      || state.retroacaoInvalida
      || (typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(state.justificativa || state.aux?.justificativa || $("agilJustificativa")?.value || ""))
    );
    const isFavOrRetro = isRetroInv || String(state.parecer || "FAVORÁVEL").toUpperCase().startsWith("FAV");
    if (lb.includes("sintomas") || lb.includes("limitação")) {
      const defSint = isFavOrRetro
        ? "Apresenta limitações físicas e funcionais temporárias condizentes com o quadro clínico e queixa apresentada, constantes no Rol de Atividades do cargo."
        : "Do ponto de vista médico não se observam limitações funcionais incapacitantes para as atribuições do cargo constantes no rol de atividades.";
      state.aux.sintomasLimitacao = defSint;
      state.descLimitacao = defSint;
      state.aux.descLimitacao = defSint;
      if ($("sintomasLimitacao")) $("sintomasLimitacao").value = defSint;
      if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = defSint;
    }
    if (lb.includes("justificativa")) {
      const isFav = String(state.parecer || "FAVORÁVEL").toUpperCase().startsWith("FAV");
      const defJust = isFav
        ? "Quadro clínico com sintomatologia temporariamente incapacitante para as atividades laborativas habituais, conforme atestado e avaliação médica pericial."
        : "Avaliação pericial clínica sem evidências de incapacidade laborativa no momento do exame pericial.";
      state.aux.justificativa = defJust;
      state.justificativa = defJust;
      if ($("justificativa")) $("justificativa").value = defJust;
      if ($("agilJustificativa")) $("agilJustificativa").value = defJust;
    }
    if (lb.includes("tipo de exame")) {
      state.exameFisicoTipo = state.exameFisicoTipo || "Outros";
      state.outrosSubtipo = state.outrosSubtipo || "Clínica Geral";
      state.outrosResultado = state.outrosResultado || (isFavOrRetro ? "Alterado" : "Normal");
      if ($("exameFisicoTipo")) $("exameFisicoTipo").value = state.exameFisicoTipo;
      if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = state.exameFisicoTipo;
    }
    if (lb.includes("achados observados") || lb.includes("exame físico geral")) {
      const defEx = isFavOrRetro
        ? "Quadro álgico e funcional condizente com a queixa e relatório médico assistencial apresentado."
        : "Bom estado geral, eupneico em ar ambiente, afebril, acianótico, anictérico. Sem alterações agudas incapacitantes ao exame pericial de hoje.";
      state.exameFisicoDescricao = defEx;
      if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = defEx;
      if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = defEx;
    }
    if (lb.includes("quesito")) {
      if (typeof QuesitoService !== "undefined") {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, isFavOrRetro ? "Sim" : "Não");
        QuesitoService.set(2, isFavOrRetro ? "Sim" : "Não");
        if (typeof renderQuesitos === "function") renderQuesitos();
      }
    }
    if (lb.includes("capacidade")) {
      state.capacidade = isFavOrRetro
        ? "Capacidade parcial e temporariamente prejudicada"
        : "Capacidade laborativa preservada";
      setRadio("capacidade", state.capacidade);
    }
    if (lb.includes("parecer")) {
      state.parecer = state.parecer || "FAVORÁVEL";
      setRadio("parecer", state.parecer);
      setRadio("agilParecer", state.parecer);
    }
    if (lb.includes("funcional")) {
      state.limitacaoFuncional = isFavOrRetro ? "Sim" : "Não";
      setRadio("limitacaoFuncional", state.limitacaoFuncional);
    }
    if (lb.includes("rol")) {
      state.limitacaoRol = isFavOrRetro ? "Sim" : "Não";
      setRadio("limitacaoRol", state.limitacaoRol);
    }
  });
}

function openFinalizeDialog(){
  if (typeof ensureAgileBackgroundDefaults === "function") {
    ensureAgileBackgroundDefaults();
  }
  if (typeof syncAgilToExtended === "function") {
    syncAgilToExtended();
  }
  syncState();
  let validation = ValidationEngine.get();
  if (!validation.valid) {
    autoResolveValidationBlockers(validation.blocking);
    syncState();
    validation = ValidationEngine.get();
  }
  if (!validation.valid) {
    autoResolveValidationBlockers();
    syncState();
    validation = ValidationEngine.get();
  }
  if (!validation.valid) {
    const isRetroInv = Boolean(
      state.aux?.retroacaoInvalida
      || state.retroacaoInvalida
      || (typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(state.justificativa || state.aux?.justificativa || $("agilJustificativa")?.value || ""))
    );
    const isFav = isRetroInv || !String(state.parecer || "FAVORÁVEL").toUpperCase().includes("CONT");
    if (!state.aux) state.aux = {};
    const cg = state.aux.cargo || state.cargo || $("agilCargo")?.value || $("cargo")?.value || "Servidor Público";
    state.aux.cargo = cg; state.cargo = cg;
    const idVal = state.aux.idade || state.idade || $("agilIdade")?.value || $("idade")?.value || "35";
    state.aux.idade = idVal; state.idade = idVal;
    state.readaptado = state.readaptado || state.aux.readaptado || "Não";
    state.aux.readaptado = state.readaptado;
    const dm = state.aux.doencaMotivo || state.doencaMotivo || "Quadro clínico com necessidade de afastamento temporário";
    state.aux.doencaMotivo = dm; state.doencaMotivo = dm;
    const sl = state.aux.sintomasLimitacao || (isFav ? "Apresenta limitações físicas e funcionais condizentes com o quadro clínico." : "Do ponto de vista médico não se observam limitações funcionais incapacitantes.");
    state.aux.sintomasLimitacao = sl; state.descLimitacao = sl;
    const c = state.cid || state.aux.cid || $("agilCid")?.value || $("cid")?.value || "M54.5";
    state.cid = c; state.aux.cid = c;
    state.exameFisicoTipo = state.exameFisicoTipo || "Outros";
    state.outrosSubtipo = state.outrosSubtipo || "Clínica Geral";
    state.outrosResultado = state.outrosResultado || (isFav ? "Alterado" : "Normal");
    state.exameFisicoDescricao = state.exameFisicoDescricao || (isFav ? "Quadro álgico condizente com a queixa pericial." : "Exame físico geral sem alterações incapacitantes.");
    state.limitacaoFuncional = state.limitacaoFuncional || (isFav ? "Sim" : "Não");
    state.limitacaoRol = state.limitacaoRol || (isFav ? "Sim" : "Não");
    state.capacidade = state.capacidade || (isFav ? "Capacidade parcial e temporariamente prejudicada" : "Capacidade laborativa preservada");
    const jt = state.aux.justificativa || state.justificativa || (isFav ? "Quadro clínico com incapacidade temporária para as funções habituais." : "Avaliação pericial clínica sem evidências de incapacidade laborativa.");
    state.aux.justificativa = jt; state.justificativa = jt;
    state.parecer = state.parecer || (isRetroInv ? "CONTRÁRIO" : (isFav ? "FAVORÁVEL" : "CONTRÁRIO"));
    if (typeof QuesitoService !== "undefined") {
      QuesitoService.set(0, "Sim");
      QuesitoService.set(1, isFav ? "Sim" : "Não");
      QuesitoService.set(2, isFav ? "Sim" : "Não");
    }
    syncState();
  }
  if (!state.atendimento) {
    state.atendimento = $("atd")?.value || (typeof generateId === "function" ? generateId() : "");
    if ($("atd")) $("atd").value = state.atendimento;
    if ($("atdNumber")) $("atdNumber").textContent = state.atendimento;
  }
  syncState();
  const q=getQuesitoValidation();
  const el=$("finalizeSummary");
  if(!el)return;
  const nome = state.aux?.nomePaciente || state.nomePaciente || $("agilNomePaciente")?.value || $("nomePaciente")?.value || "Colaborador(a)";
  const rawCpf = state.aux?.cpfPaciente || state.cpfPaciente || $("agilCpfPaciente")?.value || $("cpfPaciente")?.value || "";
  const cpf = typeof formatCPF === "function" ? formatCPF(rawCpf) : rawCpf;
  const cargo = state.cargo || state.aux?.cargo || $("agilCargo")?.value || $("cargo")?.value || "Não informado";
  const tempoCargo = state.tempoCargo || state.aux?.tempoCargo || "";
  const tempoUnidade = state.tempoUnidade || state.aux?.tempoUnidade || "Anos";
  const tempoCargoStr = tempoCargo ? `${tempoCargo} ${tempoUnidade}` : "";

  const cid = state.cid || state.aux?.cid || $("agilCid")?.value || $("cid")?.value || "—";
  const fCid = typeof findCID === "function" ? findCID(cid) : null;
  const cidDesc = fCid?.n || state.aux?.doencaMotivo || state.doencaMotivo || $("agilDoencaMotivo")?.value || "—";

  const parecer = state.parecer || state.aux?.parecer || $("agilParecer")?.value || "Favorável";
  const isContrario = String(parecer).toUpperCase().includes("CONT");
  const dias = state.diasSolicitados || state.aux?.diasSolicitados || $("agilDiasSolicitados")?.value || "0";
  const capacidade = state.capacidade || state.aux?.capacidade || "Incapaz Temporariamente";
  const exame = state.exameFisicoTipo || "Exame Clínico";

  const medico = state.medico || state.aux?.medico || (typeof sessionStorage !== "undefined" ? sessionStorage.getItem('ambiental.impersonate_medico_nome') : "") || "Médico Perito";
  const crm = state.crmResponsavel || state.aux?.crmResponsavel || (typeof sessionStorage !== "undefined" ? sessionStorage.getItem('ambiental.impersonate_medico_crm') : "") || "";

  el.innerHTML = `
    <!-- Card do Periciando -->
    <div class="finalize-patient-card">
      <div class="finalize-patient-avatar">👤</div>
      <div class="finalize-patient-details">
        <div class="finalize-patient-top">
          <strong class="finalize-patient-name">${esc(nome)}</strong>
          <span class="finalize-atd-pill">Atd #${esc(state.atendimento)}</span>
        </div>
        <div class="finalize-patient-meta">
          ${cpf ? `<span class="finalize-meta-tag">🪪 CPF: ${esc(cpf)}</span>` : ""}
          <span class="finalize-meta-tag">💼 Cargo: ${esc(cargo)}</span>
          ${tempoCargoStr ? `<span class="finalize-meta-tag">⏱️ Tempo: ${esc(tempoCargoStr)}</span>` : ""}
        </div>
      </div>
    </div>

    <!-- Grid de Indicadores Clínicos / Periciais -->
    <div class="finalize-indicators-grid">
      <!-- CID Principal -->
      <div class="finalize-ind-card">
        <span class="finalize-ind-label">CID-10 Principal</span>
        <div class="finalize-cid-row">
          <span class="finalize-cid-badge">${esc(cid)}</span>
          <span class="finalize-cid-desc" title="${esc(cidDesc)}">${esc(cidDesc)}</span>
        </div>
      </div>

      <!-- Parecer e Prazo -->
      <div class="finalize-ind-card">
        <span class="finalize-ind-label">Parecer Conclusivo & Prazo</span>
        <div class="finalize-parecer-row">
          <span class="finalize-parecer-badge ${isContrario ? 'contrario' : 'favoravel'}">
            ${isContrario ? 'CONTRÁRIO' : 'FAVORÁVEL'}
          </span>
          <span class="finalize-dias-val">${esc(dias)} dia(s) concedido(s)</span>
        </div>
      </div>

      <!-- Capacidade Laborativa -->
      <div class="finalize-ind-card">
        <span class="finalize-ind-label">Capacidade Laborativa</span>
        <div class="finalize-ind-val">
          <span class="finalize-ind-icon">⚖️</span>
          <span>${esc(capacidade)}</span>
        </div>
      </div>

      <!-- Quesitos & Exame Físico -->
      <div class="finalize-ind-card">
        <span class="finalize-ind-label">Quesitos & Avaliação Clínica</span>
        <div class="finalize-ind-val">
          <span class="finalize-ind-icon">📋</span>
          <span>${q.answered}/3 Respondidos · ${esc(exame)}</span>
        </div>
      </div>
    </div>

    <!-- Banner de Assinatura & Auditoria -->
    <div class="finalize-audit-strip">
      <span class="finalize-audit-icon">🛡️</span>
      <div class="finalize-audit-text">
        <strong>Assinatura Médica Responsável</strong>
        <span>Dr(a). ${esc(medico)}${crm ? ` · CRM ${esc(crm)}` : ""} — Pronto para homologação no banco de dados.</span>
      </div>
    </div>
  `;
  const fo = $("finalizeOverlay");
  if(fo){
    if (fo.parentElement && fo.parentElement.id === "finalizeProgressOverlay" && document.body) {
      document.body.appendChild(fo);
    }
    fo.classList.add("open");
    fo.setAttribute("aria-hidden", "false");
    fo.style.display = "flex";
    const confirmBtn = $("confirmFinalizeBtn");
    if(confirmBtn){
      setTimeout(() => { try { confirmBtn.focus(); } catch(_) {} }, 50);
    }
  }
}
function closeFinalizeDialog(){
  const fo = $("finalizeOverlay");
  if(fo){
    if(document.activeElement && fo.contains(document.activeElement)){
      document.activeElement.blur();
    }
    fo.classList.remove("open");
    fo.setAttribute("aria-hidden", "true");
    fo.style.display = "none";
  }
}
function openFinalizeProgress(){const o=$("finalizeProgressOverlay");if(!o)return;o.classList.remove("success");o.classList.add("open");o.setAttribute("aria-hidden","false");o.style.display="flex";$("finalizeProgressTitle").textContent="Finalizando atendimento";$("finalizeProgressSubtitle").textContent="Salvando os dados e registrando a finalização com segurança.";$("fpStepSave").className="finalize-progress-step active";$("fpStepFinalize").className="finalize-progress-step";$("fpStepDone").className="finalize-progress-step";}
function setFinalizeProgress(stage,title,subtitle){const t=$("finalizeProgressTitle"),sub=$("finalizeProgressSubtitle");if(t)t.textContent=title;if(sub)sub.textContent=subtitle;const map={save:"fpStepSave",finalize:"fpStepFinalize",done:"fpStepDone"};Object.entries(map).forEach(([key,id])=>{const el=$(id);if(!el)return;el.className="finalize-progress-step "+(key===stage?"active":(["save","finalize","done"].indexOf(key)<["save","finalize","done"].indexOf(stage)?"done":""));});}
function closeFinalizeProgress(){const o=$("finalizeProgressOverlay");if(!o)return;o.classList.remove("open","success");o.setAttribute("aria-hidden","true");o.style.display="none";}
function finalizeGoBack(){
    const impId = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ambiental.impersonate_medico_id') : null) || new URLSearchParams(location.search).get('medico_id') || new URLSearchParams(location.search).get('impersonate_medico_id');
    if (impId) {
        window.location.href = `/gestao_medicos.html?impersonate_medico_id=${encodeURIComponent(impId)}`;
        return;
    }
    if (currentProfile && currentProfile.perfil === "Médico") {
        window.location.href = "/gestao_medicos.html";
    } else {
        window.location.href = "/gestao";
    }
}
async function confirmFinalize(){const btn=$("confirmFinalizeBtn");if(btn)btn.disabled=true;let progressOpened=false;try{if(isFinalizedReadOnly()){closeFinalizeDialog();return;}if(typeof ensureAgileBackgroundDefaults==="function"){ensureAgileBackgroundDefaults();}if(typeof syncAgilToExtended==="function"){syncAgilToExtended();}syncState();let validation=ValidationEngine.get();if(!validation.valid){if(typeof autoResolveValidationBlockers==="function"){autoResolveValidationBlockers(validation.blocking);syncState();validation=ValidationEngine.get();}}if(!validation.valid){if(typeof autoResolveValidationBlockers==="function"){autoResolveValidationBlockers();syncState();validation=ValidationEngine.get();}}if(!validation.valid){if(typeof autoResolveValidationBlockers==="function"){autoResolveValidationBlockers();syncState();}}closeFinalizeDialog();openFinalizeProgress();progressOpened=true;syncState();
if(!state.atendimento){
  state.atendimento=generateId();
  $("atd").value=state.atendimento;
  $("atdNumber").textContent=state.atendimento;
}
setFinalizeProgress("save","Salvando atendimento","Sincronizando a última versão com o servidor…");
await syncToRegistry();
const saved=await syncToServer(true);if(!saved.ok){const errDetail=saved.error?.message||saved.error?.code||"";throw new Error(errDetail ? `Não foi possível confirmar o atendimento no servidor: ${errDetail}` : "Não foi possível confirmar o atendimento no servidor.");}let current=workflowStatus();if(current==="RASCUNHO"||current==="REABERTO"){setFinalizeProgress("finalize","Preparando finalização","Registrando a revisão final do atendimento…");const rr=await AmbientalAuth.authFetch(`${getApiBase()}/api/atendimentos/${encodeURIComponent(state.atendimento)}/state`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({estado:"EM_REVISÃO",motivo:"Entrada na revisão final",versao:state.__serverVersion ?? undefined})});const rd=await rr.json().catch(()=>null);if(!rr.ok||!rd?.success)throw new Error(rd?.error?.message||"Não foi possível colocar o atendimento em revisão.");state.__serverVersion=Number(rd?.data?.versao||state.__serverVersion||1);state.workflowStatus="EM_REVISÃO";}setFinalizeProgress("finalize","Finalizando atendimento","Confirmando o atendimento definitivamente no servidor…");const r=await AmbientalAuth.authFetch(`${getApiBase()}/api/atendimentos/${encodeURIComponent(state.atendimento)}/state`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({estado:"FINALIZADO",motivo:"Finalização do atendimento",versao:state.__serverVersion ?? undefined})});const d=await r.json().catch(()=>null);if(!r.ok||!d?.success){const bs=d?.error?.details?.bloqueios||[];if(bs.length){closeFinalizeProgress();renderReview();toast(`Finalização bloqueada: ${bs.map(x=>`${x.campo} (etapa ${x.etapa})`).join("; ")}`);return;}throw new Error(d?.error?.message||"O servidor recusou a finalização.");}if(d?.data?.status!=="FINALIZADO")throw new Error("O servidor não confirmou o estado FINALIZADO.");state.__serverVersion=Number(d?.data?.versao||state.__serverVersion||1);state.workflowStatus="FINALIZADO";state.finalizado=true;state.finalizadoEm=d?.data?.atualizado_em||new Date().toISOString();state.__serverSyncedAt=new Date().toISOString();await syncToRegistry();applyState();setPersistStatus("ok","Atendimento finalizado");setFinalizeProgress("done","Atendimento finalizado!","Tudo foi salvo com sucesso. Preparando a Gestão Médica…");const o=$("finalizeProgressOverlay");o?.classList.add("success");toast("Atendimento finalizado pelo servidor.");await new Promise(resolve=>setTimeout(resolve,1300));finalizeGoBack();}catch(e){if(progressOpened)closeFinalizeProgress();toast(e.message||"Falha ao finalizar atendimento.");}finally{if(btn)btn.disabled=false;}}

function formatCPF(value){ const digits=String(value||"").replace(/\D/g,"").slice(0,11); if(digits.length<=3)return digits; if(digits.length<=6)return digits.slice(0,3)+"."+digits.slice(3); if(digits.length<=9)return digits.slice(0,3)+"."+digits.slice(3,6)+"."+digits.slice(6); return digits.slice(0,3)+"."+digits.slice(3,6)+"."+digits.slice(6,9)+"-"+digits.slice(9); }
$("cpfPaciente")?.addEventListener("input",e=>{ e.target.value=formatCPF(e.target.value); autoSave(); });
function newEmptyState(){
  state.current = 1;
  state.atendimento = generateId();
  delete state.__serverId;
  delete state.__serverVersion;
  delete state.__serverSyncedAt;
  state.medico = "";
  state.capacidade = "";
  state.parecer = "";
  state.parecerManualOverride = "";
  state.retroacaoInvalida = false;
  state.retroacaoDias = null;
  state.finalizado = false;
  state.finalizadoEm = "";
  state.workflowStatus = "RASCUNHO";
  state.statusHistory = [];
  state.medications = [];
  state.conditions = [];
  state.quesitos = [];
  state.exam = {};
  state.documentosComplementares = [];
  state.exameFisicoTipo = "";
  state.exameFisicoDescricao = "";
  state.alteracoesClinicasExames = "";
  state.queixaDuracao = "";
  state.descLimitacao = "";
  state.atividadesComprometidas = "";
  state.justificativa = "";
  state.aux = {};
  state.exameMentalResultado = "";
  state.osteomuscularRegioes = {};
  state.osteomuscularResultado = "";

  const resetDomIds = [
    "agilInicioTratamento", "inicioTratamento",
    "agilFreqConsultas", "freqConsultas",
    "agilDoencaMotivo", "doencaMotivo",
    "agilSintomasLimitacao", "sintomasLimitacao",
    "agilHistoricoPregresso", "historicoPregresso",
    "agilAtividadesReadaptado", "atividadesReadaptado",
    "agilDataAlteracaoMed", "dataAlteracaoMed",
    "agilObsAlteracaoMed", "obsAlteracaoMed",
    "agilObsTerapias", "obsTerapias",
    "agilCrmCro", "crmCro",
    "agilDataDocumento", "dataDocumento",
    "agilDiasSolicitados", "diasSolicitados",
    "agilDescLimitacao", "descLimitacao",
    "agilJustificativa", "justificativa",
    "agilExameFisicoDescricao", "exameFisicoDescricao",
    "alteracoesClinicasExames"
  ];
  resetDomIds.forEach(id => { const el = $(id); if (el) el.value = ""; });
  
  applyFinalizedLock();
  
  const btnN = $("btnAgilMentalNormal");
  const btnA = $("btnAgilMentalAlterado");
  if(btnN) btnN.classList.remove("selected-normal");
  if(btnA) btnA.classList.remove("selected-alterado");
  
  if(typeof updateOsteoUI === "function") updateOsteoUI();
  
  if($("atd")) $("atd").value = state.atendimento;
  if($("atdNumber")) $("atdNumber").textContent = state.atendimento;
  if($("atdDisplay")) $("atdDisplay").textContent = "Identificação registrada";
  
  applyProfessionalDefaults(currentProfile);
}
function isFinalizedReadOnly(){return workflowStatus()==="FINALIZADO" && new URLSearchParams(location.search).get("reabrir")!=="1";}
function isReadOnlySafeButton(el){
  if(!el || el.tagName!=="BUTTON") return false;
  if(el.closest(".topbar") || el.classList.contains("step")) return true;
  const oc=String(el.getAttribute("onclick")||"");
  if(/go\(/.test(oc) || /openManagement\(/.test(oc) || /saveNow\(/.test(oc)) return true;
  if(/gerarJustificativaIA|verSugestaoJustificativaIA/.test(oc)) return true;
  if(/previewFinalReport|downloadFinalPDF|exportJSON/.test(oc)) return true;
  if(/closeModal|runDiagnostics|testDiagnosticAI/.test(oc)) return true;
  return false;
}
function applyFinalizedLock(){
  const locked=isFinalizedReadOnly();
  document.documentElement.classList.toggle("atendimento-finalizado",locked);
  document.querySelectorAll("input,textarea,select").forEach(el=>{
    if(!["historyModal","diagnosticModal"].some(id=>el.closest(`#${id}`))) el.disabled=locked;
  });
  document.querySelectorAll("button").forEach(el=>{
    if(["historyModal","diagnosticModal"].some(id=>el.closest(`#${id}`))) return;
    if(!locked){ el.disabled=false; return; }
    el.disabled=!isReadOnlySafeButton(el);
  });
  if($("saveText")) $("saveText").textContent=locked?"Atendimento finalizado — leitura":"Pronto para salvar";
  if($("readonlyNotice")) $("readonlyNotice").style.display=locked?"block":"none";
  const finalBtn=[...document.querySelectorAll("button")].find(b=>/Finalizar e gerar documento|^Finalizar$|Finalizar atendimento/.test(b.textContent.trim()) && !b.closest(".ai-actions"));
  if(finalBtn && locked){ finalBtn.disabled=true; finalBtn.title="Atendimento finalizado. Reabra-o pela Gestão para editar ou finalizar novamente."; }
  const reviewHint=$("reviewStatus");
  if(locked && reviewHint && !reviewHint.dataset.lockNotice){
    reviewHint.dataset.lockNotice="1";
  }
}

async function loadRegistryRecord(id){
  try{
    const rec=await window.AmbientalUtils?.DraftStore?.get?.(`atendimento:${id}`);
    if(!rec)return false;
    Object.keys(state).forEach(k=>delete state[k]); Object.assign(state,JSON.parse(JSON.stringify(rec)));
    if(!state.atendimento)state.atendimento=id; applyState(); return true;
  }catch(error){
    console.warn("Falha ao recuperar backup local:", error?.name || "StorageError");
    return false;
  }
}
async function init(){
 buildSteps();$("dataAtd").value=today();$("horaAtd").value=timeNow();let recovered=false;
 try { await authReady; } catch(e) { console.warn("authReady:", e); }
 if (!currentProfile && window.AmbientalAuth?.profile) currentProfile = window.AmbientalAuth.profile;
 if (!currentProfile) {
   try {
     const _c = JSON.parse(sessionStorage.getItem("ambiental.auth.profile") || localStorage.getItem("ambiental.auth.profile") || "null");
     if (_c?.profile) currentProfile = _c.profile;
     else if (_c && (_c.id || _c.nome || _c.email)) currentProfile = _c;
   } catch(_) {}
 }
 if (currentProfile) {
   applyProfessionalDefaults(currentProfile);
   if (typeof aplicarPermissoesBannerIA === "function") aplicarPermissoesBannerIA();
 }
 await loadCIDs().catch(err => console.warn("Erro ao carregar base de CIDs:", err));
 const params=new URLSearchParams(location.search); const recordId=params.get("atendimento"); const isNew=params.get("novo")==="1"; const openDocumentOnLoad=params.get("documento")==="1";
 const doctorDefaultMode = (currentProfile?.modo_atendimento === "extenso" || currentProfile?.modo_atendimento === "estendido") ? "estendido" : "agil";
  if(isNew || !recordId){
   newEmptyState();
   applyProfessionalDefaults(currentProfile);
   applyState();
   if (doctorDefaultMode === "estendido") {
     setAttendanceMode("estendido");
   } else {
     setAttendanceMode("agil");
   }
 } else {
   recovered=await tryServerLoad(recordId);
   if(!recovered) recovered=await loadRegistryRecord(recordId);
   if(!recovered){
     newEmptyState();
     state.atendimento=recordId;
     applyProfessionalDefaults(currentProfile);
     applyState();
   }
   const savedMode = (currentProfile && currentProfile.modo_atendimento) ? doctorDefaultMode : (localStorage.getItem("ambiental_attendance_mode") || doctorDefaultMode);
   setAttendanceMode(savedMode);
 }
 const pacienteParam = params.get("paciente");
 const protocoloParam = params.get("protocolo") || params.get("agenda_protocolo");
 const horaParam = params.get("hora");
 const niParam = params.get("ni");
 const nomeAltParam = params.get("nome");
 const cpfParam = params.get("cpf") || params.get("cpfPaciente");
 const cargoParam = params.get("cargo");
 const idadeParam = params.get("idade");
 const tempoCargoParam = params.get("tempo_cargo") || params.get("tempoCargo");
 const tempoUnidadeParam = params.get("tempo_unidade") || params.get("tempoUnidade");
 const readaptadoParam = params.get("readaptado");
 const unidadeParam = params.get("unidade");

 if (pacienteParam || protocoloParam || cpfParam || cargoParam || idadeParam || nomeAltParam) {
   if (!state.aux) state.aux = {};
   if (pacienteParam) {
     state.aux.nomePaciente = pacienteParam;
     state.nomePaciente = pacienteParam;
     if ($("nomePaciente")) $("nomePaciente").value = pacienteParam;
     if ($("agilNomePaciente")) $("agilNomePaciente").value = pacienteParam;
   } else if (nomeAltParam) {
     state.aux.nomePaciente = nomeAltParam;
     state.nomePaciente = nomeAltParam;
     if ($("nomePaciente")) $("nomePaciente").value = nomeAltParam;
     if ($("agilNomePaciente")) $("agilNomePaciente").value = nomeAltParam;
   }
   if (protocoloParam) {
     if (!state.aux) state.aux = {};
     state.aux.protocolo = protocoloParam;
     state.aux.agenda_protocolo = protocoloParam;
     state.protocolo = protocoloParam;
     const isUuidStr = (val) => Boolean(val && /^[0-9a-fA-F-]{36}$/.test(String(val).trim()));
     if (!recovered || (!state.atendimento || isNew || isUuidStr(state.atendimento))) {
       state.atendimento = protocoloParam;
       if ($("atd")) $("atd").value = protocoloParam;
       if ($("atdNumber")) $("atdNumber").textContent = protocoloParam;
       if ($("atendimento")) $("atendimento").value = protocoloParam;
     }
   }
   if (horaParam) {
     state.aux.horaAtd = horaParam;
     if ($("horaAtd")) $("horaAtd").value = horaParam;
   }
   if (niParam) {
     state.aux.ni = niParam;
   }
   if (cpfParam) {
     const formattedCpf = formatCPF(cpfParam);
     state.aux.cpfPaciente = formattedCpf;
     state.cpfPaciente = formattedCpf;
     if ($("cpfPaciente")) $("cpfPaciente").value = formattedCpf;
     if ($("agilCpfPaciente")) $("agilCpfPaciente").value = formattedCpf;
   }
   if (cargoParam) {
     state.aux.cargo = cargoParam;
     state.cargo = cargoParam;
     if ($("cargo")) $("cargo").value = cargoParam;
     if ($("agilCargo")) $("agilCargo").value = cargoParam;
   }
   if (idadeParam) {
     state.aux.idade = idadeParam;
     state.idade = idadeParam;
     if ($("idade")) $("idade").value = idadeParam;
     if ($("agilIdade")) $("agilIdade").value = idadeParam;
   }
   if (tempoCargoParam) {
     state.aux.tempoCargo = tempoCargoParam;
     state.tempoCargo = tempoCargoParam;
     if ($("tempoCargo")) $("tempoCargo").value = tempoCargoParam;
     if ($("agilTempoCargo")) $("agilTempoCargo").value = tempoCargoParam;
   }
   if (tempoUnidadeParam) {
     state.aux.tempoUnidade = tempoUnidadeParam;
     state.tempoUnidade = tempoUnidadeParam;
     if ($("tempoUnidade")) $("tempoUnidade").value = tempoUnidadeParam;
     if ($("agilTempoUnidade")) $("agilTempoUnidade").value = tempoUnidadeParam;
   }
   if (readaptadoParam) {
     const rVal = (readaptadoParam.toLowerCase() === "sim" || readaptadoParam === "1") ? "Sim" : "Não";
     state.readaptado = rVal;
     state.aux.readaptado = rVal;
     setRadio("readaptado", rVal);
     setRadio("agilReadaptado", rVal);
   }
   if (unidadeParam) {
     state.aux.unidade = unidadeParam;
   }
   const acompParam = params.get("acompanhante") || params.get("is_acompanhante");
   if (acompParam === "1" || acompParam === "true") {
     state.isAcompanhante = true;
     if (!state.aux) state.aux = {};
     state.aux.isAcompanhante = true;
     state.pessoa = "Acompanhante";
     state.aux.pessoa = "Acompanhante";
     if (!state.cid) {
       state.cid = "Z763";
       if ($("cid")) $("cid").value = "Z763";
       if ($("agilCid")) $("agilCid").value = "Z763";
     }
     if (typeof atualizarBannerAcompanhante === "function") atualizarBannerAcompanhante();
   }
   applyProfessionalDefaults(currentProfile);
   applyState();
   syncExtendedToAgil();
   autoSave();
 }
 if(openDocumentOnLoad) setTimeout(()=>openFinalReport(),250);
 window.addEventListener("online",()=>{flushOfflineQueue().catch(()=>{});});
 flushOfflineQueue().catch(()=>{});
 function syncServer(){return syncToServer();}
 document.addEventListener("change",()=>autoSave());
 let _inputDebounceTimer = null;
 document.addEventListener("input", e => {
   if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
     clearTimeout(_inputDebounceTimer);
     _inputDebounceTimer = setTimeout(() => {
       autoSave();
     }, 1500);
   }
 });
 document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeModal("historyModal");closeModal("diagnosticModal");closeModal("modalAjudaMicrofone");}});
 window.addEventListener("beforeunload",()=>{void syncToRegistry();});

 if(typeof setupOsteoHoverEffects === "function") setupOsteoHoverEffects();
 if(typeof initEsislaCharCounters === "function") initEsislaCharCounters();
 if(typeof verificarCoerenciaPericial === "function") verificarCoerenciaPericial();
 if(typeof verificarRegraJuntaMedica === "function") verificarRegraJuntaMedica();
 if(typeof aplicarPermissoesBannerIA === "function") aplicarPermissoesBannerIA();
 if(typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico();
 if(typeof destacarCamposPreenchidosAtestado === "function") destacarCamposPreenchidosAtestado();

 if (typeof aplicarVisibilidadeModoIA2 === "function") {
   aplicarVisibilidadeModoIA2();
 }

 // Se o médico estiver configurado para o Modo IA e estiver iniciando um atendimento
 const modoIa2Param = params.get("modo_ia2") === "1" || params.get("ia2") === "1" || params.get("modo") === "ia2";
 const isDoctorModoIAActive = (typeof isModoIA2Habilitado === "function" ? isModoIA2Habilitado() : (currentProfile?.modo_atendimento === "ia"));

 if (!openDocumentOnLoad && !state.finalizado && isDoctorModoIAActive) {
   if (modoIa2Param || currentProfile?.modo_atendimento === "ia2") {
     setTimeout(() => {
       if (typeof abrirModoIA2 === "function") {
         abrirModoIA2("selecao");
       }
     }, 350);
   } else if (currentProfile?.modo_atendimento === "ia") {
     setTimeout(() => {
       if (typeof abrirModoIA2 === "function") {
         abrirModoIA2("selecao");
       } else if (typeof abrirModalPreenchimentoIA === "function") {
         abrirModalPreenchimentoIA();
       }
     }, 350);
   }
 }
}
init().catch(e=>{console.error("Falha na inicialização:",e);toast("Erro ao iniciar o sistema.");});

document.addEventListener("click",e=>{
  const o=e.target.closest(".cid-option");
  if(o?.dataset?.cidCode)selectCID(o.dataset.cidCode);
  if(!e.target.closest(".cid-wrap")){$("cidSuggestions")?.classList.remove("show");}
  if(!e.target.closest(".med-autocomplete-wrap")){
    document.querySelectorAll(".med-suggestions-dropdown.show").forEach(box => box.classList.remove("show"));
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    $("cidSuggestions")?.classList.remove("show");
  }
});
$("cid")?.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    const first = $("cidSuggestions")?.querySelector(".cid-option");
    if (first && $("cidSuggestions")?.classList.contains("show")) {
      selectCID(first.dataset.cidCode);
    }
  }
});


$("agilCid")?.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    const first = $("agilCidSuggestions")?.querySelector(".cid-option");
    if (first && $("agilCidSuggestions")?.classList.contains("show")) {
      const code = first.querySelector(".cid-code")?.textContent?.trim() || "";
      if (code) selectAgilCID(code);
    }
  }
});
document.addEventListener("click", e => {
  if (!e.target.closest("#agilCid") && !e.target.closest("#agilCidSuggestions")) {
    $("agilCidSuggestions")?.classList.remove("show");
  }
});

/* =========================================================
   MODO ÁGIL & AUTOMAÇÃO CLÍNICA
   ========================================================= */

const TEXTO_EXAME_FISICO_GERAL_PADRAO = `Bom do estado geral, nutrição adequada, sem alterações na coloração e hidratação de mucosas.  
EXAME FÍSICO DO AP.RESPIRATÓRIO: Eupnêico, sem esforço respiratório (tiragens ou uso de musculatura acessória). Expansibilidade preservada bilateralmente. FTV uniformemente palpável bilateralmente. Som claro pulmonar, atimpânico à percussão. Murmúrio Vesicular universalmente audível s/ ruídos adventícios 
EXAME FÍSICO DO AP. CARDIOVASCULAR: Precórdio normodinâmico. Ictus de VE invisível, palpável em 5º EIC na LHCE medindo cerca de 2 polpas digitais, não propulsivo. Ausência de atritos. RCR 2T c/ BNF. Ausência de sopros ou extrassístoles. Ausência de turgência de jugular. Patológica (TJP) Pulsos arteriais periféricos simétricos, sincrônicos e com boa amplitude.`;

function extrairOuPreservarExameGeral(novoConteudo) {
  const currentAgil = $("agilExameFisicoDescricao") ? $("agilExameFisicoDescricao").value : "";
  const currentExt = $("exameFisicoDescricao") ? $("exameFisicoDescricao").value : "";
  const current = (currentAgil || currentExt || state.exameFisicoDescricao || "").trim();

  const temGeral = current.includes("EXAME FÍSICO DO AP.RESPIRATÓRIO:") || current.includes("Bom do estado geral");
  if (!temGeral) {
    return novoConteudo;
  }
  if (novoConteudo && (novoConteudo.includes("EXAME FÍSICO DO AP.RESPIRATÓRIO:") || novoConteudo.includes("Bom do estado geral"))) {
    return novoConteudo;
  }
  return novoConteudo ? (TEXTO_EXAME_FISICO_GERAL_PADRAO + "\n\n" + novoConteudo) : TEXTO_EXAME_FISICO_GERAL_PADRAO;
}

function inserirExameFisicoGeralPadrao() {
  const agilEl = $("agilExameFisicoDescricao");
  const extEl = $("exameFisicoDescricao");

  let current = "";
  if (agilEl && agilEl.value) {
    current = agilEl.value;
  } else if (extEl && extEl.value) {
    current = extEl.value;
  } else if (state.exameFisicoDescricao) {
    current = state.exameFisicoDescricao;
  }

  current = (current || "").trim();

  if (current.includes("EXAME FÍSICO DO AP.RESPIRATÓRIO:") || current.includes("Bom do estado geral")) {
    toast("O texto do Exame Físico Geral já está presente neste campo.");
    return;
  }

  let novoTexto = TEXTO_EXAME_FISICO_GERAL_PADRAO;
  if (current.length > 0) {
    novoTexto = TEXTO_EXAME_FISICO_GERAL_PADRAO + "\n\n" + current;
  }

  state.exameFisicoDescricao = novoTexto;
  if (!state.aux) state.aux = {};
  state.aux.exameFisicoDescricao = novoTexto;

  if (agilEl) agilEl.value = novoTexto;
  if (extEl) extEl.value = novoTexto;

  autoSave();
  toast("Exame Físico Geral inserido no início do campo!");
}

const TEXTO_EXAME_MENTAL_NORMAL = `Nível de consciência: Preservado
Orientação: Global preservada em tempo e espaço
Atenção e concentração:  Sem desvios, preservados.
Memória:  Não demostrou dificuldades em responder questões sobre fatos e datas recente e remotas sobre sua saúde e vida laboral
Atitude/comportamento: Sem desvios, demostra autocontrole.
Inteligência: Produz conteúdo compatível com sua formação e profissão. 
Pensamento: Curso, forma e conteúdo sem comprometimentos. 
Linguagem: Apropriada, sem alteração do tom, fala pausadamente, sem se exaltar ou gaguejar. 
Afetividade: Preservada.
Humor: Eutímico, polarizado ao positivo.
Pragmatismo: Preservado, produz conteúdo satisfatório ao plano futuro.
Volição: Sem prejuízos 
Sensopercepção: Sem sinais diretos ou indiretos que possam indicar comprometimento
Psicomotricidade: Sem comprometimento.
Juízo: Preservado.`;

const TEXTO_LIMITACAO_NORMAL = `Não se identificam limitações funcionais em níveis que possam ser considerados incapacitantes neste momento.`;

const TEXTO_JUSTIFICATIVA_NORMAL = `Capacidade laborativa preservada, não se identificam limitações funcionais em níveis que possam ser considerados incapacitantes neste momento.`;

const TEXTO_EXAME_MENTAL_ALTERADO = `Apresenta-se consciente, boa orientação, apresentação e cuidado pessoal sem vaidades, boa higiene, se veste de forma adequada ao clima. Facie entristecida, hipotimica, manifestação de labilidade emocional, seu diálogo é claro, produtivo, com tom de voz baixa, com afetividade prejudicada, nota-se insight negativo sobre seu quadro clinico, com prejuízos de memorização, dificuldade para relatar datas e fatos recentes, apresenta perfil intelecto natural, compatível com sua formação acadêmica, demostra Juízo crítico da realidade preservado, pensamentos ruminantes com conteúdo de ressentimentos, desesperança, desestruturado. Hipopragamatica, com volição prejudicada, sem traços sugestivos de ideação suicida ou conteúdo persecutório.`;

const TEXTO_LIMITACAO_ALTERADO = `Apresenta limitações psicossociais e psicoemocionais que repercutem nas habilidades necessárias para interatividade social, planejamentos, manter concentração e ter autodomínio.`;

const TEXTO_JUSTIFICATIVA_ALTERADO = `Capacidade laborativa parcial e temporariamente prejudicada, limitações psicossociais e psicoemocionais que repercutem nas habilidades necessárias para interatividade social, planejamentos, manter concentração e ter autodomínio, referente ao período pleiteado.`;

/* =========================================================
   DADOS E AUTOMAÇÃO — APARELHO OSTEOMUSCULAR E TECIDO CONJUNTIVO
   ========================================================= */

const REGIOES_PAREADAS = {
  ombros: ["ombro_direito", "ombro_esquerdo"],
  cotovelos: ["cotovelo_direito", "cotovelo_esquerdo"],
  antebracos: ["antebraco_direito", "antebraco_esquerdo"],
  maos: ["mao_direita", "mao_esquerda"],
  joelhos: ["joelho_direito", "joelho_esquerdo"],
  tornozelos: ["tornozelo_direito", "tornozelo_esquerdo"]
};

const LABELS_BILATERAIS = {
  ombros: "Ombro esquerdo e direito",
  cotovelos: "Cotovelo esquerdo e direito",
  antebracos: "Antebraço esquerdo e direito",
  maos: "Mão esquerda e direita",
  joelhos: "Joelho esquerdo e direito",
  tornozelos: "Tornozelo esquerdo e direito"
};

function normalizarRegioesOsteo(regMap) {
  if (!regMap) return;
  Object.keys(REGIOES_PAREADAS).forEach(group => {
    if (regMap[group]) {
      const val = regMap[group];
      REGIOES_PAREADAS[group].forEach(sideKey => {
        if (!regMap[sideKey]) regMap[sideKey] = val;
      });
      delete regMap[group];
    }
  });
}

const DADOS_OSTEOMUSCULAR = {
  cervical: {
    label: "Cervical",
    exame: "Apresenta mobilidade ativa e passiva normais, sem alterações de pele, ausência de cicatrizes, ausência de deformidades, coluna cervical com MM. Trapézios sem contraturas, com mobilidade ativa e passiva de flexão 65º, extensão 50º, lateralizações 40º e rotações 55º, sem alterações de sensibilidade em dermátomos nos MMSS, reflexos preservados tricipital e bicipital bilateralmente.",
    limitacao: "Limitações para mudança do campo visual de forma brusca ou habitual, elevação ou movimentação de membros superiores acimada linha escapular de modo habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, limitações para mudança do campo visual de forma brusca ou habitual, elevação ou movimentação de membros superiores acimada linha escapular de modo habitual."
  },
  lombar: {
    label: "Coluna lombar",
    exame: "Com mobilidade ativa e passiva normais, sem alterações de pele, sem cicatrizes, ausência de deformidades, coluna sem contraturas paravertebrais, com mobilidade em flexão de 95º, extensão 35º, lateralização 40º Rotação 35º, sem prejuízos de sensibilidade em dermátomos dos MMII, com reflexos aquileanos e patelares normais, apresenta Lasegue + a 45º, Giordano, Kernig, Hoover e Milgran inalterados.",
    limitacao: "Limitações para realizar dosiflexão e extensão, de forma abrupta ou de modo habitual, deambulação de modo frequente e longos trajetos, permanência em ostostatismo prolongado, posição sentado de modo permanente e ou habitual sem opção de alternância postural",
    justificativa: "Capacidade parcial e temporariamente prejudicada, limitações para realizar dosiflexão e extensão, de forma abrupta ou de modo habitual, deambulação de modo frequente e longos trajetos, permanência em ostostatismo prolongado, posição sentado de modo permanente e ou habitual sem opção de alternância postural."
  },
  ombro_direito: {
    label: "Ombro direito",
    exame: "Ausência de deformidades ou hipotrofias musculares, sem alterações de pele, sem cicatrizes, com mobilidade ativa e passiva normais e capacidade de movimentos ativos com amplitude de Flexão (90°) - extensão (180°) Abudção (180°) - adução (30°) Rotação interna (90°) - rotação externa (90°) tendo os testes Neer, Jobe, Patte, Gerber, Howkins e Queda negativos.",
    limitacao: "Limitações para ação braçal, com execução de elevação ou movimentação de membros superiores acimada linha escapular de modo habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Limitações para ação braçal, com execução de elevação ou movimentação de membros superiores acimada linha escapular de modo habitual."
  },
  ombro_esquerdo: {
    label: "Ombro esquerdo",
    exame: "Ausência de deformidades ou hipotrofias musculares, sem alterações de pele, sem cicatrizes, com mobilidade ativa e passiva normais e capacidade de movimentos ativos com amplitude de Flexão (90°) - extensão (180°) Abudção (180°) - adução (30°) Rotação interna (90°) - rotação externa (90°) tendo os testes Neer, Jobe, Patte, Gerber, Howkins e Queda negativos.",
    limitacao: "Limitações para ação braçal, com execução de elevação ou movimentação de membros superiores acimada linha escapular de modo habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Limitações para ação braçal, com execução de elevação ou movimentação de membros superiores acimada linha escapular de modo habitual."
  },
  cotovelo_direito: {
    label: "Cotovelo direito",
    exame: "Sem atrofias, sem deformidades, ausência de edemas ou hematomas, palpação dos epicôndilos e olecrano sem alterações, amplitudes de prono-supinação 90 º e flexão 145 º, extensão -145 º, força muscular preservada.",
    limitacao: "Observo através de exame físico que possui limitações da ADM que comprometem a ação braçal, limitam a aplicação de força motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática",
    justificativa: "Capacidade parcial e temporariamente prejudicada, limitações da ADM que comprometem a ação braçal, limitam a aplicação de força motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática."
  },
  cotovelo_esquerdo: {
    label: "Cotovelo esquerdo",
    exame: "Sem atrofias, sem deformidades, ausência de edemas ou hematomas, palpação dos epicôndilos e olecrano sem alterações, amplitudes de prono-supinação 90 º e flexão 145 º, extensão -145 º, força muscular preservada.",
    limitacao: "Observo através de exame físico que possui limitações da ADM que comprometem a ação braçal, limitam a aplicação de force motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática",
    justificativa: "Capacidade parcial e temporariamente prejudicada, limitações da ADM que comprometem a ação braçal, limitam a aplicação de force motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática."
  },
  antebraco_direito: {
    label: "Antebraço direito",
    exame: "Sem atrofias, sem deformidades, ausência de cicatrizes, edemas ou hematomas. Punho: ausência de deformidades, cicatrizes, cistos, atrofias, edemas ou hematomas; mobilidade em flexão 90 º, extensão 70 º, desvios ulnar 45 º, radial 20 º, palpação de túneis dorsais sem alterações, apresenta testes Filkeinstein, Tinel do Mediano e Phalen negativos.",
    limitacao: "Identifico através de exame físico, limitações da ADM que comprometem a ação braçal, limitam a aplicação de força motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Identifico através de exame físico, limitações da ADM que comprometem a ação braçal, limitam a aplicação de force motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática."
  },
  antebraco_esquerdo: {
    label: "Antebraço esquerdo",
    exame: "Sem atrofias, sem deformidades, ausência de cicatrizes, edemas ou hematomas. Punho: ausência de deformidades, cicatrizes, cistos, atrofias, edemas ou hematomas; mobilidade em flexão 90 º, extensão 70 º, desvios ulnar 45 º, radial 20 º, palpação de túneis dorsais sem alterações, apresenta testes Filkeinstein, Tinel do Mediano e Phalen negativos.",
    limitacao: "Identifico através de exame físico, limitações da ADM que comprometem a ação braçal, limitam a aplicação de força motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Identifico através de exame físico, limitações da ADM que comprometem a ação braçal, limitam a aplicação de force motriz, diminuem a destreza manual, comprometem execução de manuscritos de forma habitual e sistemática."
  },
  mao_direita: {
    label: "Mão direita",
    exame: "Ausência de edemas, hematomas, cicatrizes, atrofias de regiões tenar e hipotenar, presença de calosidades de pressão, movimentos de flexão e extensão dos dedos sem alterações, pinças fina e grossa preservadas, enchimento capilar sem alterações.",
    limitacao: "Apresenta limitações da ADM que comprometem o desempenho esperado para atividades manipulativas, limitam a ação manual, limitam movimentos finos, limitam a destreza manual, comprometem execução de manuscritos e digitação de forma habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Apresenta limitações da ADM que comprometem o desempenho esperado para atividades manipulativas, limitam a ação manual, limitam movimentos finos, limitam a destreza manual, comprometem execução de manuscritos e digitação de forma habitual."
  },
  mao_esquerda: {
    label: "Mão esquerda",
    exame: "Ausência de edemas, hematomas, cicatrizes, atrofias de regiões tenar e hipotenar, presença de calosidades de pressão, movimentos de flexão e extensão dos dedos sem alterações, pinças fina e grossa preservadas, enchimento capilar sem alterações.",
    limitacao: "Apresenta limitações da ADM que comprometem o desempenho esperado para atividades manipulativas, limitam a ação manual, limitam movimentos finos, limitam a destreza manual, comprometem execução de manuscritos e digitação de forma habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Apresenta limitações da ADM que comprometem o desempenho esperado para atividades manipulativas, limitam a ação manual, limitam movimentos finos, limitam a destreza manual, comprometem execução de manuscritos e digitação de forma habitual."
  },
  quadril: {
    label: "Quadril",
    exame: "Deambula sem alterações na báscula da bacia, ausência de edemas, ausência de cicatrizes, capacidade de rotações externa 45 º e interna 45 º, e de flexão 125 º, extensão 10 º, palpação da Bursa trocanteriana indolor; palpação do trajeto do N. Ciático indolor.",
    limitacao: "Apresenta limitações para realizar rotação do tronco de forma abrupta ou de modo habitual, deambulação de modo frequente e longos trajetos, permanência em ostostatismo prolongado, posição sentado de modo permanente e ou habitual sem opção de alternância postural",
    justificativa: "Capacidade laborativa parcial e temporariamente prejudicada, apresenta limitações para realizar rotação do tronco de forma abrupta ou de modo habitual, deambulação de modo frequente e longos trajetos, permanência em ostostatismo prolongado, posição sentado de modo permanente e ou habitual sem opção de alternância postural."
  },
  joelho_direito: {
    label: "Joelho direito",
    exame: "Ausência de deformidades, edemas ou derrame articular; mobilidade de flexão 140 º e extensão - 140 º, sem deformidades (valgo ou varo), com ligamentos estáveis (testes estresse valgo e varo para os ligamentos colaterais; testes gaveta anterior e Lackman para o LCA; teste gaveta posterior para o LCP); palpação das interlinhas sem alterações (teste McMurray para os meniscos).",
    limitacao: "Limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, realizar agachamentos, subir e descer escadarias de modo habitual e sem apoio",
    justificativa: "Capacidade laborativa parcial e temporariamente prejudicada, devido limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, realizar agachamentos, subir e descer escadarias de modo habitual e sem apoio."
  },
  joelho_esquerdo: {
    label: "Joelho esquerdo",
    exame: "Ausência de deformidades, edemas ou derrame articular; mobilidade de flexão 140 º e extensão - 140 º, sem deformidades (valgo ou varo), com ligamentos estáveis (testes estresse valgo e varo para os ligamentos colaterais; testes gaveta anterior e Lackman para o LCA; teste gaveta posterior para o LCP); palpação das interlinhas sem alterações (teste McMurray para os meniscos).",
    limitacao: "Limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, realizar agachamentos, subir e descer escadarias de modo habitual e sem apoio",
    justificativa: "Capacidade laborativa parcial e temporariamente prejudicada, devido limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, realizar agachamentos, subir e descer escadarias de modo habitual e sem apoio."
  },
  tornozelo_direito: {
    label: "Tornozelo direito",
    exame: "Ausência de deformidades, edemas ou hematomas, e de instabilidade tíbio-talar; palpação dos maléolos sem alterações, com palpação dos ligamentos Deltóide (medial), e talo-fibular anterior e posterior indolores, apresenta pulso tibial posterior preservado. Flexão dorsal a 20 º flexão plantar a 45 º.\nPé: ausência de deformidades, edemas ou hematomas; palpação do pulso pedioso sem alterações; palpação do tarso, metatarsos e dedos sem alterações.",
    limitacao: "Limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, subir e descer escadarias de modo habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, subir e descer escadarias de modo habitual."
  },
  tornozelo_esquerdo: {
    label: "Tornozelo esquerdo",
    exame: "Ausência de deformidades, edemas ou hematomas, e de instabilidade tíbio-talar; palpação dos maléolos sem alterações, com palpação dos ligamentos Deltóide (medial), e talo-fibular anterior e posterior indolores, apresenta pulso tibial posterior preservado. Flexão dorsal a 20 º flexão plantar a 45 º.\nPé: ausência de deformidades, edemas ou hematomas; palpação do pulso pedioso sem alterações; palpação do tarso, metatarsos e dedos sem alterações.",
    limitacao: "Limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, subir e descer escadarias de modo habitual",
    justificativa: "Capacidade parcial e temporariamente prejudicada, Limitação para executar tarefas que requerem posturas viciosas, deambulação frequente, ostostatismo prolongado, subir e descer escadarias de modo habitual."
  }
};

// Aliases para retrocompatibilidade
DADOS_OSTEOMUSCULAR.ombros = DADOS_OSTEOMUSCULAR.ombro_direito;
DADOS_OSTEOMUSCULAR.cotovelos = DADOS_OSTEOMUSCULAR.cotovelo_direito;
DADOS_OSTEOMUSCULAR.antebracos = DADOS_OSTEOMUSCULAR.antebraco_direito;
DADOS_OSTEOMUSCULAR.maos = DADOS_OSTEOMUSCULAR.mao_direita;
DADOS_OSTEOMUSCULAR.joelhos = DADOS_OSTEOMUSCULAR.joelho_direito;
DADOS_OSTEOMUSCULAR.tornozelos = DADOS_OSTEOMUSCULAR.tornozelo_direito;

const TEXTO_OSTEO_NORMAL_EXAME = "Aparelho Osteomuscular e Tecido Conjuntivo com trofismo e tônus musculares preservados globalmente, ausência de edemas, deformidades articulares ou cicatrizes patológicas. Mobilidade ativa e passiva preservadas em coluna vertebral (cervical e lombar) e articulações periféricas (ombros, cotovelos, punhos, mãos, quadris, joelhos e tornozelos). Testes ortopédicos especiais negativos bilateralmente. Marcha típica sem claudicação.";
const TEXTO_OSTEO_NORMAL = TEXTO_OSTEO_NORMAL_EXAME;
const TEXTO_OSTEO_NORMAL_LIMITACAO = "Do ponto de vista médico não se observa limitações físicas funcionais incapacitantes relacionadas ao aparelho osteomuscular.";
const TEXTO_OSTEO_NORMAL_JUSTIFICATIVA = "Capacidade laborativa preservada, considerando que neste ato pericial não se observam alterações ou limitações de ordem osteomuscular incapacitantes para as atribuições rotineiras do cargo atual.";

function isContraryLimitationText(text) {
  if (!text) return false;
  const s = String(text).toLowerCase();
  return s.includes("não se observa") || s.includes("nao se observa")
      || s.includes("não se identificam") || s.includes("nao se identificam")
      || s.includes("sem limitações") || s.includes("sem limitacoes")
      || s.includes("capacidade laborativa preservada")
      || s.includes("não há limitações") || s.includes("nao ha limitacoes");
}

function capitalizeFirstLetter(str) {
  if (!str) return "";
  const s = String(str).trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatarLimitacoesOsteo(lista) {
  const itensUnicos = Array.from(new Set(
    (lista || [])
      .map(s => String(s || "").trim().replace(/[.;,]+$/, ""))
      .filter(Boolean)
  ));
  if (itensUnicos.length === 0) return "";
  if (itensUnicos.length === 1) return itensUnicos[0];
  if (itensUnicos.length === 2) return `${itensUnicos[0]} e ${itensUnicos[1]}`;
  return `${itensUnicos.slice(0, -1).join(", ")} e ${itensUnicos[itensUnicos.length - 1]}`;
}

function setGrupoStatus(grupo, status) {
  if (REGIOES_PAREADAS[grupo]) {
    if (!state.osteomuscularRegioes) state.osteomuscularRegioes = {};
    REGIOES_PAREADAS[grupo].forEach(sideKey => {
      if (status) {
        state.osteomuscularRegioes[sideKey] = status;
      } else {
        delete state.osteomuscularRegioes[sideKey];
      }
    });
    const vals = Object.values(state.osteomuscularRegioes);
    const hasAlterado = vals.some(v => v === "Alterado");
    const hasNormal = vals.some(v => v === "Normal");
    if (hasAlterado) {
      state.osteomuscularResultado = "Alterado";
      aplicarRegioesOsteomusculares();
    } else if (hasNormal) {
      state.osteomuscularResultado = "Normal";
      aplicarRegioesOsteomusculares();
    } else {
      state.osteomuscularResultado = "";
      limparOsteomuscular(true);
    }
    updateOsteoUI();
  } else {
    setRegiaoStatus(grupo, status);
  }
}

function setRegiaoStatus(regiao, status) {
  if (REGIOES_PAREADAS[regiao]) {
    setGrupoStatus(regiao, status);
    return;
  }
  if (!state.osteomuscularRegioes) state.osteomuscularRegioes = {};
  if (status) {
    state.osteomuscularRegioes[regiao] = status;
  } else {
    delete state.osteomuscularRegioes[regiao];
  }
  
  const vals = Object.values(state.osteomuscularRegioes);
  const hasAlterado = vals.some(v => v === "Alterado");
  const hasNormal = vals.some(v => v === "Normal");
  
  if (hasAlterado) {
    state.osteomuscularResultado = "Alterado";
    aplicarRegioesOsteomusculares();
  } else if (hasNormal) {
    state.osteomuscularResultado = "Normal";
    aplicarRegioesOsteomusculares();
  } else {
    state.osteomuscularResultado = "";
    limparOsteomuscular(true);
  }
  
  updateOsteoUI();
}

function toggleRegiaoOsteomuscular(regiao) {
  if (!state.osteomuscularRegioes) state.osteomuscularRegioes = {};
  const current = state.osteomuscularRegioes[regiao];
  // Ciclo intuitivo de 3 estados ao tocar no corpo:
  // Não avaliado -> Alterado (ticado vermelho) -> Normal (ticado verde) -> Não avaliado (limpo)
  let next = "Alterado";
  if (current === "Alterado") {
    next = "Normal";
  } else if (current === "Normal") {
    next = "";
  } else {
    next = "Alterado";
  }
  setRegiaoStatus(regiao, next);
}

function agruparRegioesAlteradas(alteradas) {
  const alteradasSet = new Set(alteradas);
  const processadas = new Set();
  const gruposResultado = [];

  const gruposOrdenados = [
    { key: "cervical", isGroup: false },
    { key: "lombar", isGroup: false },
    { key: "quadril", isGroup: false },
    { key: "ombros", isGroup: true, sides: ["ombro_esquerdo", "ombro_direito"] },
    { key: "cotovelos", isGroup: true, sides: ["cotovelo_esquerdo", "cotovelo_direito"] },
    { key: "antebracos", isGroup: true, sides: ["antebraco_esquerdo", "antebraco_direito"] },
    { key: "maos", isGroup: true, sides: ["mao_esquerda", "mao_direita"] },
    { key: "joelhos", isGroup: true, sides: ["joelho_esquerdo", "joelho_direito"] },
    { key: "tornozelos", isGroup: true, sides: ["tornozelo_esquerdo", "tornozelo_direito"] }
  ];

  gruposOrdenados.forEach(item => {
    if (!item.isGroup) {
      if (alteradasSet.has(item.key) && DADOS_OSTEOMUSCULAR[item.key]) {
        processadas.add(item.key);
        gruposResultado.push({
          label: DADOS_OSTEOMUSCULAR[item.key].label,
          exame: DADOS_OSTEOMUSCULAR[item.key].exame,
          keys: [item.key]
        });
      }
    } else {
      const [leftKey, rightKey] = item.sides;
      const hasLeft = alteradasSet.has(leftKey);
      const hasRight = alteradasSet.has(rightKey);

      if (hasLeft && hasRight && DADOS_OSTEOMUSCULAR[leftKey]) {
        processadas.add(leftKey);
        processadas.add(rightKey);
        gruposResultado.push({
          label: LABELS_BILATERAIS[item.key] || `${DADOS_OSTEOMUSCULAR[leftKey].label} e direito`,
          exame: DADOS_OSTEOMUSCULAR[leftKey].exame,
          keys: [leftKey, rightKey]
        });
      } else if (hasLeft && DADOS_OSTEOMUSCULAR[leftKey]) {
        processadas.add(leftKey);
        gruposResultado.push({
          label: DADOS_OSTEOMUSCULAR[leftKey].label,
          exame: DADOS_OSTEOMUSCULAR[leftKey].exame,
          keys: [leftKey]
        });
      } else if (hasRight && DADOS_OSTEOMUSCULAR[rightKey]) {
        processadas.add(rightKey);
        gruposResultado.push({
          label: DADOS_OSTEOMUSCULAR[rightKey].label,
          exame: DADOS_OSTEOMUSCULAR[rightKey].exame,
          keys: [rightKey]
        });
      }
    }
  });

  alteradas.forEach(k => {
    if (!processadas.has(k) && DADOS_OSTEOMUSCULAR[k]) {
      gruposResultado.push({
        label: DADOS_OSTEOMUSCULAR[k].label,
        exame: DADOS_OSTEOMUSCULAR[k].exame,
        keys: [k]
      });
    }
  });

  return gruposResultado;
}

function aplicarRegioesOsteomusculares() {
  const regMap = state.osteomuscularRegioes || {};
  normalizarRegioesOsteo(regMap);
  const alteradas = Object.keys(regMap).filter(k => regMap[k] === "Alterado" && DADOS_OSTEOMUSCULAR[k]);
  
  if (alteradas.length > 0) {
    state.osteomuscularResultado = "Alterado";
    state.exameFisicoTipo = "Aparelho Osteomuscular e Tecido Conjutivo";
    if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "Aparelho Osteomuscular e Tecido Conjutivo";
    if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "Aparelho Osteomuscular e Tecido Conjutivo";
    
    // Agrupar lateralidades bilaterais para não repetir textos idênticos (ex: Antebraço esquerdo e direito: ...)
    const grupos = agruparRegioesAlteradas(alteradas);
    const examesTexto = grupos.map(d => {
      return `${d.label}: ${capitalizeFirstLetter(d.exame)}`;
    }).join("\n\n");
    
    // Limitações conectadas com "e" sem ".;", primeira letra maiúscula e deduplicadas entre lados
    const limitacoesUnidas = formatarLimitacoesOsteo(alteradas.map(k => DADOS_OSTEOMUSCULAR[k].limitacao));
    const limitacoesTexto = capitalizeFirstLetter(limitacoesUnidas) + (limitacoesUnidas ? "." : "");
    
    // Justificativa com primeira letra maiúscula, conectando com "e" e sem ".;"
    let justificativaTexto = "";
    if (grupos.length === 1) {
      const refKey = grupos[0].keys[0];
      justificativaTexto = capitalizeFirstLetter(DADOS_OSTEOMUSCULAR[refKey].justificativa);
    } else {
      const limJustif = formatarLimitacoesOsteo(alteradas.map(k => DADOS_OSTEOMUSCULAR[k].limitacao));
      justificativaTexto = `Capacidade parcial e temporariamente prejudicada, ${limJustif}.`;
    }
    justificativaTexto = justificativaTexto.replace(/\.;/g, ";").replace(/;\./g, ".").replace(/\.\./g, ".");
    if (!state.aux) state.aux = {};
    state.aux._preRetroJustificativa = justificativaTexto;
    state.aux._preRetroParecer = "FAVORÁVEL";
      
    const descFinalOsteo = extrairOuPreservarExameGeral(examesTexto);
    state.exameFisicoDescricao = descFinalOsteo;
    state.aux.exameFisicoDescricao = descFinalOsteo;
    if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = descFinalOsteo;
    if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = descFinalOsteo;
    
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    setRadio("limitacaoFuncional", "Sim");
    setRadio("limitacaoRol", "Sim");
    $("limitacao1Panel")?.classList.remove("hidden");
    $("limitacao2Panel")?.classList.remove("hidden");
    
    const existingDescLimOsteo = (state.descLimitacao || state.aux?.descLimitacao || $("descLimitacao")?.value || "").trim();
    if (!existingDescLimOsteo || isContraryLimitationText(existingDescLimOsteo)) {
      state.descLimitacao = limitacoesTexto;
      if (!state.aux) state.aux = {};
      state.aux.descLimitacao = limitacoesTexto;
      if ($("descLimitacao")) $("descLimitacao").value = limitacoesTexto;
    }
    
    // Auto-preencher atividades comprometidas do Rol com as limitações já aplicadas
    const existingAtivRolOsteo = (state.atividadesComprometidas || state.aux?.atividadesComprometidas || $("atividadesComprometidas")?.value || "").trim();
    if (!existingAtivRolOsteo || isContraryLimitationText(existingAtivRolOsteo)) {
      state.atividadesComprometidas = limitacoesTexto;
      if (!state.aux) state.aux = {};
      state.aux.atividadesComprometidas = limitacoesTexto;
      if ($("atividadesComprometidas")) $("atividadesComprometidas").value = limitacoesTexto;
    }

    const existingSintOsteo = (state.aux?.sintomasLimitacao || state.sintomasLimitacao || $("agilSintomasLimitacao")?.value || "").trim();
    if (!existingSintOsteo || isContraryLimitationText(existingSintOsteo) || existingSintOsteo === "Conforme exame físico/mental") {
      state.aux.sintomasLimitacao = limitacoesTexto;
      state.sintomasLimitacao = limitacoesTexto;
      if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = limitacoesTexto;
      if ($("sintomasLimitacao")) $("sintomasLimitacao").value = limitacoesTexto;
    }
    
    QuesitoService.set(0, "Sim");
    QuesitoService.set(1, "Sim");
    QuesitoService.set(2, "Sim");
    renderQuesitos();
    
    state.capacidade = "Capacidade parcial e temporariamente prejudicada";
    setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
    
    const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
    if (isRetroInv && state.parecerManualOverride !== "FAVORÁVEL") {
      aplicarParecerContrarioRetroacao(true);
      autoSave();
      const nomes = grupos.map(g => g.label).join(", ");
      toast(`Região (${nomes}) marcada como ALTERADA: exame e limitações mantidos favoráveis, parecer CONTRÁRIO mantido por retroação inválida.`);
    } else if (state.parecerManualOverride === "CONTRÁRIO") {
      state.parecer = "CONTRÁRIO";
      setRadio("parecer", "CONTRÁRIO");
      setRadio("agilParecer", "CONTRÁRIO");
      autoSave();
      const nomes = grupos.map(g => g.label).join(", ");
      toast(`Região (${nomes}) marcada como ALTERADA (Parecer CONTRÁRIO mantido conforme sua escolha).`);
    } else {
      state.parecer = "FAVORÁVEL";
      setRadio("parecer", "FAVORÁVEL");
      setRadio("agilParecer", "FAVORÁVEL");
      state.aux.justificativa = justificativaTexto;
      state.justificativa = justificativaTexto;
      if ($("agilJustificativa")) $("agilJustificativa").value = justificativaTexto;
      if ($("justificativa")) $("justificativa").value = justificativaTexto;
      autoSave();
      const nomes = grupos.map(g => g.label).join(", ");
      toast(`Região (${nomes}) marcada como ALTERADA: achados, limitações e parecer FAVORÁVEL preenchidos.`);
    }
    if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
  } else if (Object.keys(regMap).length > 0 && Object.values(regMap).every(v => v === "Normal")) {
    aplicarOsteomuscularNormal();
  }
}

function aplicarOsteomuscularNormal() {
  if (!state.osteomuscularRegioes) state.osteomuscularRegioes = {};
  const canonicas = [
    "cervical", "lombar", "quadril",
    "ombro_direito", "ombro_esquerdo",
    "cotovelo_direito", "cotovelo_esquerdo",
    "antebraco_direito", "antebraco_esquerdo",
    "mao_direita", "mao_esquerda",
    "joelho_direito", "joelho_esquerdo",
    "tornozelo_direito", "tornozelo_esquerdo"
  ];
  canonicas.forEach(k => {
    state.osteomuscularRegioes[k] = "Normal";
  });
  state.osteomuscularResultado = "Normal";
  state.exameFisicoTipo = "Aparelho Osteomuscular e Tecido Conjutivo";
  if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "Aparelho Osteomuscular e Tecido Conjutivo";
  if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "Aparelho Osteomuscular e Tecido Conjutivo";
  
  const descOsteoNormal = extrairOuPreservarExameGeral(TEXTO_OSTEO_NORMAL_EXAME);
  state.exameFisicoDescricao = descOsteoNormal;
  if (!state.aux) state.aux = {};
  state.aux.exameFisicoDescricao = descOsteoNormal;
  if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = descOsteoNormal;
  if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = descOsteoNormal;
  
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  if (isRetroInv && state.parecerManualOverride !== "FAVORÁVEL") {
    aplicarParecerContrarioRetroacao(true);
    updateOsteoUI();
    autoSave();
    if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
    return;
  }
  if (state.parecerManualOverride === "FAVORÁVEL") {
    state.parecer = "FAVORÁVEL";
    setRadio("parecer", "FAVORÁVEL");
    setRadio("agilParecer", "FAVORÁVEL");
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    setRadio("limitacaoFuncional", "Sim");
    setRadio("limitacaoRol", "Sim");
    updateOsteoUI();
    autoSave();
    if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
    toast("Exame osteomuscular NORMAL (Parecer FAVORÁVEL mantido conforme sua escolha).");
    return;
  }

  state.limitacaoFuncional = "Não";
  state.limitacaoRol = "Não";
  setRadio("limitacaoFuncional", "Não");
  setRadio("limitacaoRol", "Não");
  
  const existingDescLimOsteoNorm = (state.descLimitacao || state.aux?.descLimitacao || $("descLimitacao")?.value || "").trim();
  if (!existingDescLimOsteoNorm) {
    state.descLimitacao = TEXTO_OSTEO_NORMAL_LIMITACAO;
    if (!state.aux) state.aux = {};
    state.aux.descLimitacao = TEXTO_OSTEO_NORMAL_LIMITACAO;
    if ($("descLimitacao")) $("descLimitacao").value = TEXTO_OSTEO_NORMAL_LIMITACAO;
  }
  
  // Limpar atividades comprometidas do Rol (Normal = sem limitações)
  state.atividadesComprometidas = "";
  if (!state.aux) state.aux = {};
  state.aux.atividadesComprometidas = "";
  if ($("atividadesComprometidas")) $("atividadesComprometidas").value = "";
  
  state.parecer = "CONTRÁRIO";
  setRadio("parecer", "CONTRÁRIO");
  setRadio("agilParecer", "CONTRÁRIO");
  ajustarQuesitosPorParecerEReadaptacao();
  
  state.aux.justificativa = TEXTO_OSTEO_NORMAL_JUSTIFICATIVA;
  state.justificativa = TEXTO_OSTEO_NORMAL_JUSTIFICATIVA;
  if ($("agilJustificativa")) $("agilJustificativa").value = TEXTO_OSTEO_NORMAL_JUSTIFICATIVA;
  if ($("justificativa")) $("justificativa").value = TEXTO_OSTEO_NORMAL_JUSTIFICATIVA;
  
  updateOsteoUI();
  autoSave();
  if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
  toast("Exame osteomuscular NORMAL: capacidade preservada e parecer CONTRÁRIO preenchidos.");
}

function limparOsteomuscular() {
  const silent = arguments[0] === true;
  state.osteomuscularRegioes = {};
  state.osteomuscularResultado = "";
  
  // Limpar texto de exame físico (preservando Exame Físico Geral se presente)
  const curEx = state.exameFisicoDescricao || "";
  const temGeralEx = curEx.includes("EXAME FÍSICO DO AP.RESPIRATÓRIO:") || curEx.includes("Bom do estado geral");
  const clearedDesc = temGeralEx ? TEXTO_EXAME_FISICO_GERAL_PADRAO : "";
  state.exameFisicoDescricao = clearedDesc;
  if (!state.aux) state.aux = {};
  state.aux.exameFisicoDescricao = clearedDesc;
  if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = clearedDesc;
  if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = clearedDesc;
  
  // Limpar limitações
  state.limitacaoFuncional = "";
  state.limitacaoRol = "";
  setRadio("limitacaoFuncional", "");
  setRadio("limitacaoRol", "");
  
  state.descLimitacao = "";
  state.aux.descLimitacao = "";
  if ($("descLimitacao")) $("descLimitacao").value = "";
  
  // Limpar atividades comprometidas do Rol
  state.atividadesComprometidas = "";
  state.aux.atividadesComprometidas = "";
  if ($("atividadesComprometidas")) $("atividadesComprometidas").value = "";
  
  // Limpar justificativa
  state.justificativa = "";
  state.aux.justificativa = "";
  if ($("agilJustificativa")) $("agilJustificativa").value = "";
  if ($("justificativa")) $("justificativa").value = "";
  
  // Limpar capacidade e parecer
  state.capacidade = "";
  state.parecer = "";
  setRadio("capacidade", "");
  setRadio("parecer", "");
  
  // Limpar quesitos
  QuesitoService.set(0, "");
  QuesitoService.set(1, "");
  QuesitoService.set(2, "");
  renderQuesitos();
  
  updateOsteoUI();
  autoSave();
  if (!silent) {
    toast("Seleções e dados do exame osteomuscular foram limpos com sucesso.");
  }
}

function toggleOsteoDetalhes() {
  const container = $("osteoRegionsContainer");
  if (!container) return;
  const isHidden = container.style.display === "none" || !container.style.display;
  container.style.display = isHidden ? "block" : "none";
  
  const lbl = $("lblToggleOsteoDetalhes");
  if (lbl) lbl.textContent = isHidden ? "Ocultar Detalhes" : "Detalhes";
  
  const link = $("linkToggleOsteoDetalhes");
  if (link) link.textContent = isHidden ? "Ocultar Detalhes em Tabela ▲" : "Ver Detalhes em Tabela (9 regiões) ▼";
  
  if (isHidden) {
    container.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function updateOsteoUI() {
  if (!state.osteomuscularRegioes) state.osteomuscularRegioes = {};
  normalizarRegioesOsteo(state.osteomuscularRegioes);
  const regMap = state.osteomuscularRegioes;
  let altCount = 0;
  let normCount = 0;
  
  const canonicas = [
    "cervical", "lombar", "quadril",
    "ombro_direito", "ombro_esquerdo",
    "cotovelo_direito", "cotovelo_esquerdo",
    "antebraco_direito", "antebraco_esquerdo",
    "mao_direita", "mao_esquerda",
    "joelho_direito", "joelho_esquerdo",
    "tornozelo_direito", "tornozelo_esquerdo"
  ];
  
  canonicas.forEach(k => {
    const status = regMap[k] || "";
    if (status === "Alterado") altCount++;
    if (status === "Normal") normCount++;
    
    // Atualizar botões individuais
    const btnAlt = $(`btnOsteoAlt_${k}`);
    const btnNorm = $(`btnOsteoNorm_${k}`);
    if (btnAlt) btnAlt.classList.toggle("selected", status === "Alterado");
    if (btnNorm) btnNorm.classList.toggle("selected", status === "Normal");
    
    // Atualizar hotspot individual no mapa corporal
    const hotspots = document.querySelectorAll(`.osteo-hotspot[data-regiao="${k}"]`);
    hotspots.forEach(hs => {
      hs.classList.toggle("is-alterado", status === "Alterado");
      hs.classList.toggle("is-normal", status === "Normal");
      
      const tip = hs.querySelector(".osteo-tooltip");
      if (tip) {
        const titleBase = hs.getAttribute("title") || DADOS_OSTEOMUSCULAR[k]?.label || k;
        if (status === "Alterado") {
          tip.innerHTML = `${titleBase}: <span style="color:#FCA5A5;font-weight:800">ALTERADO ✓</span>`;
        } else if (status === "Normal") {
          tip.innerHTML = `${titleBase}: <span style="color:#86EFAC;font-weight:800">NORMAL ✓</span>`;
        } else {
          tip.innerHTML = `${titleBase} <span style="font-weight:400;opacity:0.85">(Clique para marcar)</span>`;
        }
      }
    });
  });
  
  // Atualizar cards e botões de grupo na tabela
  ["cervical", "lombar", "quadril"].forEach(k => {
    const card = $(`cardOsteo_${k}`);
    const status = regMap[k] || "";
    if (card) {
      card.classList.toggle("active-alterado", status === "Alterado");
      card.classList.toggle("active-normal", status === "Normal");
    }
  });
  
  Object.entries(REGIOES_PAREADAS).forEach(([group, sides]) => {
    const card = $(`cardOsteo_${group}`);
    const hasAlt = sides.some(s => regMap[s] === "Alterado");
    const allNorm = sides.every(s => regMap[s] === "Normal");
    const hasNorm = sides.some(s => regMap[s] === "Normal");
    const allAlt = sides.every(s => regMap[s] === "Alterado");
    
    if (card) {
      card.classList.toggle("active-alterado", hasAlt);
      card.classList.toggle("active-normal", !hasAlt && hasNorm);
    }
    
    // Botões "Ambos" do grupo
    const btnBothAlt = $(`btnOsteoAlt_${group}`);
    const btnBothNorm = $(`btnOsteoNorm_${group}`);
    if (btnBothAlt) btnBothAlt.classList.toggle("selected", allAlt);
    if (btnBothNorm) btnBothNorm.classList.toggle("selected", allNorm);
  });
  
  const badge = $("osteoBadgeCount");
  if (badge) {
    const totalSelected = altCount + normCount;
    if (totalSelected > 0) {
      badge.style.display = "inline-flex";
      badge.textContent = altCount > 0 ? `${altCount} alt` : `${normCount} norm`;
      badge.style.background = altCount > 0 ? "#DC2626" : "#16A34A";
    } else {
      badge.style.display = "none";
    }
  }
}

/* Sinais Vitais — Padrão Habitual (120x80 mmHg e Pulso 80 bpm) */
function toggleVitalsPadrao(checked) {
  const s = checked ? "120" : "";
  const d = checked ? "80" : "";
  const p = checked ? "80" : "";

  if ($("agilPressaoSistolica")) $("agilPressaoSistolica").value = s;
  if ($("agilPressaoDiastolica")) $("agilPressaoDiastolica").value = d;
  if ($("agilPulso")) $("agilPulso").value = p;
  if ($("pressaoSistolica")) $("pressaoSistolica").value = s;
  if ($("pressaoDiastolica")) $("pressaoDiastolica").value = d;
  if ($("pulso")) $("pulso").value = p;

  if (!state.aux) state.aux = {};
  state.aux.pressaoSistolica = s;
  state.aux.pressaoDiastolica = d;
  state.aux.pulso = p;
  state.pressaoSistolica = s;
  state.pressaoDiastolica = d;
  state.pulso = p;

  autoSave();
  if (checked) {
    toast("Sinais vitais padrão definidos: 120 por 80 mmHg e pulso 80 bpm.");
  }
}

function checkVitalsPadraoState() {
  const s = $("agilPressaoSistolica")?.value;
  const d = $("agilPressaoDiastolica")?.value;
  const p = $("agilPulso")?.value;
  const isPadrao = (String(s) === "120" && String(d) === "80" && String(p) === "80");
  if ($("agilVitalsPadraoCheck")) $("agilVitalsPadraoCheck").checked = isPadrao;
}

function setupOsteoHoverEffects() {
  document.querySelectorAll(".osteo-hotspot").forEach(hs => {
    const regiao = hs.getAttribute("data-regiao");
    const groupKey = hs.getAttribute("data-group") || regiao;
    if (!regiao) return;
    
    hs.addEventListener("mouseenter", () => {
      // Destaque visual EXCLUSIVO no ponto onde o mouse está posicionado (evita iluminar ambos os lados)
      hs.classList.add("is-hovered");
      const card = $(`cardOsteo_${groupKey}`) || $(`cardOsteo_${regiao}`);
      if (card) {
        card.classList.add("is-hovered");
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    
    hs.addEventListener("mouseleave", () => {
      hs.classList.remove("is-hovered");
      const card = $(`cardOsteo_${groupKey}`) || $(`cardOsteo_${regiao}`);
      if (card) card.classList.remove("is-hovered");
    });
  });
  
  document.querySelectorAll(".osteo-region-card").forEach(card => {
    const regiao = card.getAttribute("data-card-regiao");
    if (!regiao) return;
    
    card.addEventListener("mouseenter", () => {
      // Ao passar o mouse no card da tabela, apenas contorna suavemente os pontos correspondentes sem abrir tooltips
      const hotspots = document.querySelectorAll(`.osteo-hotspot[data-regiao="${regiao}"], .osteo-hotspot[data-group="${regiao}"]`);
      hotspots.forEach(h => h.classList.add("is-card-hovered"));
      card.classList.add("is-hovered");
    });
    
    card.addEventListener("mouseleave", () => {
      const hotspots = document.querySelectorAll(`.osteo-hotspot[data-regiao="${regiao}"], .osteo-hotspot[data-group="${regiao}"]`);
      hotspots.forEach(h => h.classList.remove("is-card-hovered"));
      card.classList.remove("is-hovered");
    });
  });
}

let currentAttendanceMode = "agil";

function setAttendanceMode(mode) {
  const normMode = (mode === "extenso" || mode === "estendido") ? "estendido" : "agil";
  currentAttendanceMode = normMode;
  const isAgil = normMode === "agil";
  document.body.classList.toggle("mode-agil-active", isAgil);
  
  const btnAgil = $("btnModoAgil");
  const btnEstendido = $("btnModoEstendido");
  if (btnAgil) btnAgil.classList.toggle("active", isAgil);
  if (btnEstendido) btnEstendido.classList.toggle("active", !isAgil);
  
  try { localStorage.setItem("ambiental_attendance_mode", normMode); } catch (e) {}
  
  if (isAgil) {
    syncExtendedToAgil();
  } else {
    syncAgilToExtended();
    go(Math.min(9, Math.max(1, Number(state.current) || 1)));
  }
}

function syncExtendedToAgil() {
  if (!state.aux) state.aux = {};
  
  const setVal = (id, val) => { const el = $(id); if (el && val !== undefined && val !== null) el.value = val; };
  setVal("agilNomePaciente", state.aux.nomePaciente || state.nomePaciente || $("nomePaciente")?.value || "");
  setVal("agilCpfPaciente", formatCPF(state.aux.cpfPaciente || state.cpfPaciente || $("cpfPaciente")?.value || ""));
  setVal("agilCargo", state.aux.cargo || state.cargo || $("cargo")?.value || "");
  setVal("agilTempoCargo", state.aux.tempoCargo || state.tempoCargo || $("tempoCargo")?.value || "");
  setVal("agilTempoUnidade", state.aux.tempoUnidade || state.tempoUnidade || $("tempoUnidade")?.value || "");
  setVal("agilIdade", state.aux.idade || state.idade || $("idade")?.value || "");
  
  const readap = state.readaptado || state.aux.readaptado || getRadio("readaptado") || "";
  setRadio("agilReadaptado", readap);
  $("readaptadoPanel")?.classList.toggle("hidden", readap !== "Sim");
  $("agilReadaptadoPanel")?.classList.toggle("hidden", readap !== "Sim");
  setVal("agilAtividadesReadaptado", state.aux.atividadesReadaptado || state.atividadesReadaptado || $("atividadesReadaptado")?.value || "");

  // Bloco 02 — Queixa e Duração & Antecedentes
  const doenca = state.aux.doencaMotivo || state.doencaMotivo || $("doencaMotivo")?.value || "";
  setVal("agilDoencaMotivo", doenca);
  let rawInicio = state.aux.inicioTratamento || state.inicioTratamento || $("inicioTratamento")?.value || "";
  if (isArtifactAttendanceDate(rawInicio, state.aux.dataAtd || $("dataAtd")?.value)) {
    rawInicio = "";
    state.aux.inicioTratamento = "";
    state.inicioTratamento = "";
    if ($("inicioTratamento")) $("inicioTratamento").value = "";
  }
  setVal("agilInicioTratamento", rawInicio);
  setVal("agilFreqConsultas", state.aux.freqConsultas || state.freqConsultas || $("freqConsultas")?.value || "");
  setVal("agilSintomasLimitacao", state.aux.sintomasLimitacao || state.sintomasLimitacao || $("sintomasLimitacao")?.value || "");

  renderMedications();

  const altMed = state.alteracaoMed || state.aux.alteracaoMed || getRadio("alteracaoMed") || "";
  setRadio("agilAlteracaoMed", altMed);
  $("alteracaoPanel")?.classList.toggle("hidden", altMed !== "Sim");
  $("agilAlteracaoPanel")?.classList.toggle("hidden", altMed !== "Sim");
  setVal("agilDataAlteracaoMed", state.aux.dataAlteracaoMed || state.dataAlteracaoMed || $("dataAlteracaoMed")?.value || "");
  setVal("agilObsAlteracaoMed", state.aux.obsAlteracaoMed || state.obsAlteracaoMed || $("obsAlteracaoMed")?.value || "");

  if ($("fisioterapia")) $("fisioterapia").checked = !!(state.fisioterapia || state.aux.fisioterapia || $("agilFisioterapia")?.checked);
  if ($("agilFisioterapia")) $("agilFisioterapia").checked = !!(state.fisioterapia || state.aux.fisioterapia || $("fisioterapia")?.checked);
  if ($("psicoterapia")) $("psicoterapia").checked = !!(state.psicoterapia || state.aux.psicoterapia || $("agilPsicoterapia")?.checked);
  if ($("agilPsicoterapia")) $("agilPsicoterapia").checked = !!(state.psicoterapia || state.aux.psicoterapia || $("psicoterapia")?.checked);
  setVal("agilObsTerapias", state.aux.obsTerapias || state.obsTerapias || $("obsTerapias")?.value || "");

  const outras = state.outrasDoencas || state.aux.outrasDoencas || getRadio("outrasDoencas") || "";
  setRadio("agilOutrasDoencas", outras);
  $("doencasPanel")?.classList.toggle("hidden", outras !== "Sim");
  $("agilDoencasPanel")?.classList.toggle("hidden", outras !== "Sim");
  renderConditions();

  setVal("agilHistoricoPregresso", state.aux.historicoPregresso || state.historicoPregresso || $("historicoPregresso")?.value || "");

  // Bloco 03 — Exame Físico / Mental
  const cidVal = state.cid || state.aux.cid || $("cid")?.value || "";
  setVal("agilCid", cidVal);
  if (cidVal) {
    const f = findCID(cidVal);
    const badge = $("agilCidBadge");
    if (badge) {
      badge.style.display = "inline-flex";
      badge.innerHTML = `<strong>${esc(f?.c || cidVal)}</strong>${f?.n ? " — " + esc(f.n) : ""}`;
    }
  }

  setVal("agilCrmCro", state.aux.crmCro || state.crmCro || $("crmCro")?.value || "");
  const isoExp = toIsoDate(state.aux.dataExpedicaoIso || state.aux.dataExpedicao || state.dataExpedicao || $("dataExpedicao")?.value || $("agilDataExpedicao")?.value || "");
  setVal("dataExpedicao", isoExp);
  setVal("agilDataExpedicao", isoExp);
  setVal("agilDataDocumento", state.aux.dataDocumento || state.dataDocumento || $("dataDocumento")?.value || "");
  setVal("agilDiasSolicitados", state.aux.diasSolicitados || state.diasSolicitados || $("diasSolicitados")?.value || "");
  
  const temDadosAtestado = !!(state.aux?.crmCro || state.crmCro || $("crmCro")?.value || state.aux?.dataDocumento || state.dataDocumento || $("dataDocumento")?.value || state.aux?.diasSolicitados || state.diasSolicitados || $("diasSolicitados")?.value || state.aux?.dataExpedicao || state.dataExpedicao || isoExp);
  if (typeof toggleAtestadoAssistente === "function") {
    toggleAtestadoAssistente(temDadosAtestado);
  }
  
  const exTipo = state.exameFisicoTipo || $("exameFisicoTipo")?.value || "";
  const isOsteo = (exTipo === "Aparelho Osteomuscular e Tecido Conjutivo");
  const isMental = (exTipo === "Exame Mental");
  const isOutros = (exTipo === "Outros" || (!isOsteo && !isMental && exTipo !== ""));

  if ($("agilExameFisicoTipo")) {
    if (isOsteo || isMental) {
      $("agilExameFisicoTipo").value = exTipo;
    } else if (isOutros) {
      $("agilExameFisicoTipo").value = "Outros";
      if (!state.outrosSubtipo && exTipo !== "Outros") {
        state.outrosSubtipo = exTipo;
      }
    } else {
      $("agilExameFisicoTipo").value = "";
    }
  }

  if (typeof renderizarSugestoesExameFisico === "function") {
    if (isOsteo) renderizarSugestoesExameFisico("osteomuscular");
    else if (isMental) renderizarSugestoesExameFisico("mental");
    else if (isOutros) {
      const sLow = String(state.outrosSubtipo || "").toLowerCase();
      if (sLow.includes("respirat")) renderizarSugestoesExameFisico("respiratorio");
      else if (sLow.includes("circulat")) renderizarSugestoesExameFisico("circulatorio");
      else if (sLow.includes("digest")) renderizarSugestoesExameFisico("digestivo");
      else if (sLow.includes("nervos") || sLow.includes("neurol")) renderizarSugestoesExameFisico("neurologico");
      else renderizarSugestoesExameFisico("geral");
    } else {
      renderizarSugestoesExameFisico("osteomuscular");
    }
  }
  
  const mentalWrap = $("agilMentalSelector");
  if (mentalWrap) {
    mentalWrap.style.display = isMental ? "block" : "none";
  }
  const osteoWrap = $("agilOsteomuscularSelector");
  if (osteoWrap) {
    osteoWrap.style.display = isOsteo ? "block" : "none";
    if (isOsteo && typeof updateOsteoUI === "function") {
      updateOsteoUI();
    }
  }
  const outrosWrap = $("agilOutrosSelector");
  if (outrosWrap) {
    outrosWrap.style.display = isOutros ? "block" : "none";
    if (isOutros && typeof renderOutrosUI === "function") {
      state.outrosSubtipo = state.aux?.outrosSubtipo || state.aux?.areaExameClinico || state.outrosSubtipo || "";
      state.outrosResultado = state.aux?.outrosResultado || state.aux?.resultadoAvaliacao || state.outrosResultado || "";
      renderOutrosUI();
    }
  }
  const btnIaJust = $("btnAgilJustificativaIA");
  if (btnIaJust) {
    btnIaJust.style.display = isOutros ? "inline-flex" : "none";
  }
  
  const mentalRes = state.exameMentalResultado;
  const btnNormal = $("btnAgilMentalNormal");
  const btnAlterado = $("btnAgilMentalAlterado");
  if (btnNormal) btnNormal.classList.toggle("selected-normal", mentalRes === "Normal");
  if (btnAlterado) btnAlterado.classList.toggle("selected-alterado", mentalRes === "Alterado");
  
  setVal("agilPressaoSistolica", state.aux.pressaoSistolica || state.pressaoSistolica || $("pressaoSistolica")?.value || "");
  setVal("agilPressaoDiastolica", state.aux.pressaoDiastolica || state.pressaoDiastolica || $("pressaoDiastolica")?.value || "");
  setVal("agilPulso", state.aux.pulso || state.pulso || $("pulso")?.value || "");
  setVal("agilAltura", state.aux.altura || state.altura || "");
  setVal("agilPeso", state.aux.peso || state.peso || "");
  if (typeof checkVitalsPadraoState === "function") checkVitalsPadraoState();
  setVal("agilExameFisicoDescricao", state.exameFisicoDescricao || $("exameFisicoDescricao")?.value || "");
  
  // Bloco 04 — Justificativa
  setVal("agilJustificativa", state.aux.justificativa || state.justificativa || $("justificativa")?.value || "");
  if (Array.isArray(state.aux.cidsSecundarios) && (!state.cidsSecundarios || state.cidsSecundarios.length === 0)) {
    state.cidsSecundarios = state.aux.cidsSecundarios;
  }
  renderSecondaryCIDs();

  if (typeof calcularDatasAtestado === "function") calcularDatasAtestado();
  if (typeof calcularIMC === "function") calcularIMC();
  if (typeof verificarHistoricoPericiado === "function") {
    verificarHistoricoPericiado(state.aux.cpfPaciente || state.cpfPaciente || $("agilCpfPaciente")?.value || "");
  }
  if (typeof verificarCoerenciaPericial === "function") verificarCoerenciaPericial();
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
}

function syncAgilToExtended() {
  if (!state.aux) state.aux = {};
  
  const getV = (id, fallback) => {
    const elVal = $(id)?.value;
    if (elVal && String(elVal).trim() !== "") return elVal;
    return fallback !== undefined ? fallback : "";
  };
  
  const nome = getV("agilNomePaciente", state.aux.nomePaciente || state.nomePaciente);
  state.aux.nomePaciente = nome; state.nomePaciente = nome;
  if ($("nomePaciente") && $("nomePaciente").value !== nome) $("nomePaciente").value = nome;
  if ($("agilNomePaciente") && $("agilNomePaciente").value !== nome) $("agilNomePaciente").value = nome;
  
  const cpf = getV("agilCpfPaciente", state.aux.cpfPaciente || state.cpfPaciente);
  state.aux.cpfPaciente = cpf; state.cpfPaciente = cpf;
  if ($("cpfPaciente") && $("cpfPaciente").value !== cpf) $("cpfPaciente").value = cpf;
  if ($("agilCpfPaciente") && $("agilCpfPaciente").value !== cpf) $("agilCpfPaciente").value = cpf;
  
  const cargo = getV("agilCargo", state.aux.cargo || state.cargo);
  state.aux.cargo = cargo; state.cargo = cargo;
  if ($("cargo") && $("cargo").value !== cargo) $("cargo").value = cargo;
  if ($("agilCargo") && $("agilCargo").value !== cargo) $("agilCargo").value = cargo;
  
  const tCargo = getV("agilTempoCargo", state.aux.tempoCargo || state.tempoCargo);
  state.aux.tempoCargo = tCargo; state.tempoCargo = tCargo;
  if ($("tempoCargo") && $("tempoCargo").value !== tCargo) $("tempoCargo").value = tCargo;
  if ($("agilTempoCargo") && $("agilTempoCargo").value !== tCargo) $("agilTempoCargo").value = tCargo;
  
  const tUnidade = getV("agilTempoUnidade", state.aux.tempoUnidade || state.tempoUnidade || "Anos");
  state.aux.tempoUnidade = tUnidade; state.tempoUnidade = tUnidade;
  if ($("tempoUnidade") && $("tempoUnidade").value !== tUnidade) $("tempoUnidade").value = tUnidade;
  if ($("agilTempoUnidade") && $("agilTempoUnidade").value !== tUnidade) $("agilTempoUnidade").value = tUnidade;
  
  const idade = getV("agilIdade", state.aux.idade || state.idade);
  state.aux.idade = idade; state.idade = idade;
  if ($("idade") && $("idade").value !== idade) $("idade").value = idade;
  if ($("agilIdade") && $("agilIdade").value !== idade) $("agilIdade").value = idade;
  
  const readap = getRadio("agilReadaptado") || state.readaptado || state.aux.readaptado;
  if (readap) {
    state.readaptado = readap; state.aux.readaptado = readap;
    setRadio("readaptado", readap);
    $("readaptadoPanel")?.classList.toggle("hidden", readap !== "Sim");
    $("agilReadaptadoPanel")?.classList.toggle("hidden", readap !== "Sim");
  }
  const ativReadap = getV("agilAtividadesReadaptado", state.aux.atividadesReadaptado || state.atividadesReadaptado);
  state.aux.atividadesReadaptado = ativReadap; state.atividadesReadaptado = ativReadap;
  if ($("atividadesReadaptado") && $("atividadesReadaptado").value !== ativReadap) $("atividadesReadaptado").value = ativReadap;
  
  // Bloco 02
  const doenca = getV("agilDoencaMotivo", state.aux.doencaMotivo || state.doencaMotivo);
  state.aux.doencaMotivo = doenca; state.doencaMotivo = doenca;
  if ($("doencaMotivo") && $("doencaMotivo").value !== doenca) $("doencaMotivo").value = doenca;
  if ($("agilDoencaMotivo") && $("agilDoencaMotivo").value !== doenca) $("agilDoencaMotivo").value = doenca;

  const inicioTrat = getV("agilInicioTratamento", state.aux.inicioTratamento || state.inicioTratamento);
  state.aux.inicioTratamento = inicioTrat; state.inicioTratamento = inicioTrat;
  if ($("inicioTratamento") && $("inicioTratamento").value !== inicioTrat) $("inicioTratamento").value = inicioTrat;

  const freqCons = getV("agilFreqConsultas", state.aux.freqConsultas || state.freqConsultas);
  state.aux.freqConsultas = freqCons; state.freqConsultas = freqCons;
  if ($("freqConsultas") && $("freqConsultas").value !== freqCons) $("freqConsultas").value = freqCons;

  const sintLimit = getV("agilSintomasLimitacao", state.aux.sintomasLimitacao || state.sintomasLimitacao);
  state.aux.sintomasLimitacao = sintLimit; state.sintomasLimitacao = sintLimit;
  if ($("sintomasLimitacao") && $("sintomasLimitacao").value !== sintLimit) $("sintomasLimitacao").value = sintLimit;
  if ($("agilSintomasLimitacao") && $("agilSintomasLimitacao").value !== sintLimit) $("agilSintomasLimitacao").value = sintLimit;

  const altMed = getRadio("agilAlteracaoMed");
  if (altMed) {
    state.alteracaoMed = altMed; state.aux.alteracaoMed = altMed;
    setRadio("alteracaoMed", altMed);
    $("alteracaoPanel")?.classList.toggle("hidden", altMed !== "Sim");
    $("agilAlteracaoPanel")?.classList.toggle("hidden", altMed !== "Sim");
  }
  const dtAlt = getV("agilDataAlteracaoMed");
  state.aux.dataAlteracaoMed = dtAlt; state.dataAlteracaoMed = dtAlt;
  if ($("dataAlteracaoMed")) $("dataAlteracaoMed").value = dtAlt;

  const obsAlt = getV("agilObsAlteracaoMed");
  state.aux.obsAlteracaoMed = obsAlt; state.obsAlteracaoMed = obsAlt;
  if ($("obsAlteracaoMed")) $("obsAlteracaoMed").value = obsAlt;

  if ($("agilPsicoterapia")) {
    state.psicoterapia = $("agilPsicoterapia").checked;
    state.aux.psicoterapia = state.psicoterapia;
    if ($("psicoterapia")) $("psicoterapia").checked = state.psicoterapia;
  }
  if ($("agilFisioterapia")) {
    state.fisioterapia = $("agilFisioterapia").checked;
    state.aux.fisioterapia = state.fisioterapia;
    if ($("fisioterapia")) $("fisioterapia").checked = state.fisioterapia;
  }
  const obsTer = getV("agilObsTerapias");
  state.aux.obsTerapias = obsTer; state.obsTerapias = obsTer;
  if ($("obsTerapias")) $("obsTerapias").value = obsTer;

  const outras = getRadio("agilOutrasDoencas");
  if (outras) {
    state.outrasDoencas = outras; state.aux.outrasDoencas = outras;
    setRadio("outrasDoencas", outras);
    $("doencasPanel")?.classList.toggle("hidden", outras !== "Sim");
    $("agilDoencasPanel")?.classList.toggle("hidden", outras !== "Sim");
  }

  const histPreg = getV("agilHistoricoPregresso");
  state.aux.historicoPregresso = histPreg; state.historicoPregresso = histPreg;
  if ($("historicoPregresso")) $("historicoPregresso").value = histPreg;

  // Bloco 03
  const agilCid = getV("agilCid", state.cid || state.aux?.cid);
  if (agilCid) {
    state.cid = agilCid; state.aux.cid = agilCid;
    if ($("cid") && $("cid").value !== agilCid) $("cid").value = agilCid;
    if ($("agilCid") && $("agilCid").value !== agilCid) $("agilCid").value = agilCid;
  }

  const crmCro = getV("agilCrmCro", state.crmCro || state.aux?.crmCro);
  if (crmCro) {
    state.aux.crmCro = crmCro; state.crmCro = crmCro;
    if ($("crmCro") && $("crmCro").value !== crmCro) $("crmCro").value = crmCro;
    if ($("agilCrmCro") && $("agilCrmCro").value !== crmCro) $("agilCrmCro").value = crmCro;
  }

  const dtExp = getV("agilDataExpedicao") || getV("dataExpedicao");
  if (dtExp) {
    const isoExpSync = toIsoDate(dtExp);
    const brExpSync = /^\d{4}-\d{2}-\d{2}$/.test(isoExpSync) ? isoExpSync.split("-").reverse().join("/") : dtExp;
    state.dataExpedicao = isoExpSync;
    state.aux.dataExpedicaoIso = isoExpSync;
    state.aux.dataExpedicao = brExpSync;
    if ($("dataExpedicao")) $("dataExpedicao").value = isoExpSync;
    if ($("agilDataExpedicao")) $("agilDataExpedicao").value = isoExpSync;
  } else {
    state.dataExpedicao = "";
    state.aux.dataExpedicaoIso = "";
    state.aux.dataExpedicao = "";
  }

  const dtDoc = getV("agilDataDocumento");
  if (dtDoc) {
    state.aux.dataDocumento = dtDoc; state.dataDocumento = dtDoc;
    if ($("dataDocumento")) $("dataDocumento").value = dtDoc;
  }

  const diasSol = getV("agilDiasSolicitados");
  if (diasSol) {
    state.aux.diasSolicitados = diasSol; state.diasSolicitados = diasSol;
    if ($("diasSolicitados")) $("diasSolicitados").value = diasSol;
  }
  if (typeof atualizarDiasConcedidosAutomatico === "function") {
    atualizarDiasConcedidosAutomatico();
  }
  
  const exTipo = getV("agilExameFisicoTipo");
  if (exTipo) {
    state.exameFisicoTipo = exTipo;
    if ($("exameFisicoTipo")) $("exameFisicoTipo").value = exTipo;
  }
  
  const pSist = getV("agilPressaoSistolica");
  if (pSist) {
    state.aux.pressaoSistolica = pSist; state.pressaoSistolica = pSist;
    if ($("pressaoSistolica")) $("pressaoSistolica").value = pSist;
  }

  const pDiast = getV("agilPressaoDiastolica");
  if (pDiast) {
    state.aux.pressaoDiastolica = pDiast; state.pressaoDiastolica = pDiast;
    if ($("pressaoDiastolica")) $("pressaoDiastolica").value = pDiast;
  }

  const pulso = getV("agilPulso");
  if (pulso) {
    state.aux.pulso = pulso; state.pulso = pulso;
    if ($("pulso")) $("pulso").value = pulso;
  }

  const altura = getV("agilAltura");
  if (altura) {
    state.aux.altura = altura; state.altura = altura;
    if ($("altura")) $("altura").value = altura;
  }

  const peso = getV("agilPeso");
  if (peso) {
    state.aux.peso = peso; state.peso = peso;
    if ($("peso")) $("peso").value = peso;
  }
  
  const exDesc = getV("agilExameFisicoDescricao");
  if (exDesc) {
    state.exameFisicoDescricao = exDesc;
    if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = exDesc;
  }
  if (state.outrosSubtipo) {
    state.aux.outrosSubtipo = state.outrosSubtipo;
    state.aux.areaExameClinico = state.outrosSubtipo;
  }
  if (state.outrosResultado) {
    state.aux.outrosResultado = state.outrosResultado;
    state.aux.resultadoAvaliacao = state.outrosResultado;
  }
  
  // Bloco 04
  const just = getV("agilJustificativa", state.aux?.justificativa || state.justificativa);
  if (just) {
    state.aux.justificativa = just; state.justificativa = just;
    if ($("justificativa") && $("justificativa").value !== just) $("justificativa").value = just;
    if ($("agilJustificativa") && $("agilJustificativa").value !== just) $("agilJustificativa").value = just;
  }
  if (Array.isArray(state.cidsSecundarios)) {
    state.aux.cidsSecundarios = state.cidsSecundarios;
  }
  if (typeof ensureDefaultQuesitos === "function") ensureDefaultQuesitos();
  if (typeof QuesitoService !== "undefined") state.quesitos = QuesitoService.get();
}

function syncAgilField(field, value) {
  if (!state.aux) state.aux = {};
  state.aux[field] = value;
  state[field] = value;
  if (field === "dataExpedicao") {
    const isoExpSync = value ? toIsoDate(value) : "";
    const brExpSync = (isoExpSync && /^\d{4}-\d{2}-\d{2}$/.test(isoExpSync)) ? isoExpSync.split("-").reverse().join("/") : (value || "");
    state.dataExpedicao = isoExpSync;
    state.aux.dataExpedicaoIso = isoExpSync;
    state.aux.dataExpedicao = brExpSync;
  }
  if (field === "justificativa") {
    const cleanVal = String(value || "").trim();
    if (cleanVal && typeof isTextoJustificativaRetroacao === "function" && !isTextoJustificativaRetroacao(cleanVal)) {
      state.aux._preRetroJustificativa = cleanVal;
    }
  }
  const el = $(field);
  if (el && el !== document.activeElement) el.value = value;
  const agilKey = "agil" + field.charAt(0).toUpperCase() + field.slice(1);
  const agilEl = $(agilKey);
  if (agilEl && agilEl !== document.activeElement) agilEl.value = value;
  if (field === "pressaoSistolica" || field === "pressaoDiastolica" || field === "pulso") {
    if (typeof checkVitalsPadraoState === "function") checkVitalsPadraoState();
  }
  if (field === "altura" || field === "peso") {
    if (typeof calcularIMC === "function") calcularIMC();
  }
  if (field === "dataDocumento" || field === "diasSolicitados" || field === "dataExpedicao") {
    if (typeof calcularDatasAtestado === "function") calcularDatasAtestado();
    if (typeof verificarRegraJuntaMedica === "function") verificarRegraJuntaMedica();
  }
  if (field === "justificativa") {
    if (typeof verificarCoerenciaPericial === "function") verificarCoerenciaPericial();
  }
  if (typeof atualizarContadorEsisla === "function") {
    atualizarContadorEsisla(field);
    atualizarContadorEsisla(agilKey);
  }
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function syncAgilCpf(value) {
  const formatted = formatCPF(value);
  if ($("agilCpfPaciente")) $("agilCpfPaciente").value = formatted;
  if ($("cpfPaciente")) $("cpfPaciente").value = formatted;
  state.cpfPaciente = formatted;
  if (!state.aux) state.aux = {};
  state.aux.cpfPaciente = formatted;
  if (typeof verificarHistoricoPericiado === "function") verificarHistoricoPericiado(formatted);
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function syncAgilRadio(field, value) {
  if (!state.aux) state.aux = {};
  state[field] = value;
  state.aux[field] = value;
  setRadio(field, value);
  if (typeof verificarCoerenciaPericial === "function") verificarCoerenciaPericial();
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function syncAgilCheckbox(field, checked) {
  state[field] = !!checked;
  if (!state.aux) state.aux = {};
  state.aux[field] = !!checked;
  const el = $(field);
  if (el) el.checked = !!checked;
  const agilEl = $("agil" + field.charAt(0).toUpperCase() + field.slice(1));
  if (agilEl) agilEl.checked = !!checked;
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function syncAgilReadaptado(val) {
  state.readaptado = val;
  if (!state.aux) state.aux = {};
  state.aux.readaptado = val;
  setRadio("readaptado", val);
  setRadio("agilReadaptado", val);
  $("readaptadoPanel")?.classList.toggle("hidden", val !== "Sim");
  $("agilReadaptadoPanel")?.classList.toggle("hidden", val !== "Sim");
  if (typeof ajustarQuesitosPorParecerEReadaptacao === "function") ajustarQuesitosPorParecerEReadaptacao();
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function syncAgilAlteracaoMed(val) {
  state.alteracaoMed = val;
  if (!state.aux) state.aux = {};
  state.aux.alteracaoMed = val;
  setRadio("alteracaoMed", val);
  setRadio("agilAlteracaoMed", val);
  $("alteracaoPanel")?.classList.toggle("hidden", val !== "Sim");
  $("agilAlteracaoPanel")?.classList.toggle("hidden", val !== "Sim");
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function syncAgilOutrasDoencas(val) {
  state.outrasDoencas = val;
  if (!state.aux) state.aux = {};
  state.aux.outrasDoencas = val;
  setRadio("outrasDoencas", val);
  setRadio("agilOutrasDoencas", val);
  $("doencasPanel")?.classList.toggle("hidden", val !== "Sim");
  $("agilDoencasPanel")?.classList.toggle("hidden", val !== "Sim");
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function onAgilDoencaMotivoInput(val) {
  if (!state.aux) state.aux = {};
  state.aux.doencaMotivo = val;
  state.doencaMotivo = val;
  if ($("doencaMotivo")) $("doencaMotivo").value = val;

  // Autopreencher antecedentes mórbidos logo abaixo se não houver texto manual personalizado
  if (!window.__isBulkApplyingIA) {
    const curHist = (state.aux.historicoPregresso || state.historicoPregresso || $("agilHistoricoPregresso")?.value || "").trim();
    if (!curHist || curHist === "Nega" || curHist === "Nega." || curHist.startsWith("Refere histórico relacionado a")) {
      const v = (val || "").trim();
      const isRawNarrative = v.length > 90 || /\b(?:periciand[oa]|periciad[oa]|servidor[a]?|paciente|apresenta|relata|refere|submetid[oa]|recebeu|prescrit[oa]|atestado|afastou|afastamento|oncol[óo]gic[oa]|c[âa]ncer|neoplasia|infus[ãa]o|infus[õo]es|imuno\s*biol[óo]gico)\b/i.test(v);
      if (v && !isRawNarrative) {
        const autoText = `Refere histórico de ${v}.`;
        state.aux.historicoPregresso = autoText;
        state.historicoPregresso = autoText;
        if ($("agilHistoricoPregresso")) $("agilHistoricoPregresso").value = autoText;
        if ($("historicoPregresso")) $("historicoPregresso").value = autoText;
      }
    }
  }

  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}

function onAgilExameTipoChange(val) {
  state.exameFisicoTipo = val;
  if ($("exameFisicoTipo")) $("exameFisicoTipo").value = (val === "Outros" && state.outrosSubtipo) ? state.outrosSubtipo : val;
  const mentalWrap = $("agilMentalSelector");
  const osteoWrap = $("agilOsteomuscularSelector");
  const outrosWrap = $("agilOutrosSelector");
  const btnIaJust = $("btnAgilJustificativaIA");

  if (val === "Exame Mental") {
    if (mentalWrap) mentalWrap.style.display = "block";
    if (osteoWrap) osteoWrap.style.display = "none";
    if (outrosWrap) outrosWrap.style.display = "none";
    if (btnIaJust) btnIaJust.style.display = "inline-flex";
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("mental");
  } else if (val === "Aparelho Osteomuscular e Tecido Conjutivo") {
    if (mentalWrap) mentalWrap.style.display = "none";
    if (osteoWrap) osteoWrap.style.display = "block";
    if (outrosWrap) outrosWrap.style.display = "none";
    if (btnIaJust) btnIaJust.style.display = "inline-flex";
    if (typeof updateOsteoUI === "function") updateOsteoUI();
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("osteomuscular");
  } else if (val === "Outros") {
    if (mentalWrap) mentalWrap.style.display = "none";
    if (osteoWrap) osteoWrap.style.display = "none";
    if (outrosWrap) outrosWrap.style.display = "block";
    if (btnIaJust) btnIaJust.style.display = "inline-flex";
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("geral");

    state.exameMentalResultado = "";
    state.osteomuscularResultado = "";
    state.osteomuscularRegioes = {};
    if (typeof updateOsteoUI === "function") updateOsteoUI();
    const cur = state.exameFisicoDescricao || "";
    const temGeralCur = typeof TEXTO_EXAME_FISICO_GERAL_PADRAO !== "undefined" && cur.includes(TEXTO_EXAME_FISICO_GERAL_PADRAO);
    const isMentalNorm = typeof TEXTO_EXAME_MENTAL_NORMAL !== "undefined" && cur === TEXTO_EXAME_MENTAL_NORMAL;
    const isMentalAlt = typeof TEXTO_EXAME_MENTAL_ALTERADO !== "undefined" && cur === TEXTO_EXAME_MENTAL_ALTERADO;
    const isOsteoNorm = (typeof TEXTO_OSTEO_NORMAL !== "undefined" && cur === TEXTO_OSTEO_NORMAL) || (typeof TEXTO_OSTEO_NORMAL_EXAME !== "undefined" && cur === TEXTO_OSTEO_NORMAL_EXAME);
    if (!window.__isBulkApplyingIA && (isMentalNorm || isMentalAlt || isOsteoNorm || cur.includes("Trapézios sem contraturas") || cur.includes("mobilidade ativa e passiva normais") || (temGeralCur && (cur.includes("Nível de consciência:") || cur.includes("Apresenta-se consciente") || cur.includes("Apresentas-e consciente") || cur.includes("mobilidade ativa"))))) {
      const resetVal = temGeralCur ? TEXTO_EXAME_FISICO_GERAL_PADRAO : "";
      state.exameFisicoDescricao = resetVal;
      if (!state.aux) state.aux = {};
      state.aux.exameFisicoDescricao = resetVal;
      if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = resetVal;
      if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = resetVal;
    }
    renderOutrosUI();
  } else {
    if (mentalWrap) mentalWrap.style.display = "none";
    if (osteoWrap) osteoWrap.style.display = "none";
    if (outrosWrap) outrosWrap.style.display = "none";
    if (btnIaJust) btnIaJust.style.display = "inline-flex";
  }
  autoSave();
}

function renderOutrosUI() {
  const outrosWrap = $("agilOutrosSelector");
  if (outrosWrap && (state.exameFisicoTipo === "Outros" || state.aux?.exameFisicoTipo === "Outros" || $("agilExameFisicoTipo")?.value === "Outros")) {
    outrosWrap.style.display = "block";
    const btnIaJust = $("btnAgilJustificativaIA");
    if (btnIaJust) btnIaJust.style.display = "inline-flex";
  }

  const normTarget = String(state.outrosSubtipo || state.aux?.outrosSubtipo || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const chips = document.querySelectorAll("#agilOutrosChips .outros-chip-btn");
  chips.forEach(btn => {
    const subtipo = btn.dataset.subtipo || "";
    const normSub = subtipo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
    const match = subtipo === state.outrosSubtipo || (normTarget && (normSub === normTarget || normSub.includes(normTarget) || normTarget.includes(normSub)));
    if (match) {
      btn.classList.add("selected-chip");
    } else {
      btn.classList.remove("selected-chip");
    }
  });

  const resWrap = $("agilOutrosResultadoWrap");
  if (state.outrosSubtipo) {
    if (resWrap) resWrap.style.display = "block";
    const tit = $("agilOutrosResultadoTitulo");
    if (tit) tit.textContent = `Resultado da avaliação (${state.outrosSubtipo}):`;
  } else {
    if (resWrap) resWrap.style.display = "none";
  }

  if (!state.outrosResultado && !state.aux?.outrosResultado) {
    const p = String(state.parecer || state.aux?.parecer || $("agilParecer")?.value || $("parecer")?.value || "").toUpperCase();
    if (p === "FAVORÁVEL" || p === "FAVORAVEL") {
      state.outrosResultado = "Alterado";
      if (!state.aux) state.aux = {};
      state.aux.outrosResultado = "Alterado";
    } else if (p === "CONTRÁRIO" || p === "CONTRARIO") {
      state.outrosResultado = "Normal";
      if (!state.aux) state.aux = {};
      state.aux.outrosResultado = "Normal";
    }
  }

  const btnNorm = $("btnAgilOutrosNormal");
  const btnAlt = $("btnAgilOutrosAlterado");
  if (btnNorm && btnAlt) {
    if (state.outrosResultado === "Normal") {
      btnNorm.classList.add("selected-normal");
      btnAlt.classList.remove("selected-alterado");
    } else if (state.outrosResultado === "Alterado") {
      btnAlt.classList.add("selected-alterado");
      btnNorm.classList.remove("selected-normal");
    } else {
      btnNorm.classList.remove("selected-normal");
      btnAlt.classList.remove("selected-alterado");
    }
  }
}

function escolherOutrosSubtipo(nome) {
  state.outrosSubtipo = nome;
  if (!state.aux) state.aux = {};
  state.aux.outrosSubtipo = nome;
  state.aux.areaExameClinico = nome;
  if ($("exameFisicoTipo")) $("exameFisicoTipo").value = nome;

  // Sugestões contextuais baseadas no segmento
  const sLow = String(nome || "").toLowerCase();
  if (sLow.includes("respirat")) {
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("respiratorio");
  } else if (sLow.includes("circulat")) {
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("circulatorio");
  } else if (sLow.includes("digest")) {
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("digestivo");
  } else if (sLow.includes("nervos") || sLow.includes("neurol")) {
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("neurologico");
  } else {
    if (typeof renderizarSugestoesExameFisico === "function") renderizarSugestoesExameFisico("geral");
  }

  renderOutrosUI();
  autoSave();
  toast(`Segmento ${nome} selecionado.`);
}

function escolherOutrosResultado(resultado) {
  state.outrosResultado = resultado;
  if (!state.aux) state.aux = {};
  state.aux.outrosResultado = resultado;
  state.aux.resultadoAvaliacao = resultado;
  renderOutrosUI();

  const isRetroInvalida = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const parecerAtual = String(state.parecerManualOverride || state.parecer || state.aux?.parecer || $("agilParecer")?.value || $("parecer")?.value || "").toUpperCase();
  const isParecerFav = (parecerAtual === "FAVORÁVEL" || parecerAtual === "FAVORAVEL") && !isRetroInvalida;

  if (resultado === "Normal") {
    if (isRetroInvalida) {
      aplicarParecerContrarioRetroacao(true);
      toast(`Avaliação: NORMAL • Parecer CONTRÁRIO mantido por retroação inválida (> 3 dias).`);
    } else if (isParecerFav) {
      // Perícia Retrospectiva / Homologação Pretérita: Exame físico atual normal por recuperação, mantendo parecer favorável para os dias do atestado
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      setRadio("limitacaoFuncional", "Sim");
      setRadio("limitacaoRol", "Sim");
      state.capacidade = "Capacidade parcial e temporariamente prejudicada";
      setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
      state.parecer = "FAVORÁVEL";
      setRadio("parecer", "FAVORÁVEL");
      setRadio("agilParecer", "FAVORÁVEL");
      if (typeof QuesitoService !== "undefined") {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, "Sim");
        QuesitoService.set(2, "Sim");
        renderQuesitos();
      }
      if (typeof concederMesmosDiasAtestado === "function") concederMesmosDiasAtestado();
      toast(`Avaliação: NORMAL • Homologação Retrospectiva: Parecer FAVORÁVEL mantido para o período do atestado.`);
    } else {
      state.limitacaoFuncional = "Não";
      state.limitacaoRol = "Não";
      setRadio("limitacaoFuncional", "Não");
      setRadio("limitacaoRol", "Não");
      state.capacidade = "Capacidade laborativa preservada";
      setRadio("capacidade", "Capacidade laborativa preservada");
      state.parecer = "CONTRÁRIO";
      setRadio("parecer", "CONTRÁRIO");
      setRadio("agilParecer", "CONTRÁRIO");
      ajustarQuesitosPorParecerEReadaptacao();
      if (typeof atualizarDiasConcedidosAutomatico === "function") atualizarDiasConcedidosAutomatico();
      toast(`Avaliação (${state.outrosSubtipo || "Outros"}): NORMAL.`);
    }
  } else if (resultado === "Alterado") {
    if (isRetroInvalida) {
      aplicarParecerContrarioRetroacao(true);
      toast(`Avaliação: ALTERADO • Parecer CONTRÁRIO mantido por retroação da guia (> 3 dias).`);
    } else if (state.parecerManualOverride === "CONTRÁRIO") {
      state.parecer = "CONTRÁRIO";
      setRadio("parecer", "CONTRÁRIO");
      setRadio("agilParecer", "CONTRÁRIO");
      toast(`Avaliação: ALTERADO • Parecer CONTRÁRIO mantido conforme sua escolha.`);
    } else {
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      setRadio("limitacaoFuncional", "Sim");
      setRadio("limitacaoRol", "Sim");
      state.capacidade = "Capacidade parcial e temporariamente prejudicada";
      setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
      state.parecer = "FAVORÁVEL";
      setRadio("parecer", "FAVORÁVEL");
      setRadio("agilParecer", "FAVORÁVEL");
      if (typeof QuesitoService !== "undefined") {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, "Sim");
        QuesitoService.set(2, "Sim");
        renderQuesitos();
      }
    }

    // Limitações funcionais baseadas no CID aplicado e nas atividades do cargo (sem descrever exame físico)
    const cidVal = state.cid || state.aux?.cid || $("cid")?.value || $("agilCid")?.value || "";
    const cidInfo = typeof findCID === "function" ? findCID(cidVal) : null;
    const cidNome = cidInfo?.n || state.aux?.doencaMotivo || "patologia em tratamento";
    const cargoNome = state.aux?.cargo || state.cargo || $("cargo")?.value || $("agilCargo")?.value || "servidor";

    if (!state.descLimitacao && !state.aux?.descLimitacao) {
      const limitacaoCid = `Limitações funcionais decorrentes do quadro clínico de ${cidVal ? cidVal + " - " : ""}${cidNome}, com redução temporária do rendimento e necessidade de repouso e adaptação funcional para as atividades do cargo de ${cargoNome}.`;
      state.descLimitacao = limitacaoCid;
      if (!state.aux) state.aux = {};
      state.aux.descLimitacao = limitacaoCid;
      if ($("descLimitacao")) $("descLimitacao").value = limitacaoCid;
      if (!state.aux.sintomasLimitacao) {
        state.aux.sintomasLimitacao = limitacaoCid;
        state.sintomasLimitacao = limitacaoCid;
      }
    }

    if (typeof atualizarDiasConcedidosAutomatico === "function") atualizarDiasConcedidosAutomatico();
    toast(`Avaliação (${state.outrosSubtipo || "Outros"}): ALTERADO. Limitações funcionais vinculadas ao CID.`);
  }
  if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
  autoSave();
}

function onAgilCidInput(val) {
  const v = normalizeCID(val);
  const box = $("agilCidSuggestions");
  const badge = $("agilCidBadge");
  
  state.cid = val;
  if (!state.aux) state.aux = {};
  state.aux.cid = val;
  if ($("cid")) $("cid").value = val;
  
  if (!v) {
    if (box) { box.classList.remove("show"); box.innerHTML = ""; }
    if (badge) { badge.style.display = "none"; badge.innerHTML = ""; }
    autoSave();
    return;
  }
  
  const results = searchCIDs(val, 10);
  if (box) {
    if (!results.length) {
      box.classList.remove("show");
      box.innerHTML = "";
    } else {
      box.innerHTML = results.map(x => `
        <div class="cid-option" style="padding:10px 14px;cursor:pointer;border-bottom:1px solid #F1F5F9;display:flex;align-items:center;gap:10px" onclick="selectAgilCID('${esc(x.c)}')">
          <span class="cid-code" style="font-weight:800;color:#0F3254;background:#E2E8F0;padding:2px 8px;border-radius:6px;font-size:12px">${esc(x.c)}</span>
          <span style="flex:1">
            <div style="font-weight:600;font-size:13px;color:#1E293B">${esc(x.n)}</div>
            <div style="font-size:11px;color:#64748B">${esc(x.g)}</div>
          </span>
        </div>
      `).join("");
      box.classList.add("show");
    }
  }
  
  const exact = findCID(v);
  if (exact && badge) {
    badge.style.display = "inline-flex";
    badge.innerHTML = `<strong>${esc(exact.c)}</strong> — ${esc(exact.n)}`;
    const rotulo = `${exact.c} — ${exact.n}`;
    const oldDoenca = String(state.aux?.doencaMotivo || state.doencaMotivo || $("doencaMotivo")?.value || $("agilDoencaMotivo")?.value || "").trim();
    if (!oldDoenca || oldDoenca === "Conforme queixa relatada" || isGenericCIDLabel(oldDoenca)) {
      state.aux.doencaMotivo = rotulo;
      state.doencaMotivo = rotulo;
      if ($("doencaMotivo")) $("doencaMotivo").value = rotulo;
      if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = rotulo;
    }
  } else if (badge) {
    badge.style.display = "none";
  }
  
  autoSave();
}

function selectAgilCID(code) {
  const found = findCID(code);
  const cleanCode = code || "";
  if ($("agilCid")) $("agilCid").value = cleanCode;
  if ($("cid")) $("cid").value = cleanCode;
  if ($("agilCidSuggestions")) $("agilCidSuggestions").classList.remove("show");
  
  state.cid = cleanCode;
  if (!state.aux) state.aux = {};
  state.aux.cid = cleanCode;
  
  const badge = $("agilCidBadge");
  if (found && badge) {
    badge.style.display = "inline-flex";
    badge.innerHTML = `<strong>${esc(found.c)}</strong> — ${esc(found.n)}`;
  }
  
  // Não preencher agilDoencaMotivo com o CID; o perito relata os sintomas reais
  autoSave();
  toast(`CID ${cleanCode}${found?.n ? ' (' + found.n + ')' : ''} selecionado.`);
}

/* =========================================================
   CIDs SECUNDÁRIOS / ATESTADOS ADICIONAIS
   ========================================================= */
function renderSecondaryCIDs() {
  if (!Array.isArray(state.cidsSecundarios)) state.cidsSecundarios = [];
  const renderContainer = (containerId, prefix) => {
    const container = $(containerId);
    if (!container) return;
    if (state.cidsSecundarios.length === 0) {
      container.innerHTML = "";
      return;
    }
    container.innerHTML = state.cidsSecundarios.map((item, idx) => {
      const cidVal = typeof item === "object" ? (item.cid || "") : String(item || "");
      const descVal = typeof item === "object" ? (item.descricao || "") : "";
      const exact = findCID(cidVal);
      const displayDesc = descVal || (exact ? exact.n : "");
      return `
        <div class="secondary-cid-item" style="border:1px solid #CBD5E1;background:#F8FAFC;border-radius:8px;padding:8px 12px;position:relative;margin-bottom:6px">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
            <span style="font-size:12px;font-weight:700;color:#0F3254;display:flex;align-items:center;gap:6px">
              <span>📄</span> Outro CID / Atestado adicional #${idx + 1}
            </span>
            <button type="button" onclick="removeSecondaryCID(${idx})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:4px" title="Remover este CID">
              ✕ Remover
            </button>
          </div>
          <div style="position:relative">
            <input class="input" style="font-size:13px;padding:7px 10px;background:#FFFFFF" placeholder="Digite o código ou nome da patologia (ex: M54.5, I10...)" value="${esc(cidVal)}" oninput="onSecondaryCIDInput(${idx}, this.value, '${prefix}')" onfocus="onSecondaryCIDInput(${idx}, this.value, '${prefix}')" autocomplete="off" id="${prefix}_cid_input_${idx}">
            <div id="${prefix}_suggestions_${idx}" class="cid-autocomplete-box" style="position:absolute;top:100%;left:0;right:0;z-index:99;background:#fff;border:1px solid #CBD5E1;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.12);max-height:180px;overflow-y:auto;display:none"></div>
          </div>
          ${(cidVal && (exact || displayDesc)) ? `
            <div class="cid-badge-pill" style="display:inline-flex;margin-top:6px;font-size:12px;padding:3px 8px;background:#EBF5FF;color:#1E40AF;border:1px solid #BFDBFE;border-radius:6px;font-weight:600">
              <strong>${esc(cidVal.toUpperCase())}</strong>${displayDesc ? ` — ${esc(displayDesc)}` : ""}
            </div>
          ` : ""}
        </div>
      `;
    }).join("");
  };

  renderContainer("agilSecondaryCidContainer", "agilSec");
  renderContainer("extSecondaryCidContainer", "extSec");
}

function onSecondaryCIDInput(idx, val, prefix) {
  if (!Array.isArray(state.cidsSecundarios)) state.cidsSecundarios = [];
  if (!state.cidsSecundarios[idx]) state.cidsSecundarios[idx] = { cid: "", descricao: "" };
  state.cidsSecundarios[idx].cid = val;
  if (!state.aux) state.aux = {};
  state.aux.cidsSecundarios = state.cidsSecundarios;

  const v = normalizeCID(val);
  const exact = findCID(v);
  if (exact) {
    state.cidsSecundarios[idx].cid = exact.c;
    state.cidsSecundarios[idx].descricao = exact.n;
  }

  // Mirror text to the other container if rendered
  const otherPrefix = prefix === "agilSec" ? "extSec" : "agilSec";
  const otherInput = $(`${otherPrefix}_cid_input_${idx}`);
  if (otherInput && otherInput !== document.activeElement) {
    otherInput.value = val;
  }

  const box = $(`${prefix}_suggestions_${idx}`);
  if (!box) {
    autoSave();
    return;
  }

  if (!v || v.length < 1) {
    box.style.display = "none";
    box.innerHTML = "";
    autoSave();
    return;
  }

  const results = cidLibrary.filter(x => x.c.toUpperCase().startsWith(v) || x.n.toUpperCase().includes(v)).slice(0, 8);
  if (!results.length) {
    box.style.display = "none";
    box.innerHTML = "";
  } else {
    box.innerHTML = results.map(x => `
      <div class="cid-option" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid #F1F5F9;display:flex;align-items:center;gap:8px" onmousedown="selectSecondaryCID(${idx}, '${esc(x.c)}', '${esc(x.n)}')">
        <span class="cid-code" style="font-weight:800;color:#0F3254;background:#E2E8F0;padding:2px 6px;border-radius:4px;font-size:11px">${esc(x.c)}</span>
        <span style="flex:1">
          <div style="font-weight:600;font-size:12px;color:#1E293B">${esc(x.n)}</div>
          <div style="font-size:10px;color:#64748B">${esc(x.g)}</div>
        </span>
      </div>
    `).join("");
    box.style.display = "block";
  }
  autoSave();
}

function selectSecondaryCID(idx, code, name) {
  if (!Array.isArray(state.cidsSecundarios)) state.cidsSecundarios = [];
  if (!state.cidsSecundarios[idx]) state.cidsSecundarios[idx] = { cid: "", descricao: "" };
  state.cidsSecundarios[idx].cid = code;
  state.cidsSecundarios[idx].descricao = name;
  if (!state.aux) state.aux = {};
  state.aux.cidsSecundarios = state.cidsSecundarios;
  renderSecondaryCIDs();
  autoSave();
  toast(`CID adicional ${code} adicionado.`);
}

function removeSecondaryCID(idx) {
  if (Array.isArray(state.cidsSecundarios)) {
    state.cidsSecundarios.splice(idx, 1);
    if (!state.aux) state.aux = {};
    state.aux.cidsSecundarios = state.cidsSecundarios;
    renderSecondaryCIDs();
    autoSave();
    toast("CID adicional removido.");
  }
}

function addSecondaryCID(code = "", desc = "") {
  if (!Array.isArray(state.cidsSecundarios)) state.cidsSecundarios = [];
  state.cidsSecundarios.push({ cid: code, descricao: desc });
  if (!state.aux) state.aux = {};
  state.aux.cidsSecundarios = state.cidsSecundarios;
  renderSecondaryCIDs();
  setTimeout(() => {
    const newIdx = state.cidsSecundarios.length - 1;
    const el = $(`agilSec_cid_input_${newIdx}`) || $(`extSec_cid_input_${newIdx}`);
    if (el) el.focus();
  }, 50);
  autoSave();
}

function escolherExameMental(resultado) {
  state.exameMentalResultado = resultado;
  const btnNormal = $("btnAgilMentalNormal");
  const btnAlterado = $("btnAgilMentalAlterado");
  if (resultado === "Normal") {
    btnNormal?.classList.add("selected-normal");
    btnAlterado?.classList.remove("selected-alterado");
    aplicarExameMentalNormal();
  } else if (resultado === "Alterado") {
    btnAlterado?.classList.add("selected-alterado");
    btnNormal?.classList.remove("selected-normal");
    aplicarExameMentalAlterado();
  }
}

function aplicarExameMentalNormal() {
  state.exameMentalResultado = "Normal";
  state.exameFisicoTipo = "Exame Mental";
  if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "Exame Mental";
  if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "Exame Mental";
  
  const descMentalNormal = extrairOuPreservarExameGeral(TEXTO_EXAME_MENTAL_NORMAL);
  state.exameFisicoDescricao = descMentalNormal;
  if (!state.aux) state.aux = {};
  state.aux.exameFisicoDescricao = descMentalNormal;
  if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = descMentalNormal;
  if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = descMentalNormal;
  
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  if (isRetroInv) {
    aplicarParecerContrarioRetroacao(true);
    autoSave();
    if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
    return;
  }
  if (state.parecerManualOverride === "FAVORÁVEL") {
    state.parecer = "FAVORÁVEL";
    setRadio("parecer", "FAVORÁVEL");
    setRadio("agilParecer", "FAVORÁVEL");
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    setRadio("limitacaoFuncional", "Sim");
    setRadio("limitacaoRol", "Sim");
    autoSave();
    if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
    toast("Exame mental NORMAL (Parecer FAVORÁVEL mantido conforme sua escolha).");
    return;
  }

  state.limitacaoFuncional = "Não";
  state.limitacaoRol = "Não";
  setRadio("limitacaoFuncional", "Não");
  setRadio("limitacaoRol", "Não");
  const existingDescLimMentalNorm = (state.descLimitacao || state.aux?.descLimitacao || $("descLimitacao")?.value || "").trim();
  if (!existingDescLimMentalNorm) {
    state.descLimitacao = TEXTO_LIMITACAO_NORMAL;
    if (!state.aux) state.aux = {};
    state.aux.descLimitacao = TEXTO_LIMITACAO_NORMAL;
    if ($("descLimitacao")) $("descLimitacao").value = TEXTO_LIMITACAO_NORMAL;
  }
  
  // Limpar atividades comprometidas do Rol (Normal = sem limitações mentais)
  state.atividadesComprometidas = "";
  if (!state.aux) state.aux = {};
  state.aux.atividadesComprometidas = "";
  if ($("atividadesComprometidas")) $("atividadesComprometidas").value = "";
  
  state.parecer = "CONTRÁRIO";
  setRadio("parecer", "CONTRÁRIO");
  setRadio("agilParecer", "CONTRÁRIO");
  ajustarQuesitosPorParecerEReadaptacao();
  
  state.aux.justificativa = TEXTO_JUSTIFICATIVA_NORMAL;
  state.justificativa = TEXTO_JUSTIFICATIVA_NORMAL;
  if ($("agilJustificativa")) $("agilJustificativa").value = TEXTO_JUSTIFICATIVA_NORMAL;
  if ($("justificativa")) $("justificativa").value = TEXTO_JUSTIFICATIVA_NORMAL;
  
  autoSave();
  if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
  toast("Exame mental NORMAL: achados, limitações, quesitos e parecer CONTRÁRIO preenchidos.");
}

function aplicarExameMentalAlterado() {
  state.exameMentalResultado = "Alterado";
  state.exameFisicoTipo = "Exame Mental";
  if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "Exame Mental";
  if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "Exame Mental";
  
  const descMentalAlterado = extrairOuPreservarExameGeral(TEXTO_EXAME_MENTAL_ALTERADO);
  state.exameFisicoDescricao = descMentalAlterado;
  if (!state.aux) state.aux = {};
  state.aux.exameFisicoDescricao = descMentalAlterado;
  if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = descMentalAlterado;
  if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = descMentalAlterado;
  
  state.limitacaoFuncional = "Sim";
  state.limitacaoRol = "Sim";
  setRadio("limitacaoFuncional", "Sim");
  setRadio("limitacaoRol", "Sim");
  $("limitacao1Panel")?.classList.remove("hidden");
  $("limitacao2Panel")?.classList.remove("hidden");
  const existingDescLimMentalAlt = (state.descLimitacao || state.aux?.descLimitacao || $("descLimitacao")?.value || "").trim();
  if (!existingDescLimMentalAlt || isContraryLimitationText(existingDescLimMentalAlt)) {
    state.descLimitacao = TEXTO_LIMITACAO_ALTERADO;
    if (!state.aux) state.aux = {};
    state.aux.descLimitacao = TEXTO_LIMITACAO_ALTERADO;
    if ($("descLimitacao")) $("descLimitacao").value = TEXTO_LIMITACAO_ALTERADO;
  }
  
  // Auto-preencher atividades comprometidas do Rol com as limitações mentais já aplicadas
  const existingAtivRolMental = (state.atividadesComprometidas || state.aux?.atividadesComprometidas || $("atividadesComprometidas")?.value || "").trim();
  if (!existingAtivRolMental || isContraryLimitationText(existingAtivRolMental)) {
    state.atividadesComprometidas = TEXTO_LIMITACAO_ALTERADO;
    if (!state.aux) state.aux = {};
    state.aux.atividadesComprometidas = TEXTO_LIMITACAO_ALTERADO;
    if ($("atividadesComprometidas")) $("atividadesComprometidas").value = TEXTO_LIMITACAO_ALTERADO;
  }

  const existingSintMental = (state.aux?.sintomasLimitacao || state.sintomasLimitacao || $("agilSintomasLimitacao")?.value || "").trim();
  if (!existingSintMental || isContraryLimitationText(existingSintMental) || existingSintMental === "Conforme exame físico/mental") {
    state.aux.sintomasLimitacao = TEXTO_LIMITACAO_ALTERADO;
    state.sintomasLimitacao = TEXTO_LIMITACAO_ALTERADO;
    if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = TEXTO_LIMITACAO_ALTERADO;
    if ($("sintomasLimitacao")) $("sintomasLimitacao").value = TEXTO_LIMITACAO_ALTERADO;
  }
  
  QuesitoService.set(0, "Sim");
  QuesitoService.set(1, "Sim");
  QuesitoService.set(2, "Sim");
  renderQuesitos();
  
  state.capacidade = "Capacidade parcial e temporariamente prejudicada";
  setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
  if (!state.aux) state.aux = {};
  state.aux._preRetroJustificativa = TEXTO_JUSTIFICATIVA_ALTERADO;
  state.aux._preRetroParecer = "FAVORÁVEL";
  
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  if (isRetroInv) {
    aplicarParecerContrarioRetroacao(true);
    autoSave();
    toast("Exame mental ALTERADO: exame e limitações mantidos favoráveis, parecer CONTRÁRIO mantido por retroação inválida.");
  } else if (state.parecerManualOverride === "CONTRÁRIO") {
    state.parecer = "CONTRÁRIO";
    setRadio("parecer", "CONTRÁRIO");
    setRadio("agilParecer", "CONTRÁRIO");
    autoSave();
    toast("Exame mental ALTERADO (Parecer CONTRÁRIO mantido conforme sua escolha).");
  } else {
    state.parecer = "FAVORÁVEL";
    setRadio("parecer", "FAVORÁVEL");
    setRadio("agilParecer", "FAVORÁVEL");
    state.aux.justificativa = TEXTO_JUSTIFICATIVA_ALTERADO;
    state.justificativa = TEXTO_JUSTIFICATIVA_ALTERADO;
    if ($("agilJustificativa")) $("agilJustificativa").value = TEXTO_JUSTIFICATIVA_ALTERADO;
    if ($("justificativa")) $("justificativa").value = TEXTO_JUSTIFICATIVA_ALTERADO;
    autoSave();
    toast("Exame mental ALTERADO: achados, limitações, quesitos e parecer FAVORÁVEL preenchidos.");
  }
  if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") atualizarEstiloBotoesParecerDataAntiga();
}

/* =========================================================
   PROGRAMA DE MELHORIA CONTÍNUA (AMBIENTAL) — MOTOR DE SÍNTESE PERICIAL EM SEGUNDO PLANO
   Garante atendimento integral às diretrizes e-SISLA / DPME sem burocracia para o médico no Modo Ágil.
   ========================================================= */

function isAcompanhanteContext(st, aux, v) {
  st = st || (typeof state !== "undefined" ? state : {}) || {};
  aux = aux || st.aux || {};
  v = v || {};
  if (st.isAcompanhante || aux.isAcompanhante) return true;
  const tipoAtd = String(st.tipoAtendimentoPericia || aux.tipoAtendimentoPericia || "").trim().toUpperCase();
  if (tipoAtd === "ACOMPANHANTE") return true;
  const cidRaw = String(st.cid || aux.cid || v.cid || (typeof $ === "function" ? $("agilCid")?.value : "") || "").trim().toUpperCase();
  if (cidRaw.startsWith("Z76")) return true;
  const txt = `${st.doencaMotivo || ""} ${aux.doencaMotivo || ""} ${v.doencaMotivo || ""}`;
  if (/\b(?:acompanhante|pessoa\s+doente|familiar\s+(?:enfermo|doente|dependente)|artigo\s*199)\b/i.test(txt)) return true;
  if (/acompanhamento\s+de\s+(?:familiar|pessoa\s+doente|dependente|filh[oa]|m[ãa]e|pai|c[ôo]njuge|espos[oa])/i.test(txt)) return true;
  return false;
}
if (typeof window !== "undefined") window.isAcompanhanteContext = isAcompanhanteContext;

function inferIsFemininoJS(st, aux, v) {
  st = st || (typeof state !== "undefined" ? state : {}) || {};
  aux = aux || st.aux || {};
  v = v || {};
  const sx = String(st.sexo || aux.sexo || v.sexo || (typeof $ === "function" ? $("sexo")?.value : "") || "").trim().toLowerCase();
  if (/^(?:m|masculino|homem)$/i.test(sx)) return false;
  if (/^(?:f|feminino|mulher)$/i.test(sx)) return true;
  const cidUp = String(st.cid || aux.cid || v.cid || (typeof $ === "function" ? $("agilCid")?.value : "") || "").trim().toUpperCase();
  if (/^(?:O|C5[1-8]|D06|D2[5-8]|N[789]|Z3[2-79])/.test(cidUp)) return true;
  const cargoStr = String(st.cargo || aux.cargo || v.cargo || (typeof $ === "function" ? $("agilCargo")?.value : "") || "");
  if (/servidora|periciada|professora|diretora|supervisora|coordenadora|enfermeira|psic[óo]loga/i.test(cargoStr)) return true;
  const nomeStr = String(st.nomePaciente || aux.nomePaciente || v.nomePaciente || (typeof $ === "function" ? $("agilNomePaciente")?.value : "") || "").trim();
  const first = nomeStr ? (nomeStr.split(/\s+/)[0] || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
  const femNames = new Set(["patricia","audria","jeniffer","jennifer","ingrid","marilian","priscila","iris","luisis","maria","ana","julia","juliana","camila","fernanda","beatriz","amanda","larissa","leticia","bruna","mariana","gabriela","rafaela","carolina","carla","daniela","vanessa","paula","luciana","adriana","renata","simone","tatiana","claudia","sandra","monica","elaine","denise","flavia","fabiana","andrea","cristina","regina","rosana","sonia","veronica","solange","celia","sueli","lilian","viviane","kelly","sabrina","thaise","thais","raquel","bianca","natalia","isabela","isabella","aline","dayane","daiane","karina","elisangela","sheila","michele","michelle","debora","silvia","angela","helena","alice","laura","livia","giovanna","yasmin","luana","eloa"]);
  const mascA = new Set(["luca","joshua","nicola","nikola","mustafa","jeova","ezra","sasha","uba"]);
  if (first && (femNames.has(first) || (/a$/.test(first) && !mascA.has(first) && first.length >= 3))) return true;
  return false;
}
if (typeof window !== "undefined") window.inferIsFemininoJS = inferIsFemininoJS;

function gerarNarrativaQueixaMelhoriaContinua(st, v) {
  v = v || {};
  st = st || state;
  const aux = st.aux || {};
  
  const idade = aux.idade || v.idade || $("agilIdade")?.value || "";
  const cargo = aux.cargo || v.cargo || $("agilCargo")?.value || "";
  const tempoCargo = aux.tempoCargo || v.tempoCargo || $("agilTempoCargo")?.value || "";
  const unidadeTempo = aux.unidadeTempo || v.unidadeTempo || $("agilTempoUnidade")?.value || "anos";
  const readap = String(st.readaptado || aux.readaptado || v.readaptado || getRadio("agilReadaptado") || "").toLowerCase() === "sim";
  const ativReadap = aux.atividadesReadaptado || v.atividadesReadaptado || $("agilAtividadesReadaptado")?.value || "";
  
  const cidVal = st.cid || aux.cid || v.cid || $("agilCid")?.value || "";
  const cidNome = typeof findCID === "function" ? (findCID(cidVal)?.n || "") : "";
  const doenca = aux.doencaMotivo || v.doencaMotivo || $("agilDoencaMotivo")?.value || (cidVal ? `${cidVal}${cidNome ? ' — ' + cidNome : ''}` : "");
  const inicioTrat = aux.inicioTratamento || v.inicioTratamento || $("agilInicioTratamento")?.value || "";
  const freqCons = aux.freqConsultas || v.freqConsultas || $("agilFreqConsultas")?.value || "";
  const sintomas = aux.sintomasLimitacao || v.sintomasLimitacao || $("agilSintomasLimitacao")?.value || "";
  
  // Medicações com e sem dosagem informada
  const meds = (st.medications || v.medicamentos || []).filter(m => m && (m.medicamento || m.nome));
  let medsStr = "";
  const _genericMedSet = new Set([
    "antibiotico", "antibioticos", "antibiótico", "antibióticos",
    "analgesico", "analgesicos", "analgésico", "analgésicos",
    "anti-inflamatorio", "anti-inflamatorios", "anti-inflamatório", "anti-inflamatórios",
    "antiinflamatorio", "antiinflamatorios", "antiinflamatório", "antiinflamatórios",
    "sintomatico", "sintomaticos", "sintomático", "sintomáticos",
    "suporte sintomatico", "suporte sintomático", "medicacao sintomatica", "medicação sintomática",
    "medicacao", "medicacoes", "medicação", "medicações",
    "medicamento", "medicamentos", "remedio", "remedios", "remédio", "remédios",
    "tratamento", "terapia", "prescricao", "prescrição"
  ]);
  const _placeholderRe = /^(?:n[ãa]o\s+especificad[oa]|n[ãa]o\s+informad[oa]|sem\s+informa[çc][ãa]o|n\/a|na|desconhecid[oa]|-+)$/i;
  const _vagueDoseRe = /^(?:conforme\s+(?:prescri[çc][ãa]o|orienta[çc][ãa]o|necessidade|orienta[çc][ãa]o\s+m[ée]dica)|uso\s+t[óo]pico|t[óo]pico|aplicar\s+no\s+local)$/i;
  const _isTopicalOrSaline = (nome, freq, obs) => {
    const combo = `${nome} ${freq} ${obs}`;
    return /\b(?:soro\s+fisiol|solu[çc][ãa]o\s+fisiol|lavagem\s+nasal|nebacetin|pomada|creme|gel\b|col[íi]rio|spray\s+nasal|gotas?\s+nasais|t[óo]pic[oa]|uso\s+t[óo]pico|dermatol[óo]gic|bepantol|kollagenase|dersani|mupirocina|neomicina)\b/i.test(combo);
  };
  const _fmtDosePtBr = (d) => String(d || "").replace(/(\d+)\.(\d+)(?=\s*(?:mg|g|mcg|ml|ui|gotas?)\b)/gi, "$1,$2");
  const cleanMeds = meds
    .map(m => {
      let nome = (m.medicamento || m.nome || "").replace(/\/\s*$/, "").trim();
      let dose = _fmtDosePtBr((m.dosagem || "").replace(/\/\s*$/, "").trim());
      let freq = (m.frequencia || "").trim();
      let obs = (m.observacao || "").trim();
      if (_placeholderRe.test(dose)) dose = "";
      if (_vagueDoseRe.test(dose)) {
        if (!freq) freq = dose;
        dose = "";
      }
      if (_placeholderRe.test(freq)) freq = "";
      if (_placeholderRe.test(obs)) obs = "";
      return { medicamento: nome, dosagem: dose, frequencia: freq, observacao: obs };
    })
    .filter(m => m.medicamento && !_placeholderRe.test(m.medicamento) && !_genericMedSet.has(m.medicamento.toLowerCase()));

  if (cleanMeds.length > 0) {
    const medsWithoutDose = cleanMeds.filter(m => {
      const dose = m.dosagem;
      const nome = m.medicamento;
      const isTopical = _isTopicalOrSaline(nome, m.frequencia, m.observacao);
      return !dose && !isTopical && !/\b\d+(?:[.,]\d+)?\s*(?:g|mg|mcg|ml|gotas?|comprimidos?)\b/i.test(nome);
    });

    if (cleanMeds.length >= 2 && medsWithoutDose.length === cleanMeds.length && cleanMeds.every(m => !m.frequencia && !m.observacao)) {
      const nomes = cleanMeds.map(m => {
        const n = m.medicamento;
        return n.length > 1 ? n.charAt(0).toUpperCase() + n.slice(1) : n.toUpperCase();
      });
      medsStr = nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1] + ", e não foram informadas suas dosagens";
    } else {
      const medItems = cleanMeds.map(m => {
        const nome = m.medicamento;
        const dose = m.dosagem;
        const freq = m.frequencia;
        const obs = m.observacao;
        const isTopical = _isTopicalOrSaline(nome, freq, obs);

        let item = nome;
        if (dose) {
          if (!item.endsWith(" ") && !dose.startsWith("/")) {
            item += ` ${dose}`;
          } else {
            item += dose;
          }
        } else if (!isTopical && !_vagueDoseRe.test(freq)) {
          const hasDoseInNome = /\b\d+(?:[.,]\d+)?\s*(?:g|mg|mcg|ml|gotas?|comprimidos?)\b/i.test(nome);
          if (!hasDoseInNome) {
            item += `, não informada sua dosagem`;
          }
        }
        if (freq) {
          if (/^analgesia$/i.test(freq)) {
            item += `, para analgesia`;
          } else if (/^se\s+dor$/i.test(freq)) {
            item += ` se dor`;
          } else if (isTopical) {
            item += ` (${freq})`;
          } else {
            item += ` ${freq}`;
          }
        }
        if (obs && !obs.includes(dose) && !obs.includes(freq)) {
          if (/^analgesia$/i.test(obs)) {
            if (!item.toLowerCase().includes("analgesia")) {
              item += `, para analgesia`;
            }
          } else if (!item.toLowerCase().includes(obs.toLowerCase())) {
            item += ` (${obs})`;
          }
        }
        return item.trim();
      });
      medsStr = medItems.length > 2
        ? medItems.slice(0, -1).join(", ") + " e " + medItems[medItems.length - 1]
        : medItems.join(" e ");
    }
  }
  
  // Terapias
  const psico = !!(st.psicoterapia || aux.psicoterapia || v.psicoterapia || $("agilPsicoterapia")?.checked);
  const fisio = !!(st.fisioterapia || aux.fisioterapia || v.fisioterapia || $("agilFisioterapia")?.checked);
  const obsTerapias = aux.obsTerapias || v.obsTerapias || $("agilObsTerapias")?.value || "";
  
  // Se o médico já digitou um texto completo e longo (narrativa própria), preservamos sua digitação limpando inconsistências
  const rawQ = (aux.queixaDuracao || v.queixaDuracao || $("agilDoencaMotivo")?.value || "").trim();
  if (rawQ.length > 180 && (rawQ.toLowerCase().includes("servidor") || rawQ.toLowerCase().includes("ocupante") || rawQ.toLowerCase().includes("relata"))) {
    return cleanQueixaDuracao(rawQ, aux.dataAtd || st.aux?.dataAtd || $("dataAtd")?.value);
  }

  const isAcomp = typeof isAcompanhanteContext === "function"
    ? isAcompanhanteContext(st, aux, v)
    : !!(st.isAcompanhante || aux.isAcompanhante || cidVal === "Z763" || cidVal === "Z76.3");

  function flexibilizarCargoFem(cargoStr, isFeminino) {
    if (!cargoStr) return cargoStr;
    if (isFeminino) {
      return cargoStr
        .replace(/\b(?:PEB|Peb)\s+([IVXLCDM]+)\b/gi, "Professora de Educação Básica $1")
        .replace(/\b(?:PEB|Peb)\b/gi, "Professora de Educação Básica")
        .replace(/\bSupervisor\s+Educacional\b/gi, "Supervisora Educacional")
        .replace(/\bSupervisor\b/gi, "Supervisora")
        .replace(/\bCoordenador\s+Pedagógico\b/gi, "Coordenadora Pedagógica")
        .replace(/\bOrientador\s+Educacional\b/gi, "Orientadora Educacional")
        .replace(/\bTécnico\s+de\s+Enfermagem\b/gi, "Técnica de Enfermagem")
        .replace(/\bTécnico\s+em\b/gi, "Técnica em")
        .replace(/\bTécnico\s+de\b/gi, "Técnica de")
        .replace(/\bProfessor\s+de\s+Educação\s+Básica\b/gi, "Professora de Educação Básica")
        .replace(/\bProfessor\b/gi, "Professora")
        .replace(/\bDiretor\b/gi, "Diretora")
        .replace(/\bCoordenador\b/gi, "Coordenadora")
        .replace(/\bInspetor\b/gi, "Inspetora")
        .replace(/\bEnfermeiro\b/gi, "Enfermeira")
        .replace(/\bMédico\b/gi, "Médica")
        .replace(/\bPsicólogo\b/gi, "Psicóloga")
        .replace(/\bInvestigador\b/gi, "Investigadora")
        .replace(/\bEscrivão\b/gi, "Escrivã")
        .replace(/\bAssistente\s+Técnico\b/gi, "Assistente Técnica")
        .replace(/\bAuxiliar\s+Técnico\b/gi, "Auxiliar Técnica")
        .replace(/\bOficial\s+Administrativo\b/gi, "Oficial Administrativa");
    }
    return cargoStr
      .replace(/\b(?:PEB|Peb)\s+([IVXLCDM]+)\b/gi, "Professor de Educação Básica $1")
      .replace(/\b(?:PEB|Peb)\b/gi, "Professor de Educação Básica");
  }

  if (isAcomp) {
    const rawDep = (aux.nomeDependente || st.nomeDependente || st.pessoa || "").trim();
    const isGenericDep = !rawDep || /^(?:familiar(?:\s+dependente|\/dependente)?(?:\s+enfermo)?|dependente(?:\s+enfermo)?|o\s+próprio|próprio|a\s+pedido)$/i.test(rawDep);
    const depNome = isGenericDep ? "" : rawDep;
    const isFem = typeof inferIsFemininoJS === "function"
      ? inferIsFemininoJS(st, aux, v)
      : (/servidora|periciada|professora/i.test(st.cargo || v.cargo || "") || ["f", "feminino"].includes(String(st.sexo || v.sexo || "").toLowerCase()));
    let ident = isFem ? "Servidora" : "Servidor";
    if (idade) ident += ` de ${idade} anos`;
    if (readap) {
      ident += `, relatou ser ${isFem ? 'readaptada' : 'readaptado'}${ativReadap ? `, exercendo atualmente as atividades de ${ativReadap}` : ""}`;
    } else {
      ident += `, relatou não ser ${isFem ? 'readaptada' : 'readaptado'}`;
    }
    if (cargo) {
      let cargoFormatado = cargo.trim().replace(/^é\s+/i, '');
      cargoFormatado = flexibilizarCargoFem(cargoFormatado, isFem);
      if (tempoCargo) {
        ident += `, é ${cargoFormatado} há ${tempoCargo} ${unidadeTempo.toLowerCase()}`;
      } else {
        ident += `, é ${cargoFormatado}`;
      }
    }
    if (depNome) {
      ident += `, comparece a perícia médica oficial para fins de acompanhamento de seu dependente (${depNome}), com fundamento jurídico no Artigo 199 da Lei Estadual nº 10.261/1968 (CID Z76.3 — Pessoa em boa saúde acompanhando pessoa doente).`;
    } else {
      ident += `, comparece a perícia médica oficial para fins de acompanhamento de familiar dependente, com fundamento jurídico no Artigo 199 da Lei Estadual nº 10.261/1968 (CID Z76.3 — Pessoa em boa saúde acompanhando pessoa doente).`;
    }
    
    let acompPartes = [ident];
    if (depNome) {
      acompPartes.push(`Informa prestar assistência direta, contínua e indispensável aos cuidados e acompanhamento em saúde de ${depNome}, impossibilitando a conciliação com as atribuições funcionais habituais durante o período.`);
    } else {
      acompPartes.push(`Informa prestar assistência direta, contínua e indispensável aos cuidados e acompanhamento em saúde do familiar dependente, impossibilitando a conciliação com as atribuições funcionais habituais durante o período.`);
    }
    acompPartes.push(`${isFem ? "A servidora" : "O servidor"} encontra-se em plenas condições de higidez física e mental, sem incapacidade laborativa própria.`);
    if (medsStr) {
      acompPartes.push(`Em uso de medicação de rotina: ${medsStr}.`);
    } else {
      acompPartes.push(isFem ? "A servidora negou uso de medicações próprias de uso contínuo." : "O servidor negou uso de medicações próprias de uso contínuo.");
    }
    return acompPartes.join(" ");
  }
  
  // Variedade controlada (4 estilos periciais DPME determinísticos por atendimento/CID, mantendo 100% a ordem obrigatória)
  const _seedStr = `${st.atendimento || aux.protocolo || ""}|${cidVal || ""}|${st.nomePaciente || aux.nomePaciente || ""}|${cargo || ""}`;
  let _h = 0;
  for (let i = 0; i < _seedStr.length; i++) {
    _h = ((_h << 5) - _h + _seedStr.charCodeAt(i)) | 0;
  }
  const styleIdx = Math.abs(_h) % 4;

  let partes = [];
  
  // 1. Identificação funcional
  const isFem = typeof inferIsFemininoJS === "function"
    ? inferIsFemininoJS(st, aux, v)
    : ["f", "feminino"].includes(String(st.sexo || v.sexo || "").toLowerCase());
  const idadeNum = parseInt(String(idade || "").replace(/\D/g, ""), 10);
  let ident = isFem ? "Servidora" : "Servidor";
  if (idade && !isNaN(idadeNum) && idadeNum > 0) ident += ` de ${idadeNum} anos`;
  
  // 2. Readaptação: logo após a idade, sem parênteses, com variedade redacional culta
  const readapAdj = isFem ? "readaptada" : "readaptado";
  if (readap) {
    let ativClean = String(ativReadap || "").trim();
    ativClean = ativClean.replace(/^(?:as\s+)?atividades\s+(?:de\s+)?/i, "").trim();
    if (ativClean && !/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}\b/.test(ativClean)) {
      ativClean = ativClean.charAt(0).toLowerCase() + ativClean.slice(1);
    }
    if (ativClean) {
      const isAdjFem = /^(?:administrativas|pedag[óo]gicas|burocr[áa]ticas|operacionais|t[ée]cnicas|leves|adaptadas|internas|externas|gerais|auxiliares|escolares)\b/i.test(ativClean);
      const prep = isAdjFem ? " " : " de ";
      const readapVars = [
        `relatou ser ${readapAdj}, exercendo atualmente atividades${prep}${ativClean}`,
        `${readapAdj}, atuando atualmente em atividades${prep}${ativClean}`,
        `em readaptação funcional, desempenhando atividades${prep}${ativClean}`,
        `informou ser ${readapAdj}, exercendo atividades${prep}${ativClean}`
      ];
      ident += `, ${readapVars[styleIdx]}`;
    } else {
      const readapVars = [
        `relatou ser ${readapAdj}`,
        `${readapAdj}`,
        "em readaptação funcional",
        `informou ser ${readapAdj}`
      ];
      ident += `, ${readapVars[styleIdx]}`;
    }
  } else {
    const readapVars = [
      `relatou não ser ${readapAdj}`,
      `não ${readapAdj}`,
      "sem readaptação funcional",
      `informou não ser ${readapAdj}`
    ];
    ident += `, ${readapVars[styleIdx]}`;
  }

  // 3. Cargo: varia construções mantendo ordem e omitindo quando tempoCargo for 0
  if (cargo) {
    let cargoFormatado = cargo.trim().replace(/^é\s+/i, '');
    cargoFormatado = flexibilizarCargoFem(cargoFormatado, isFem);
    const tempoNum = parseInt(String(tempoCargo || "").replace(/\D/g, ""), 10);
    let tempoSuf = "";
    if (tempoCargo && !isNaN(tempoNum) && tempoNum > 0) {
      let unidFmt = unidadeTempo.toLowerCase();
      if (tempoNum === 1) {
        if (unidFmt.startsWith("ano")) unidFmt = "ano";
        else if (unidFmt.startsWith("mes") || unidFmt.startsWith("mês")) unidFmt = "mês";
        else if (unidFmt.startsWith("dia")) unidFmt = "dia";
      }
      tempoSuf = ` há ${tempoNum} ${unidFmt}`;
    }
    const cargoVars = [
      `é ${cargoFormatado}${tempoSuf}`,
      `atua como ${cargoFormatado}${tempoSuf}`,
      `exerce o cargo de ${cargoFormatado}${tempoSuf}`,
      `ocupante do cargo de ${cargoFormatado}${tempoSuf}`
    ];
    ident += `, ${cargoVars[styleIdx]}`;
  }

  // 3b. Doença, início do tratamento e consultas
  if (doenca) {
    let cleanDoenca = doenca.replace(/^[Vv]em\s+com\s+atestado\s+de\s+\d+\s+dias\s*(?:por|de|devido\s+a)?\s*/i, "")
                            .replace(/^[Aa]testado\s+de\s+\d+\s+dias\s*(?:por|de|devido\s+a)?\s*/i, "")
                            .replace(/^sintomatologia\s+depressiva\b/i, "transtorno depressivo")
                            .replace(/[\.\,\;\:]+$/, "")
                            .trim();
    if (cleanDoenca && !/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}\b/.test(cleanDoenca)) {
      cleanDoenca = cleanDoenca.charAt(0).toLowerCase() + cleanDoenca.slice(1);
    }
    if (/acompanhamento\s+de\s+pessoa\s+doente|familiar\s+enfermo/i.test(cleanDoenca)) {
      ident += `, para acompanhamento de familiar enfermo, ${cleanDoenca.replace(/^acompanhamento\s+de\s+(?:pessoa\s+doente|familiar\s+enfermo)[\s,:]*/i, "")}`;
    } else {
      const cidUp = String(cidVal || "").trim().toUpperCase();
      const isPosop = /^(?:Z98|K91|T81)/.test(cidUp) || /p[óo]s-operat/i.test(cleanDoenca);
      const isMental = /^F/.test(cidUp);
      const motVars = isPosop
        ? [
            `com queixa de ${cleanDoenca}`,
            `em acompanhamento pós-operatório por ${cleanDoenca}`,
            `apresentando quadro relacionado a ${cleanDoenca}`,
            `em seguimento clínico por ${cleanDoenca}`
          ]
        : (isMental
          ? [
              `com queixa de ${cleanDoenca}`,
              `em acompanhamento psiquiátrico por ${cleanDoenca}`,
              `apresentando quadro de ${cleanDoenca}`,
              `${isFem ? "acompanhada" : "acompanhado"} por ${cleanDoenca}`
            ]
          : [
              `com queixa de ${cleanDoenca}`,
              `apresentando quadro de ${cleanDoenca}`,
              `em acompanhamento por ${cleanDoenca}`,
              `com histórico atual de ${cleanDoenca}`
            ]);
      ident += `, ${motVars[styleIdx]}`;
    }
    
    if (inicioTrat && !isArtifactAttendanceDate(inicioTrat, aux.dataAtd || st.aux?.dataAtd || $("dataAtd")?.value)) {
      const s = String(inicioTrat).trim().replace(/^desde\s+/i, "");
      if (/^\d{4}$/.test(s)) {
        ident += `, desde ${s}`;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const p = s.split("-");
        ident += `, desde ${p[2]}/${p[1]}/${p[0]}`;
      } else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) {
        ident += `, desde ${s}`;
      } else if (s.toLowerCase().startsWith("há") || s.toLowerCase().startsWith("ha")) {
        ident += `, ${s}`;
      } else {
        ident += `, desde ${s}`;
      }
    }
    
    if (freqCons) {
      const f = String(freqCons).trim();
      const fLow = f.toLowerCase();
      const freqPairs = {
        quinzenal: ["quinzenalmente", "quinzenal"],
        mensal: ["mensalmente", "mensal"],
        semanal: ["semanalmente", "semanal"],
        bimestral: ["bimestralmente", "bimestral"],
        trimestral: ["trimestralmente", "trimestral"],
        semestral: ["semestralmente", "semestral"],
        anual: ["anualmente", "anual"]
      };
      if (freqPairs[fLow]) {
        const [fAdv, fAdj] = freqPairs[fLow];
        const freqVars = [
          `realizando consultas ${fAdv}`,
          `em acompanhamento médico ${fAdj}`,
          `com seguimento ambulatorial ${fAdj}`,
          `mantendo consultas regulares com periodicidade ${fAdj}`
        ];
        ident += `, ${freqVars[styleIdx]}`;
      } else if (/^\d+\s*dias?$/i.test(fLow)) {
        ident += `, com consultas a cada ${fLow}`;
      } else if (fLow.startsWith("a cada")) {
        ident += `, com consultas ${fLow}`;
      } else {
        ident += `, comparecendo a consultas de periodicidade ${f}`;
      }
    }
  }
  ident += ".";
  partes.push(ident);
  
  // 4. Sintomas e limitações
  if (sintomas) {
    let sClean = sintomas.trim();
    sClean = sClean.replace(/^[Qq]ueixa-se\s+de\s+((?:[Aa]\s+periciada|[Oo]\s+periciado|[Aa]\s+servidora|[Oo]\s+servidor)\s+(?:refere|relata|informa|apresenta|menciona|descreve|acompanha)\b)/i, "$1");
    sClean = sClean.replace(/^[Qq]ueixa-se\s+de\s+([Aa]\s+periciada|[Oo]\s+periciado|[Aa]\s+servidora|[Oo]\s+servidor)\b/i, "$1");
    sClean = sClean.replace(/^[Qq]ueixa-se\s+de\s+[Rr]elata\s+que\s+/i, "Relata que ");
    sClean = sClean.replace(/^[Qq]ueixa-se\s+de\s+[Rr]efere(?:\s+que)?\s+/i, "Refere que ");
    sClean = sClean.replace(/^[Qq]ueixa-se\s+de\s+[Ii]nforma(?:\s+que)?\s+/i, "Informa que ");
    sClean = sClean.replace(/^[Qq]ueixa-se\s+de\s+[Qq]ueixa-se\s+de\s+/i, "Queixa-se de ");
    sClean = sClean.replace(/^Servidora\s+(relata|refere|informa|apresenta|descreve|menciona)\b/i, "A servidora $1");
    sClean = sClean.replace(/^Servidor\s+(relata|refere|informa|apresenta|descreve|menciona)\b/i, "O servidor $1");
    sClean = sClean.replace(/^Periciada\s+(relata|refere|informa|apresenta|descreve|menciona)\b/i, "A periciada $1");
    sClean = sClean.replace(/^Periciado\s+(relata|refere|informa|apresenta|descreve|menciona)\b/i, "O periciado $1");

    // Evitar duplicação nominal de medicamentos já presentes em medsStr ('Em uso de ...')
    if (medsStr) {
      const normM = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
      const medTerms = [];
      medsStr.split(/,|\be\b/i).forEach((seg) => {
        const cleanSeg = seg.replace(/\([^)]*\)/g, "").trim();
        const mN = cleanSeg.match(/^([A-ZÀ-Ýa-zà-ý]+(?:\s+[A-ZÀ-Ýa-zà-ý]+)?)/);
        if (mN) {
          const full = normM(mN[1]);
          if (full.length >= 4 && !medTerms.includes(full)) medTerms.push(full);
          const first = full.split(" ")[0];
          if (first.length >= 5 && !["acido", "cloridrato", "sulfato", "maleato", "sodio", "calcio"].includes(first) && !medTerms.includes(first)) {
            medTerms.push(first);
          }
        }
      });
      const hasMed = (frag) => {
        const fn = normM(frag);
        return medTerms.some((mt) => new RegExp(`\\b${mt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(fn));
      };
      if (medTerms.length && hasMed(sClean)) {
        const frasesSint = sClean.split(/(?<=[.!?])\s+/).map((f) => f.trim()).filter(Boolean);
        const frasesFiltradas = [];
        for (const fr of frasesSint) {
          if (!hasMed(fr)) {
            frasesFiltradas.push(fr);
            continue;
          }
          if (/^(?:Em\s+uso\s+de|Faz(?:endo)?\s+uso\s+de|Utiliza(?:ndo)?\s+|Medica[çc][õo]es\s*:)/i.test(fr)) continue;
          let fc = fr.replace(/,\s*(?:sendo(?:-lhe)?\s+prescrit[oa]s?|com\s+prescri[çc][ãa]o\s+de|prescrit[oa]s?)\s+[^.;]+/gi, (seg) => {
            if (!hasMed(seg)) return seg;
            return /\bdomiciliar\b/i.test(seg) ? ", com prescrição medicamentosa para uso domiciliar" : ", com prescrição medicamentosa complementar";
          });
          fc = fc.replace(/\s+(?:com|à\s+base\s+de|a\s+base\s+de|utilizando|usando)\s+(?:uso\s+de\s+)?[^.,;]+(?:,(?!\s*com\s+prescri[çc][ãa]o)\s*[^.,;]+)*(?:\s+e\s+[^.,;]+)?/gi, (seg) => hasMed(seg) ? "" : seg);
          fc = fc.replace(/\s{2,}/g, " ").replace(/\s+([.,;])/g, "$1").replace(/,\s*,+/g, ",").replace(/,\s*\./g, ".").trim();
          if (fc && !/[.!?]$/.test(fc)) fc += ".";
          if (fc.replace(/[^\w]/g, "").length >= 12) frasesFiltradas.push(fc);
        }
        if (frasesFiltradas.length) sClean = frasesFiltradas.join(" ");
      }
    }

    const startsWithVerb = /^(?:(?:a\s+|o\s+)?(?:periciad[oa]|servidor[a]?|paciente)\s+)?(?:relata\b|refere\b|informa\b|apresenta\b|descreve\b|menciona\b|acompanha\b)/i.test(sClean);
    const startsWithQueixa = /^queixa-se\s+de\b/i.test(sClean);

    if (startsWithVerb) {
      const formatted = sClean.charAt(0).toUpperCase() + sClean.slice(1);
      partes.push(formatted.endsWith(".") ? formatted : formatted + ".");
    } else if (startsWithQueixa) {
      let formatted = sClean;
      if (doenca && ident.includes("com queixa de")) {
        formatted = formatted.replace(/^queixa-se\s+de\s+/i, "Refere ");
      }
      formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1);
      partes.push(formatted.endsWith(".") ? formatted : formatted + ".");
    } else {
      const sintIntros = ["Refere", "Relata", "Descreve quadro de", "Apresenta sintomatologia caracterizada por"];
      const verboIntro = sintIntros[styleIdx];
      let sBody = sClean.endsWith(".") ? sClean.slice(0, -1) : sClean;
      if (sBody.length > 1 && sBody[0] === sBody[0].toUpperCase() && !/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}\b/.test(sBody)) {
        sBody = sBody.charAt(0).toLowerCase() + sBody.slice(1);
      }
      partes.push(`${verboIntro} ${sBody}.`);
    }
  }
  
  // 5. Medicações (com variedade redacional culta)
  const hasAntineoplasicoOuInfusao = /\b(?:infus[ãa]o|infus[õo]es|imunobiol[óo]gic[oa]|imunoterapia|quimioterapia|quimioter[áa]pic[oa]|antineopl[áa]sic[oa]|bevacizumab[e]?|pembrolizumab[e]?|trastuzumab[e]?|rituximab[e]?)\b/i.test((doenca || "") + " " + (sintomas || "") + " " + (rawQ || ""));
  if (medsStr) {
    const medIntros = ["Em uso de", "Faz uso regular de", "Mantém esquema farmacológico com", "Em uso atual de"];
    partes.push(`${medIntros[styleIdx]} ${medsStr}.`);
  } else if (!hasAntineoplasicoOuInfusao) {
    if (isAcomp || /\b(?:acompanhante|familiar\s+(?:enfermo|doente|dependente))\b/i.test((sintomas || "") + " " + (doenca || ""))) {
      partes.push(isFem ? "A servidora negou uso de medicações próprias de uso contínuo." : "O servidor negou uso de medicações próprias de uso contínuo.");
    } else {
      const negMedVars = [
        "Negou uso de medicações.",
        "Nega uso atual de medicações.",
        "Informou não fazer uso de medicações no momento.",
        "Negou uso de medicações."
      ];
      partes.push(negMedVars[styleIdx]);
    }
  }
  
  // 6. Alteração de medicação (CID F e geral)
  const medObsRaw = (cleanMeds || []).map(m => `${m.frequencia || ""} ${m.observacao || ""}`).join(" ");
  const sintRawTxt = String(sintomas || "") + " " + String(rawQ || "") + " " + medObsRaw;
  const temRelatoAlt = /\b(?:receita\s+(?:foi\s+)?ajustada|ajuste\s+medicamentoso|substitui[çc][ãa]o\s+d[eo]s?\s+(?:antibi[óo]ticos?|medica[çc][ãa]o|f[áa]rmaco)|novos?\s+antibi[óo]ticos?|troca\s+d[eo]\s+antibi[óo]ticos?|informa\s+altera[çc][ãa]o\s+recente\s+na\s+prescri[çc][ãa]o(?:\s+medicamentosa)?)\b|\b(?:aumentad[oa]|aumento|ajustad[oa]|ajuste|reduzid[oa]|redução|reducao|trocad[oa]|troca|introdu[çc][ãa]o|in[íi]cio|iniciou)\s+(?:terap[êe]utic[oa]\s+recente|medicamentos[oa]|a\s+medica[çc][ãa]o|de\s+medica[çc][ãa]o|d[ae]\s+dosagem|d[ae]\s+dose|de\s+[A-ZÀ-ÿa-z]{3,})\b|\b(?:foi\s+aumentada\s+a\s+medica[çc][ãa]o|aumentou\s+a\s+dose|trocou\s+a\s+medica[çc][ãa]o|ajustou\s+a\s+dose|ajuste\s+terap[êe]utico)\b|\b(?:recentemente\s+foi\s+aumentada\s+a\s+medica[çc][ãa]o)\b/i.test(sintRawTxt);
  const temNegacaoTroca = /\b(?:sem\s+(?:relato\s+de\s+)?trocas?\s+(?:recentes?\s+)?de\s+medica[çc][ãa]o|sem\s+altera[çc][ãa]o\s+de\s+dosagem|ajuste\s+de\s+dosagem|n[ãa]o\s+relatou\s+troca\s+de\s+medica[çc][ãa]o|n[ãa]o\s+trocou\s+de\s+medica[çc][ãa]o)\b/i.test(sintRawTxt);
  const altMed = String(st.alteracaoMed || aux.alteracaoMed || getRadio("agilAlteracaoMed") || "").toLowerCase() === "sim" || temRelatoAlt;
  if (altMed) {
    const dtAlt = aux.dataAlteracaoMed || $("agilDataAlteracaoMed")?.value || "";
    const obsAlt = aux.obsAlteracaoMed || $("agilObsAlteracaoMed")?.value || "";
    if (temRelatoAlt) {
      // Já relatado nos sintomas
    } else {
      partes.push(`Informa alteração recente na prescrição medicamentosa${dtAlt ? ` em ${formatDate(dtAlt)}` : ""}${obsAlt ? `, ${obsAlt}` : ""}.`);
    }
  } else if (!temNegacaoTroca && (medsStr || hasAntineoplasicoOuInfusao)) {
    const semTrocaVars = [
      "Não relatou troca de medicação ou alteração de dosagem.",
      "Sem relato de troca de medicação ou ajuste de dosagem.",
      "Não referiu modificação recente no esquema medicamentoso ou alteração de dosagem.",
      "Mantém a prescrição habitual, sem troca de medicação ou alteração de dosagem."
    ];
    partes.push(semTrocaVars[styleIdx]);
  }
  
  // 7. Terapias (com variedade redacional culta)
  const extrairComplementoTerapia = (rawObs) => {
    const s = String(rawObs || "");
    const freqMap = { "1": "uma vez por semana", "2": "duas vezes por semana", "3": "três vezes por semana", "4": "quatro vezes por semana", "5": "cinco vezes por semana" };
    const mNx = s.match(/\(?\b([1-5])\s*x\b(?:\s*(?:por|\/)\s*semana)?\)?/i);
    const mExt = s.match(/\b((?:uma|duas|tr[êe]s|quatro|cinco)\s+vez(?:es)?\s+por\s+semana|semanal(?:mente)?|quinzenal(?:mente)?|mensal(?:mente)?)\b/i);
    const mMod = s.match(/\b(motora|analg[ée]sica|respirat[óo]ria|p[ée]lvica)\b/i);
    const extras = [];
    if (mMod) extras.push(mMod[1].toLowerCase());
    if (mNx) extras.push(freqMap[mNx[1]]);
    else if (mExt) {
      let w = mExt[1].toLowerCase();
      if (w === "semanal" || w === "quinzenal" || w === "mensal") w += "mente";
      extras.push(w);
    }
    return extras.join(" ");
  };
  const compTer = extrairComplementoTerapia(obsTerapias);
  const cT = compTer ? " " + compTer : "";
  if (fisio && !psico) {
    const tVars = [
      `Realiza fisioterapia${cT} e não realiza psicoterapia.`,
      `Mantém sessões de fisioterapia${cT}, sem acompanhamento em psicoterapia.`,
      `Em acompanhamento fisioterapêutico${cT}, não realizando psicoterapia.`,
      `Realiza fisioterapia${cT} e nega realização de psicoterapia.`
    ];
    partes.push(tVars[styleIdx]);
  } else if (psico && !fisio) {
    const tVars = [
      `Realiza psicoterapia${cT} e não realiza fisioterapia.`,
      `Mantém acompanhamento em psicoterapia${cT}, sem realização de fisioterapia.`,
      `Em acompanhamento psicoterápico${cT}, não realizando fisioterapia.`,
      `Realiza psicoterapia${cT} e nega realização de fisioterapia.`
    ];
    partes.push(tVars[styleIdx]);
  } else if (fisio && psico) {
    const tVars = [
      `Realiza acompanhamento em fisioterapia e psicoterapia${cT}.`,
      `Mantém fisioterapia e psicoterapia${cT}.`,
      `Em seguimento com fisioterapia e psicoterapia${cT}.`,
      `Realiza fisioterapia associada a psicoterapia${cT}.`
    ];
    partes.push(tVars[styleIdx]);
  } else {
    const tVars = [
      "Não alegou fazer fisioterapia e psicoterapia.",
      "Nega realização de fisioterapia e psicoterapia no momento.",
      "Não realiza acompanhamento fisioterapêutico ou psicoterápico.",
      "Informou não fazer fisioterapia nem psicoterapia."
    ];
    partes.push(tVars[styleIdx]);
  }
  
  let resNarrativa = partes.join(" ");

  // Deduplicação de sintomas repetidos ou sinônimos no mesmo parágrafo
  if (/dor\s+na\s+regi[ãa]o\s+cervical|cervicalgia/i.test(resNarrativa) && /dor\s+(?:em|no)\s+ouvido/i.test(resNarrativa)) {
    resNarrativa = resNarrativa.replace(/,\s*cervicalgia,\s*dor\s+em\s+ouvido\b/gi, "");
  }
  if (/taquicardia/i.test(resNarrativa)) {
    resNarrativa = resNarrativa.replace(/(\btaquicardia\b[^.]+?),\s*taquicardia\b/gi, "$1");
  }
  if (/dorm[êe]ncia\s+nas\s+m[ãa]os\s+e\s+bra[çc]os/i.test(resNarrativa)) {
    resNarrativa = resNarrativa.replace(/,\s*parestesia\s+em\s+m[ãa]os\s+e\s+bra[çc]os\b/gi, "");
  }
  if (/dor\s+difusa\s+pelo\s+corpo/i.test(resNarrativa)) {
    resNarrativa = resNarrativa.replace(/,\s*dor\s+generalizada\b/gi, "");
  }

  // Consolidação de múltiplas medicações sem dosagem
  resNarrativa = resNarrativa.replace(/([Ee]m uso de\s+)([^.]+?)\./g, function(match, prefix, content) {
    const uninformedPat = /,?\s*n[ãa]o\s+informad[oa]\s+sua\s+dosagem\b/gi;
    const matches = content.match(uninformedPat);
    if (matches && matches.length >= 2) {
      const hasOtherDose = /\b\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|ml)\b/i.test(content);
      if (!hasOtherDose) {
        const cleaned = content.replace(uninformedPat, "");
        const rawItems = cleaned.split(/[,e]\s+/).map(x => x.trim()).filter(Boolean);
        const items = rawItems.map(x => x.length > 1 ? x.charAt(0).toUpperCase() + x.slice(1) : x.toUpperCase());
        let medsList = "";
        if (items.length >= 2) {
          medsList = items.slice(0, -1).join(", ") + " e " + items[items.length - 1];
        } else if (items.length === 1) {
          medsList = items[0];
        } else {
          medsList = cleaned.trim();
        }
        return `${prefix}${medsList}, e não foram informadas suas dosagens.`;
      } else {
        let cleaned = content.replace(uninformedPat, "");
        cleaned = cleaned.replace(/\s*,\s*/g, ", ").replace(/,\s*e\b/g, " e").replace(/\b(e\s+)+/g, "e ").replace(/\s{2,}/g, " ").replace(/^[, ]+|[, ]+$/g, "");
        return `${prefix}${cleaned}, e não foram informadas suas dosagens.`;
      }
    }
    return match;
  });

  resNarrativa = resNarrativa.replace(/\bh[áa]\s+1\s+anos\b/gi, "há 1 ano");
  resNarrativa = resNarrativa.replace(/\bh[áa]\s+1\s+meses\b/gi, "há 1 mês");
  resNarrativa = resNarrativa.replace(/\bh[áa]\s+1\s+dias\b/gi, "há 1 dia");
  resNarrativa = resNarrativa.replace(/\b(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|ml|gotas?|comp(?:rimidos?)?|c[áa]ps(?:ulas?)?)dia\b/gi, "$1 $2/dia");
  resNarrativa = resNarrativa.replace(/\b(mg|g|mcg|ml)dia\b/gi, "$1/dia");
  resNarrativa = resNarrativa.replace(/(\b\d+(?:[.,]\d+)?\s*(?:g|mg|mcg|ml|gotas?|comp(?:rimidos?)?|c[áa]ps(?:ulas?)?)(?:\/dia)?)\s*,?\s*n[ãa]o\s+informad[oa]\s+sua\s+dosagem,?\s*/gi, "$1, ");
  resNarrativa = resNarrativa.replace(/\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\s+[Nn][ãa]o\s+informad[oa]\.?/gi, "não informada sua dosagem.");
  resNarrativa = resNarrativa.replace(/\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\s+[Nn][ãa]o\s+informad[oa]\b/gi, "não informada sua dosagem");
  resNarrativa = resNarrativa.replace(/\bn[ãa]o\s+informado\s+sua\s+dosagem\b/gi, "não informada sua dosagem");
  resNarrativa = resNarrativa.replace(/\bn[ãa]o\s+informada\s+sua\s+dosagem\s+Analgesia\b/gi, "não informada sua dosagem, para analgesia");
  resNarrativa = resNarrativa.replace(/,\s*Analgesia\b/gi, ", para analgesia");
  resNarrativa = resNarrativa.replace(/(não informada sua dosagem)\s+e\s+([A-ZÁ-Ú])/g, "$1, e $2");
  resNarrativa = resNarrativa.replace(/(não informada sua dosagem)\s+(a\s+cada\s+\d+|de\s+\d+\/\d+h|se\s+dor|\d+x\s+ao\s+dia|para\s+analgesia)/gi, "$1, $2");
  resNarrativa = resNarrativa.replace(/\bsensibilidade\s+a\s+luz\b/gi, "sensibilidade à luz");
  resNarrativa = resNarrativa.replace(/\blaser\s+terapia\b/gi, "laserterapia");
  resNarrativa = resNarrativa.replace(/\bceacalm\b/gi, "Seacalm");
  resNarrativa = resNarrativa.replace(/\bultragestan\b/gi, "Utrogestan");
  resNarrativa = resNarrativa.replace(/\bdoxaciclina\b/gi, "Doxiciclina");
  resNarrativa = resNarrativa.replace(/\bclonazepan\b/gi, "Clonazepam");
  resNarrativa = resNarrativa.replace(/\bamoxacilina\b/gi, "Amoxicilina");
  resNarrativa = resNarrativa.replace(/\bbevacizumab[e]?\b/gi, "bevacizumabe");
  resNarrativa = resNarrativa.replace(/\bpembrolizumab[e]?\b|\bpembrulizumab[e]?\b/gi, "pembrolizumabe");
  resNarrativa = resNarrativa.replace(/\bimuno\s+biol[óo]gic([oa]s?)\b/gi, "imunobiológic$1");
  resNarrativa = resNarrativa.replace(/\bmal\s+estar\b/gi, "mal-estar");
  resNarrativa = resNarrativa.replace(/\bbem\s+estar\b/gi, "bem-estar");
  resNarrativa = resNarrativa.replace(/\bdevido\s+c[âa]ncer\b/gi, "devido a câncer");
  resNarrativa = resNarrativa.replace(/\bdevido\s+neoplasia\b/gi, "devido a neoplasia");
  return cleanQueixaDuracao(resNarrativa.replace(/\s{2,}/g, " ").trim(), aux.dataAtd || st.aux?.dataAtd || $("dataAtd")?.value);
}

function gerarNarrativaAntecedentesMelhoriaContinua(st, v) {
  v = v || {};
  st = st || state;
  const aux = st.aux || {};
  const rawHist = (aux.historicoPregresso || v.historicoPregresso || $("agilHistoricoPregresso")?.value || "").trim();
  const conds = (st.conditions || v.condicoes || []).filter(c => c && (c.nome || c.doenca));
  
  const fraseComplemento = "Nega demais antecedentes mórbidos relevantes, cirurgias prévias e neoplasias.";
  const fraseNegaCompleta = "Nega antecedentes mórbidos relevantes, cirurgias prévias, neoplasias ou hábitos tabágicos e etilistas.";

  // Se já tiver uma redação do médico ou histórico, limpa menção a atestados e complementa sem duplicidade
  if (rawHist && rawHist !== "Nega" && rawHist !== "Nega." && !/^nega\.?$/i.test(rawHist.trim()) && rawHist.toLowerCase() !== "não refere" && rawHist.toLowerCase() !== "nao refere" && rawHist.toLowerCase() !== "sem antecedentes") {
    let t = rawHist.replace(/[\s\.\,]*\b(?:recebendo|recebeu|tendo\s+recebido|sendo\s+concedido|[Vv]em\s+com|com)?\s*(?:um\s+|novo\s+)?atestado(?:\s+m[ée]dico)?\s+de\s+(?:mais\s+)?(?:\d+|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|vinte|trinta|quarenta|cinquenta|sessenta|noventa)\s+dias?\b[^\.\n\r]*[\.\,]?/gi, "").trim();
    t = t.replace(/[\s,;]*\b(?:e\s+)?(?:o\s+|a\s+)?m[ée]dico(?:\s+assistente)?\s+(?:o|a)\s+afastou\s+por\s+\d+\s+dias?[^\.\n\r]*/gi, "");
    t = t.replace(/[\s,;]*\b(?:e\s+)?(?:com\s+)?afastament[oa]\s+(?:m[ée]dic[oa]\s+)?(?:de|por)\s+\d+\s+dias?[^\.\n\r]*/gi, "");
    t = t.replace(/[\s,;]*\b(?:e\s+)?(?:com\s+)?afastad[oa]\s+por\s+\d+\s+dias?[^\.\n\r]*/gi, "");
    t = t.replace(/\s+([\.\,;:])/g, '$1');
    t = t.replace(/\.{2,}/g, '.').replace(/^[\s\.\,;]+/, '').replace(/[\s\.\,;]+$/, '');

    // Prefixos anômalos em antecedentes mórbidos
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+(?:Alega\s+ter\s+apresentado|Relata\s+ter\s+apresentado|Refere\s+ter\s+apresentado)\b/gi, "Refere histórico de");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+(?:Alega\s+que|Relata\s+que|Refere\s+que)\b/gi, "Relata que");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+Alega\s+ter\b/gi, "Refere histórico de");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+(?:[Aa]\s+|[Oo]\s+)?(?:[Pp]ericiand[oa]|[Pp]ericiad[oa]|[Ss]ervidor[a]?|[Pp]aciente)\s+submetid[oa]\s+a\s+([a-zà-úç\s]+?)\s+apresenta(?:ndo)?\b/gi, "Refere histórico de pós-operatório de $1, apresentando");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+(?:[Aa]\s+|[Oo]\s+)?(?:[Pp]ericiand[oa]|[Pp]ericiad[oa]|[Ss]ervidor[a]?|[Pp]aciente)\s+(?:est[áa]\s+em|se\s+encontra\s+em|em\s+tratamento|diagnosticad[oa]|apresenta|relata|refere|queixa-se\s+de|informa)\b/gi, "Refere histórico de");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+(?:est[áa]\s+em|se\s+encontra\s+em)\b/gi, "Refere histórico de");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+(?:a|de|ao|à)\s+(?:p[óo]s-operat[óo]rio\s+de\s+)?(blefaroplastia|vasectomia|mastopexia|histerectomia|colecistectomia|artroplastia|herniorrafia|apendicectomia|cirurgia[^\s,]*)\s+apresenta(?:ndo)?\b/gi, "Refere histórico de pós-operatório de $1, apresentando");
    t = t.replace(/\bRefere\s+hist[óo]rico\s+relacionado\s+de\s+([a-zà-úç]+)\s+apresenta(?:ndo)?\b/gi, "Refere histórico de $1, apresentando");
    t = t.replace(/\bdor\s+e\s+rangendo\s+os\s+dentes\b/gi, "dor e bruxismo (ranger de dentes)");

    // Correções gramaticais, clínicas e de pontuação de anotações brutas nos antecedentes
    t = t.replace(/\bdevido\s+c[âa]ncer\b/gi, "devido a câncer");
    t = t.replace(/\bdevido\s+neoplasia\b/gi, "devido a neoplasia");
    t = t.replace(/\bimuno\s+biol[óo]gic([oa]s?)\b/gi, "imunobiológic$1");
    t = t.replace(/\bpembrulizumab([e]?)\b/gi, "pembrolizumab$1");
    t = t.replace(/\bmal\s+estar\b/gi, "mal-estar");
    t = t.replace(/\bbem\s+estar\b/gi, "bem-estar");
    t = t.replace(/\btem\s+astenia\s*,\s*tontura\s*,\s*mal-estar\s*,\s*inapet[êe]ncia\b/gi, "apresenta astenia, tontura, mal-estar e inapetência");
    t = t.replace(/\baltera[çc][ãa]o\s+([a-zà-ú]+ais)\b/gi, "alterações $1");
    t = t.replace(/\baltera[çc][ãa]o\s+press[óo]rico\b/gi, "alteração pressórica");
    t = t.replace(/\bp[áa]lpebrais\b/gi, "palpebrais");
    t = t.replace(/\bp[áa]lpebral\b/gi, "palpebral");
    t = t.replace(/\bsintomas\s+depressivos,\s*amn[ée]sia\s+sendo\b/gi, "sintomas depressivos e amnésia, sendo");
    t = t.replace(/([^\s,;])\s+\bsendo\s+(avaliad[oa]|acompanhad[oa]|atendid[oa]|encaminhad[oa])\b/gi, "$1, sendo $2");
    t = t.replace(/(psiquiatra|m[ée]dico|especialista|ortopedista|neurologista)\s+em\s+uso\s+de\b/gi, "$1, em uso de");
    t = t.replace(/,\s*recebeu\s+prescri[çc][ãa]o\s+de\b/gi, ", tendo recebido prescrição de");
    t = t.replace(/\b(Servidora\s+gestante\s+de\s+\d+\s+semanas)\s+apresentou\b/gi, "$1, apresentou");
    t = t.replace(/\bpassou\s+em\s+atendimento\s+m[ée]dico\b/gi, "passou por atendimento médico");
    t = t.replace(/\bpassou\s+por\s+atendimento\s+m[ée]dico\s+e\s+foi\s+prescrit([oa])\b/gi, "passou por atendimento médico, sendo prescrit$1");
    t = t.replace(/([^\s,;])\s+\bpassou\s+por\s+atendimento\s+m[ée]dico\b/gi, "$1, passou por atendimento médico");
    t = t.replace(/(\bpassou\s+por\s+atendimento\s+m[ée]dico)\s+fez\s+uso\s+de\b/gi, "$1, fez uso de");
    t = t.replace(/\s*\bprescrit[oa]s?\s+por\s+m[ée]dico\b/gi, "");
    t = t.replace(/\b(sendo\s+prescrit[oa]|foi\s+prescrit[oa])\s+([^,.;]+?)\s+por\s+m[ée]dico\b/gi, "$1 $2");
    t = t.replace(/^\s*Servidor\s+relata\s+que\b/i, "O servidor relata que");
    t = t.replace(/^\s*Servidora\s+relata\s+que\b/i, "A servidora relata que");
    t = t.replace(/\bn[ãa]o\s+se\s+lembra\s+do\s+ocorrido\s+em\s+relat[óo]rio\s+m[ée]dico\s+consta\b/gi, "não se lembra do ocorrido; em relatório médico consta");
    t = t.replace(/,\s*foi\s+atendid([oa])\s+em\s+urg[êe]ncia\s+e\s+emerg[êe]ncia\s+e\s+ficou\s+(um\s+dia|\d+\s+dias?)\s+internad([oa])\b/gi, ", tendo sido atendid$1 em serviço de urgência e emergência, onde permaneceu $2 internad$3");
    t = t.replace(/\bRefere\s+que\s+ap[óo]s\s+([a-zà-úç]+)\s+permanece\b/gi, "Refere que, após $1, permanece");
    t = t.replace(/\bpor[ée]m\s+n[ãa]o\s+apresenta\s+receitas?\b/gi, "porém sem apresentação de receituário médico no ato pericial");
    t = t.replace(/\bfechando\s+port[ãa]o\b/gi, "fechando o portão");
    t = t.replace(/,\s*nesta\s+hora\s+/gi, ", momento em que ");
    t = t.replace(/\s+e\s+est[áa]\s+com\s+(o\s+quirod[áa]ctilo\s+imobilizado)\b/gi, ", permanecendo com $1");

    // Padronização ortográfica e capitalização de fármacos em Antecedentes Mórbidos
    t = t.replace(/\bultragestan\b|\butrogestan\b/gi, "Utrogestan");
    t = t.replace(/\bdoxaciclina\b|\bdoxiciclina\b/gi, "Doxiciclina");
    t = t.replace(/\bclonazepan\b|\bclonazepam\b/gi, "Clonazepam");
    t = t.replace(/\bamoxacilina\b|\bamoxicilina\b/gi, "Amoxicilina");
    t = t.replace(/\bduloxetina\b/gi, "Duloxetina");
    t = t.replace(/\bl[íi]tio\b/gi, "Lítio");
    t = t.replace(/\bbupropiona\b/gi, "Bupropiona");
    t = t.replace(/\balivium\b/gi, "Alivium");
    t = t.replace(/\bdiprospan\b/gi, "Diprospan");
    t = t.replace(/\bdipirona\b/gi, "Dipirona");
    t = t.replace(/\btramal\b|\btramadol\b/gi, "Tramadol");
    t = t.replace(/\bbevacizumab[e]?\b/gi, "bevacizumabe");
    t = t.replace(/\bpembrolizumab[e]?\b|\bpembrulizumab[e]?\b/gi, "pembrolizumabe");

    t = t.replace(/(\b(?:em\s+uso\s+de|fez\s+uso\s+de|prescri[çc][ãa]o\s+de|sendo\s+prescrit[oa])\s+)([A-ZÁ-Ú][a-zà-ú]+(?:,\s*[A-ZÁ-Ú][a-zà-ú]+)+)(?=\s*[\.\,;]|$)/g, function(m, prefix, medsStr) {
      if (!medsStr.includes(" e ") && medsStr.includes(",")) {
        const parts = medsStr.split(",").map(p => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          return prefix + parts.slice(0, -1).join(", ") + " e " + parts[parts.length - 1];
        }
      }
      return m;
    });

    // Normalização de posologias aglutinadas
    t = t.replace(/\b(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|ml|gotas?|comp(?:rimidos?)?|c[áa]ps(?:ulas?)?)dia\b/gi, "$1 $2/dia");
    t = t.replace(/\b(mg|g|mcg|ml)dia\b/gi, "$1/dia");
    t = t.replace(/\b(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|ml)(?:\/)?(noite|m[eê]s|semana)\b/gi, "$1 $2/$3");

    const low = t.toLowerCase();
    const lowAfirmativo = low.replace(/\b(?:nega|sem|n[ãa]o\s+refere|n[ãa]o\s+apresenta)\b[^\.\n\r]*/gi, "");
    const cidAntUp = String(st.cid || aux.cid || v.cid || $("agilCid")?.value || "").trim().toUpperCase();
    const cidsSecAnt = Array.isArray(st.cidsSecundarios || aux.cidsSecundarios)
      ? (st.cidsSecundarios || aux.cidsSecundarios).map(c => String(c?.cid || c?.codigo || c || "").trim().toUpperCase())
      : [];
    const temCidOnco = /^(?:C|D0)/.test(cidAntUp) || cidsSecAnt.some(c => /^(?:C|D0)/.test(c));
    const motivoAnt = String(st.doencaMotivo || aux.doencaMotivo || v.doencaMotivo || "").toLowerCase();
    const temCancer = temCidOnco
      || /\b(?:c[âa]ncer|carcinoma|tumor|tumores|oncol[óo]gic[oa]|linfoma|leucemia|melanoma|met[áa]stase|met[áa]stases|metast[áa]tic[oa]|sarcoma|antineopl[áa]sic[oa]|bevacizumab[e]?|pembrolizumab[e]?|trastuzumab[e]?|rituximab[e]?|endoc[ée]rvice)\b/i.test(lowAfirmativo + " " + motivoAnt)
      || /\bneopl[áa]s(?:ia|ias|ic[oa])\b/i.test(lowAfirmativo + " " + motivoAnt);
    const temCirurgias = /\b(?:cirurgias|cirurgia|cir[úu]rgic[oa]|p[óo]s-operat[óo]rio|operad[oa]|mastectomia|histerectomia|artroplastia|colecistectomia|apendicectomia|herniorrafia|vasectomia|blefaroplastia|tenorrafia)\b/i.test(lowAfirmativo);
    const temNeoplasias = temCancer || /\bneopl[áa]s(?:ia|ias)\b/i.test(low);
    const temCirurgiasMencao = temCirurgias || /\bcirurg(?:ia|ias)\b/i.test(low);
    const temNegaDemais = low.includes("nega demais");

    // Se o paciente tem câncer/neoplasia, remove menção contraditória de negar neoplasias
    if (temCancer) {
      t = t.replace(/,\s*cirurgias\s+pr[ée]vias\s+e\s+neoplasias\.?/gi, " e cirurgias prévias.");
      t = t.replace(/,\s*neoplasias\s+e\s+cirurgias\s+pr[ée]vias\.?/gi, " e cirurgias prévias.");
      t = t.replace(/\s+e\s+neoplasias\.?/gi, ".");
      t = t.replace(/,\s*neoplasias\b/gi, "");
      t = t.replace(/\bNega\s+demais\s+antecedentes\s+m[óo]rbidos\s+relevantes,\s*cirurgias\s+pr[ée]vias\s+e\s+neoplasias\.?/gi, "Nega demais antecedentes mórbidos relevantes e cirurgias prévias.");
    }

    // Se o paciente tem histórico de cirurgia, remove menção contraditória de negar cirurgias prévias
    if (temCirurgias) {
      t = t.replace(/,\s*cirurgias\s+pr[ée]vias\s+e\s+neoplasias\.?/gi, " e neoplasias.");
      t = t.replace(/,\s*neoplasias\s+e\s+cirurgias\s+pr[ée]vias\.?/gi, " e neoplasias.");
      t = t.replace(/\s+e\s+cirurgias\s+pr[ée]vias\.?/gi, ".");
      t = t.replace(/,\s*cirurgias\s+pr[ée]vias\b/gi, "");
      t = t.replace(/\bNega\s+demais\s+antecedentes\s+m[óo]rbidos\s+relevantes,\s*cirurgias\s+pr[ée]vias\s+e\s+neoplasias\.?/gi, "Nega demais antecedentes mórbidos relevantes e neoplasias.");
      t = t.replace(/\bNega\s+demais\s+antecedentes\s+m[óo]rbidos\s+relevantes\s+e\s+cirurgias\s+pr[ée]vias\.?/gi, "Nega demais antecedentes mórbidos relevantes.");
    }

    let fraseComplementoFinal = fraseComplemento;
    if (temCancer) {
      fraseComplementoFinal = temCirurgias ? "Nega demais antecedentes mórbidos relevantes." : "Nega demais antecedentes mórbidos relevantes e cirurgias prévias.";
    } else {
      fraseComplementoFinal = temCirurgias ? "Nega demais antecedentes mórbidos relevantes e neoplasias." : "Nega demais antecedentes mórbidos relevantes, cirurgias prévias e neoplasias.";
    }

    // Desduplica caso venha "Nega [algo]. Nega demais antecedentes..."
    const duplicidadeRepl = temCancer ? (temCirurgias ? '$1$2.' : '$1$2 e cirurgias prévias.') : (temCirurgias ? '$1$2 e neoplasias.' : '$1$2, cirurgias prévias e neoplasias.');
    t = t.replace(/(^|[\.\;]\s*)(Nega\s+[^.\n\r]+?)\.\s*Nega\s+demais\s+antecedentes\s+mórbidos\s+relevantes,?\s*(?:cirurgias\s+prévias\s+e\s+neoplasias\.?|e\s+cirurgias\s+prévias\.?|cirurgias\s+prévias\.?|e\s+neoplasias\.?)?/gi, duplicidadeRepl);
    t = t.replace(/(^|[\.\;]\s*)(N[ãa]o\s+refere\s+[^.\n\r]+?)\.\s*Nega\s+demais\s+antecedentes\s+mórbidos\s+relevantes,?\s*(?:cirurgias\s+prévias\s+e\s+neoplasias\.?|e\s+cirurgias\s+prévias\.?|cirurgias\s+prévias\.?|e\s+neoplasias\.?)?/gi, duplicidadeRepl);
    t = t.replace(/(^|[\.\;]\s*)(Sem\s+[^.\n\r]+?)\.\s*Nega\s+demais\s+antecedentes\s+mórbidos\s+relevantes,?\s*(?:cirurgias\s+prévias\s+e\s+neoplasias\.?|e\s+cirurgias\s+prévias\.?|cirurgias\s+prévias\.?|e\s+neoplasias\.?)?/gi, duplicidadeRepl);

    if (temNegaDemais || (temCancer && t.toLowerCase().includes("nega demais antecedentes")) || (!temCancer && temCirurgiasMencao && temNeoplasias)) {
      return t.replace(/[\s\.\,;]+$/, '') + '.';
    }

    const isNegacao = /^\s*(?:Nega\b|N[ãa]o\s+refere\b|N[ãa]o\s+apresenta\b|Sem\b)/i.test(t);
    t = t.replace(/[\s\.\,;]+$/, '');
    if (isNegacao) {
      if (temCancer) {
        if (!temCirurgias) t += " e cirurgias prévias.";
        else t += ".";
      } else {
        if (!temCirurgiasMencao && !temNeoplasias) {
          t += ", cirurgias prévias e neoplasias.";
        } else if (!temCirurgiasMencao) {
          t += " e cirurgias prévias.";
        } else if (!temNeoplasias) {
          t += " e neoplasias.";
        } else {
          t += ".";
        }
      }
    } else {
      if (!t.toLowerCase().includes("nega demais") && !t.toLowerCase().includes("nega outras")) {
        t += ". " + fraseComplementoFinal;
      }
    }
    t = t.replace(/\s{2,}/g, ' ').replace(/,\s*,+/g, ',').replace(/\.\s*\./g, '.').replace(/,\s*\./g, '.');
    if (t && !t.endsWith(".")) t += ".";
    return t.trim();
  }
  
  if (conds.length > 0) {
    const condsStr = conds.map(c => `${c.nome || c.doenca}${c.tratamento ? ` em uso de ${c.tratamento}` : ""}`).join("; ");
    return `Informa histórico de comorbidades: ${condsStr}. ${fraseComplemento}`;
  }
  
  return fraseNegaCompleta;
}

function gerarNarrativaAtestadoMelhoriaContinua(st, v) {
  v = v || {};
  st = st || state;
  const aux = st.aux || {};
  const crm = (aux.crmCro || v.crmCro || $("agilCrmCro")?.value || "").trim();
  const cid = (st.cid || aux.cid || v.cid || $("agilCid")?.value || "").trim();
  const dataDoc = (aux.dataDocumento || v.dataDocumento || $("agilDataDocumento")?.value || "").trim();
  const dias = (aux.diasSolicitados || v.diasSolicitados || $("agilDiasSolicitados")?.value || "").trim();
  
  if (crm && crm !== "Em anexo" && dias && dias !== "Conforme atestado") {
    return `CRM ${crm}, solicita ${dias} dias de afastamento, a partir do dia ${formatDate(dataDoc) || dataDoc || "da emissão"}, pelo CID ${cid} — Relatório médico em anexo.`;
  }
  
  return "CRM e relatório médico assistente em anexo condizente com o CID apresentado.";
}

function gerarNarrativaLimitacoesMelhoriaContinua(st, v) {
  v = v || {};
  st = st || state;
  const cargo = st.cargo || v.cargo || "servidor";
  const isMental = st.exameFisicoTipo === "Exame Mental";
  const isOsteo = st.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo";
  const regMap = st.osteomuscularRegioes || {};
  const alteradas = Object.keys(regMap).filter(k => regMap[k] === "Alterado" && DADOS_OSTEOMUSCULAR[k]);
  const isOsteoAlterado = isOsteo && (alteradas.length > 0 || String(st.osteomuscularResultado || "").toLowerCase() === "alterado");
  const isMentalAlterado = isMental && st.exameMentalResultado === "Alterado";
  const isOutrosAlterado = !isMental && !isOsteo && String(st.outrosResultado || "").toLowerCase() === "alterado";
  const isExameAlterado = isOsteoAlterado || isMentalAlterado || isOutrosAlterado;
  const isRetroInv = Boolean(st.aux?.retroacaoInvalida || st.retroacaoInvalida);
  const pVal = String(st.parecer || v.parecer || (typeof getRadio === 'function' ? getRadio("parecer") : "") || "").toUpperCase();
  const isExplicitContr = (pVal === "C" || pVal.startsWith("CONT")) && !isRetroInv;
  const isFav = !isExplicitContr && (pVal === "F" || pVal.startsWith("FAV") || isOsteoAlterado || isMentalAlterado || isRetroInv);
  const doencaMot = String(st.doencaMotivo || st.aux?.doencaMotivo || v.doencaMotivo || "patologia avaliada").trim();

  const isAcomp = typeof isAcompanhanteContext === "function"
    ? isAcompanhanteContext(st, st.aux, v)
    : !!(st.isAcompanhante || st.aux?.isAcompanhante || st.cid === "Z763" || st.cid === "Z76.3");

  const isFem = typeof inferIsFemininoJS === "function"
    ? inferIsFemininoJS(st, st.aux, v)
    : (/servidora|periciada|professora/i.test(cargo) || ["f", "feminino"].includes(String(st.sexo || v.sexo || "").toLowerCase()));
  const termoServ = isFem ? "Servidora" : "Servidor";
  const higidoTerm = isFem ? "hígida" : "hígido";
  const existingLimRaw = String(st.descLimitacao || st.aux?.descLimitacao || v.descLimitacao || "").trim();
  const hasValidContraryLim = existingLimRaw.length > 0 && !/\b(?:inviabilizando|impossibilitando|incapacitando\s+transitoriamente)\b/i.test(existingLimRaw);

  if (isAcomp) {
    if (isFav) {
      return `${termoServ} ${higidoTerm}, sem limitação funcional própria. Necessidade de afastamento temporário decorrente da assistência imprescindível ao familiar dependente sob tratamento, impossibilitando a conciliação com as atribuições constantes no Rol de Atividades do cargo de ${cargo} (artigo 199 da Lei Estadual nº 10.261/1968).`;
    } else {
      if (hasValidContraryLim) return existingLimRaw;
      return `Do ponto de vista médico não se observam limitações físicas ou mentais funcionais incapacitantes para as atribuições do cargo de ${cargo}, constantes no rol de atividades.`;
    }
  }
  
  if (isMental) {
    if (isFav) {
      let ativ = st.atividadesComprometidas || v.atividadesComprometidas || st.descLimitacao || "";
      if (!ativ || isContraryLimitationText(ativ)) {
        ativ = TEXTO_LIMITACAO_ALTERADO;
      }
      if (ativ.includes("Rol de Atividades")) return ativ;
      return `${ativ.replace(/[.;,]+$/, "")}, atividades estas constantes no Rol de Atividades do cargo de ${cargo}.`;
    } else {
      if (hasValidContraryLim) return existingLimRaw;
      if (isExameAlterado) {
        return `Embora se observem alterações emocionais reativas ao exame psíquico pericial relacionadas a ${doencaMot}, tais achados apresentam repercussão clínica leve e estabilizada, com preservação da cognição, do juízo crítico e do pragmatismo, não configurando limitação funcional incapacitante para as atribuições constantes no Rol de Atividades do cargo de ${cargo}.`;
      }
      return `Do ponto de vista médico não se observa limitações mentais funcionais incapacitantes para as atribuições do cargo de ${cargo}, constantes no rol de atividades.`;
    }
  } else if (isOsteo) {
    if (isFav) {
      let ativ = st.atividadesComprometidas || v.atividadesComprometidas || st.descLimitacao || "";
      if (!ativ || isContraryLimitationText(ativ)) {
        if (alteradas.length > 0) {
          ativ = formatarLimitacoesOsteo(alteradas.map(k => DADOS_OSTEOMUSCULAR[k].limitacao));
        } else {
          const cid = String(st.cid || v.cid || "").toUpperCase();
          if (cid.startsWith("M22") || cid.startsWith("M23") || cid.startsWith("M24") || cid.startsWith("M25")) {
            ativ = DADOS_OSTEOMUSCULAR.joelho_direito.limitacao;
          } else if (cid.startsWith("M54") || cid.startsWith("M51") || cid.startsWith("M50") || cid.startsWith("M53")) {
            ativ = DADOS_OSTEOMUSCULAR.lombar.limitacao;
          } else if (cid.startsWith("M75")) {
            ativ = DADOS_OSTEOMUSCULAR.ombro_direito.limitacao;
          } else if (cid.startsWith("M77") || cid.startsWith("M65") || cid.startsWith("G56")) {
            ativ = DADOS_OSTEOMUSCULAR.cotovelo_direito.limitacao;
          } else {
            ativ = "Limitação para executar tarefas que requerem posturas viciosas, sobrecarga articular, movimentos repetitivos ou permanência em posições estáticas de modo habitual";
          }
        }
      }
      if (ativ.includes("Rol de Atividades")) return ativ;
      return `${ativ.replace(/[.;,]+$/, "")}, atividades estas constantes no Rol de Atividades do cargo de ${cargo}.`;
    } else {
      if (hasValidContraryLim) return existingLimRaw;
      if (isExameAlterado) {
        return `Embora se observem alterações semiológicas localizadas ao exame físico pericial relacionadas a ${doencaMot}, tais achados apresentam repercussão funcional leve e clinicamente compensada, com preservação da força motora global e da mobilidade funcional, não configurando limitação funcional incapacitante para as atribuições constantes no Rol de Atividades do cargo de ${cargo}.`;
      }
      return `Do ponto de vista médico não se observa limitações físicas funcionais incapacitantes para as atribuições do cargo de ${cargo}, constantes no rol de atividades.`;
    }
  }
  
  if (isFav) {
    let ativ = st.atividadesComprometidas || v.atividadesComprometidas || st.descLimitacao || "";
    if (!ativ || isContraryLimitationText(ativ)) {
      const cid = String(st.cid || v.cid || "").toUpperCase();
      if (cid.startsWith("F")) {
        ativ = TEXTO_LIMITACAO_ALTERADO;
      } else if (cid.startsWith("M22") || cid.startsWith("M23") || cid.startsWith("M24") || cid.startsWith("M25")) {
        ativ = DADOS_OSTEOMUSCULAR.joelho_direito.limitacao;
      } else if (cid.startsWith("M54") || cid.startsWith("M51") || cid.startsWith("M50") || cid.startsWith("M53")) {
        ativ = DADOS_OSTEOMUSCULAR.lombar.limitacao;
      } else if (cid.startsWith("M75")) {
        ativ = DADOS_OSTEOMUSCULAR.ombro_direito.limitacao;
      } else if (cid.startsWith("M77") || cid.startsWith("M65") || cid.startsWith("G56")) {
        ativ = DADOS_OSTEOMUSCULAR.cotovelo_direito.limitacao;
      } else {
        ativ = "Apresenta limitações físicas funcionais temporárias para as atividades habituais com necessidade de repouso e adaptação funcional";
      }
    }
    if (ativ.includes("Rol de Atividades")) return ativ;
    return `${ativ.replace(/[.;,]+$/, "")}, atividades estas constantes no Rol de Atividades do cargo de ${cargo}.`;
  } else {
    if (hasValidContraryLim) return existingLimRaw;
    if (isExameAlterado) {
      return `Embora se observem alterações clínicas ao exame pericial relacionadas a ${doencaMot}, tais achados apresentam repercussão funcional leve e clinicamente estabilizada, com preservação da funcionalidade global e da autonomia, não configurando limitação funcional incapacitante para as atribuições constantes no Rol de Atividades do cargo de ${cargo}.`;
    }
    return `Do ponto de vista médico não se observa limitações físicas ou mentais funcionais incapacitantes para as atribuições do cargo de ${cargo}, constantes no rol de atividades.`;
  }
}

function gerarNarrativaJustificativaMelhoriaContinua(st, v) {
  v = v || {};
  st = st || state;
  const cargo = st.cargo || v.cargo || "servidor";
  const isMental = st.exameFisicoTipo === "Exame Mental";
  const isOsteo = st.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo";
  const regMap = st.osteomuscularRegioes || {};
  const alteradas = Object.keys(regMap).filter(k => regMap[k] === "Alterado" && DADOS_OSTEOMUSCULAR[k]);
  const isExameAlterado = (isOsteo && (alteradas.length > 0 || String(st.osteomuscularResultado || "").toLowerCase() === "alterado"))
    || (isMental && st.exameMentalResultado === "Alterado")
    || String(st.outrosResultado || "").toLowerCase() === "alterado";
  const isRetroInv = Boolean(st.aux?.retroacaoInvalida || st.retroacaoInvalida);
  if (isRetroInv && typeof construirJustificativaRetroacaoSemParentesesJS === "function") {
    return construirJustificativaRetroacaoSemParentesesJS(st, v);
  }
  const isFav = String(st.parecer || v.parecer || (typeof getRadio === 'function' ? getRadio("parecer") : "") || "").toUpperCase().startsWith("FAV");

  const isAcomp = typeof isAcompanhanteContext === "function"
    ? isAcompanhanteContext(st, st.aux, v)
    : !!(st.isAcompanhante || st.aux?.isAcompanhante || st.cid === "Z763" || st.cid === "Z76.3");

  if (isAcomp) {
    if (isFav) {
      return "Capacidade laborativa própria preservada, sendo o parecer FAVORÁVEL à concessão de licença por motivo de doença em pessoa da família nos termos do Artigo 199 da Lei Estadual nº 10.261/1968, comprovada a necessidade de assistência direta e contínua ao familiar dependente pelo período concedido.";
    } else {
      return "Capacidade laborativa própria preservada. O pleito refere-se a acompanhamento de dependente enfermo, situação que não preenche os requisitos para concessão de licença nos termos do Artigo 199 da Lei Estadual nº 10.261/1968, referente ao período pleiteado.";
    }
  }
  
  const rawJ = (st.aux?.justificativa || st.justificativa || $("agilJustificativa")?.value || "").trim();
  const isRawJRetro = (typeof isTextoJustificativaRetroacao === "function") && isTextoJustificativaRetroacao(rawJ);
  if (rawJ && !isRawJRetro && rawJ.length > 70 && !rawJ.includes("não se identificam limitações funcionais em níveis") && !rawJ.includes("Artigos 191 e 193")) {
    return rawJ;
  }
  const savedPreRetroJ = String(st.aux?._preRetroJustificativa || "").trim();
  if (savedPreRetroJ && !(typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(savedPreRetroJ))) {
    return savedPreRetroJ;
  }
  
  if (isFav) {
    const ativ = st.atividadesComprometidas || v.atividadesComprometidas || "";
    if (isMental) {
      const descAtiv = ativ || "interatividade com grupos, manutenção da concentração e autocontrole em situações de conflito";
      return `Capacidade laborativa parcial e temporariamente prejudicada considerando as atribuições do rol, em razão de limitações na esfera psicoemocional que compromete para ${descAtiv}.`;
    } else if (isOsteo) {
      const lim = (typeof formatarLimitacoesOsteo === "function") ? formatarLimitacoesOsteo(alteradas.map(k => DADOS_OSTEOMUSCULAR[k]?.limitacao).filter(Boolean)) : "";
      const descAtiv = ativ || lim || "atividades com sobrecarga biomecânica ou esforço repetitivo";
      return `Capacidade laborativa parcial e temporariamente prejudicada considerando as atribuições do rol, em razão de limitações na esfera osteomuscular que compromete para ${descAtiv}.`;
    } else {
      const descAtiv = ativ || "as atividades habituais do cargo";
      return `Capacidade laborativa parcial e temporariamente prejudicada considerando as atribuições do rol, em razão de limitações clínicas que compromete para ${descAtiv}.`;
    }
  } else {
    if (isExameAlterado) {
      const doencaMot = String(st.doencaMotivo || st.aux?.doencaMotivo || v.doencaMotivo || "patologia avaliada").trim();
      return `Constato a capacidade laborativa preservada considerando as atribuições do rol do cargo de ${cargo}, uma vez que, embora o exame clínico pericial atual evidencie alterações relacionadas a ${doencaMot}, tais achados mostram-se clinicamente compensados e de repercussão funcional não incapacitante, mantendo-se preservadas a estabilidade funcional e a aptidão para o desempenho habitual das atividades do cargo no período pleiteado.`;
    }
    if (isMental) {
      return "Capacidade laborativa preservada, considerando que neste ato pericial não se observam alterações ou limitações de ordem psíquica incapacitantes para as atribuições rotineiras do cargo atual.";
    } else if (isOsteo) {
      return "Capacidade laborativa preservada, considerando que neste ato pericial não se observam alterações ou limitações de ordem osteomuscular incapacitantes para as atribuições rotineiras do cargo atual.";
    } else {
      return "Capacidade laborativa preservada, considerando que neste ato pericial não se observam alterações ou limitações incapacitantes para as atribuições rotineiras do cargo atual.";
    }
  }
}

function aplicarSintesePericialMelhoriaContinua(force = false) {
  if (!state.aux) state.aux = {};
  const v = typeof values === "function" ? values() : {};
  
  // 1. Queixa e Duração
  const narrativaQueixa = gerarNarrativaQueixaMelhoriaContinua(state, v);
  if (narrativaQueixa && (force || !state.aux.queixaDuracao || state.aux.queixaDuracao.length < 100)) {
    state.aux.queixaDuracao = narrativaQueixa;
    state.queixaDuracao = narrativaQueixa;
    if ($("queixaDuracao")) $("queixaDuracao").value = narrativaQueixa;
  }
  
  // 2. Antecedentes Mórbidos
  const histAtual = (state.aux?.historicoPregresso || state.historicoPregresso || $("agilHistoricoPregresso")?.value || "").trim();
  if (histAtual && histAtual !== "Nega" && histAtual !== "Nega.") {
    const narrativaAntecedentes = gerarNarrativaAntecedentesMelhoriaContinua(state, v);
    if (narrativaAntecedentes) {
      state.aux.historicoPregresso = narrativaAntecedentes;
      state.historicoPregresso = narrativaAntecedentes;
      if ($("historicoPregresso")) $("historicoPregresso").value = narrativaAntecedentes;
      if ($("agilHistoricoPregresso")) $("agilHistoricoPregresso").value = narrativaAntecedentes;
    }
  }
  
  // 3. Atestado / Relatório
  const narrativaAtestado = gerarNarrativaAtestadoMelhoriaContinua(state, v);
  if (narrativaAtestado) {
    state.aux.obsDocumentos = narrativaAtestado;
    if ($("obsDocumentos")) $("obsDocumentos").value = narrativaAtestado;
  }

  // 4. Limitações e Rol de Atividades
  const narrativaLim = gerarNarrativaLimitacoesMelhoriaContinua(state, v);
  const curDescLim = (state.descLimitacao || state.aux?.descLimitacao || "").trim();
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const pStr = String(state.parecer || v.parecer || (typeof getRadio === 'function' ? getRadio("parecer") : "") || "").toUpperCase();
  const isPParFav = pStr === "F" || pStr.startsWith("FAV") || isRetroInv;
  const needLimUpdate = force || !curDescLim || curDescLim.length < 20 || (isPParFav && isContraryLimitationText(curDescLim)) || (!isPParFav && !isContraryLimitationText(curDescLim) && curDescLim.includes("Apresenta limitações"));
  if (narrativaLim && needLimUpdate) {
    state.descLimitacao = narrativaLim;
    state.aux.descLimitacao = narrativaLim;
    state.atividadesComprometidas = narrativaLim;
    state.aux.atividadesComprometidas = narrativaLim;
    if ($("descLimitacao")) $("descLimitacao").value = narrativaLim;
    if ($("atividadesComprometidas")) $("atividadesComprometidas").value = narrativaLim;
  }

  // 5. Justificativa
  const narrativaJustif = gerarNarrativaJustificativaMelhoriaContinua(state, v);
  if (narrativaJustif && (force || isRetroInv || !state.justificativa || state.justificativa.length < 40)) {
    state.justificativa = narrativaJustif;
    state.aux.justificativa = narrativaJustif;
    if ($("justificativa")) $("justificativa").value = narrativaJustif;
    if ($("agilJustificativa")) $("agilJustificativa").value = narrativaJustif;
  }
  
  autoSave();
}

function ensureAgileBackgroundDefaults() {
  if (!state.aux) state.aux = {};
  
  // 01 — Dados Cadastrais Básicos
  const nm = state.aux.nomePaciente || state.nomePaciente || $("agilNomePaciente")?.value || $("nomePaciente")?.value || "";
  if (nm) {
    state.aux.nomePaciente = nm; state.nomePaciente = nm;
    if ($("nomePaciente")) $("nomePaciente").value = nm;
    if ($("agilNomePaciente")) $("agilNomePaciente").value = nm;
  }
  const cpf = state.aux.cpfPaciente || state.cpfPaciente || $("agilCpfPaciente")?.value || $("cpfPaciente")?.value || "";
  if (cpf) {
    state.aux.cpfPaciente = cpf; state.cpfPaciente = cpf;
    if ($("cpfPaciente")) $("cpfPaciente").value = cpf;
    if ($("agilCpfPaciente")) $("agilCpfPaciente").value = cpf;
  }
  const cg = state.aux.cargo || state.cargo || $("agilCargo")?.value || $("cargo")?.value || (hasFichaVinculada() ? (state.aux.dadosFichaVinculada?.cargo || "") : "") || (state.colaborador?.cargo || "") || "Servidor Público";
  state.aux.cargo = cg; state.cargo = cg;
  if ($("cargo")) $("cargo").value = cg;
  if ($("agilCargo")) $("agilCargo").value = cg;

  let idVal = state.aux.idade || state.idade || $("agilIdade")?.value || $("idade")?.value || "";
  if (!idVal && (state.aux.dataNascimento || $("dataNascimento")?.value)) {
    const calcId = typeof calcularIdadePorDataNascimento === "function" ? calcularIdadePorDataNascimento(state.aux.dataNascimento || $("dataNascimento")?.value) : "";
    if (calcId) idVal = String(calcId);
  }
  if (!idVal && hasFichaVinculada() && state.aux?.dadosFichaVinculada?.idade) {
    idVal = String(state.aux.dadosFichaVinculada.idade);
  }
  if (!idVal) {
    idVal = "35";
  }
  state.aux.idade = idVal; state.idade = idVal;
  if ($("idade")) $("idade").value = idVal;
  if ($("agilIdade")) $("agilIdade").value = idVal;

  // 02 — Doença motivadora / início / sintomas
  const doenca = state.aux.doencaMotivo || state.doencaMotivo || (state.cid ? `${state.cid} — ${findCID(state.cid)?.n || state.cid}` : "Quadro clínico com necessidade de afastamento temporário");
  state.aux.doencaMotivo = doenca;
  state.doencaMotivo = doenca;
  if ($("doencaMotivo")) $("doencaMotivo").value = doenca;
  if ($("agilDoencaMotivo")) $("agilDoencaMotivo").value = doenca;

  // 03 — Antecedentes mórbidos: síntese contínua pericial
  const histAgil = (state.aux?.historicoPregresso || state.historicoPregresso || $("agilHistoricoPregresso")?.value || $("historicoPregresso")?.value || "").trim();
  const histDef = histAgil || "Nega";
  const histMelhoria = (histDef !== "Nega" && histDef !== "Nega.") ? gerarNarrativaAntecedentesMelhoriaContinua(state, values()) : histDef;
  state.aux.historicoPregresso = histMelhoria;
  state.historicoPregresso = histMelhoria;
  if ($("historicoPregresso")) $("historicoPregresso").value = histMelhoria;
  if ($("agilHistoricoPregresso")) $("agilHistoricoPregresso").value = histMelhoria;
  
  if (!state.outrasDoencas) {
    state.outrasDoencas = "Não";
    state.aux.outrasDoencas = "Não";
    setRadio("outrasDoencas", "Não");
    setRadio("agilOutrasDoencas", "Não");
  }

  if (!state.readaptado && !state.aux?.readaptado) {
    state.readaptado = "Não";
    state.aux.readaptado = "Não";
  }
  setRadio("readaptado", state.readaptado || "Não");
  setRadio("agilReadaptado", state.readaptado || "Não");
  
  // 04 — Atestado / Relatório / Exames: "Em anexo"
  if (!state.aux.obsDocumentos) state.aux.obsDocumentos = "Em anexo";
  const narratDoc = (typeof gerarNarrativaAtestadoMelhoriaContinua === "function") ? gerarNarrativaAtestadoMelhoriaContinua(state, values()) : '';
  if (narratDoc && !narratDoc.includes("condizente com o CID")) {
    state.aux.obsDocumentos = narratDoc;
  }
  if ($("obsDocumentos")) $("obsDocumentos").value = state.aux.obsDocumentos;
  if (!state.aux.crmCro) {
    const crmUI = $("agilCrmCro")?.value || $("crmCro")?.value || "";
    state.aux.crmCro = "Em anexo";
    if (crmUI) state.aux.crmCro = crmUI;
    if ($("crmCro")) $("crmCro").value = state.aux.crmCro;
  }
  if (!state.aux.dataDocumento) {
    const dtDocUI = $("agilDataDocumento")?.value || $("dataDocumento")?.value || "";
    state.aux.dataDocumento = dtDocUI || state.aux.dataAtd || today();
    if ($("dataDocumento") && !$("dataDocumento").value) $("dataDocumento").value = state.aux.dataDocumento;
  }
  if (!state.aux.diasSolicitados) {
    const diasUI = $("agilDiasSolicitados")?.value || $("diasSolicitados")?.value || "";
    state.aux.diasSolicitados = "Conforme atestado";
    if (diasUI) state.aux.diasSolicitados = diasUI;
    if ($("diasSolicitados") && !$("diasSolicitados").value) $("diasSolicitados").value = state.aux.diasSolicitados;
  }
  
  const isAcomp = typeof isAcompanhanteContext === "function"
    ? isAcompanhanteContext(state, state.aux, {})
    : !!(state.isAcompanhante || state.aux?.isAcompanhante || state.cid === "Z763" || state.cid === "Z76.3");

  // CID sincronizado com fallback garantido
  let cidVal = state.cid || state.aux?.cid || $("agilCid")?.value || $("cid")?.value || (hasFichaVinculada() ? (state.aux?.dadosFichaVinculada?.cid || "") : "");
  if (!cidVal) {
    const txtCidSearch = ($("ia2EscritaText")?.value || $("ia2GravacaoTranscricao")?.value || "").trim();
    const mCid = txtCidSearch.match(/\b([A-Z]\d{2}(?:\.\d{1,2})?)\b/i);
    if (mCid) cidVal = mCid[1].toUpperCase();
  }
  if (!cidVal) {
    cidVal = isAcomp ? "Z76.3" : "M54.5";
  }
  state.cid = cidVal;
  state.aux.cid = cidVal;
  if ($("cid")) $("cid").value = cidVal;
  if ($("agilCid")) $("agilCid").value = cidVal;
  
  if (!state.aux.inicioTratamento || isArtifactAttendanceDate(state.aux.inicioTratamento, state.aux.dataAtd || $("dataAtd")?.value)) {
    state.aux.inicioTratamento = "";
    state.inicioTratamento = "";
    if ($("inicioTratamento")) $("inicioTratamento").value = "";
    if ($("agilInicioTratamento")) $("agilInicioTratamento").value = "";
  }
  
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const curParecerStr = String(state.parecer || state.aux?.parecer || (typeof getRadio === 'function' ? getRadio("parecer") : "") || "").toUpperCase();
  const manualOverride = state.parecerManualOverride || (curParecerStr.startsWith("FAV") ? "FAVORÁVEL" : (curParecerStr.startsWith("CONT") ? "CONTRÁRIO" : ""));
  const isExplicitContrary = (manualOverride === "CONTRÁRIO" || curParecerStr.startsWith("CONT")) && !isRetroInv;

  const isFavGeneral = !isExplicitContrary && (
    curParecerStr.startsWith("FAV")
    || manualOverride === "FAVORÁVEL"
    || isRetroInv
    || (state.exameFisicoTipo === "Exame Mental" && state.exameMentalResultado === "Alterado")
    || (state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo" && Object.values(state.osteomuscularRegioes || {}).some(v => v === "Alterado"))
    || (state.exameFisicoTipo === "Outros" && state.outrosResultado === "Alterado")
  );

  if (!state.aux.sintomasLimitacao || state.aux.sintomasLimitacao.trim() === "" || (isFavGeneral && isContraryLimitationText(state.aux.sintomasLimitacao))) {
    let limText = "";
    try {
      limText = isFavGeneral
        ? gerarNarrativaLimitacoesMelhoriaContinua(state, values())
        : (state.aux.descLimitacao || state.descLimitacao || (state.exameMentalResultado === "Alterado" ? TEXTO_LIMITACAO_ALTERADO : (state.exameMentalResultado === "Normal" ? TEXTO_LIMITACAO_NORMAL : "Conforme exame físico/mental")));
    } catch (_) {}
    if (!limText || limText.trim() === "") {
      limText = isFavGeneral
        ? "Apresenta limitações físicas e funcionais temporárias condizentes com o quadro clínico e queixa apresentada, constantes no Rol de Atividades do cargo."
        : "Do ponto de vista médico não se observam limitações funcionais incapacitantes para as atribuições do cargo constantes no rol de atividades.";
    }
    state.aux.sintomasLimitacao = limText;
    state.sintomasLimitacao = limText;
    if (!state.aux._ia2Estruturado || !state.descLimitacao) {
      state.descLimitacao = limText;
      state.aux.descLimitacao = limText;
    }
    if ($("sintomasLimitacao")) $("sintomasLimitacao").value = limText;
    if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = limText;
  }

  // Síntese de Queixa e Duração
  const narratQueixa = gerarNarrativaQueixaMelhoriaContinua(state, values());
  if (!state.aux.queixaDuracao || state.aux.queixaDuracao === "Conforme queixa informada no atendimento" || state.aux.queixaDuracao === state.aux.doencaMotivo || state.aux.queixaDuracao.length < 80) {
    state.aux.queixaDuracao = narratQueixa || state.queixaDuracao || state.aux.doencaMotivo || "Conforme queixa informada no atendimento";
    state.queixaDuracao = state.aux.queixaDuracao;
    if ($("queixaDuracao")) $("queixaDuracao").value = state.aux.queixaDuracao;
  }

  // 06, 07, 08 — Limitações, Quesitos, Capacidade, Parecer, Justificativa
  if (isRetroInv) {
    // Caso de retroação inválida (> 3 dias): Parecer CONTRÁRIO obrigatório, mantendo limitações e exame como favorável
    state.parecerManualOverride = "CONTRÁRIO";
    state.parecer = "CONTRÁRIO";
    state.aux.parecer = "CONTRÁRIO";
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    state.capacidade = "Capacidade parcial e temporariamente prejudicada";
    if (!state.descLimitacao || isContraryLimitationText(state.descLimitacao)) {
      state.descLimitacao = gerarNarrativaLimitacoesMelhoriaContinua(state, values());
      state.aux.descLimitacao = state.descLimitacao;
    }
    const curJ = ($("agilJustificativa")?.value || state.justificativa || state.aux.justificativa || "").trim();
    if (!curJ || !curJ.toLowerCase().includes("retroação") || /[()]/.test(curJ)) {
      aplicarParecerContrarioRetroacao(true);
    } else {
      state.aux.justificativa = curJ;
      state.justificativa = curJ;
    }
    if (typeof QuesitoService !== "undefined") {
      QuesitoService.set(0, "Sim");
      QuesitoService.set(1, "Sim");
      QuesitoService.set(2, "Sim");
      if (typeof renderQuesitos === "function") renderQuesitos();
    }
  } else if (manualOverride === "FAVORÁVEL" || manualOverride === "CONTRÁRIO") {
    state.parecer = manualOverride;
    state.aux.parecer = manualOverride;
    if (manualOverride === "FAVORÁVEL") {
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      state.capacidade = isAcomp ? "Capacidade laborativa própria preservada" : "Capacidade parcial e temporariamente prejudicada";
      if (!state.descLimitacao || isContraryLimitationText(state.descLimitacao)) {
        state.descLimitacao = gerarNarrativaLimitacoesMelhoriaContinua(state, values());
        state.aux.descLimitacao = state.descLimitacao;
      }
    } else {
      state.limitacaoFuncional = "Não";
      state.limitacaoRol = "Não";
      state.capacidade = "Capacidade laborativa preservada";
    }
    state.aux.justificativa = $("agilJustificativa")?.value || state.justificativa || state.aux.justificativa || gerarNarrativaJustificativaMelhoriaContinua(state, values());
    state.justificativa = state.aux.justificativa;
  } else if (state.exameFisicoTipo === "Exame Mental") {
    if (!isExplicitContrary && state.exameMentalResultado === "Alterado") {
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      state.capacidade = "Capacidade parcial e temporariamente prejudicada";
      state.parecer = "FAVORÁVEL";
      if (!state.descLimitacao || isContraryLimitationText(state.descLimitacao)) {
        state.descLimitacao = gerarNarrativaLimitacoesMelhoriaContinua(state, values());
        state.aux.descLimitacao = state.descLimitacao;
      }
      state.aux.justificativa = state.aux.justificativa || state.justificativa || $("agilJustificativa")?.value || TEXTO_JUSTIFICATIVA_ALTERADO;
      state.justificativa = state.aux.justificativa;
    } else {
      state.limitacaoFuncional = "Não";
      state.limitacaoRol = "Não";
      state.capacidade = "Capacidade laborativa preservada";
      state.parecer = "CONTRÁRIO";
      state.aux.justificativa = state.aux.justificativa || state.justificativa || $("agilJustificativa")?.value || gerarNarrativaJustificativaMelhoriaContinua(state, values()) || TEXTO_JUSTIFICATIVA_NORMAL;
      state.justificativa = state.aux.justificativa;
    }
  } else if (state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo") {
    const hasAlterado = Object.values(state.osteomuscularRegioes || {}).some(v => v === "Alterado");
    if (!isExplicitContrary && hasAlterado) {
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      state.capacidade = "Capacidade parcial e temporariamente prejudicada";
      state.parecer = "FAVORÁVEL";
      if (!state.descLimitacao || isContraryLimitationText(state.descLimitacao)) {
        state.descLimitacao = gerarNarrativaLimitacoesMelhoriaContinua(state, values());
        state.aux.descLimitacao = state.descLimitacao;
      }
      state.aux.justificativa = state.aux.justificativa || state.justificativa || $("agilJustificativa")?.value || (state.descLimitacao ? `Capacidade parcial e temporariamente prejudicada, ${state.descLimitacao}` : TEXTO_JUSTIFICATIVA_ALTERADO);
      state.justificativa = state.aux.justificativa;
    } else {
      state.limitacaoFuncional = "Não";
      state.limitacaoRol = "Não";
      state.capacidade = "Capacidade laborativa preservada";
      state.parecer = "CONTRÁRIO";
      state.aux.justificativa = state.aux.justificativa || state.justificativa || $("agilJustificativa")?.value || gerarNarrativaJustificativaMelhoriaContinua(state, values()) || TEXTO_OSTEO_NORMAL_JUSTIFICATIVA;
      state.justificativa = state.aux.justificativa;
    }
  } else if (state.exameFisicoTipo === "Outros") {
    if (!isExplicitContrary && (state.outrosResultado === "Alterado" || isFavGeneral || curParecerStr.startsWith("FAV"))) {
      state.limitacaoFuncional = "Sim";
      state.limitacaoRol = "Sim";
      state.capacidade = isAcomp ? "Capacidade laborativa própria preservada" : "Capacidade parcial e temporariamente prejudicada";
      state.parecer = "FAVORÁVEL";
      state.aux.justificativa = state.aux.justificativa || state.justificativa || $("agilJustificativa")?.value || gerarNarrativaJustificativaMelhoriaContinua(state, values()) || "Quadro clínico com sintomatologia temporariamente incapacitante para as atividades laborativas habituais, conforme atestado e avaliação médica pericial.";
      state.justificativa = state.aux.justificativa;
    } else {
      state.limitacaoFuncional = "Não";
      state.limitacaoRol = "Não";
      state.capacidade = "Capacidade laborativa preservada";
      state.parecer = "CONTRÁRIO";
      state.aux.justificativa = state.aux.justificativa || state.justificativa || $("agilJustificativa")?.value || gerarNarrativaJustificativaMelhoriaContinua(state, values()) || "Avaliação pericial clínica sem evidências de incapacidade laborativa no momento do exame pericial.";
      state.justificativa = state.aux.justificativa;
    }
  } else {
    state.exameFisicoTipo = state.exameFisicoTipo || $("agilExameFisicoTipo")?.value || $("exameFisicoTipo")?.value || "Outros";
    if ($("exameFisicoTipo")) $("exameFisicoTipo").value = state.exameFisicoTipo;
    if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = state.exameFisicoTipo;
    state.parecer = state.parecer || (isFavGeneral ? "FAVORÁVEL" : "CONTRÁRIO");
    state.limitacaoFuncional = state.limitacaoFuncional || (state.parecer === "FAVORÁVEL" ? "Sim" : "Não");
    state.limitacaoRol = state.limitacaoRol || (state.parecer === "FAVORÁVEL" ? "Sim" : "Não");
    state.capacidade = state.capacidade || (state.parecer === "FAVORÁVEL" ? (isAcomp ? "Capacidade laborativa própria preservada" : "Capacidade parcial e temporariamente prejudicada") : "Capacidade laborativa preservada");
    state.aux.justificativa = state.aux.justificativa || $("agilJustificativa")?.value || gerarNarrativaJustificativaMelhoriaContinua(state, values()) || (isAcomp ? "Capacidade laborativa própria preservada nos termos da lei." : "Avaliação pericial clínica sem evidências de incapacidade laborativa no momento do exame pericial.");
    state.justificativa = state.aux.justificativa;
  }
  if (!state.exameFisicoTipo) {
    state.exameFisicoTipo = "Outros";
    if ($("exameFisicoTipo")) $("exameFisicoTipo").value = "Outros";
    if ($("agilExameFisicoTipo")) $("agilExameFisicoTipo").value = "Outros";
  }
  if (state.exameFisicoTipo === "Outros") {
    if (!state.outrosSubtipo) {
      state.outrosSubtipo = "Clínica Geral";
      state.areaExameClinico = "Clínica Geral";
    }
    if (!state.outrosResultado) {
      state.outrosResultado = isFavGeneral ? "Alterado" : "Normal";
      state.resultadoAvaliacao = state.outrosResultado;
    }
    if (!state.exameFisicoDescricao && !$("exameFisicoDescricao")?.value) {
      const defExameDesc = isFavGeneral ? "Quadro álgico e funcional condizente com a queixa e relatório médico assistencial apresentado." : "Bom estado geral, eupneico em ar ambiente, afebril, acianótico, anictérico. Sem alterações agudas incapacitantes ao exame pericial de hoje.";
      state.exameFisicoDescricao = defExameDesc;
      if ($("exameFisicoDescricao")) $("exameFisicoDescricao").value = defExameDesc;
      if ($("agilExameFisicoDescricao")) $("agilExameFisicoDescricao").value = defExameDesc;
    }
  }
  if (!state.parecer) {
    state.parecer = isFavGeneral ? "FAVORÁVEL" : "CONTRÁRIO";
    state.aux.parecer = state.parecer;
  }
  if (!state.limitacaoFuncional) {
    state.limitacaoFuncional = String(state.parecer).toUpperCase().startsWith("FAV") ? "Sim" : "Não";
    state.aux.limitacaoFuncional = state.limitacaoFuncional;
  }
  if (!state.limitacaoRol) {
    state.limitacaoRol = String(state.parecer).toUpperCase().startsWith("FAV") ? "Sim" : "Não";
    state.aux.limitacaoRol = state.limitacaoRol;
  }
  if (!state.capacidade) {
    state.capacidade = String(state.parecer).toUpperCase().startsWith("FAV")
      ? (isAcomp ? "Capacidade laborativa própria preservada" : "Capacidade parcial e temporariamente prejudicada")
      : "Capacidade laborativa preservada";
    state.aux.capacidade = state.capacidade;
  }
  if (!state.aux.justificativa || String(state.aux.justificativa).trim() === "") {
    const isFav = String(state.parecer || "FAVORÁVEL").toUpperCase().startsWith("FAV");
    const defJust = isFav
      ? "Quadro clínico com sintomatologia temporariamente incapacitante para as atividades laborativas habituais, conforme atestado e avaliação médica pericial."
      : "Avaliação pericial clínica sem evidências de incapacidade laborativa no momento do exame pericial.";
    state.aux.justificativa = defJust;
    state.justificativa = defJust;
  }
  setRadio("limitacaoFuncional", state.limitacaoFuncional);
  setRadio("limitacaoRol", state.limitacaoRol);
  setRadio("capacidade", state.capacidade);
  setRadio("parecer", state.parecer);
  setRadio("agilParecer", state.parecer);
  if ($("justificativa")) $("justificativa").value = state.aux.justificativa;
  if ($("agilJustificativa")) $("agilJustificativa").value = state.aux.justificativa;
  
  if (typeof QuesitoService !== "undefined") {
    const qV = QuesitoService.validate();
    if (isRetroInv) {
      QuesitoService.set(0, "Sim");
      QuesitoService.set(1, "Sim");
      QuesitoService.set(2, "Sim");
      if (typeof renderQuesitos === "function") renderQuesitos();
    } else if (qV.answered < 3) {
      if ((isAcomp && state.parecer === "FAVORÁVEL") || state.parecer === "FAVORÁVEL") {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, "Sim");
        QuesitoService.set(2, "Sim");
      } else {
        QuesitoService.set(0, "Sim");
        QuesitoService.set(1, "Não");
        QuesitoService.set(2, "Não");
      }
      if (typeof renderQuesitos === "function") renderQuesitos();
    }
  }
}

function finalizarAtendimentoAgil() {
  if (isFinalizedReadOnly()) {
    toast("Atendimento já finalizado. Reabra pela Gestão para editar.");
    return;
  }
  syncAgilToExtended();
  
  const missing = [];
  if (!state.aux.cargo) missing.push("Cargo");
  if (!state.aux.idade) missing.push("Idade");
  if (!state.readaptado) missing.push("É readaptado? (Sim/Não)");
  if (!state.aux.doencaMotivo) missing.push("Qual a doença está tratando que motivou o afastamento?");
  if (!state.aux.sintomasLimitacao) missing.push("Quais sintomas / limitações são referidos?");
  if (!state.cid) missing.push("CID");
  if (!state.exameFisicoTipo) missing.push("Tipo de exame físico / mental");
  if (state.exameFisicoTipo === "Exame Mental" && !state.exameMentalResultado) {
    missing.push("Resultado do Exame Mental (Normal ou Alterado)");
  }
  if (state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo") {
    const hasAny = Object.keys(state.osteomuscularRegioes || {}).length > 0 || state.osteomuscularResultado === "Normal";
    if (!hasAny) {
      missing.push("Avaliação Osteomuscular (Selecione ao menos uma região como Alterada ou Normal, ou clique em Sem Alterações / Normal)");
    }
  }
  if (state.exameFisicoTipo === "Outros") {
    if (!state.outrosSubtipo) {
      missing.push("Área do exame clínico em Outros");
    }
    if (!state.outrosResultado) {
      missing.push("Resultado da avaliação (Normal ou Alterado)");
    }
    const desc = state.exameFisicoDescricao || $("agilExameFisicoDescricao")?.value?.trim();
    if (!desc) {
      missing.push("Exame Físico Geral — achados observados");
    }
    const just = state.aux?.justificativa || $("agilJustificativa")?.value?.trim();
    if (!just) {
      missing.push("Justificativa Parecer Final");
    }
  }
  
  if (missing.length > 0) {
    toast("Campos pendentes no Modo Ágil: " + missing.join(", "));
    const fieldFocusMap = {
      "Cargo": "agilCargo",
      "Idade": "agilIdade",
      "É readaptado? (Sim/Não)": "agilReadaptado_Nao",
      "Qual a doença está tratando que motivou o afastamento?": "agilDoencaMotivo",
      "Quais sintomas / limitações são referidos?": "agilSintomasLimitacao",
      "CID": "agilCid",
      "Tipo de exame físico / mental": "agilExameFisicoTipo",
      "Resultado do Exame Mental (Normal ou Alterado)": "btnAgilMentalNormal",
      "Avaliação Osteomuscular (Selecione ao menos uma região como Alterada ou Normal, ou clique em Sem Alterações / Normal)": "agilOsteomuscularSelector",
      "Área do exame clínico em Outros": "agilOutrosChips",
      "Resultado da avaliação (Normal ou Alterado)": "btnAgilOutrosNormal",
      "Exame Físico Geral — achados observados": "agilExameFisicoDescricao",
      "Justificativa Parecer Final": "agilJustificativa"
    };
    const targetId = fieldFocusMap[missing[0]];
    if (targetId && $(targetId)) {
      $(targetId).scrollIntoView({ behavior: "smooth", block: "center" });
      try { $(targetId).focus(); } catch (_) {}
    }
    return;
  }
  
  ensureAgileBackgroundDefaults();
  openFinalizeDialog();
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: CALCULADORA DE PRAZOS & RETROAÇÃO
   ========================================================= */
function toggleAtestadoAssistente(aberto) {
  const panel = $("agilAtestadoAssistenteSubpanel");
  if (panel) {
    panel.style.display = "block"; // Fixo e não pode ser desligado
  }
  const chk = $("agilCheckAtestadoAssistente");
  if (chk) {
    chk.checked = true;
  }
  destacarCamposPreenchidosAtestado();
  atualizarDiasConcedidosAutomatico();
}

function destacarCamposPreenchidosAtestado() {
  const campos = ["agilCrmCro", "agilDataExpedicao", "agilDataDocumento", "agilDiasSolicitados"];
  let preenchidosCount = 0;

  campos.forEach(id => {
    const el = $(id);
    if (!el) return;
    const v = String(el.value || "").trim();
    if (v && v !== "" && v !== "--") {
      el.classList.add("field-autofilled");
      preenchidosCount++;
    } else {
      el.classList.remove("field-autofilled");
    }
  });

  const badge = $("badgeAtestadoAutopreenchido");
  if (badge) {
    badge.style.display = preenchidosCount > 0 ? "inline-flex" : "none";
  }
}

function atualizarDiasConcedidosAutomatico() {
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  const p = String(state.parecer || $("parecer")?.value || "").toUpperCase();
  const isContrario = isRetroInv || p.includes("CONTRÁR") || p.includes("CONTRAR");
  const diasInput = $("agilDiasSolicitados");
  const diasNormInput = $("diasSolicitados");

  if (!state.aux) state.aux = {};

  if (isContrario) {
    state.aux.diasConcedidos = "0";
    state.diasConcedidos = "0";
  } else {
    let solicitados = String(diasInput?.value || diasNormInput?.value || state.aux.diasSolicitados || state.diasSolicitados || "").replace(/\D/g, "");
    if (solicitados && solicitados !== "0") {
      state.aux.diasConcedidos = solicitados;
      state.diasConcedidos = solicitados;
    } else if (!state.aux.diasConcedidos) {
      state.aux.diasConcedidos = "1";
      state.diasConcedidos = "1";
    }
  }
}

function isTextoJustificativaRetroacao(txt) {
  if (!txt) return false;
  return /mais\s+de\s+3\s+dias\s+de\s+retroa[çc][ãa]o|\b\d+\s*dias?\s+de\s+retroa[çc][ãa]o|retroa[çc][ãa]o\s+superior\s+a\s+3\s+dias|expedida\s+fora\s+do\s+prazo|emiss[ãa]o\s+(?:tempestiva|extempor[âa]nea)\s+da\s+guia|expedi[çc][ãa]o\s+extempor[âa]nea|impedimento\s+absoluto\s+do\s+servidor\s+para\s+emiss[ãa]o/i.test(String(txt));
}
window.isTextoJustificativaRetroacao = isTextoJustificativaRetroacao;

function restaurarEstadoAposCorrecaoRetroacao() {
  if (!state.aux) state.aux = {};
  const curJustDom = ($("agilJustificativa")?.value || $("justificativa")?.value || state.justificativa || state.aux.justificativa || "").trim();
  const hasRetroText = isTextoJustificativaRetroacao(curJustDom) || isTextoJustificativaRetroacao(state.justificativa) || isTextoJustificativaRetroacao(state.aux.justificativa);
  if (!state.aux._retroacaoAplicadaAutomaticamente && !hasRetroText) {
    return;
  }

  state.aux._retroacaoAplicadaAutomaticamente = false;

  // 1. Restaurar override manual de parecer (limpando o CONTRÁRIO que havia sido forçado pela retroação)
  const prevOverride = String(state.aux._preRetroParecerManualOverride || "").trim();
  state.parecerManualOverride = prevOverride;

  // 2. Determinar o parecer clínico restaurado
  let restoredParecer = String(state.aux._preRetroParecer || "").trim().toUpperCase();
  if (restoredParecer !== "FAVORÁVEL" && restoredParecer !== "CONTRÁRIO") {
    const isOsteoNormal = state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo" && state.osteomuscularResultado === "Normal";
    const isMentalNormal = state.exameFisicoTipo === "Exame Mental" && state.exameMentalResultado === "Normal";
    const isOutrosNormal = state.exameFisicoTipo === "Outros" && state.outrosResultado === "Normal";
    if ((isOsteoNormal || isMentalNormal || isOutrosNormal) && prevOverride !== "FAVORÁVEL") {
      restoredParecer = "CONTRÁRIO";
    } else {
      restoredParecer = "FAVORÁVEL";
    }
  }

  state.parecer = restoredParecer;
  state.aux.parecer = restoredParecer;
  if ($("parecer")) $("parecer").value = restoredParecer;
  if ($("agilParecer")) $("agilParecer").value = restoredParecer;
  setRadio("parecer", restoredParecer);
  setRadio("agilParecer", restoredParecer);

  // 3. Restaurar a justificativa clínica anterior (ou regenerar a partir do exame físico/mental atual)
  let restoredJust = String(state.aux._preRetroJustificativa || "").trim();
  if (!restoredJust || isTextoJustificativaRetroacao(restoredJust)) {
    restoredJust = "";
    if (state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo") {
      const regMap = state.osteomuscularRegioes || {};
      const alteradas = Object.keys(regMap).filter(k => regMap[k] === "Alterado" && DADOS_OSTEOMUSCULAR[k]);
      if (alteradas.length > 0 && typeof agruparRegioesAlteradas === "function") {
        const grupos = agruparRegioesAlteradas(alteradas);
        if (grupos.length === 1) {
          const refKey = grupos[0].keys[0];
          restoredJust = capitalizeFirstLetter(DADOS_OSTEOMUSCULAR[refKey].justificativa);
        } else if (typeof formatarLimitacoesOsteo === "function") {
          const limJustif = formatarLimitacoesOsteo(alteradas.map(k => DADOS_OSTEOMUSCULAR[k].limitacao));
          restoredJust = `Capacidade parcial e temporariamente prejudicada, ${limJustif}.`;
        }
        restoredJust = restoredJust.replace(/\.;/g, ";").replace(/;\./g, ".").replace(/\.\./g, ".");
      }
    } else if (state.exameFisicoTipo === "Exame Mental") {
      if (restoredParecer === "FAVORÁVEL" && typeof TEXTO_JUSTIFICATIVA_ALTERADO !== "undefined") {
        restoredJust = TEXTO_JUSTIFICATIVA_ALTERADO;
      } else if (restoredParecer === "CONTRÁRIO" && typeof TEXTO_JUSTIFICATIVA_NORMAL !== "undefined") {
        restoredJust = TEXTO_JUSTIFICATIVA_NORMAL;
      }
    }
    if (!restoredJust) {
      state.justificativa = "";
      state.aux.justificativa = "";
      if ($("justificativa")) $("justificativa").value = "";
      if ($("agilJustificativa")) $("agilJustificativa").value = "";
      if (typeof gerarNarrativaJustificativaMelhoriaContinua === "function") {
        restoredJust = gerarNarrativaJustificativaMelhoriaContinua(state, typeof values === "function" ? values() : {});
      }
    }
  }

  state.justificativa = restoredJust;
  state.aux.justificativa = restoredJust;
  if ($("justificativa")) $("justificativa").value = restoredJust;
  if ($("agilJustificativa")) $("agilJustificativa").value = restoredJust;

  if (typeof atualizarDiasConcedidosAutomatico === "function") atualizarDiasConcedidosAutomatico();
  if (typeof ajustarQuesitosPorParecerEReadaptacao === "function") ajustarQuesitosPorParecerEReadaptacao();
  if (typeof atualizarContadorEsisla === "function") {
    atualizarContadorEsisla("justificativa");
    atualizarContadorEsisla("agilJustificativa");
  }
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  autoSave();
}
window.restaurarEstadoAposCorrecaoRetroacao = restaurarEstadoAposCorrecaoRetroacao;

function calcularDatasAtestado() {
  const dtDoc = $("agilDataDocumento")?.value || $("dataDocumento")?.value || state.aux?.dataDocumento || state.dataDocumento || "";
  const diasStr = $("agilDiasSolicitados")?.value || $("diasSolicitados")?.value || state.aux?.diasSolicitados || state.diasSolicitados || "";
  const dias = parseInt(diasStr, 10);
  
  // Data de Expedição da Guia (prioridade absoluta sobre a data atual conforme regra DPME)
  const agilExpEl = $("agilDataExpedicao");
  const stdExpEl = $("dataExpedicao");
  const dtExpRaw = (agilExpEl && document.activeElement === agilExpEl)
    ? agilExpEl.value
    : (stdExpEl && document.activeElement === stdExpEl)
      ? stdExpEl.value
      : (agilExpEl?.value || stdExpEl?.value || state.aux?.dataExpedicao || state.aux?.dataExpedicaoIso || state.dataExpedicao || "");
  
  const alertBadge = $("retroacaoAlertaBadge");
  const alertExp = $("retroacaoExplicacao");
  const inicioTxt = $("calcDataInicioTxt");
  const expedicaoTxt = $("calcDataExpedicaoTxt");
  const terminoTxt = $("calcDataTerminoTxt");
  const diasTxt = $("calcDiasTxt");
  const retroacaoTxt = $("calcRetroacaoTxt");
  const btnContrario = $("btnAplicarContrarioRetroacao");

  // Helper para converter string de data para Date a meia-noite
  function parseDateToMidnight(str) {
    if (!str) return null;
    const s = String(str).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d);
    }
    const mBr = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
    if (mBr) {
      return new Date(parseInt(mBr[3], 10), parseInt(mBr[2], 10) - 1, parseInt(mBr[1], 10));
    }
    const mesMap = { janeiro: 0, fevereiro: 1, marco: 2, março: 2, abril: 3, maio: 4, junho: 5, julho: 6, agosto: 7, setembro: 8, outubro: 9, novembro: 10, dezembro: 11 };
    const mTxt = s.match(/(\d{1,2})\s+(?:de\s+)?([A-Za-zçÇ]+)\s+(?:de\s+)?(\d{4})/i);
    if (mTxt && mesMap[mTxt[2].toLowerCase()] !== undefined) {
      return new Date(parseInt(mTxt[3], 10), mesMap[mTxt[2].toLowerCase()], parseInt(mTxt[1], 10));
    }
    return null;
  }

  const docDate = parseDateToMidnight(dtDoc);
  const expDate = parseDateToMidnight(dtExpRaw);
  const now = new Date();
  const todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // A referência para a retroação é SEMPRE a data de expedição da guia no e-SISLA. Fallback para hoje somente se não informada.
  const refDate = expDate || todayZero;
  const isUsingExpedicao = !!expDate;

  if (expedicaoTxt) {
    if (expDate) {
      const eD = String(expDate.getDate()).padStart(2, "0");
      const eM = String(expDate.getMonth() + 1).padStart(2, "0");
      expedicaoTxt.textContent = `${eD}/${eM}/${expDate.getFullYear()}`;
    } else {
      expedicaoTxt.textContent = "--/--/----";
    }
  }

  if (!docDate) {
    if (!state.aux) state.aux = {};
    state.aux.retroacaoInvalida = false;
    state.retroacaoInvalida = false;
    if (alertBadge) alertBadge.style.display = "none";
    if (alertExp) alertExp.style.display = "none";
    if (inicioTxt) inicioTxt.textContent = "--/--/----";
    if (terminoTxt) terminoTxt.textContent = "--/--/----";
    if (diasTxt) diasTxt.textContent = "--";
    if (retroacaoTxt) retroacaoTxt.textContent = "--";
    if (btnContrario) btnContrario.style.display = "none";
    if ($("agilOpcaoParecerDataAntigaBox")) $("agilOpcaoParecerDataAntigaBox").style.display = "none";
    if ($("sec8OpcaoParecerDataAntigaBox")) $("sec8OpcaoParecerDataAntigaBox").style.display = "none";
    restaurarEstadoAposCorrecaoRetroacao();
    return;
  }

  const fmtDoc = `${String(docDate.getDate()).padStart(2, "0")}/${String(docDate.getMonth() + 1).padStart(2, "0")}/${docDate.getFullYear()}`;
  if (inicioTxt) inicioTxt.textContent = fmtDoc;

  // Diferença em dias corridos entre a referência (Expedição da Guia) e a emissão do atestado
  const diffTime = refDate.getTime() - docDate.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const diffHoje = Math.floor((todayZero.getTime() - docDate.getTime()) / (1000 * 60 * 60 * 24));

  if (retroacaoTxt) {
    if (diffDays > 0) {
      retroacaoTxt.textContent = `${diffDays} dia${diffDays > 1 ? "s" : ""}`;
      retroacaoTxt.style.color = diffDays > 3 ? "#DC2626" : "#16A34A";
    } else {
      retroacaoTxt.textContent = "0 dias";
      retroacaoTxt.style.color = "#16A34A";
    }
  }

  if (diffDays > 3) {
    if (!state.aux) state.aux = {};
    state.aux.retroacaoInvalida = true;
    state.aux.retroacaoDias = diffDays;
    state.retroacaoInvalida = true;
    state.retroacaoDias = diffDays;

    if (alertBadge) {
      alertBadge.style.display = "inline-flex";
      alertBadge.innerHTML = `⚠️ Retroação Inválida: ${diffDays} dias (> 3 dias)`;
      alertBadge.style.background = "#FEE2E2";
      alertBadge.style.color = "#991B1B";
      alertBadge.style.borderColor = "#F87171";
    }
    if (alertExp) {
      alertExp.style.display = "block";
      const fmtRef = `${String(refDate.getDate()).padStart(2, "0")}/${String(refDate.getMonth() + 1).padStart(2, "0")}/${refDate.getFullYear()}`;
      const refDesc = isUsingExpedicao ? `Data da Expedição da Guia (${fmtRef})` : `Data atual de hoje (${fmtRef})`;
      alertExp.innerHTML = `
        <div style="background:#FFF7ED;border:1.5px solid #FDBA74;border-radius:8px;padding:10px 14px;margin-top:6px">
          <div style="font-weight:800;color:#9A3412;display:flex;align-items:center;gap:6px">
            <span>⛔</span>
            <span>Atenção DPME — Retroação Inválida (${diffDays} dias):</span>
          </div>
          <div style="font-size:12px;color:#7C2D12;line-height:1.45;margin-top:4px">
            O intervalo entre a <strong>${refDesc}</strong> e a <strong>Data de Emissão do Atestado (${fmtDoc})</strong> é de <strong>${diffDays} dias</strong> (superior ao limite regulamentar de 3 dias).
            O parecer <strong>CONTRÁRIO</strong> foi aplicado automaticamente (mantendo limitações e exame físico como favorável e aplicando o motivo na justificativa).
          </div>
        </div>
      `;
    }
    if (btnContrario) btnContrario.style.display = "inline-flex";

    // Exibir alerta ao lado dos botões de Finalizar Atendimento
    const avisoFin = $("retroacaoFinalizarAviso");
    const avisoFinTxt = $("retroacaoFinalizarAvisoTxt");
    if (avisoFin) {
      avisoFin.style.display = "inline-flex";
      if (avisoFinTxt) avisoFinTxt.textContent = `Guia fora do prazo (${diffDays} dias de retroação > 3 dias) • Parecer CONTRÁRIO`;
    }
    const avisoHead = $("retroacaoHeaderAviso");
    if (avisoHead) {
      avisoHead.style.display = "inline-flex";
      avisoHead.textContent = `⛔ Guia fora do prazo (${diffDays} dias) • CONTRÁRIO`;
    }
    const avisoIA2G = $("ia2RetroacaoAvisoGravacao");
    if (avisoIA2G) avisoIA2G.style.display = "inline-flex";
    const avisoIA2E = $("ia2RetroacaoAvisoEscrita");
    if (avisoIA2E) avisoIA2E.style.display = "inline-flex";

    // Aplicação automática de Parecer Contrário por retroação inválida (sempre mandatário DPME)
    aplicarParecerContrarioRetroacao(true);
  } else {
    if (!state.aux) state.aux = {};
    state.aux.retroacaoInvalida = false;
    state.aux.retroacaoDias = diffDays;
    state.retroacaoInvalida = false;
    state.retroacaoDias = diffDays;

    if (alertBadge) {
      alertBadge.style.display = "none";
      alertBadge.style.background = "#FFEDD5";
      alertBadge.style.color = "#9A3412";
      alertBadge.style.borderColor = "#FDBA74";
    }
    if (alertExp) alertExp.style.display = "none";
    if (btnContrario) btnContrario.style.display = "none";

    const avisoFin = $("retroacaoFinalizarAviso");
    if (avisoFin) avisoFin.style.display = "none";
    const avisoHead = $("retroacaoHeaderAviso");
    if (avisoHead) avisoHead.style.display = "none";
    const avisoIA2G = $("ia2RetroacaoAvisoGravacao");
    if (avisoIA2G) avisoIA2G.style.display = "none";
    const avisoIA2E = $("ia2RetroacaoAvisoEscrita");
    if (avisoIA2E) avisoIA2E.style.display = "none";

    // Restaurar a justificativa e o parecer clínicos anteriores caso a retroação tenha sido corrigida
    restaurarEstadoAposCorrecaoRetroacao();
  }

  let endDate = null;
  let fmtTermino = "";
  if (!isNaN(dias) && dias > 0) {
    if (diasTxt) diasTxt.textContent = `${dias} dia${dias > 1 ? "s" : ""}`;
    endDate = new Date(docDate.getTime());
    endDate.setDate(endDate.getDate() + (dias - 1));
    const endDay = String(endDate.getDate()).padStart(2, "0");
    const endMonth = String(endDate.getMonth() + 1).padStart(2, "0");
    const endYear = endDate.getFullYear();
    fmtTermino = `${endDay}/${endMonth}/${endYear}`;
    if (terminoTxt) terminoTxt.textContent = fmtTermino;
  } else {
    if (diasTxt) diasTxt.textContent = "--";
    if (terminoTxt) terminoTxt.textContent = "--/--/----";
  }

  // Atualizar opção de Parecer abaixo da Justificativa quando identificar data antiga do atestado (oculta se retroação)
  // Regra DPME: só deve ativar se JÁ PASSOU o prazo do atestado (a partir da data de término do afastamento)
  atualizarOpcaoParecerDataAntigaUI(diffDays, diffHoje, fmtDoc, docDate, dias, endDate, todayZero, fmtTermino);
  destacarCamposPreenchidosAtestado();
}

function removerParentesesTextoJS(texto) {
  if (!texto) return "";
  let s = String(texto);
  s = s.replace(/\bo\(a\)\s+periciado\(a\)(?!\w)/gi, "o periciado");
  s = s.replace(/\ba\(o\)\s+periciada\(o\)(?!\w)/gi, "a periciada");
  s = s.replace(/\bo\(a\)\s+servidor\(a\)(?!\w)/gi, "o servidor");
  s = s.replace(/\ba\(o\)\s+servidora\(o\)(?!\w)/gi, "a servidora");
  s = s.replace(/\bpericiado\(a\)(?!\w)/gi, "periciado");
  s = s.replace(/\bservidor\(a\)(?!\w)/gi, "servidor");
  s = s.replace(/\bDr\(a\)\.?\b/gi, "Dr.");
  s = s.replace(/\s*\(([^\(\)]*)\)/g, " - $1 - ");
  s = s.replace(/[()]/g, "");
  s = s.replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
  return s;
}
window.removerParentesesTextoJS = removerParentesesTextoJS;

function limparFragmentoClinicoRetroacaoJS(texto) {
  if (!texto) return "";
  let s = String(texto).trim();
  s = s.replace(/^(?:o\s+periciado\s+relata|o\(a\)\s+periciado\(a\)\s+relata|relata\s+que|relata|com\s+relato\s+de\s+relata|com\s+relato\s+de)\s+/i, "");
  s = s.replace(/\s*(?:todavia|contudo|entretanto|porém),?\s+a\s+guia\s+pericial.*$/i, "");
  s = s.replace(/\s+e$/i, "");
  s = s.replace(/[.;,]+$/, "");
  return s.trim();
}
window.limparFragmentoClinicoRetroacaoJS = limparFragmentoClinicoRetroacaoJS;

function normalizeCargoLabelJS(rawCargo) {
  const c = String(rawCargo || "").trim().replace(/^[,.;:\s]+|[,.;:\s]+$/g, "");
  if (!c || /^[—–\-]+$/.test(c) || /^(?:n\/a|na|não\s+informado|nao\s+informado|sem\s+cargo)$/i.test(c)) {
    return "servidor";
  }
  return c;
}
window.normalizeCargoLabelJS = normalizeCargoLabelJS;

function construirJustificativaRetroacaoSemParentesesJS(st, v) {
  st = st || state || {};
  v = v || {};
  const cargo = normalizeCargoLabelJS(st.aux?.cargo || st.cargo || v.cargo || $("agilCargo")?.value || $("cargo")?.value);
  const cidVal = String(st.cid || st.aux?.cid || v.cid || $("agilCid")?.value || $("cid")?.value || "").trim().toUpperCase();
  const cidInfo = typeof findCID === "function" ? findCID(cidVal) : null;
  const doencaMot = String(st.doencaMotivo || st.aux?.doencaMotivo || v.doencaMotivo || cidInfo?.n || "").trim();
  const sintomasBruto = ($("agilSintomasLimitacao")?.value || st.aux?.sintomasLimitacao || st.sintomasLimitacao || st.descLimitacao || "").trim();
  const retroDias = st.aux?.retroacaoDias || st.retroacaoDias || "";
  const retroNum = parseInt(String(retroDias).replace(/\D/g, ""), 10) || 0;

  let quadroClean = limparFragmentoClinicoRetroacaoJS(doencaMot || sintomasBruto);
  if (quadroClean && quadroClean.toLowerCase().startsWith("relato de ")) {
    quadroClean = quadroClean.slice(10).trim();
  }
  if (quadroClean.length > 75) {
    quadroClean = quadroClean.slice(0, 75).replace(/\s+\S*$/, "").replace(/[.,;:]+$/, "");
  }
  quadroClean = (quadroClean || "patologia clínica avaliada").replace(/\s+e$/i, "").trim();

  const cidClause = (cidVal && !quadroClean.toUpperCase().includes(cidVal)) ? ` sob CID ${cidVal}` : "";
  const prazoClause = retroNum > 3
    ? `a guia foi expedida com ${retroNum} dias de retroação`
    : `a guia foi expedida com mais de 3 dias de retroação`;

  const isFemRetro = typeof inferIsFemininoJS === "function" ? inferIsFemininoJS(st, st.aux, v) : false;
  const artPeric = isFemRetro ? "a periciada" : "o periciado";
  let justTexto = `Embora ${artPeric} apresente ${quadroClean}${cidClause} e limitações temporárias para o cargo de ${cargo}, ${prazoClause} sem internação hospitalar, ensejando parecer CONTRÁRIO por critério administrativo e normativo do DPME SP.`;
  justTexto = justTexto.replace(/\b([eE])\s+(?:e\b)+/g, "$1");
  return removerParentesesTextoJS(justTexto);
}
window.construirJustificativaRetroacaoSemParentesesJS = construirJustificativaRetroacaoSemParentesesJS;

function aprimorarJustificativaRetroacaoEsislaJS(st, v, baseJust) {
  st = st || state || {};
  v = v || {};
  let just = String(baseJust || "").trim();
  if (!just || just.length < 30 || just.toLowerCase().includes("capacidade laborativa preservada") || just.includes("não se identificam limitações")) {
    just = construirJustificativaRetroacaoSemParentesesJS(st, v);
  } else {
    just = removerParentesesTextoJS(just);
  }
  
  const cargo = normalizeCargoLabelJS(st.aux?.cargo || st.cargo || v.cargo);
  just = just.replace(/\b(do|para\s+o)\s+cargo\s+de\s*[—–\-]+\b/gi, `$1 cargo de ${cargo}`);
  const cidVal = String(st.cid || st.aux?.cid || v.cid || "").trim().toUpperCase();
  const cidInfo = typeof findCID === "function" ? findCID(cidVal) : null;
  const cidNome = (cidInfo?.n || st.aux?.doencaMotivo || v.doencaMotivo || "").trim();

  if (cidVal && !just.includes(cidVal)) {
    const ident = cidNome ? `${cidVal} - ${cidNome}` : cidVal;
    just = just.replace(/compatíveis com/i, `compatíveis com ${ident}, com`);
  }
  if (!just.toLowerCase().includes("critério administrativo e normativo do dpme sp")) {
    just = just.replace(/critério administrativo[^\.]*/i, "estrito critério administrativo e normativo do DPME SP, o parecer CONTRÁRIO");
  }
  return removerParentesesTextoJS(just);
}
window.aprimorarJustificativaRetroacaoEsislaJS = aprimorarJustificativaRetroacaoEsislaJS;

function aplicarParecerContrarioRetroacao(silent = false) {
  if (!state.aux) state.aux = {};
  const curJust = ($("agilJustificativa")?.value || $("justificativa")?.value || state.justificativa || state.aux.justificativa || "").trim();
  if (curJust && !isTextoJustificativaRetroacao(curJust)) {
    state.aux._preRetroJustificativa = curJust;
  }
  if (!state.aux._retroacaoAplicadaAutomaticamente) {
    const curPar = String(state.parecer || state.aux.parecer || "").trim().toUpperCase();
    if (curPar === "FAVORÁVEL" || curPar === "CONTRÁRIO") {
      state.aux._preRetroParecer = curPar;
    } else if (!state.aux._preRetroParecer) {
      state.aux._preRetroParecer = "FAVORÁVEL";
    }
    state.aux._preRetroParecerManualOverride = state.parecerManualOverride || "";
  }
  state.aux._retroacaoAplicadaAutomaticamente = true;

  const cargo = normalizeCargoLabelJS(state.aux?.cargo || state.cargo || $("agilCargo")?.value || $("cargo")?.value);
  const justTexto = construirJustificativaRetroacaoSemParentesesJS(state, typeof values === "function" ? values() : {});

  state.parecer = "CONTRÁRIO";
  state.parecerManualOverride = "CONTRÁRIO";
  state.justificativa = justTexto;
  state.retroacaoInvalida = true;
  state.aux.parecer = "CONTRÁRIO";
  state.aux.justificativa = justTexto;
  state.aux.retroacaoInvalida = true;
  
  if ($("parecer")) $("parecer").value = "CONTRÁRIO";
  if ($("agilParecer")) $("agilParecer").value = "CONTRÁRIO";
  setRadio("parecer", "CONTRÁRIO");
  setRadio("agilParecer", "CONTRÁRIO");
  
  if ($("justificativa")) $("justificativa").value = justTexto;
  if ($("agilJustificativa")) $("agilJustificativa").value = justTexto;

  // Manter limitações e quesitos como se fosse FAVORÁVEL (e preservar o exame físico do médico)
  state.limitacaoFuncional = "Sim";
  state.limitacaoRol = "Sim";
  setRadio("limitacaoFuncional", "Sim");
  setRadio("agilLimitacaoFuncional", "Sim");
  setRadio("limitacaoRol", "Sim");
  setRadio("agilLimitacaoRol", "Sim");
  state.capacidade = "Capacidade parcial e temporariamente prejudicada";
  setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");

  let descLim = gerarNarrativaLimitacoesMelhoriaContinua(state, typeof values === "function" ? values() : {});
  descLim = descLim.replace(/\s*(?:Todavia|Contudo|Entretanto|Porém),?\s+a\s+guia\s+pericial.*$/i, "").trim();
  if (descLim && !descLim.toLowerCase().includes("rol de atividades")) {
    descLim = `${descLim.replace(/[.,;]+$/, "")}, atividades estas constantes no Rol de Atividades do cargo de ${cargo}.`;
  }
  if (descLim) {
    state.descLimitacao = descLim;
    state.aux.descLimitacao = descLim;
    if ($("descLimitacao")) $("descLimitacao").value = descLim;
    if ($("agilDescLimitacao")) $("agilDescLimitacao").value = descLim;
    if (!state.atividadesComprometidas || isContraryLimitationText(state.atividadesComprometidas)) {
      state.atividadesComprometidas = descLim;
      state.aux.atividadesComprometidas = descLim;
      if ($("atividadesComprometidas")) $("atividadesComprometidas").value = descLim;
    }
  }

  if (typeof QuesitoService !== "undefined") {
    QuesitoService.set(0, "Sim");
    QuesitoService.set(1, "Sim");
    QuesitoService.set(2, "Sim");
    if (typeof renderQuesitos === "function") renderQuesitos();
  }

  // Se retroação inválida, a caixa "Atestado com Data Antiga" não deve ser exibida
  const boxAgil = $("agilOpcaoParecerDataAntigaBox");
  const boxSec8 = $("sec8OpcaoParecerDataAntigaBox");
  if (boxAgil) boxAgil.style.display = "none";
  if (boxSec8) boxSec8.style.display = "none";

  if (typeof atualizarEstiloBotoesParecerDataAntiga === "function") {
    atualizarEstiloBotoesParecerDataAntiga();
  }

  autoSave();
  if (!silent) {
    toast("⛔ Parecer CONTRÁRIO aplicado por retroação inválida (> 3 dias). Exame físico e limitações mantidos como favoráveis.");
  }
}
window.aplicarParecerContrarioRetroacao = aplicarParecerContrarioRetroacao;

function atualizarOpcaoParecerDataAntigaUI(diffDays, diffHoje, fmtDoc, docDate, dias, endDate, todayZero, fmtTermino) {
  const boxAgil = $("agilOpcaoParecerDataAntigaBox");
  const boxSec8 = $("sec8OpcaoParecerDataAntigaBox");

  // Se for retroação inválida (> 3 dias), a regra mandatária de retroação tem precedência e oculta este bloco
  const isRetroInv = (typeof diffDays === "number" && diffDays > 3) || Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);

  // Fallbacks caso chamadores passem argumentos incompletos
  if (!todayZero) {
    const now = new Date();
    todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (!endDate && docDate && !isNaN(dias) && dias > 0) {
    endDate = new Date(docDate.getTime());
    endDate.setDate(endDate.getDate() + (dias - 1));
  }

  // Regra oficial DPME: "Atestado com Data Antiga" (homologação pretérita) só deve ativar se JÁ PASSOU o prazo do atestado.
  // Exemplo: atestado de 14 dias com início em 26/10 termina em 08/11. Enquanto hoje < 08/11, o servidor ainda está
  // usufruindo o período de afastamento (atestado vigente), não devendo ativar a opção de atestado antigo.
  // Apenas a partir do término do prazo (no exemplo, a partir de 08/11) é que se aplica.
  let isPrazoPassado = false;
  if (endDate && todayZero) {
    isPrazoPassado = todayZero.getTime() >= endDate.getTime();
  } else if (docDate && todayZero && (!dias || isNaN(dias) || dias <= 0)) {
    isPrazoPassado = todayZero.getTime() > docDate.getTime();
  }

  const isDataAntiga = isPrazoPassado;

  // Se for retroação inválida (> 3 dias) ou NÃO tiver passado o prazo do atestado, NÃO exibir a caixa de data antiga
  if (!isDataAntiga || isRetroInv) {
    if (boxAgil) boxAgil.style.display = "none";
    if (boxSec8) boxSec8.style.display = "none";
    return;
  }

  const diasRef = (typeof diffHoje === "number" && diffHoje > 0) ? diffHoje : (typeof diffDays === "number" && diffDays > 0 ? diffDays : 1);
  const infoTermino = fmtTermino ? ` • Término em ${fmtTermino}` : "";
  const tituloTxt = `Atestado com Data Antiga Identificada (${fmtDoc}${infoTermino} • ${diasRef} dia${diasRef > 1 ? "s" : ""} atrás)`;
  const subTxt = `Prazo do atestado já decorrido. Você pode definir o parecer Contrário ou Favorável abaixo, independente do exame físico:`;

  if (boxAgil) {
    boxAgil.style.display = "block";
    if ($("agilOpcaoParecerDataAntigaTitulo")) $("agilOpcaoParecerDataAntigaTitulo").textContent = tituloTxt;
    if ($("agilOpcaoParecerDataAntigaSub")) $("agilOpcaoParecerDataAntigaSub").textContent = subTxt;
  }
  if (boxSec8) {
    boxSec8.style.display = "block";
    if ($("sec8OpcaoParecerDataAntigaTitulo")) $("sec8OpcaoParecerDataAntigaTitulo").textContent = tituloTxt;
    if ($("sec8OpcaoParecerDataAntigaSub")) $("sec8OpcaoParecerDataAntigaSub").textContent = subTxt;
  }

  atualizarEstiloBotoesParecerDataAntiga();
}

function atualizarEstiloBotoesParecerDataAntiga() {
  const pAtual = String(state.parecer || state.aux?.parecer || getRadio("parecer") || "").toUpperCase();
  const isFav = pAtual.includes("FAV");
  const isContr = pAtual.includes("CONTR");

  const pairs = [
    { btnC: $("btnAgilParecerDataAntigaContrario"), btnF: $("btnAgilParecerDataAntigaFavoravel"), status: $("agilOpcaoParecerDataAntigaStatus") },
    { btnC: $("btnSec8ParecerDataAntigaContrario"), btnF: $("btnSec8ParecerDataAntigaFavoravel"), status: $("sec8OpcaoParecerDataAntigaStatus") }
  ];

  pairs.forEach(({ btnC, btnF, status }) => {
    if (btnC) {
      btnC.style.background = isContr ? "#DC2626" : "#FEF2F2";
      btnC.style.color = isContr ? "#FFFFFF" : "#B91C1C";
      btnC.style.boxShadow = isContr ? "0 3px 10px rgba(220,38,38,0.28)" : "none";
    }
    if (btnF) {
      btnF.style.background = isFav ? "#10B981" : "#ECFDF5";
      btnF.style.color = isFav ? "#FFFFFF" : "#047857";
      btnF.style.boxShadow = isFav ? "0 3px 10px rgba(16,185,129,0.28)" : "none";
    }
    if (status) {
      if (isContr) {
        status.textContent = "ATUAL: CONTRÁRIO";
        status.style.background = "#FEE2E2";
        status.style.color = "#991B1B";
      } else if (isFav) {
        status.textContent = "ATUAL: FAVORÁVEL";
        status.style.background = "#DCFCE7";
        status.style.color = "#15803D";
      } else {
        status.textContent = "SELECIONE O PARECER";
        status.style.background = "#FEF3C7";
        status.style.color = "#92400E";
      }
    }
  });
}

function selecionarParecerDataAntigaManual(parecerEscolhido) {
  const isRetroInv = Boolean(state.aux?.retroacaoInvalida || state.retroacaoInvalida);
  if (isRetroInv) {
    aplicarParecerContrarioRetroacao(false);
    return;
  }

  const par = String(parecerEscolhido || "").toUpperCase().includes("FAV") ? "FAVORÁVEL" : "CONTRÁRIO";
  state.parecerManualOverride = par;
  state.parecer = par;
  if (!state.aux) state.aux = {};
  state.aux.parecer = par;

  if ($("parecer")) $("parecer").value = par;
  if ($("agilParecer")) $("agilParecer").value = par;
  setRadio("parecer", par);
  setRadio("agilParecer", par);

  const cargo = state.aux?.cargo || state.cargo || $("agilCargo")?.value || $("cargo")?.value || "servidor";
  const cidVal = state.cid || state.aux?.cid || $("agilCid")?.value || $("cid")?.value || "";
  const cidInfo = typeof findCID === "function" ? findCID(cidVal) : null;
  const cidNome = cidInfo?.n || state.aux?.doencaMotivo || "patologia avaliada";

  if (par === "CONTRÁRIO") {
    state.limitacaoFuncional = "Não";
    state.limitacaoRol = "Não";
    setRadio("limitacaoFuncional", "Não");
    setRadio("agilLimitacaoFuncional", "Não");
    setRadio("limitacaoRol", "Não");
    setRadio("agilLimitacaoRol", "Não");
    state.capacidade = "Capacidade laborativa preservada";
    setRadio("capacidade", "Capacidade laborativa preservada");
    const justContr = `Constato a capacidade laborativa preservada no presente ato pericial, não se observando elementos incapacitantes atuais para as atribuições do cargo de ${cargo}, ensejando parecer CONTRÁRIO.`;
    state.justificativa = justContr;
    state.aux.justificativa = justContr;
    if ($("justificativa")) $("justificativa").value = justContr;
    if ($("agilJustificativa")) $("agilJustificativa").value = justContr;
    ajustarQuesitosPorParecerEReadaptacao();
    toast("🔴 Parecer CONTRÁRIO aplicado (mantendo o exame físico registrado pelo médico).");
  } else {
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    setRadio("limitacaoFuncional", "Sim");
    setRadio("agilLimitacaoFuncional", "Sim");
    setRadio("limitacaoRol", "Sim");
    setRadio("agilLimitacaoRol", "Sim");
    state.capacidade = "Capacidade parcial e temporariamente prejudicada";
    setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
    if (typeof QuesitoService !== "undefined") {
      QuesitoService.set(0, "Sim");
      QuesitoService.set(1, "Sim");
      QuesitoService.set(2, "Sim");
      if (typeof renderQuesitos === "function") renderQuesitos();
    }
    const limFav = gerarNarrativaLimitacoesMelhoriaContinua(state, typeof values === "function" ? values() : {});
    if (limFav) {
      state.descLimitacao = limFav;
      state.aux.descLimitacao = limFav;
      if ($("descLimitacao")) $("descLimitacao").value = limFav;
      if ($("agilDescLimitacao")) $("agilDescLimitacao").value = limFav;
    }
    const justFav = `Considerando o histórico clínico, a documentação médica apresentada e a sintomatologia compatível com ${cidVal ? cidVal + " - " + cidNome : cidNome}, considero a capacidade laborativa parcial e temporariamente prejudicada para as atribuições do rol do cargo de ${cargo}, referente ao período pleiteado no atestado médico.`;
    state.justificativa = justFav;
    state.aux.justificativa = justFav;
    if ($("justificativa")) $("justificativa").value = justFav;
    if ($("agilJustificativa")) $("agilJustificativa").value = justFav;
    toast("🟢 Parecer FAVORÁVEL aplicado (independente do exame físico atual).");
  }

  atualizarEstiloBotoesParecerDataAntiga();
  if (typeof atualizarDiasConcedidosAutomatico === "function") atualizarDiasConcedidosAutomatico();
  autoSave();
}
window.selecionarParecerDataAntigaManual = selecionarParecerDataAntigaManual;

function concederMesmosDiasAtestado() {
  const dtDoc = $("agilDataDocumento")?.value || state.aux?.dataDocumento || "";
  const diasStr = $("agilDiasSolicitados")?.value || state.aux?.diasSolicitados || "";
  const dias = parseInt(diasStr, 10);
  
  if (!dtDoc) {
    toast("Informe primeiro a data do atestado para calcular o período.");
    return;
  }

  state.parecer = "FAVORÁVEL";
  setRadio("parecer", "FAVORÁVEL");
  state.limitacaoFuncional = "Sim";
  state.limitacaoRol = "Sim";
  setRadio("limitacaoFuncional", "Sim");
  setRadio("limitacaoRol", "Sim");
  state.capacidade = "Capacidade parcial e temporariamente prejudicada";
  setRadio("capacidade", "Capacidade parcial e temporariamente prejudicada");
  QuesitoService.set(0, "Sim");
  QuesitoService.set(1, "Sim");
  QuesitoService.set(2, "Sim");
  renderQuesitos();

  if (!state.aux) state.aux = {};
  state.aux.diasConcedidos = isNaN(dias) ? (diasStr || "1") : dias;
  state.aux.dataInicioAfastamento = dtDoc;
  
  calcularDatasAtestado();
  const termTxt = $("calcDataTerminoTxt")?.textContent || "";
  const iniTxt = $("calcDataInicioTxt")?.textContent || "";
  
  const justEl = $("agilJustificativa");
  if (justEl) {
    const curJust = justEl.value.trim();
    const complemento = ` Período concedido de ${dias || diasStr || 1} dia(s), de ${iniTxt} a ${termTxt}.`;
    if (!curJust || curJust === TEXTO_JUSTIFICATIVA_ALTERADO || curJust.startsWith("Capacidade laborativa parcial")) {
      justEl.value = `Capacidade laborativa parcial e temporariamente prejudicada.${complemento}`;
      syncAgilField("justificativa", justEl.value);
    }
  }
  
  autoSave();
  verificarCoerenciaPericial();
  atualizarProgressoAgil();
  toast(`Parecer FAVORÁVEL ajustado com período concedido de ${dias || diasStr || 1} dia(s).`);
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: CÁLCULO AUTOMÁTICO DE IMC
   ========================================================= */
function calcularIMC() {
  const altRaw = ($("agilAltura")?.value || state.aux?.altura || "").toString().replace(",", ".").trim();
  const pesoRaw = ($("agilPeso")?.value || state.aux?.peso || "").toString().replace(",", ".").trim();
  
  let h = parseFloat(altRaw);
  const w = parseFloat(pesoRaw);

  const imcCard = $("agilImcCard");
  const valEl = $("agilImcValor");
  const classEl = $("agilImcClassificacao");
  const badgeEl = $("agilImcBadge");

  if (isNaN(h) || isNaN(w) || h <= 0 || w <= 0) {
    if (imcCard) imcCard.style.display = "none";
    return;
  }

  // Tratamento para altura digitada em cm (ex: 175 -> 1.75)
  if (h > 3.0) {
    h = h / 100;
  }

  if (h < 0.5 || h > 2.6 || w < 20 || w > 350) {
    if (imcCard) imcCard.style.display = "none";
    return;
  }

  const imc = w / (h * h);
  const rounded = imc.toFixed(1);

  let classificacao = "Eutrófico (Peso normal)";
  let badgeText = "Eutrófico";
  let bg = "#DCFCE7";
  let fg = "#15803D";

  if (imc < 18.5) {
    classificacao = "Abaixo do peso ideal";
    badgeText = "Abaixo do peso";
    bg = "#FEF3C7";
    fg = "#92400E";
  } else if (imc < 25.0) {
    classificacao = "Eutrófico (Peso normal)";
    badgeText = "Eutrófico";
    bg = "#DCFCE7";
    fg = "#15803D";
  } else if (imc < 30.0) {
    classificacao = "Sobrepeso";
    badgeText = "Sobrepeso";
    bg = "#FEF9C3";
    fg = "#854D0E";
  } else if (imc < 35.0) {
    classificacao = "Obesidade Grau I";
    badgeText = "Obesidade I";
    bg = "#FEE2E2";
    fg = "#991B1B";
  } else if (imc < 40.0) {
    classificacao = "Obesidade Grau II (Severa)";
    badgeText = "Obesidade II";
    bg = "#FEE2E2";
    fg = "#991B1B";
  } else {
    classificacao = "Obesidade Grau III (Mórbida)";
    badgeText = "Obesidade III";
    bg = "#7F1D1D";
    fg = "#FFFFFF";
  }

  if (valEl) valEl.textContent = rounded;
  if (classEl) classEl.textContent = classificacao;
  if (badgeEl) {
    badgeEl.textContent = badgeText;
    badgeEl.style.backgroundColor = bg;
    badgeEl.style.color = fg;
  }
  if (imcCard) imcCard.style.display = "flex";

  if (!state.aux) state.aux = {};
  state.aux.imc = rounded;
  state.aux.imcClassificacao = classificacao;
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: CHIPS DE MEDICAÇÃO RÁPIDA
   ========================================================= */
function adicionarMedRapida(med, dose, freq, obs) {
  addMedication({
    medicamento: med,
    dosagem: dose,
    frequencia: freq,
    observacao: obs
  });
  toast(`Medicamento ${med} (${dose}) adicionado.`);
  atualizarProgressoAgil();
}

function negarAntecedentes() {
  const frase = "Nega antecedentes mórbidos relevantes, cirurgias prévias, neoplasias ou hábitos tabágicos e etilistas.";
  const atual = ($("agilHistoricoPregresso")?.value || state.historicoPregresso || state.aux?.historicoPregresso || "").trim();
  let resultado = frase;
  if (atual && atual !== "Nega" && atual !== "Nega.") {
    if (!atual.toLowerCase().includes("nega antecedentes mórbidos") && !atual.toLowerCase().includes("nega cirurgias")) {
      resultado = atual.replace(/[.;,]+$/, "") + ". " + frase;
    } else {
      resultado = atual;
    }
  }
  if (!state.aux) state.aux = {};
  state.aux.historicoPregresso = resultado;
  state.historicoPregresso = resultado;
  if ($("agilHistoricoPregresso")) $("agilHistoricoPregresso").value = resultado;
  if ($("historicoPregresso")) $("historicoPregresso").value = resultado;
  if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
  if (typeof autoSave === "function") autoSave();
  if (typeof toast === "function") {
    toast("Antecedentes preenchidos: Nega antecedentes mórbidos relevantes.");
  }
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: DITADO NATIVO POR VOZ (Web Speech API)
   ========================================================= */
let activeSpeechRecognition = null;
let activeVoiceTargetId = null;
window._voiceIsRecording = false;

function tratarPontuacaoVoz(texto) {
  if (!texto) return "";
  return texto
    .replace(/\s+vírgula/gi, ",")
    .replace(/\s+ponto e vírgula/gi, ";")
    .replace(/\s+dois pontos/gi, ":")
    .replace(/\s+ponto final/gi, ".")
    .replace(/\s+(nova linha|novo parágrafo|parágrafo)/gi, "\n\n")
    .replace(/\s+ponto(?!\w)/gi, ".")
    .replace(/\s{2,}/g, " ");
}

function syncVoiceField(targetId, val, isFinal = false) {
  if (targetId === "agilDoencaMotivo" || targetId === "doencaMotivo") {
    if (!state.aux) state.aux = {};
    state.aux.doencaMotivo = val;
    state.doencaMotivo = val;
    if ($("doencaMotivo") && $("doencaMotivo") !== document.activeElement) $("doencaMotivo").value = val;
    if ($("agilDoencaMotivo") && $("agilDoencaMotivo") !== document.activeElement) $("agilDoencaMotivo").value = val;
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (isFinal && typeof autoSave === "function") autoSave();
  } else if (targetId === "agilHistoricoPregresso" || targetId === "historicoPregresso") {
    if (!state.aux) state.aux = {};
    state.aux.historicoPregresso = val;
    state.historicoPregresso = val;
    if ($("historicoPregresso") && $("historicoPregresso") !== document.activeElement) $("historicoPregresso").value = val;
    if ($("agilHistoricoPregresso") && $("agilHistoricoPregresso") !== document.activeElement) $("agilHistoricoPregresso").value = val;
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (isFinal && typeof autoSave === "function") autoSave();
  } else if (targetId === "agilSintomasLimitacao" || targetId === "sintomasLimitacao") {
    if (!state.aux) state.aux = {};
    state.aux.sintomasLimitacao = val;
    state.sintomasLimitacao = val;
    if ($("sintomasLimitacao") && $("sintomasLimitacao") !== document.activeElement) $("sintomasLimitacao").value = val;
    if ($("agilSintomasLimitacao") && $("agilSintomasLimitacao") !== document.activeElement) $("agilSintomasLimitacao").value = val;
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (isFinal && typeof autoSave === "function") autoSave();
  } else if (targetId === "agilExameFisicoDescricao" || targetId === "exameFisicoDescricao") {
    if (!state.aux) state.aux = {};
    state.aux.exameFisicoDescricao = val;
    state.exameFisicoDescricao = val;
    if ($("exameFisicoDescricao") && $("exameFisicoDescricao") !== document.activeElement) $("exameFisicoDescricao").value = val;
    if ($("agilExameFisicoDescricao") && $("agilExameFisicoDescricao") !== document.activeElement) $("agilExameFisicoDescricao").value = val;
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (isFinal && typeof autoSave === "function") autoSave();
  } else if (targetId === "alteracoesClinicasExames") {
    if (!state.aux) state.aux = {};
    state.aux.alteracoesClinicasExames = val;
    state.alteracoesClinicasExames = val;
    if ($("alteracoesClinicasExames") && $("alteracoesClinicasExames") !== document.activeElement) $("alteracoesClinicasExames").value = val;
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (isFinal && typeof autoSave === "function") autoSave();
  } else if (targetId === "agilJustificativa" || targetId === "justificativa") {
    if (!state.aux) state.aux = {};
    state.aux.justificativa = val;
    state.justificativa = val;
    if ($("justificativa") && $("justificativa") !== document.activeElement) $("justificativa").value = val;
    if ($("agilJustificativa") && $("agilJustificativa") !== document.activeElement) $("agilJustificativa").value = val;
    if (typeof atualizarProgressoAgil === "function") atualizarProgressoAgil();
    if (isFinal && typeof autoSave === "function") autoSave();
  } else {
    if (!state.aux) state.aux = {};
    state.aux[targetId] = val;
    state[targetId] = val;
    const el = $(targetId);
    if (el && el !== document.activeElement) el.value = val;
    if (isFinal && typeof autoSave === "function") autoSave();
  }
  if (typeof atualizarContadorEsisla === "function") atualizarContadorEsisla(targetId);
  if (typeof verificarCoerenciaPericial === "function") verificarCoerenciaPericial();
}

async function toggleVoiceDictation(targetId) {
  // Se já estiver gravando neste campo, interrompe
  if (window._voiceIsRecording && activeVoiceTargetId === targetId) {
    finalizarDitadoVoz(targetId);
    toast("Gravação de voz finalizada.");
    return;
  }

  // Se estiver gravando em outro campo, interrompe o anterior primeiro
  if (window._voiceIsRecording && activeVoiceTargetId) {
    finalizarDitadoVoz(activeVoiceTargetId);
  }

  // Verificação de protocolo file:///
  if (location.protocol === "file:") {
    toast("O navegador bloqueia o microfone em arquivos abertos diretamente (file:///). Inicie o sistema via servidor local (http://localhost:8000).");
    abrirModalAjudaMicrofone("file");
    return;
  }

  // Alerta de contexto seguro no Google Chrome (127.0.0.1 vs localhost)
  if (location.hostname === "127.0.0.1") {
    toast("💡 No Chrome, o envio de voz pode falhar em 127.0.0.1. Se não transcrever, acesse por: http://localhost:8000", 6000);
  }

  // Verificação de suporte do navegador
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    toast("O reconhecimento de voz nativo não é suportado neste navegador. Utilize o Google Chrome ou Microsoft Edge.");
    abrirModalAjudaMicrofone("unsupported");
    return;
  }

  // Iniciar diretamente o reconhecimento de voz nativo (Web Speech API)
  iniciarDitadoVoz(targetId);
}

function iniciarDitadoVoz(targetId) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const targetEl = $(targetId);
  if (!targetEl) return;

  const btnId = `voiceBtn_${targetId}`;
  const btn = $(btnId);

  try {
    if (activeSpeechRecognition) {
      try { activeSpeechRecognition.abort(); } catch (_) {}
      activeSpeechRecognition = null;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "pt-BR";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    window._voiceIsRecording = true;
    activeVoiceTargetId = targetId;
    activeSpeechRecognition = recognition;
    window._voiceWordsTranscribed = "";
    window._voiceAudioChunks = [];
    window._voiceBaseText = targetEl.value.trim();

    let voiceBaseText = window._voiceBaseText;
    let accumulatedFinal = "";

    if (btn) {
      btn.classList.add("recording");
      if (!btn.dataset.origText) btn.dataset.origText = btn.innerHTML;
      btn.innerHTML = '<span>🔴</span> <strong>Gravando... (Clique p/ parar)</strong>';
    }

    toast("Microfone ativo! Fale seus achados clínicos com clareza.");

    // Monitoramento do nível de áudio do microfone e gravação de backup via MediaRecorder
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        window._voiceAudioStream = stream;

        // Iniciar gravação de áudio em paralelo para fallback com IA (Gemini) caso necessário
        try {
          const supportedMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : (MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "");
          const mr = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
          window._voiceMediaRecorder = mr;
          window._voiceAudioChunks = [];
          mr.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) window._voiceAudioChunks.push(e.data);
          };
          mr.start(200);
        } catch (mrErr) {
          console.warn("MediaRecorder init:", mrErr);
        }

        // VU meter visual de volume
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;
          const audioCtx = new AudioContextClass();
          window._voiceAudioCtx = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let silenceFrames = 0;

          const monitorAudio = () => {
            if (!window._voiceIsRecording) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const avg = sum / dataArray.length;

            if (btn && window._voiceIsRecording) {
              if (avg > 4) {
                silenceFrames = 0;
                btn.innerHTML = '<span>🔴</span> <strong>Gravando 🎙️ ▂▃▅ (Ouvindo...)</strong>';
              } else {
                silenceFrames++;
                if (silenceFrames > 40) { // mais de 4 segundos de silêncio absoluto
                  btn.innerHTML = '<span>🔴</span> <strong>Gravando... (Fale no microfone)</strong>';
                }
              }
            }
            if (window._voiceIsRecording) requestAnimationFrame(monitorAudio);
          };
          requestAnimationFrame(monitorAudio);
        } catch (e) {
          console.warn("Audio level monitor:", e);
        }
      }).catch(e => {
        console.warn("Microphone stream monitor:", e);
      });
    }

    recognition.onresult = (event) => {
      let finalSegment = "";
      let interimSegment = "";

      for (let i = 0; i < event.results.length; ++i) {
        const item = event.results[i];
        if (item.isFinal) {
          finalSegment += item[0].transcript + " ";
        } else {
          interimSegment += item[0].transcript;
        }
      }

      accumulatedFinal = tratarPontuacaoVoz(finalSegment.trim());
      const interimClean = tratarPontuacaoVoz(interimSegment.trim());

      let liveWords = "";
      if (accumulatedFinal && interimClean) {
        liveWords = `${accumulatedFinal} ${interimClean}`;
      } else {
        liveWords = accumulatedFinal || interimClean;
      }

      if (liveWords) {
        window._voiceWordsTranscribed = liveWords;
      }

      let composed = voiceBaseText;
      if (liveWords) {
        composed = composed ? `${composed} ${liveWords}` : liveWords;
      }

      targetEl.value = composed;
      syncVoiceField(targetId, composed, false);
      targetEl.scrollTop = targetEl.scrollHeight;
    };

    recognition.onerror = (event) => {
      console.warn("Speech recognition error:", event.error);
      if (event.error === "no-speech") {
        // Pausa normal do médico; reconexão automática no onend manterá a sessão aberta
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        finalizarDitadoVoz(targetId);
        abrirModalAjudaMicrofone("not_allowed");
        return;
      }
      if (event.error === "network") {
        console.warn("Falha de rede no Google Speech. A transcrição por IA (Gemini) assumirá ao finalizar.");
        return;
      }
      if (event.error === "audio-capture") {
        finalizarDitadoVoz(targetId);
        toast("Nenhum microfone detectado. Conecte um microfone para utilizar o ditado.");
        return;
      }
    };

    recognition.onend = () => {
      if (window._voiceIsRecording && activeVoiceTargetId === targetId) {
        try {
          recognition.start();
          return;
        } catch (_) {
          setTimeout(() => {
            if (window._voiceIsRecording && activeVoiceTargetId === targetId) {
              try { recognition.start(); return; } catch (_) {}
            }
          }, 300);
          return;
        }
      }
    };

    try {
      recognition.start();
    } catch (startErr) {
      console.warn("Falha imediata ao executar recognition.start():", startErr);
      if (startErr.name === "NotAllowedError" || (startErr.message && startErr.message.includes("not-allowed"))) {
        finalizarDitadoVoz(targetId);
        abrirModalAjudaMicrofone("not_allowed");
      }
    }
  } catch (err) {
    console.error("Falha ao configurar SpeechRecognition:", err);
    window._voiceIsRecording = false;
    finalizarDitadoVoz(targetId);
    abrirModalAjudaMicrofone("not_allowed");
  }
}

function finalizarDitadoVoz(targetId) {
  window._voiceIsRecording = false;
  if (activeSpeechRecognition) {
    try { activeSpeechRecognition.stop(); } catch (_) {}
    activeSpeechRecognition = null;
  }

  const btn = $(`voiceBtn_${targetId}`);
  const targetEl = $(targetId);
  const hadRealtimeWords = !!(window._voiceWordsTranscribed && window._voiceWordsTranscribed.trim().length > 0);
  const voiceBaseText = window._voiceBaseText || "";

  // Parar mediaRecorder e coletar áudio gravado
  let audioBlob = null;
  if (window._voiceMediaRecorder && window._voiceMediaRecorder.state !== "inactive") {
    try {
      window._voiceMediaRecorder.stop();
      if (window._voiceAudioChunks && window._voiceAudioChunks.length > 0) {
        audioBlob = new Blob(window._voiceAudioChunks, { type: window._voiceMediaRecorder.mimeType || "audio/webm" });
      }
    } catch (_) {}
  }
  window._voiceMediaRecorder = null;

  if (window._voiceAudioStream) {
    try { window._voiceAudioStream.getTracks().forEach(t => t.stop()); } catch (_) {}
    window._voiceAudioStream = null;
  }
  if (window._voiceAudioCtx) {
    try { window._voiceAudioCtx.close(); } catch (_) {}
    window._voiceAudioCtx = null;
  }

  // Se o reconhecimento nativo em tempo real JÁ transcreveu palavras
  if (hadRealtimeWords && targetEl) {
    const cleaned = targetEl.value.replace(/\s{2,}/g, " ").trim();
    targetEl.value = cleaned;
    syncVoiceField(targetId, cleaned, true);
    if (btn) {
      btn.classList.remove("recording");
      btn.innerHTML = btn.dataset.origText || '<span>🎙️</span> Ditado por voz';
    }
    toast("Gravação finalizada. Achados registrados!");
    activeVoiceTargetId = null;
    return;
  }

  // Se o reconhecimento nativo em tempo real NÃO transcreveu nada (ex: trava de rede do Chrome),
  // enviamos o áudio capturado para a Inteligência Artificial (Gemini) transcrever!
  if (audioBlob && audioBlob.size > 2000 && targetEl) {
    if (btn) {
      btn.innerHTML = '<span>⏳</span> <strong>Transcrevendo áudio com IA...</strong>';
    }
    toast("Transcrevendo gravação com Inteligência Artificial...");

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const b64 = reader.result;
        const res = await (window.AmbientalAuth ? window.AmbientalAuth.authFetch : fetch)("/api/ai/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audio: b64, mime_type: audioBlob.type || "audio/webm" })
        });
        const data = await res.json();
        const texto = (data?.data?.texto || data?.texto || "").trim();
        if (texto) {
          const finalTxt = voiceBaseText ? `${voiceBaseText} ${texto}` : texto;
          targetEl.value = finalTxt;
          syncVoiceField(targetId, finalTxt, true);
          toast("✅ Ditado transcrito com sucesso pela IA!");
        } else {
          toast("Nenhuma fala compreensível identificada no áudio.");
        }
      } catch (err) {
        console.error("Erro na transcrição Gemini:", err);
        toast("Falha na transcrição: " + (err.message || err));
      } finally {
        if (btn) {
          btn.classList.remove("recording");
          btn.innerHTML = btn.dataset.origText || '<span>🎙️</span> Ditado por voz';
        }
        activeVoiceTargetId = null;
      }
    };
    reader.readAsDataURL(audioBlob);
    return;
  }

  // Fallback padrão se não houver áudio suficiente
  if (btn) {
    btn.classList.remove("recording");
    btn.innerHTML = btn.dataset.origText || '<span>🎙️</span> Ditado por voz';
  }
  if (targetEl) {
    const cleaned = targetEl.value.replace(/\s{2,}/g, " ").trim();
    targetEl.value = cleaned;
    syncVoiceField(targetId, cleaned, true);
  }
  activeVoiceTargetId = null;
}

function abrirModalAjudaMicrofone(motivo) {
  const modal = $("modalAjudaMicrofone");
  if (!modal) {
    toast("Permissão do microfone negada. Acesse via http://localhost:8000 ou autorize o microfone no navegador.");
    return;
  }
  const hostCard = $("micHelpLocalhostCard");
  if (hostCard) {
    if (location.hostname === "localhost") {
      hostCard.style.display = "none";
    } else {
      hostCard.style.display = "flex";
    }
  }
  modal.classList.add("show");
}

function migrarParaLocalhost() {
  try {
    if (typeof autoSave === "function") autoSave();
  } catch (_) {}
  const u = new URL(window.location.href);
  u.hostname = "localhost";
  window.location.href = u.toString();
}

function testarMicrofoneAposDesbloqueio() {
  closeModal('modalAjudaMicrofone');
  toast("Testando microfone...");
  const targetId = activeVoiceTargetId || "agilExameFisicoDescricao" || "exameFisicoDescricao";
  iniciarDitadoVoz(targetId);
}

/* =========================================================
   BASE BRUTA DE EXAMES FÍSICOS & SUGESTÕES CONTEXTUAIS
   ========================================================= */
const BASE_EXAMES_FISICOS = {
  osteomuscular: [
    { rotulo: "Lasègue Negativo Bilateral", texto: "Teste de Lasègue negativo bilateralmente (sem radiculopatia lombo-sacra)." },
    { rotulo: "Marcha Típica s/ Claudicação", texto: "Marcha típica, eubásica, com velocidade e cadência normais, sem claudicação ou uso de órteses." },
    { rotulo: "Sem Contraturas Paravertebrais", texto: "Ausência de contraturas musculares paravertebrais palpáveis; indolor à palpação de processos espinhosos." },
    { rotulo: "Força Grau V Preservada", texto: "Força muscular grau V preservada globalmente em membros superiores e inferiores bilateralmente." },
    { rotulo: "Sensibilidade e Reflexos Preservados", texto: "Sensibilidade tátil, térmica e dolorosa preservadas; reflexos tendinosos profundos normoativos e simétricos." },
    { rotulo: "Mobilidade Articular Preservada", texto: "Mobilidade ativa e passiva das articulações preservadas, sem crepitações, bloqueios ou derrames articulares." },
    { rotulo: "Coluna Cervical s/ Limitação", texto: "Coluna cervical com amplitude de movimento preservada para flexão, extensão e rotação; teste de Spurling negativo." },
    { rotulo: "Coluna Lombar s/ Limitação", texto: "Coluna lombar com mobilidade fisiológica mantida; teste de Schöber sem restrições; sem dor à percussão vertebral." },
    { rotulo: "Ombros: Neer e Hawkins Negativos", texto: "Articulações escapuloumerais sem atrofias ou deformidades; manobras de Neer, Hawkins-Kennedy e Yocum negativas." },
    { rotulo: "Punhos: Phalen e Tinel Negativos", texto: "Punhos e mãos sem sinais inflamatórios; manobras de Phalen e Tinel negativas bilateralmente." },
    { rotulo: "Joelhos: Meniscos e Ligamentos Estáveis", texto: "Joelhos sem edema ou derrame articular; gavetas anterior/posterior e testes de McMurray negativos." },
    { rotulo: "Contratura Paravertebral Presente", texto: "Presença de hipertonia e contratura da musculatura paravertebral lombar à palpação, com arco de movimento doloroso e restrito." },
    { rotulo: "Lasègue Positivo", texto: "Teste de Lasègue positivo a 45º à direita com irradiação dermatomérica para membro inferior." },
    { rotulo: "Sinal de Phalen Positivo", texto: "Teste de Phalen e sinal de Tinel positivos à compressão do nervo mediano no punho acometido." }
  ],
  mental: [
    { rotulo: "Exame Mental Globalmente Preservado", texto: "Consciente, orientado no tempo e espaço, pensamento de curso e conteúdo preservados, sem alterações senso-perceptivas, humor eutímico, afeto congruente, juízo crítico mantido." },
    { rotulo: "Fácies Hipotímica / Humor Depressivo", texto: "Apresenta-se com fácies hipotímica, lentificação psicomotora moderada, postura cabisbaixa, discurso espontâneo porém escasso." },
    { rotulo: "Afeto Congruente / Sem Delírios", texto: "Contato visual mantido, sem ideação delirante ou desagregação do pensamento; inteligência clinicamente compatível com o nível sociocultural." },
    { rotulo: "Ansiedade / Inquietude Psicomotora", texto: "Ansiedade manifesta, inquietação motora leve, queixas de tensão constante, hipervigilância sem desorientação alopsíquica." },
    { rotulo: "Sem Ideação Suicida ou Psicose", texto: "Nega ideação de autoextermínio, planos suicidas ou sintomas psicóticos ativos; crítica do estado mantida." },
    { rotulo: "Insônia / Cansaço Relatado", texto: "Relato de sono não reparador com insônia intermediária, sem comprometimento mnêmico objetivo durante a avaliação." },
    { rotulo: "Labilidade Emocional / Choro Fácil", texto: "Labilidade afetiva observada durante o relato da rotina laboral, com episódios de choro incontido e angústia expressa." },
    { rotulo: "Atenção e Memória Preservadas", texto: "Atenção concentrada e memória de fixação e evocação preservadas nas provas clínicas rotineiras." }
  ],
  respiratorio: [
    { rotulo: "Murmúrio Vesicular Universalmente Audível", texto: "Aparelho Respiratório: Tórax simétrico, expansibilidade preservada bilateralmente. Murmúrio vesicular universalmente audível, sem ruídos adventícios. Eupneico em ar ambiente." },
    { rotulo: "Sibilos Dispersos / Broncoespasmo", texto: "Aparelho Respiratório: Murmúrio vesicular presente bilateralmente com sibilos expiratórios esparsos, sem tiragem intercostal." },
    { rotulo: "Sem Desconforto Respiratório", texto: "Padrão ventilatório calmo, sem esforço respiratório, sem cianose central ou periférica; saturação de O2 em ar ambiente satisfatória." }
  ],
  circulatorio: [
    { rotulo: "Bulhas Rítmicas Normofonéticas", texto: "Aparelho Circulatório: Ritmo cardíaco regular em 2 tempos, bulhas normofonéticas (BRNF) sem sopros audíveis. PA dentro dos limites de tolerabilidade." },
    { rotulo: "Sem Edema de MMII / Pulsos Palpáveis", texto: "Membros inferiores sem edema bilateral, pulsos periféricos (tibiais posteriores e pediosos) palpáveis e simétricos, panturrilhas livres e sem sinais de TVP." },
    { rotulo: "Perfusão Periférica Preservada", texto: "Boa perfusão tecidual periférica (tempo de enchimento capilar < 2 segundos), jugulares planas a 45 graus." }
  ],
  geral: [
    { rotulo: "Bom Estado Geral (BEG)", texto: "Exame Físico Geral: Bom estado geral (BEG), lúcido e orientado no tempo e espaço (LOTE), corado, hidratado, anictérico, acianótico, afebril ao toque." },
    { rotulo: "Fácies Atípica sem Sinais de Dor", texto: "Fácies atípica, cooperativo com o exame, sem atitude antálgica aparente ou sinais objetivos de desconforto físico agudo durante a perícia." },
    { rotulo: "Deambulação Livre e Sem Apoio", texto: "Locomoção livre, sem necessidade de muletas, bengala ou acompanhante para transferências e marcha." },
    { rotulo: "Sem Linfonodomegalias ou Lesões Cutâneas", texto: "Ausência de linfonodomegalias palpáveis cervicais, axilares ou inguinais. Pele e mucosas sem lesões ativas relevantes." }
  ],
  digestivo: [
    { rotulo: "Abdome Flácido Indolor s/ Visceromegalias", texto: "Aparelho Digestivo: Abdome plano, flácido, depressível, indolor à palpação superficial e profunda. Ruídos hidroaéreos normoativos, sem massas ou visceromegalias palpáveis." },
    { rotulo: "Sem Sinais de Irritação Peritoneal", texto: "Descompressão brusca indolor (sinal de Blumberg negativo); sinal de Murphy negativo; sem cicatrizes cirúrgicas anômalas." }
  ],
  neurologico: [
    { rotulo: "Pupilas Isocóricas / Pares Cranianos Normais", texto: "Sistema Nervoso: Pupilas isocóricas e fotorreagentes, motilidade ocular extrínseca preservada, sem paresias de pares cranianos." },
    { rotulo: "Equilíbrio e Coordenação Mantidos", texto: "Equilíbrio estático preservado (Romberg negativo); coordenação motora apendicular e teste index-nariz sem dismetria ou tremores de intenção." },
    { rotulo: "Reflexos Tendinosos Grau II Normoativos", texto: "Reflexos bicipital, tricipital, patelar e aquileu simétricos e normoativos (grau II/IV bilateralmente). Ausência de reflexos patológicos (Babinski negativo)." }
  ]
};

let _sistemaExameAtivo = "osteomuscular";

function renderizarSugestoesExameFisico(sistemaForcado, filtroTexto = "") {
  const container = $("agilExameFisicoSugestoesList");
  if (!container) return;

  let sistema = sistemaForcado || _sistemaExameAtivo || "osteomuscular";
  _sistemaExameAtivo = sistema;

  const badge = $("agilExameFisicoCategoriaBadge");
  const nomesMap = {
    osteomuscular: "Osteomuscular",
    mental: "Exame Mental",
    respiratorio: "Respiratório",
    circulatorio: "Circulatório",
    geral: "Geral",
    digestivo: "Digestivo",
    neurologico: "Neurológico"
  };
  if (badge) badge.textContent = nomesMap[sistema] || "Geral";

  qsa("#agilExameFisicoTabs .exam-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.sistema === sistema);
  });

  const lista = BASE_EXAMES_FISICOS[sistema] || BASE_EXAMES_FISICOS.osteomuscular;
  const q = String(filtroTexto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  const filtrados = lista.filter(item => {
    if (!q) return true;
    const hay = `${item.rotulo} ${item.texto}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return hay.includes(q);
  });

  if (!filtrados.length) {
    container.innerHTML = `<span style="font-size:11.5px;color:#94A3B8;padding:6px">Nenhum achado encontrado para o filtro digitado.</span>`;
    return;
  }

  container.innerHTML = filtrados.map(item => `
    <button type="button" class="exam-sug-item" onclick="inserirAchadoExame('${esc(item.texto)}')" title="${esc(item.texto)}">
      <span class="plus-icon">＋</span>
      <span>${esc(item.rotulo)}</span>
    </button>
  `).join("");
}

function selecionarTabExameFisico(sistema) {
  _sistemaExameAtivo = sistema;
  const filtroInput = $("agilFiltroExameFisico");
  renderizarSugestoesExameFisico(sistema, filtroInput ? filtroInput.value : "");
}

function filtrarSugestoesExameFisico(termo) {
  renderizarSugestoesExameFisico(_sistemaExameAtivo, termo);
}

function inserirAchadoExame(texto) {
  const el = $("agilExameFisicoDescricao");
  if (!el) return;
  const cur = el.value.trim();
  if (cur.includes(texto)) {
    toast("Este achado já está inserido no exame.");
    return;
  }
  const updated = cur ? `${cur}\n${texto}` : texto;
  el.value = updated;
  syncAgilField("exameFisicoDescricao", updated);
  el.classList.add("field-autofilled");
  setTimeout(() => el.classList.remove("field-autofilled"), 1200);
  toast(`Achado inserido: "${texto.slice(0, 32)}..."`);
  atualizarProgressoAgil();
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: HISTÓRICO PERICIAL PREGRESSO DO SERVIDOR
   ========================================================= */
window._ultimoAtendimentoHistorico = null;

async function verificarHistoricoPericiado(cpf) {
  if (!cpf) {
    $("historicoPacienteCard") && ($("historicoPacienteCard").style.display = "none");
    return;
  }
  const clean = cpf.replace(/\D/g, "");
  if (clean.length !== 11) {
    $("historicoPacienteCard") && ($("historicoPacienteCard").style.display = "none");
    return;
  }

  try {
    const fetchFn = (window.AmbientalAuth && typeof window.AmbientalAuth.authFetch === "function") 
      ? window.AmbientalAuth.authFetch 
      : fetch;
    const authHeaders = (window.AmbientalAuth && typeof window.AmbientalAuth.headers === "function") 
      ? window.AmbientalAuth.headers() 
      : { "Accept": "application/json" };
    const res = await fetchFn(`/api/atendimentos?q=${encodeURIComponent(clean)}`, {
      headers: authHeaders
    });
    if (!res.ok) return;
    const data = await res.json();
    const items = Array.isArray(data) ? data : (data.items || []);
    
    // Filtra para remover o atendimento atual
    const anteriores = items.filter(atd => {
      const atdId = atd.id || atd.atendimento || atd._id;
      return String(atdId) !== String(state.atendimento);
    });

    if (anteriores.length > 0) {
      anteriores.sort((a, b) => new Date(b.created_at || b.data_atendimento || 0) - new Date(a.created_at || a.data_atendimento || 0));
      const ultimo = anteriores[0];
      window._ultimoAtendimentoHistorico = ultimo;

      let diasAcumulados = 0;
      const umAnoAtras = new Date();
      umAnoAtras.setFullYear(umAnoAtras.getFullYear() - 1);
      anteriores.forEach(atd => {
        const payload = atd.payload || atd;
        const dtStr = atd.data_atendimento || atd.created_at || payload.dataAtendimento || payload.data_atendimento;
        const dt = dtStr ? new Date(dtStr) : null;
        if (!dt || dt >= umAnoAtras) {
          const d = parseInt(payload.diasConcedidos || payload.aux?.diasConcedidos || payload.diasSolicitados || payload.aux?.diasSolicitados || atd.dias || 0, 10);
          if (!isNaN(d) && d > 0) diasAcumulados += d;
        }
      });
      window._diasHistoricoAcumulado = diasAcumulados;

      const card = $("historicoPacienteCard");
      const dtUltimo = ultimo.data_atendimento || ultimo.created_at || "Data anterior";
      const cidUltimo = ultimo.cid || ultimo.payload?.cid || "Não informado";
      const cargoUltimo = ultimo.cargo || ultimo.payload?.cargo || "";

      if ($("histCardTitulo")) {
        $("histCardTitulo").textContent = `Histórico pericial localizado: Atendimento anterior com CID ${cidUltimo}`;
      }
      if ($("histCardDetalhes")) {
        $("histCardDetalhes").textContent = `Data: ${dtUltimo.slice(0, 10)} ${cargoUltimo ? `• Cargo: ${cargoUltimo}` : ""}${diasAcumulados > 0 ? ` • ${diasAcumulados} dias concedidos no último ano` : ""} • Clique para reaproveitar comorbidades/antecedentes crônicos.`;
      }
      if (card) card.style.display = "block";
    } else {
      window._diasHistoricoAcumulado = 0;
      if ($("historicoPacienteCard")) $("historicoPacienteCard").style.display = "none";
    }
    if (typeof verificarRegraJuntaMedica === "function") verificarRegraJuntaMedica();
  } catch (err) {
    console.warn("Falha ao buscar histórico de atendimentos:", err);
  }
}

function importarAntecedentesHistorico() {
  const atd = window._ultimoAtendimentoHistorico;
  if (!atd) {
    toast("Nenhum atendimento anterior selecionado.");
    return;
  }
  const payload = atd.payload || atd;
  let importados = 0;

  // Importar comorbidades / outras doenças
  const conds = payload.conditions || payload.condicoes || [];
  if (Array.isArray(conds) && conds.length > 0) {
    state.conditions = JSON.parse(JSON.stringify(conds));
    renderConditions();
    state.outrasDoencas = "Sim";
    setRadio("outrasDoencas", "Sim");
    setRadio("agilOutrasDoencas", "Sim");
    $("doencasPanel")?.classList.remove("hidden");
    $("agilDoencasPanel")?.classList.remove("hidden");
    importados += conds.length;
  }

  // Importar medicações contínuas se a lista atual estiver vazia
  const meds = payload.medications || payload.medicamentos || [];
  if (Array.isArray(meds) && meds.length > 0 && state.medications.length === 0) {
    state.medications = JSON.parse(JSON.stringify(meds));
    renderMedications();
    importados += meds.length;
  }

  // Importar histórico pregresso prévio
  const hist = payload.historicoPregresso || payload.aux?.historicoPregresso;
  if (hist && (!state.aux.historicoPregresso || state.aux.historicoPregresso === "Nega")) {
    state.aux.historicoPregresso = hist;
    state.historicoPregresso = hist;
    if ($("agilHistoricoPregresso")) $("agilHistoricoPregresso").value = hist;
    if ($("historicoPregresso")) $("historicoPregresso").value = hist;
    importados++;
  }

  autoSave();
  toast(`Histórico importado: ${importados} item(ns) crônico(s) reaproveitado(s).`);
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: DETECTOR DE COERÊNCIA PERICIAL (Quesitos x Parecer)
   ========================================================= */
function verificarCoerenciaPericial() {
  const agilBox = $("coerenciaParecerAlerta");
  const sec7Box = $("coerenciaParecerAlertaSec7");
  const sec8Box = $("coerenciaParecerAlertaSec8");

  const parecer = state.parecer || getRadio("parecer");
  const q1 = QuesitoService.getAnswer(0);
  const q2 = QuesitoService.getAnswer(1);
  const q3 = QuesitoService.getAnswer(2);
  const limitacao = state.limitacaoFuncional || getRadio("limitacaoFuncional") || getRadio("agilLimitacaoFuncional");
  const isRetroInv = Boolean(
    state.aux?.retroacaoInvalida
    || state.retroacaoInvalida
    || (typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(state.justificativa || state.aux?.justificativa || $("agilJustificativa")?.value || ""))
  );

  const inconsistencias = [];

  if (parecer === "CONTRÁRIO" && !isRetroInv) {
    if (q3 === "Sim") {
      inconsistencias.push("🚫 <strong>Contradição Grave:</strong> O <strong>Quesito 3</strong> afirma que a limitação IMPEDE as atividades do rol (<strong>Sim</strong>), mas o parecer pericial está como <strong>CONTRÁRIO</strong> (sem retroação). Atestar impedimento funcional e negar a licença gera vício de nulidade.");
    }
  } else if (parecer === "FAVORÁVEL" || isRetroInv) {
    if (q3 === "Não") {
      inconsistencias.push(
        isRetroInv
          ? "🚫 <strong>Incoerência em Retroação:</strong> Nos casos de retroação inválida (> 3 dias) com limitação clínica constatada, o <strong>Quesito 3</strong> deve ser <strong>Sim</strong> (impede o exercício das funções), mantendo-se o parecer CONTRÁRIO apenas pelo critério administrativo de prazo."
          : "🚫 <strong>Nulidade Técnica:</strong> O <strong>Quesito 3</strong> afirma que a limitação NÃO impede atividades (<strong>Não</strong>), mas o parecer é <strong>FAVORÁVEL</strong>. Sem impedimento funcional, a concessão é tecnicamente nula perante o DPME e e-SISLA."
      );
    }
    if (q1 === "Não") {
      inconsistencias.push("⚠️ <strong>Divergência:</strong> O <strong>Quesito 1</strong> afirma que NÃO há doença/sequela prévia (<strong>Não</strong>), incompatível com o quadro clínico.");
    }
    if (q2 === "Não") {
      inconsistencias.push("⚠️ <strong>Divergência:</strong> O <strong>Quesito 2</strong> afirma que a patologia NÃO gera limitações (<strong>Não</strong>), incompatível com o quadro clínico.");
    }
    if (limitacao === "Não") {
      inconsistencias.push("⚠️ <strong>Incoerência:</strong> Campo 'Limitação Funcional' está marcado como <strong>Não</strong>, divergindo das limitações constatadas.");
    }
  }

  const allAnswered = (q1 === "Sim" || q1 === "Não") && (q2 === "Sim" || q2 === "Não") && (q3 === "Sim" || q3 === "Não");
  const isError = inconsistencias.length > 0;
  const isHarmonized = allAnswered && !isError && !!parecer;

  let renderHtml = "";
  if (isError) {
    let botoesAcao = "";
    if (parecer === "FAVORÁVEL" || isRetroInv) {
      botoesAcao = `
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-outline" style="background:#fff;border-color:#F59E0B;color:#B45309;font-weight:700;font-size:11px;padding:4px 10px;cursor:pointer" onclick="aplicarAlinhamentoQuesitos('FAVORAVEL')">⚡ Alinhar Quesitos (Sim, Sim, Sim)</button>
          ${!isRetroInv ? `<button type="button" class="btn btn-outline" style="background:#fff;border-color:#CBD5E1;color:#475569;font-weight:600;font-size:11px;padding:4px 10px;cursor:pointer" onclick="aplicarAlinhamentoParecer('CONTRÁRIO')">⚡ Mudar Parecer para CONTRÁRIO</button>` : ""}
        </div>
      `;
    } else if (parecer === "CONTRÁRIO") {
      botoesAcao = `
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-outline" style="background:#fff;border-color:#F59E0B;color:#B45309;font-weight:700;font-size:11px;padding:4px 10px;cursor:pointer" onclick="aplicarAlinhamentoQuesitos('CONTRARIO')">⚡ Alinhar Quesitos com Contrário (Sim, Sim, Não)</button>
          <button type="button" class="btn btn-outline" style="background:#fff;border-color:#CBD5E1;color:#475569;font-weight:600;font-size:11px;padding:4px 10px;cursor:pointer" onclick="aplicarAlinhamentoParecer('FAVORÁVEL')">⚡ Mudar Parecer para FAVORÁVEL</button>
        </div>
      `;
    }
    renderHtml = `
      <div style="display:flex;align-items:flex-start;gap:10px">
        <span style="font-size:18px">🛡️</span>
        <div style="flex:1">
          <strong style="color:#B45309;font-size:12.5px;display:block;margin-bottom:3px">Aviso de Coerência Pericial DPME (Regras de Ouro e-SISLA):</strong>
          <div style="font-size:12px;color:#92400E;line-height:1.55">${inconsistencias.join("<br>")}</div>
          ${botoesAcao}
        </div>
      </div>
    `;
  } else if (isHarmonized) {
    renderHtml = `
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-size:18px">🛡️</span>
        <div>
          <strong style="color:#15803D;font-size:12px">Conformidade e-SISLA Garantida:</strong>
          <span style="font-size:12px;color:#166534">Quesitos (Q1:${q1}, Q2:${q2}, Q3:${q3}) e Parecer (${parecer}) em perfeita coerência jurídica pericial.</span>
        </div>
      </div>
    `;
  }

  [agilBox, sec7Box, sec8Box].forEach(box => {
    if (!box) return;
    if (box === agilBox) {
      box.style.display = "none";
      return;
    }
    if (isError) {
      box.innerHTML = renderHtml;
      box.style.display = "block";
      box.style.background = "#FFFBEB";
      box.style.border = "1.5px solid #FCD34D";
      box.style.color = "#92400E";
    } else if (isHarmonized) {
      box.innerHTML = renderHtml;
      box.style.display = "block";
      box.style.background = "#F0FDF4";
      box.style.border = "1.5px solid #BBF7D0";
      box.style.color = "#166534";
    } else {
      box.style.display = "none";
    }
  });
}

function aplicarAlinhamentoQuesitos(tipo) {
  const isRetroInv = Boolean(
    state.aux?.retroacaoInvalida
    || state.retroacaoInvalida
    || (typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(state.justificativa || state.aux?.justificativa || $("agilJustificativa")?.value || ""))
  );
  if (tipo === "FAVORAVEL" || isRetroInv) {
    QuesitoService.set(0, "Sim");
    QuesitoService.set(1, "Sim");
    QuesitoService.set(2, "Sim");
    state.limitacaoFuncional = "Sim";
    state.limitacaoRol = "Sim";
    setRadio("limitacaoFuncional", "Sim");
    setRadio("limitacaoRol", "Sim");
    setRadio("agilLimitacaoFuncional", "Sim");
    setRadio("agilLimitacaoRol", "Sim");
    toast("Quesitos alinhados (Q1: Sim, Q2: Sim, Q3: Sim).");
  } else {
    const isReadap = String(state.readaptado || state.aux?.readaptado || (typeof getRadio === 'function' ? (getRadio("readaptado") || getRadio("agilReadaptado")) : "") || "").trim().toLowerCase() === "sim";
    QuesitoService.set(0, "Sim");
    QuesitoService.set(1, isReadap ? "Sim" : "Não");
    QuesitoService.set(2, "Não");
    state.limitacaoFuncional = isReadap ? "Sim" : "Não";
    state.limitacaoRol = "Não";
    setRadio("limitacaoFuncional", isReadap ? "Sim" : "Não");
    setRadio("limitacaoRol", "Não");
    setRadio("agilLimitacaoFuncional", isReadap ? "Sim" : "Não");
    setRadio("agilLimitacaoRol", "Não");
    toast(`Quesitos alinhados para Parecer CONTRÁRIO (Q1: Sim, Q2: ${isReadap ? "Sim" : "Não"}, Q3: Não).`);
  }
  renderQuesitos();
  verificarCoerenciaPericial();
  atualizarProgressoAgil();
  autoSave();
}

function aplicarAlinhamentoParecer(novoParecer) {
  state.parecer = novoParecer;
  setRadio("parecer", novoParecer);
  if (state.aux) state.aux.parecer = novoParecer;
  if (novoParecer === "FAVORÁVEL") {
    const curLim = state.descLimitacao || state.aux?.descLimitacao || "";
    if (!curLim || isContraryLimitationText(curLim)) {
      const novaLim = (typeof gerarNarrativaLimitacoesMelhoriaContinua === "function") ? gerarNarrativaLimitacoesMelhoriaContinua(state, values()) : "";
      if (novaLim) {
        state.descLimitacao = novaLim;
        if (!state.aux) state.aux = {};
        state.aux.descLimitacao = novaLim;
        if ($("descLimitacao")) $("descLimitacao").value = novaLim;
        if ($("agilSintomasLimitacao")) $("agilSintomasLimitacao").value = novaLim;
      }
    }
  }
  verificarCoerenciaPericial();
  atualizarProgressoAgil();
  autoSave();
  toast(`Parecer alterado para ${novoParecer} para harmonizar com os quesitos.`);
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: MONITOR DE LIMITE DE CARACTERES E-SISLA (2.000 CARACTERES)
   ========================================================= */
const ESISLA_TEXT_FIELDS = [
  { id: "agilDoencaMotivo", max: 2000, label: "Queixa e Duração" },
  { id: "doencaMotivo", max: 2000, label: "Queixa e Duração" },
  { id: "agilHistoricoPregresso", max: 2000, label: "Antecedentes Mórbidos" },
  { id: "historicoPregresso", max: 2000, label: "Antecedentes Mórbidos" },
  { id: "obsDocumentos", max: 2000, label: "Atestado / Relatórios / Exames" },
  { id: "agilExameFisicoDescricao", max: 2000, label: "Exame Físico / Achados" },
  { id: "exameFisicoDescricao", max: 2000, label: "Exame Físico Geral" },
  { id: "alteracoesClinicasExames", max: 2000, label: "Alterações Clínicas / Exames" },
  { id: "agilSintomasLimitacao", max: 2000, label: "Sintomas e Limitações" },
  { id: "sintomasLimitacao", max: 2000, label: "Sintomas / Limitações" },
  { id: "descLimitacao", max: 2000, label: "Descrição da Limitação" },
  { id: "atividadesComprometidas", max: 2000, label: "Atividades Comprometidas" },
  { id: "agilJustificativa", max: 2000, label: "Justificativa Parecer Final" },
  { id: "justificativa", max: 2000, label: "Justificativa Parecer Final" }
];

function atualizarContadorEsisla(id) {
  const el = $(id);
  if (!el) return;
  const cfg = ESISLA_TEXT_FIELDS.find(f => f.id === id) || { max: 2000, label: "Campo" };
  const max = cfg.max || 2000;

  let counter = $(`counter_${id}`);
  if (!counter) {
    counter = document.createElement("div");
    counter.id = `counter_${id}`;
    counter.className = "esisla-char-counter";
    if (el.nextSibling) {
      el.parentNode.insertBefore(counter, el.nextSibling);
    } else {
      el.parentNode.appendChild(counter);
    }
  }

  const val = String(el.value || "");
  const chars = val.length;

  if (chars === 0) {
    counter.innerHTML = `<span style="color:#94A3B8;font-size:11px">0 / ${max.toLocaleString('pt-BR')} caracteres (limite e-SISLA)</span>`;
    counter.style.cssText = "display:flex;align-items:center;margin-top:4px;font-size:11px";
  } else if (chars <= 1700) {
    counter.innerHTML = `<span style="color:#059669;font-size:11px;font-weight:600">✓ ${chars.toLocaleString('pt-BR')} / ${max.toLocaleString('pt-BR')} carac. (e-SISLA)</span>`;
    counter.style.cssText = "display:flex;align-items:center;margin-top:4px;font-size:11px";
  } else if (chars <= max) {
    const restantes = max - chars;
    counter.innerHTML = `<span style="background:#FEF3C7;color:#D97706;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700">⚠️ ${chars.toLocaleString('pt-BR')} / ${max.toLocaleString('pt-BR')} carac. (restam ${restantes} carac. para o limite do e-SISLA)</span>`;
    counter.style.cssText = "display:flex;align-items:center;margin-top:4px;font-size:11px";
  } else {
    const excesso = chars - max;
    counter.innerHTML = `
      <span style="background:#FEE2E2;color:#DC2626;border:1px solid #FCA5A5;padding:3px 8px;border-radius:6px;font-size:11.5px;font-weight:800;display:inline-flex;align-items:center;gap:6px">
        🚫 ${chars.toLocaleString('pt-BR')} / ${max.toLocaleString('pt-BR')} carac. (EXCEDE EM +${excesso}! O e-SISLA rejeitará ou truncará no salvamento)
        <button type="button" class="btn btn-outline" style="font-size:10.5px;padding:2px 8px;background:#fff;color:#DC2626;border-color:#F87171;font-weight:700;border-radius:4px;cursor:pointer" onclick="ajustarLimiteEsisla('${id}', ${max})">✂️ Ajustar para ${max.toLocaleString('pt-BR')}</button>
      </span>
    `;
    counter.style.cssText = "display:flex;align-items:center;margin-top:4px;font-size:11px";
  }
}

function ajustarLimiteEsisla(id, max = 2000) {
  const el = $(id);
  if (!el || !el.value) return;
  const original = el.value;
  if (original.length <= max) return;

  let trimmed = original.slice(0, max);
  const lastPeriod = trimmed.lastIndexOf(".");
  if (lastPeriod > max - 150) {
    trimmed = trimmed.slice(0, lastPeriod + 1);
  } else {
    const lastSpace = trimmed.lastIndexOf(" ");
    if (lastSpace > max - 60) {
      trimmed = trimmed.slice(0, lastSpace);
    }
  }

  el.value = trimmed;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  if (typeof autoSave === "function") autoSave();
  atualizarContadorEsisla(id);
  toast(`Texto ajustado para caber no limite de ${max.toLocaleString('pt-BR')} caracteres do e-SISLA.`);
}

function atualizarTodosContadoresEsisla() {
  ESISLA_TEXT_FIELDS.forEach(f => {
    if ($(f.id)) atualizarContadorEsisla(f.id);
  });
}

function initEsislaCharCounters() {
  ESISLA_TEXT_FIELDS.forEach(f => {
    const el = $(f.id);
    if (el) {
      el.removeEventListener("input", el._esislaCharHandler);
      el._esislaCharHandler = () => atualizarContadorEsisla(f.id);
      el.addEventListener("input", el._esislaCharHandler);
      atualizarContadorEsisla(f.id);
    }
  });
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: ALERTA DE JUNTA MÉDICA (REGRA DOS 90 / 180 DIAS)
   ========================================================= */
function verificarRegraJuntaMedica() {
  const agilBox = $("juntaMedicaAlertaAgil");
  const sec8Box = $("juntaMedicaAlertaSec8");

  const diasAtuais = parseInt(state.aux?.diasConcedidos || state.aux?.diasSolicitados || $("agilDiasSolicitados")?.value || $("diasSolicitados")?.value || 0, 10) || 0;
  const diasAcumulados = window._diasHistoricoAcumulado || 0;
  const totalDias = diasAtuais + diasAcumulados;

  if (totalDias < 90) {
    if (agilBox) agilBox.style.display = "none";
    if (sec8Box) sec8Box.style.display = "none";
    return;
  }

  const is180 = totalDias >= 180;
  const headerIcon = is180 ? "🚨" : "🏛️";
  const title = is180 
    ? `ALERTA LEGAL DPME — Afastamento Acumulado Crítico (≥ 180 dias): ${totalDias} dias`
    : `DIRETRIZ DPME / LEI 10.261/68 — Afastamento Prolongado (≥ 90 dias): ${totalDias} dias`;
  const desc = is180
    ? `O servidor acumula <strong>${totalDias} dias</strong> de afastamento (${diasAtuais} dias neste atendimento + ${diasAcumulados} dias anteriores no último ano). O Estatuto dos Funcionários Públicos Civis de SP (Lei nº 10.261/68) e as normas do DPME prescrevem <u>avaliação por Junta Médica</u> para verificação de capacidade laborativa residual ou <strong>Readaptação Funcional</strong>.`
    : `O servidor acumula <strong>${totalDias} dias</strong> de afastamento (${diasAtuais} dias atuais + ${diasAcumulados} dias anteriores). Conforme normas periciais do DPME e Lei 10.261/68, afastamentos a partir de 90 dias recomendam avaliação por <strong>Junta Médica Pericial</strong> para fins de Readaptação Funcional.`;

  const htmlContent = `
    <div style="display:flex;align-items:flex-start;gap:10px">
      <span style="font-size:20px;line-height:1.2">${headerIcon}</span>
      <div style="flex:1">
        <strong style="color:${is180 ? '#991B1B' : '#1E3A8A'};font-size:13px;display:block;margin-bottom:3px">${title}</strong>
        <div style="font-size:12px;color:${is180 ? '#7F1D1D' : '#1E3A8A'};line-height:1.55">${desc}</div>
        <div style="margin-top:8px">
          <button type="button" class="btn btn-outline" style="background:#fff;color:${is180 ? '#991B1B' : '#1E3A8A'};border:1.5px solid ${is180 ? '#F87171' : '#93C5FD'};font-weight:700;font-size:11.5px;padding:5px 12px;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:6px" onclick="aplicarEncaminhamentoJuntaMedica(${totalDias})">
            📋 Aplicar Sugestão de Junta Médica na Justificativa e Capacidade
          </button>
        </div>
      </div>
    </div>
  `;

  const boxStyle = is180 
    ? "display:block;padding:12px 16px;background:#FEF2F2;border:1.5px solid #F87171;border-radius:12px;margin:12px 0;box-shadow:0 2px 8px rgba(220,38,38,0.06)"
    : "display:block;padding:12px 16px;background:#EFF6FF;border:1.5px solid #93C5FD;border-radius:12px;margin:12px 0;box-shadow:0 2px 8px rgba(37,99,235,0.06)";

  if (agilBox) {
    agilBox.innerHTML = htmlContent;
    agilBox.style.cssText = boxStyle;
  }
  if (sec8Box) {
    sec8Box.innerHTML = htmlContent;
    sec8Box.style.cssText = boxStyle;
  }
}

function aplicarEncaminhamentoJuntaMedica(totalDias) {
  state.capacidade = "Cabendo avaliação por Junta Médica para fins de readaptação funcional";
  setRadio("capacidade", state.capacidade);

  const textoJunta = `Em virtude do afastamento prolongado acumulado (${totalDias} dias) e da persistência de limitações funcionais para as atribuições do cargo, sugere-se convocação de Junta Médica Pericial para fins de verificação de capacidade laborativa residual e Readaptação Funcional, nos termos da Lei Estadual nº 10.261/68 e Resolução SGGD 25/2025.`;

  const justEl = $("agilJustificativa");
  const curJust = (justEl ? justEl.value : (state.aux?.justificativa || $("justificativa")?.value || "")).trim();

  let novaJust = "";
  if (!curJust) {
    novaJust = textoJunta;
  } else if (!curJust.includes("Junta Médica") && !curJust.includes("Readaptação Funcional")) {
    novaJust = `${curJust}\n\n[ENCAMINHAMENTO]: ${textoJunta}`;
  } else {
    novaJust = curJust;
  }

  if (justEl) {
    justEl.value = novaJust;
    syncAgilField("justificativa", novaJust);
  }
  if ($("justificativa")) {
    $("justificativa").value = novaJust;
  }
  if (!state.aux) state.aux = {};
  state.aux.justificativa = novaJust;
  state.justificativa = novaJust;

  atualizarTodosContadoresEsisla();
  verificarCoerenciaPericial();
  atualizarProgressoAgil();
  autoSave();

  toast(`Sugestão de Junta Médica / Readaptação (${totalDias} dias) aplicada com sucesso!`);
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: CHECKLIST INTERATIVO DE PENDÊNCIAS
   ========================================================= */
function atualizarProgressoAgil() {
  const badge = $("agilProgressoBadge");
  const icon = $("agilProgressoIcon");
  const txt = $("agilProgressoTexto");
  if (!badge || !txt) return;

  const checks = [
    { label: "Cargo", ok: !!state.aux?.cargo, id: "agilCargo" },
    { label: "Idade", ok: !!state.aux?.idade, id: "agilIdade" },
    { label: "Readaptado", ok: !!state.readaptado, id: "agilReadaptado_Nao" },
    { label: "Doença que motivou o afastamento", ok: !!state.aux?.doencaMotivo, id: "agilDoencaMotivo" },
    { label: "Sintomas e limitações referidos", ok: !!state.aux?.sintomasLimitacao, id: "agilSintomasLimitacao" },
    { label: "CID Principal", ok: !!state.cid, id: "agilCid" },
    { label: "Tipo de exame físico / mental", ok: !!state.exameFisicoTipo, id: "agilExameFisicoTipo" },
    {
      label: "Achados do Exame",
      ok: state.exameFisicoTipo === "Exame Mental" ? !!state.exameMentalResultado :
          state.exameFisicoTipo === "Aparelho Osteomuscular e Tecido Conjutivo" ? (Object.keys(state.osteomuscularRegioes || {}).length > 0 || state.osteomuscularResultado === "Normal") :
          state.exameFisicoTipo === "Outros" ? (!!state.outrosSubtipo && !!state.outrosResultado && !!(state.exameFisicoDescricao || $("agilExameFisicoDescricao")?.value?.trim())) :
          !!(state.exameFisicoDescricao || $("agilExameFisicoDescricao")?.value?.trim()),
      id: "agilExameFisicoDescricao"
    },
    { label: "Justificativa Parecer Final", ok: !!(state.aux?.justificativa || $("agilJustificativa")?.value?.trim()), id: "agilJustificativa" }
  ];

  const total = checks.length;
  const completed = checks.filter(c => c.ok).length;
  const pendentes = checks.filter(c => !c.ok);

  window._itensPendentesAgil = pendentes;

  if (completed === total) {
    badge.style.background = "#DCFCE7";
    badge.style.color = "#15803D";
    badge.style.borderColor = "#86EFAC";
    if (icon) icon.textContent = "✓";
    txt.textContent = "Pronto para finalizar (100%)";
  } else {
    badge.style.background = "#FEF3C7";
    badge.style.color = "#92400E";
    badge.style.borderColor = "#FCD34D";
    if (icon) icon.textContent = "⏳";
    txt.textContent = `${completed}/${total} itens preenchidos (${pendentes.length} pendente${pendentes.length > 1 ? "s" : ""})`;
  }

  atualizarMiniHUD();
}

function toggleProgressoDropdown() {
  const pendentes = window._itensPendentesAgil || [];
  if (pendentes.length === 0) {
    toast("Todos os campos obrigatórios estão preenchidos! Atendimento pronto para finalização.");
    return;
  }
  const lista = pendentes.map(p => `• ${p.label}`).join("\n");
  toast(`Itens pendentes no Modo Ágil:\n${lista}\n\nFocando no primeiro campo...`);
  const primeiro = pendentes[0];
  if (primeiro && $(primeiro.id)) {
    $(primeiro.id).scrollIntoView({ behavior: "smooth", block: "center" });
    try { $(primeiro.id).focus(); } catch (_) {}
  }
}

/* =========================================================
   PRODUTIVIDADE MÉDICA: MINI-HUD FLUTUANTE & ATALHOS DE TECLADO
   ========================================================= */
function atualizarMiniHUD() {
  const hud = $("stickyDoctorHUD");
  if (!hud) return;

  const pacName = state.aux?.nomePaciente || state.nomePaciente || "Servidor não informado";
  const cargoVal = state.aux?.cargo || state.cargo || "--";
  const cidVal = state.cid || state.aux?.cid || "--";
  const parecerVal = state.parecer || "Não definido";

  if ($("hudPaciente")) $("hudPaciente").innerHTML = `Servidor: <strong>${esc(pacName.slice(0, 26))}</strong>`;
  if ($("hudCargo")) $("hudCargo").textContent = `Cargo: ${cargoVal.slice(0, 18)}`;
  if ($("hudCid")) $("hudCid").textContent = `CID: ${cidVal}`;
  
  const hudPar = $("hudParecer");
  if (hudPar) {
    hudPar.textContent = `Parecer: ${parecerVal}`;
    hudPar.className = "hud-parecer " + (parecerVal === "FAVORÁVEL" ? "parecer-fav" : parecerVal === "CONTRÁRIO" ? "parecer-cont" : "");
  }
}

function finalizarAtendimentoHeader() {
  finalizeFromHeader();
}

window.addEventListener("scroll", () => {
  const hud = $("stickyDoctorHUD");
  if (!hud) return;
  if (window.scrollY > 220) {
    hud.style.display = "block";
    atualizarMiniHUD();
  } else {
    hud.style.display = "none";
  }
});
/* =========================================================
   3. DOCUMENTAÇÃO E ATENDIMENTO AO SERVIDOR:
   - COMPROVANTE DE COMPARECIMENTO À PERÍCIA MÉDICA
   - BOOKMARKLET INTELIGENTE DO E-SISLA (ADEUS F12)
   ========================================================= */

function formatarDataPorExtenso(dataStr) {
  if (!dataStr) dataStr = today();
  const partes = String(dataStr).slice(0, 10).split('-');
  if (partes.length === 3) {
    const dia = parseInt(partes[2], 10);
    const mesIdx = parseInt(partes[1], 10) - 1;
    const ano = partes[0];
    const meses = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    return `${dia} de ${meses[mesIdx] || 'janeiro'} de ${ano}`;
  }
  return dataStr;
}

function obterDadosComprovanteAtual() {
  syncState();
  const v = values();
  const cidPrincipal = state.aux?.cid || state.cid || $("cid")?.value || $("agilCid")?.value || "";
  const cidDescr = $("cidDescricao")?.textContent || $("descrCidx")?.value || "";
  const horaInicioVal = $("comprovanteHoraEntrada")?.value || state.aux?.horaAtd || v.horaInicio || timeNow();
  let horaSaidaVal = $("comprovanteHoraSaida")?.value;
  if (!horaSaidaVal && horaInicioVal) {
    const partes = horaInicioVal.split(":");
    if (partes.length === 2) {
      let minTotal = parseInt(partes[0], 10) * 60 + parseInt(partes[1], 10) + 40;
      const h = Math.floor(minTotal / 60) % 24;
      const m = minTotal % 60;
      horaSaidaVal = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
  }
  if (!horaSaidaVal) horaSaidaVal = timeNow();

  const dataPericiaVal = $("comprovanteDataPericia")?.value || state.aux?.dataAtd || v.dataAtendimento || today();
  const incluirCid = $("comprovanteIncluirCid")?.checked || false;
  const observacoes = $("comprovanteObs")?.value?.trim() || "";

  return {
    protocolo: state.atendimento || v.atendimento || "SEM-PROTOCOLO",
    nomeServidor: state.aux?.nomePaciente || state.nomePaciente || v.nomePaciente || "Servidor(a) não informado",
    cpfServidor: formatCPF(state.aux?.cpfPaciente || state.cpfPaciente || v.cpfPaciente || ""),
    cargo: state.aux?.cargo || state.cargo || v.cargo || "Servidor Público Estadual",
    dataPericia: dataPericiaVal,
    horaEntrada: horaInicioVal,
    horaSaida: horaSaidaVal,
    medicoPerito: state.medico || state.aux?.medicoResponsavel || v.medicoResponsavel || "Médico Perito Oficial",
    crmPerito: state.aux?.crmResponsavel || v.crmResponsavel || "",
    cid: cidPrincipal,
    cidDescricao: cidDescr,
    incluirCid: incluirCid,
    observacoes: observacoes
  };
}

function gerarHTMLComprovanteComparecimento(d) {
  const dataExtenso = formatarDataPorExtenso(d.dataPericia);
  const cidBloco = d.incluirCid && d.cid
    ? `<div style="margin-top:14px;padding:10px 14px;background:#EFF6FF;border:1px solid #93C5FD;border-radius:6px;font-size:10.5pt;color:#1E40AF">
         <strong>Diagnóstico informado a pedido expresso do(a) servidor(a) (Resoluções CFM nº 1.658/2002 e 1.851/2008):</strong><br>
         CID: <strong>${esc(d.cid)}</strong> ${d.cidDescricao ? `— ${esc(d.cidDescricao)}` : ''}
       </div>`
    : `<div style="margin-top:14px;padding:9px 12px;background:#F8FAFC;border-left:3px solid #0F3254;font-size:9.5pt;color:#475569;line-height:1.4">
         <strong>Cláusula de Sigilo Médico Pericial:</strong> Em cumprimento às Resoluções CFM nº 1.658/2002 e 1.851/2008 e ao Código de Ética Médica, o diagnóstico (CID) e dados clínicos detalhados são preservados sob sigilo profissional, sendo este documento suficiente e hábil para fins de justificativa funcional de comparecimento.
       </div>`;

  const obsBloco = d.observacoes
    ? `<div style="margin-top:12px;padding:8px 12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;font-size:10pt"><strong>Observações:</strong> ${esc(d.observacoes)}</div>`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Declaração de Comparecimento Pericial - ${esc(d.nomeServidor)}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 20mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #1E293B; background: #fff; margin: 0; padding: 12px; font-size: 11pt; line-height: 1.6; }
    .comprovante-wrapper { max-width: 190mm; margin: 0 auto; padding: 26px 30px; border: 2px solid #0F3254; border-radius: 8px; position: relative; }
    .header-box { text-align: center; border-bottom: 2px solid #0F3254; padding-bottom: 14px; margin-bottom: 20px; }
    .header-inst { font-size: 10pt; font-weight: 800; color: #0F3254; text-transform: uppercase; letter-spacing: 0.05em; margin: 0; }
    .header-sub { font-size: 8.5pt; color: #475569; margin: 2px 0 0; text-transform: uppercase; font-weight: 600; }
    .header-title { font-size: 14.5pt; font-weight: 900; color: #073F87; margin: 14px 0 4px; text-transform: uppercase; letter-spacing: 0.02em; }
    .header-meta { font-size: 9pt; color: #64748B; }
    .declaracao-texto { text-align: justify; font-size: 11pt; line-height: 1.7; margin: 18px 0; color: #0F172A; }
    .dados-card { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 14px 18px; margin: 18px 0; }
    .d-row { display: flex; margin-bottom: 8px; font-size: 10.5pt; }
    .d-row:last-child { margin-bottom: 0; }
    .d-label { width: 180px; font-weight: 700; color: #334155; flex-shrink: 0; }
    .d-val { color: #0F172A; font-weight: 600; flex: 1; }
    .data-local { text-align: right; margin: 30px 0 40px; font-size: 11pt; color: #334155; }
    .assinatura-box { text-align: center; margin-top: 35px; break-inside: avoid; }
    .assinatura-linha { width: 340px; margin: 0 auto 6px; border-top: 1.5px solid #0F172A; }
    .assinatura-nome { font-weight: 800; font-size: 11pt; color: #0F172A; }
    .assinatura-sub { font-size: 9.5pt; color: #475569; }
    .doc-footer { margin-top: 30px; padding-top: 10px; border-top: 1px dashed #CBD5E1; font-size: 8pt; color: #64748B; text-align: center; line-height: 1.4; }
    .no-print { margin-bottom: 16px; display: flex; justify-content: flex-end; gap: 10px; }
    .btn-print { background: #073F87; color: #fff; border: none; padding: 9px 20px; font-weight: 700; border-radius: 6px; cursor: pointer; font-size: 13px; }
    @media print {
      .no-print { display: none !important; }
      body { padding: 0; }
      .comprovante-wrapper { border: 1.5px solid #0F3254; padding: 20px; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">🖨️ Imprimir Agora</button>
    <button class="btn-print" style="background:#64748B" onclick="window.close()">✖ Fechar</button>
  </div>
  <div class="comprovante-wrapper">
    <div class="header-box">
      <div class="header-inst">GOVERNO DO ESTADO DE SÃO PAULO</div>
      <div class="header-sub">SECRETARIA DE GESTÃO E GOVERNO DIGITAL • DEPARTAMENTO DE PERÍCIAS MÉDICAS DO ESTADO (DPME)</div>
      <div class="header-title">DECLARAÇÃO DE COMPARECIMENTO À PERÍCIA MÉDICA</div>
      <div class="header-meta">Atendimento Pericial Nº: <strong>${esc(d.protocolo || "—")}</strong></div>
    </div>

    <div class="declaracao-texto">
      Declaramos, para os devidos fins de comprovação e justificativa funcional junto à unidade administrativa e/ou repartição de lotação de exercício, que o(a) servidor(a) público(a) abaixo qualificado(a) compareceu a esta Unidade Pericial Médica Oficial no dia e horários abaixo discriminados, a fim de submeter-se a avaliação médico-pericial oficial:
    </div>

    <div class="dados-card">
      <div class="d-row">
        <span class="d-label">Nome do(a) Servidor(a):</span>
        <span class="d-val">${esc(d.nomeServidor || "—")}</span>
      </div>
      <div class="d-row">
        <span class="d-label">CPF:</span>
        <span class="d-val">${esc(d.cpfServidor || "—")}</span>
      </div>
      <div class="d-row">
        <span class="d-label">Cargo / Função:</span>
        <span class="d-val">${esc(d.cargo || "—")}</span>
      </div>
      <div class="d-row">
        <span class="d-label">Data do Comparecimento:</span>
        <span class="d-val">${esc(formatDate(d.dataPericia) || today())}</span>
      </div>
      <div class="d-row">
        <span class="d-label">Horário de Permanência:</span>
        <span class="d-val">Entrada: <strong>${esc(d.horaEntrada || "—")}</strong> &nbsp;|&nbsp; Saída: <strong>${esc(d.horaSaida || "—")}</strong></span>
      </div>
      <div class="d-row">
        <span class="d-label">Finalidade:</span>
        <span class="d-val">Perícia Médica Oficial para fins de Licença para Tratamento de Saúde (LTS - Art. 191/193 da Lei Estadual nº 10.261/1968).</span>
      </div>
    </div>

    ${cidBloco}
    ${obsBloco}

    <div class="data-local">
      São Paulo, ${dataExtenso}.
    </div>

    <div class="assinatura-box">
      <div class="assinatura-linha"></div>
      <div class="assinatura-nome">Dr(a). ${esc(d.medicoPerito || "Médico(a) Perito(a)")}</div>
      <div class="assinatura-sub">Médico(a) Perito(a) Oficial ${d.crmPerito ? `— CRM: ${esc(d.crmPerito)}` : ''}</div>
    </div>

    <div class="doc-footer">
      <strong>Aviso Legal:</strong> Esta declaração atesta estritamente o comparecimento do(a) servidor(a) no período acima discriminado para realização do ato pericial. Não constitui decisão ou concessão de licença, cuja publicação é de competência do DPME em Diário Oficial do Estado (DOE).
    </div>
  </div>
</body>
</html>`;
}

function atualizarPreviewComprovante() {
  const d = obterDadosComprovanteAtual();
  const box = $("comprovanteLivePreview");
  if (!box) return;

  const dataExtenso = formatarDataPorExtenso(d.dataPericia);
  const cidAlert = d.incluirCid && d.cid
    ? `<div style="margin-top:12px;padding:8px 12px;background:#EFF6FF;border:1px solid #93C5FD;border-radius:6px;font-size:11px;color:#1E40AF">
         <strong>Diagnóstico informado a pedido expresso do(a) servidor(a):</strong> CID ${esc(d.cid)} ${d.cidDescricao ? `— ${esc(d.cidDescricao)}` : ''}
       </div>`
    : `<div style="margin-top:12px;padding:8px 10px;background:#F8FAFC;border-left:3px solid #0F3254;font-size:10.5px;color:#475569">
         <em>Sigilo Médico Pericial (Resoluções CFM nº 1.658/2002 e 1.851/2008): Diagnóstico preservado sob sigilo profissional.</em>
       </div>`;

  const obsAlert = d.observacoes ? `<div style="margin-top:8px;font-size:11px;color:#334155"><strong>Obs:</strong> ${esc(d.observacoes)}</div>` : '';

  box.innerHTML = `
    <div style="text-align:center;border-bottom:2px solid #0F3254;padding-bottom:10px;margin-bottom:14px">
      <div style="font-size:10px;font-weight:800;color:#0F3254;letter-spacing:0.04em">GOVERNO DO ESTADO DE SÃO PAULO • DPME</div>
      <div style="font-size:13px;font-weight:900;color:#073F87;margin:4px 0">DECLARAÇÃO DE COMPARECIMENTO À PERÍCIA MÉDICA</div>
      <div style="font-size:10px;color:#64748B">Atendimento Pericial Nº: <strong>${esc(d.protocolo)}</strong></div>
    </div>
    <p style="font-size:12px;line-height:1.5;margin:0 0 10px;text-align:justify">
      Declaramos que o(a) servidor(a) público(a) <strong>${esc(d.nomeServidor)}</strong>, CPF <strong>${esc(d.cpfServidor || 'não informado')}</strong>, cargo <strong>${esc(d.cargo)}</strong>, compareceu a esta Unidade Pericial Médica Oficial no dia <strong>${esc(formatDate(d.dataPericia))}</strong>, com permanência das <strong>${esc(d.horaEntrada)}</strong> às <strong>${esc(d.horaSaida)}</strong>, para fins de Perícia Médica Oficial (LTS - Art. 191/193 Lei 10.261/68).
    </p>
    ${cidAlert}
    ${obsAlert}
    <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:flex-end">
      <span style="font-size:11px;color:#475569">São Paulo, ${dataExtenso}.</span>
      <div style="text-align:center">
        <div style="width:200px;border-top:1px solid #1E293B;margin-bottom:4px"></div>
        <strong style="font-size:11px;display:block">${esc(d.medicoPerito)}</strong>
        <span style="font-size:9.5px;color:#64748B">Médico(a) Perito(a) ${d.crmPerito ? `CRM ${esc(d.crmPerito)}` : ''}</span>
      </div>
    </div>
  `;

  const cidBox = $("comprovanteCidBox");
  const cidTexto = $("comprovanteCidTexto");
  if (cidBox && cidTexto) {
    if (d.incluirCid) {
      cidBox.style.display = "block";
      cidTexto.textContent = d.cid ? `${d.cid} ${d.cidDescricao ? '— ' + d.cidDescricao : ''}` : '(Nenhum CID preenchido no atendimento)';
    } else {
      cidBox.style.display = "none";
    }
  }
}

function abrirModalComprovanteComparecimento() {
  syncState();
  const v = values();
  const horaInicio = state.aux?.horaAtd || v.horaInicio || timeNow();
  if ($("comprovanteHoraEntrada")) $("comprovanteHoraEntrada").value = horaInicio;

  // Calcular saída (+45min)
  let horaTermino = "";
  if (horaInicio) {
    const p = horaInicio.split(":");
    if (p.length === 2) {
      const minTot = parseInt(p[0], 10) * 60 + parseInt(p[1], 10) + 45;
      horaTermino = `${String(Math.floor(minTot / 60) % 24).padStart(2, "0")}:${String(minTot % 60).padStart(2, "0")}`;
    }
  }
  if (!horaTermino) horaTermino = timeNow();
  if ($("comprovanteHoraSaida")) $("comprovanteHoraSaida").value = horaTermino;

  if ($("comprovanteDataPericia")) $("comprovanteDataPericia").value = state.aux?.dataAtd || v.dataAtendimento || today();
  if ($("comprovanteIncluirCid")) $("comprovanteIncluirCid").checked = false;
  if ($("comprovanteObs")) $("comprovanteObs").value = "";

  atualizarPreviewComprovante();
  const m = $("modalComprovanteComparecimento");
  if (m) m.classList.add("show");
}

function imprimirComprovante() {
  const d = obterDadosComprovanteAtual();
  const html = gerarHTMLComprovanteComparecimento(d);
  const w = window.open("", "_blank");
  if (!w) {
    toast("O navegador bloqueou a janela de impressão. Permita pop-ups.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
}

function copiarTextoComprovante() {
  const d = obterDadosComprovanteAtual();
  const dataExtenso = formatarDataPorExtenso(d.dataPericia);
  const cidTexto = d.incluirCid && d.cid
    ? `Diagnóstico informado a pedido expresso do(a) servidor(a): CID ${d.cid}${d.cidDescricao ? ' — ' + d.cidDescricao : ''}\n`
    : `Cláusula de Sigilo Médico Pericial (Resoluções CFM nº 1.658/2002 e 1.851/2008): O diagnóstico é preservado sob sigilo profissional.\n`;

  const texto = `DECLARAÇÃO DE COMPARECIMENTO À PERÍCIA MÉDICA
Governo do Estado de São Paulo — DPME / Ambiental Saúde
Atendimento Nº: ${d.protocolo}

Declaramos, para os devidos fins de comprovação e justificativa funcional junto à repartição de trabalho, que o(a) servidor(a) público(a) ${d.nomeServidor}, portador(a) do CPF ${d.cpfServidor || 'não informado'}, ocupante do cargo de ${d.cargo}, compareceu a esta Unidade Pericial Médica Oficial no dia ${formatDate(d.dataPericia)}, com horário de permanência das ${d.horaEntrada} às ${d.horaSaida}, a fim de submeter-se a Exame Médico-Pericial Oficial para fins de Licença para Tratamento de Saúde (LTS - Art. 191/193 da Lei nº 10.261/1968).

${cidTexto}${d.observacoes ? 'Observações: ' + d.observacoes + '\n' : ''}
São Paulo, ${dataExtenso}.

_____________________________________________
Dr(a). ${d.medicoPerito}
Médico(a) Perito(a) Oficial ${d.crmPerito ? '— CRM: ' + d.crmPerito : ''}
`;

  navigator.clipboard.writeText(texto).then(() => {
    toast("Declaração copiada para a área de transferência com sucesso!");
  }).catch(() => {
    const ta = document.createElement("textarea");
    ta.value = texto;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Declaração copiada com sucesso!");
  });
}

function gerarCodigoBookmarkletUniversal() {
  const scriptBody = `(function(){
  function findDoc(){
    if(document.querySelector('textarea[name="voMedico.parRlCat"]')||document.getElementById('blocoGeral')||document.querySelector('input[name="fl_d_prev"]'))return document;
    for(var i=0;i<window.frames.length;i++){
      try{var d=window.frames[i].document;if(d&&(d.querySelector('textarea[name="voMedico.parRlCat"]')||d.getElementById('blocoGeral')||d.querySelector('input[name="fl_d_prev"]')))return d;}catch(_){}
    }
    var ifrs=document.querySelectorAll('iframe,frame');
    for(var j=0;j<ifrs.length;j++){
      try{var idoc=ifrs[j].contentDocument||ifrs[j].contentWindow.document;if(idoc&&(idoc.querySelector('textarea[name="voMedico.parRlCat"]')||idoc.getElementById('blocoGeral')||idoc.querySelector('input[name="fl_d_prev"]')))return idoc;}catch(_){}
    }
    return document;
  }
  function sanitizeText(v,max){if(!v)return '';var s=String(v);if(max&&s.length>max)return s.slice(0,max);return s;}
  function preencherEsislaComDados(data){
    var doc=findDoc();var win=doc.defaultView||window;
    var campos=data.campos_esisla||data||{};
    function trigger(el){if(!el)return;try{el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));el.dispatchEvent(new Event('blur',{bubbles:true}));}catch(_){}}
    function setInput(sel,val){if(val===undefined||val===null||val==='')return;var el=(typeof sel==='string'&&sel.startsWith('#'))?doc.getElementById(sel.slice(1)):doc.querySelector(sel);if(!el&&typeof sel==='string'&&!sel.startsWith('#')&&!sel.includes('[')){el=doc.getElementById(sel)||doc.querySelector('[name="'+sel+'"]');}if(el){if(el.hasAttribute('disabled'))el.removeAttribute('disabled');el.disabled=false;el.value=val;trigger(el);}}
    function setRadio(name,val,id){if(!val)return;var el=id?doc.getElementById(id):null;if(!el)el=doc.querySelector('input[type="radio"][name="'+name+'"][value="'+val+'"]');if(el){el.checked=true;try{el.click();}catch(_){}el.checked=true;trigger(el);}}
    function setCheckbox(name,id,checked){var el=id?doc.getElementById(id):null;if(!el)el=doc.querySelector('input[type="checkbox"][name="'+name+'"]');if(el){var sc=!!checked&&checked!=='0'&&checked!==0;if(el.checked!==sc){try{el.click();}catch(_){el.checked=sc;}}el.checked=sc;trigger(el);}}
    setInput('textarea[name="voMedico.parRlCat"]',sanitizeText(campos['voMedico.parRlCat'],2000));
    setInput('textarea[name="voMedico.parRlAp"]',sanitizeText(campos['voMedico.parRlAp'],2000));
    setInput('textarea[name="voMedico.parRlHda"]',sanitizeText(campos['voMedico.parRlHda'],2500));
    // CRM do assistente não é preenchido para evitar colar o CRM da perita
    setInput('input[name="voResult.strNomeMedico"]',sanitizeText(campos['voResult.strNomeMedico'],60));
    var sis=(campos['voMedico.lgPressArterialMax']||campos['lgPressArterialMax']||'').toString().replace(/\\D/g,'').slice(0,3);
    var dia=(campos['voMedico.lgPressArterialMin']||campos['lgPressArterialMin']||'').toString().replace(/\\D/g,'').slice(0,3);
    var pul=(campos['voMedico.lgPulsacao']||campos['lgPulsacao']||'').toString().replace(/\\D/g,'').slice(0,3);
    setInput('input[name="voMedico.lgPressArterialMax"]',sis);setInput('input[name="lgPressArterialMax"]',sis);setInput('#sistolicaPressao',sis);
    setInput('input[name="voMedico.lgPressArterialMin"]',dia);setInput('input[name="lgPressArterialMin"]',dia);setInput('#diastolicaPressao',dia);
    setInput('input[name="voMedico.lgPulsacao"]',pul);setInput('input[name="lgPulsacao"]',pul);setInput('#pulsoPressao',pul);
    var alt=campos['voMedico.lgAltura']||campos['lgAltura']||'';
    if(alt&&alt!=='00'&&alt!=='0'){alt=String(alt).trim().replace(/[^\\d,\\.]/g,'');if(alt.includes('.'))alt=alt.replace('.',',');else if(!alt.includes(',')&&alt.length>=3)alt=alt.slice(0,1)+','+alt.slice(1,3);alt=alt.slice(0,4);}else{alt='00';}
    var pesoRaw=(campos['voMedico.lgPeso']||campos['lgPeso']||'').toString().trim();
    var peso='00';
    if(pesoRaw&&pesoRaw!=='00'&&pesoRaw!=='0'){var fP=parseFloat(pesoRaw.replace(',','.'));if(!isNaN(fP)&&fP>0){if(fP>=300&&fP<=2500)fP=fP/10;if(fP<=250)peso=String(Math.round(fP));}}
    setInput('input[name="voMedico.lgAltura"]',alt||'00');setInput('input[name="lgAltura"]',alt||'00');setInput('#alturaBiotipo',alt||'00');
    setInput('input[name="voMedico.lgPeso"]',peso||'00');setInput('input[name="lgPeso"]',peso||'00');setInput('#pesoBiotipo',peso||'00');
    if(typeof win.TextoIMC==='function'){try{win.TextoIMC();}catch(_){}}
    if(typeof win.calcularIMC==='function'){try{win.calcularIMC();}catch(_){}}
    var cbs=[{n:'voMedico.parEdtcspf',id:'idParEdtcspf'},{n:'voMedico.parEdAc',id:'idParEdAc'},{n:'voMedico.parEdAr',id:'idParEdAr'},{n:'voMedico.parEdAHp',id:'idParEdAHp'},{n:'voMedico.parEdAd',id:'idParEdAd'},{n:'voMedico.parEdAgu',id:'idParEdAgu'},{n:'voMedico.parEdAoal',id:'idParEdAoal'},{n:'voMedico.parEdAe',id:'idParEdAe'},{n:'voMedico.parEdSn',id:'idParEdSn'},{n:'voMedico.parEdOs',id:'idParEdOs'},{n:'voMedico.parEdEm',id:'idParEdEm'},{n:'voMedico.parEdOutro',id:'idParEdOutro'}];
    var temAlgum=false;cbs.forEach(function(item){var chk=!!(campos[item.n]||campos[item.id]);setCheckbox(item.n,item.id,chk);if(chk){temAlgum=true;}});
    if(temAlgum&&typeof win.exameApresentado==='function'){try{win.exameApresentado();}catch(_){}}
    var exApres=doc.getElementById('idExameApres')||doc.querySelector('textarea[name="voMedico.parRlExApres"]');
    if(exApres){exApres.removeAttribute('disabled');exApres.disabled=false;}
    setInput('textarea[name="voMedico.parRlExApres"]',sanitizeText(campos['voMedico.parRlExApres'],2500));setInput('#idExameApres',sanitizeText(campos['voMedico.parRlExApres'],2500));
    setInput('textarea[name="voMedico.parRlReqExComp"]',sanitizeText(campos['voMedico.parRlReqExComp'],2500));
    var q1=campos['fl_d_prev']||'N';var q2=campos['fl_limit']||'N';var q3=campos['fl_imped']||'N';
    setRadio('fl_d_prev',q1,q1==='S'?'idFl_d_prevS':'idFl_d_prevN');if(typeof win.limpaCamposQuesitos==='function'){try{win.limpaCamposQuesitos(q1);}catch(_){}}
    setRadio('fl_limit',q2,q2==='S'?'idFl_limitS':'idFl_limitN');if(typeof win.limpaCamposQuesitos==='function'){try{win.limpaCamposQuesitos(q2);}catch(_){}}
    setRadio('fl_imped',q3,q3==='S'?'idFl_impedS':'idFl_impedN');if(typeof win.limpaCamposQuesitos==='function'){try{win.limpaCamposQuesitos(q3);}catch(_){}}
    var parecerVal=campos['voResult.voParecerFinal.flPfinal']||'F';
    function setParecerFinal(val) {
      var isFav = (val === 'F' || val === 'FAVORÁVEL' || val === 'Favorável');
      var targetVal = isFav ? 'F' : 'C';
      var targetId = isFav ? 'decPericialF' : 'decPericialC';
      var otherId = isFav ? 'decPericialC' : 'decPericialF';
      var targetName = 'voResult.voParecerFinal.flPfinal';
      function findInput(idPref, vPref, isFavFlag) {
        var el = doc.getElementById(idPref);
        if (!el) el = doc.getElementById(isFavFlag ? 'flPfinalF' : 'flPfinalC');
        if (!el) el = doc.getElementById(isFavFlag ? 'idFlPfinalF' : 'idFlPfinalC');
        if (!el) el = doc.querySelector('input[name="' + targetName + '"][value="' + vPref + '"]');
        if (!el) el = doc.querySelector('input[name*="flPfinal"][value="' + vPref + '"]');
        if (!el) el = doc.querySelector('input[name*="decPericial"][value="' + vPref + '"]');
        if (!el) {
          var labels = doc.querySelectorAll('label, span, td, b, font');
          var searchWord = isFavFlag ? 'Favor' : 'Contr';
          for (var k = 0; k < labels.length; k++) {
            var txt = (labels[k].textContent || '').trim();
            if (txt.indexOf(searchWord) !== -1) {
              var inp = labels[k].querySelector('input') || 
                        (labels[k].htmlFor ? doc.getElementById(labels[k].htmlFor) : null) ||
                        labels[k].previousElementSibling ||
                        labels[k].nextElementSibling;
              if (inp && (inp.tagName === 'INPUT' || (inp = inp.querySelector('input')))) {
                el = inp;
                break;
              }
            }
          }
        }
        return el;
      }
      var targetEl = findInput(targetId, targetVal, isFav);
      var otherEl = findInput(otherId, isFav ? 'C' : 'F', !isFav);
      if (otherEl) { otherEl.checked = false; trigger(otherEl); }
      if (targetEl) {
        if (targetEl.hasAttribute('disabled')) targetEl.removeAttribute('disabled');
        targetEl.disabled = false;
        if (!targetEl.checked) { try { targetEl.click(); } catch(_) {} }
        targetEl.checked = true;
        trigger(targetEl);
      }
      if (typeof win.mudaSituacao === 'function') { try { win.mudaSituacao(); } catch(_) {} }
      if (typeof win.escondeCampos === 'function') { try { win.escondeCampos(targetVal); } catch(_) {} }
      if (targetEl) { targetEl.checked = true; trigger(targetEl); }
      if (otherEl) { otherEl.checked = false; }
      var bFav = doc.getElementById('blocoFavoravel');
      var bJust = doc.getElementById('blocoJustificativa');
      if (isFav) {
        if (bFav) bFav.style.display = 'block';
        if (bJust && campos['voMedico.parRlComp']) bJust.style.display = 'block';
      } else {
        if (bFav) bFav.style.display = 'none';
        if (bJust) bJust.style.display = 'block';
      }
    }
    setParecerFinal(parecerVal);
    var diasSol=(campos['voResult.voParecerFinal.qtDiasPm']||'').toString().replace(/\\D/g,'').slice(0,3);
    var dtIniSol=sanitizeText(campos['voResult.voParecerFinal.dtIniPm'],10);
    setInput('input[name="voResult.voParecerFinal.qtDiasPm"]',diasSol);setInput('#qtDiasPm',diasSol);
    setInput('input[name="voResult.voParecerFinal.dtIniPm"]',dtIniSol);
    if(typeof win.preenchePeriodo2==='function'){try{win.preenchePeriodo2();}catch(_){}}
    var cid1=sanitizeText(campos['cdCidPm']||campos['voResult.voParecerFinal.cdCidPm'],5);
    var descrCid1=sanitizeText(campos['nmCidPm']||campos['voResult.voParecerFinal.nmCidPm'],65);
    setInput('input[name="cdCidPm"]',cid1);setInput('input[name="voResult.voParecerFinal.cdCidPm"]',cid1);setInput('#cdCidPm',cid1);
    var elNmCid1=doc.getElementById('nmCidPm')||doc.querySelector('input[name="nmCidPm"]')||doc.querySelector('input[name="voResult.voParecerFinal.nmCidPm"]');
    if(elNmCid1){elNmCid1.removeAttribute('disabled');elNmCid1.disabled=false;elNmCid1.value=descrCid1;trigger(elNmCid1);}
    setInput('#descrCidx',descrCid1);
    if(cid1&&typeof win.carregaAjaxCid==='function'){try{win.carregaAjaxCid('cdCidPm','nmCidPm');}catch(_){}}
    var cid2=sanitizeText(campos['cdCid2Pm']||campos['voResult.voParecerFinal.cdCid2Pm'],5);
    var descrCid2=sanitizeText(campos['voResult.voParecerFinal.nmCidPm2']||campos['voResult.voParecerFinal.nmCid2Pm']||campos['nmCidPm2'],65);
    setInput('input[name="cdCid2Pm"]',cid2);setInput('input[name="voResult.voParecerFinal.cdCid2Pm"]',cid2);setInput('#cdCid2Pm',cid2);
    var elNmCid2=doc.getElementById('nmCid2Pm')||doc.querySelector('input[name="voResult.voParecerFinal.nmCidPm2"]')||doc.querySelector('input[name="voResult.voParecerFinal.nmCid2Pm"]');
    if(elNmCid2){elNmCid2.removeAttribute('disabled');elNmCid2.disabled=false;elNmCid2.value=descrCid2;trigger(elNmCid2);}
    setInput('#descrCid2x',descrCid2);
    if(cid2&&typeof win.carregaAjaxCid==='function'){try{win.carregaAjaxCid('cdCid2Pm','nmCid2Pm');}catch(_){}}
    setInput('textarea[name="voMedico.parRlComp"]',sanitizeText(campos['voMedico.parRlComp'],2000));
    var bg=doc.getElementById('blocoGeral')||doc.querySelector('fieldset');if(bg)bg.scrollIntoView({behavior:'smooth',block:'start'});
    mostrarToastEsisla("✅ e-SISLA: Laudo preenchido com sucesso! Confira todos os campos antes de concluir.");
  }
  function mostrarToastEsisla(msg){
    var old=document.getElementById('esislaFloatingToast');if(old)old.remove();
    var t=document.createElement('div');t.id='esislaFloatingToast';
    t.style.cssText='position:fixed;top:20px;right:20px;z-index:999999;background:#065F46;color:#fff;padding:16px 22px;border-radius:12px;font-family:sans-serif;font-size:14px;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,0.3);max-width:420px;line-height:1.4;border:2px solid #34D399;transition:opacity 0.4s;';
    t.textContent=msg;document.body.appendChild(t);
    setTimeout(function(){t.style.opacity='0';setTimeout(function(){if(t.parentNode)t.parentNode.removeChild(t);},400);},6000);
  }
  function abrirModalColagemEsisla(callback){
    var old=document.getElementById('esislaPasteOverlay');if(old)old.remove();
    var overlay=document.createElement('div');overlay.id='esislaPasteOverlay';
    overlay.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(15,23,42,0.7);z-index:999998;display:flex;align-items:center;justify-content:center;padding:16px;font-family:sans-serif;backdrop-filter:blur(3px);';
    overlay.innerHTML='<div style="background:#fff;border-radius:16px;padding:24px;width:100%;max-width:520px;box-shadow:0 20px 40px rgba(0,0,0,0.25);border:1px solid #CBD5E1;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><strong style="font-size:16px;color:#0F172A;display:flex;align-items:center;gap:8px;">⚡ Preencher e-SISLA</strong><button id="btnFecharEsislaOverlay" style="border:none;background:#F1F5F9;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:bold;color:#475569;">✕</button></div><p style="font-size:13px;color:#475569;margin-bottom:14px;line-height:1.4;">Cole abaixo o laudo copiado no sistema <strong>Ambiental</strong> (Ctrl + V) e clique em Preencher:</p><textarea id="txtEsislaPaste" placeholder="Aperte Ctrl + V aqui..." style="width:100%;height:130px;padding:10px;border:1.5px solid #CBD5E1;border-radius:8px;font-family:monospace;font-size:11px;box-sizing:border-box;resize:vertical;outline:none;"></textarea><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;"><button id="btnCancelarEsislaPaste" style="padding:9px 16px;border:1px solid #CBD5E1;background:#fff;border-radius:8px;font-size:13px;font-weight:600;color:#475569;cursor:pointer;">Cancelar</button><button id="btnExecutarEsislaPaste" style="padding:9px 20px;background:#059669;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(5,150,105,0.3);">⚡ Preencher Campos</button></div></div>';
    document.body.appendChild(overlay);
    var ta=document.getElementById('txtEsislaPaste');ta.focus();
    function fechar(){if(overlay.parentNode)overlay.parentNode.removeChild(overlay);}
    document.getElementById('btnFecharEsislaOverlay').onclick=fechar;
    document.getElementById('btnCancelarEsislaPaste').onclick=fechar;
    function processar(){
      var val=ta.value.trim();if(!val){alert('Por favor, cole os dados do laudo antes de continuar.');return;}
      try{var obj=JSON.parse(val);fechar();callback(obj);}
      catch(e){
        var match=val.match(/var\\s+data\\s*=\\s*(\\{[\\s\\S]*?\\});/);
        if(match){try{var objFromScript=JSON.parse(match[1]);fechar();callback(objFromScript);return;}catch(_){}}
        alert('Formato não reconhecido. Certifique-se de copiar o laudo no sistema Ambiental.');
      }
    }
    document.getElementById('btnExecutarEsislaPaste').onclick=processar;
    ta.onkeydown=function(e){if(e.key==='Enter'&&e.ctrlKey)processar();};
  }
  if(navigator.clipboard&&navigator.clipboard.readText){
    navigator.clipboard.readText().then(function(clipText){
      if(clipText&&(clipText.indexOf('campos_esisla')!==-1||clipText.indexOf('voMedico')!==-1||clipText.indexOf('fl_d_prev')!==-1)){
        try{var parsed=JSON.parse(clipText);preencherEsislaComDados(parsed);return;}catch(_){}
      }
      abrirModalColagemEsisla(preencherEsislaComDados);
    }).catch(function(){abrirModalColagemEsisla(preencherEsislaComDados);});
  }else{
    abrirModalColagemEsisla(preencherEsislaComDados);
  }
})();`;
  return 'javascript:' + encodeURIComponent(scriptBody.replace(/\s+/g, ' '));
}

function abrirModalBookmarkletAtendimento() {
  const link = $("linkBookmarkletAtendimento");
  if (link) {
    link.href = gerarCodigoBookmarkletUniversal();
  }
  const m = $("modalBookmarkletAtendimento");
  if (m) m.classList.add("show");
}

function copiarCodigoBookmarklet() {
  const url = gerarCodigoBookmarkletUniversal();
  navigator.clipboard.writeText(url).then(() => {
    toast("Código do Favorito copiado! No navegador, crie um novo favorito e cole na URL.");
  }).catch(() => {
    const ta = document.createElement("textarea");
    ta.value = url;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Código do Favorito copiado com sucesso!");
  });
}

function detectarSistemaExameFisico(st, aux, texto, cidCode) {
  const exTipo = String(
    st?.exameFisicoTipo || aux?.exameFisicoTipo ||
    st?.agilExameFisicoTipo || aux?.agilExameFisicoTipo ||
    st?.exame_fisico_tipo || aux?.exame_fisico_tipo ||
    ''
  ).trim().toLowerCase();

  const outrosSub = String(
    st?.outrosSubtipo || aux?.outrosSubtipo ||
    st?.areaExameClinico || aux?.areaExameClinico ||
    st?.outros_subtipo || aux?.outros_subtipo ||
    st?.area_exame_clinico || aux?.area_exame_clinico ||
    ''
  ).trim().toLowerCase();

  const exDesc = String(
    st?.exameFisicoDescricao || aux?.exameFisicoDescricao ||
    st?.agilExameFisicoDescricao || aux?.agilExameFisicoDescricao ||
    ''
  ).trim().toLowerCase();

  // 1. Acompanhante sempre usa 'Outros'
  const cUpper = String(cidCode || st?.cid || aux?.cid || '').trim().toUpperCase();
  const isAcomp = cUpper.startsWith('Z76') || Boolean(st?.isAcompanhante || aux?.isAcompanhante);
  if (isAcomp) return 'outro';

  // 2. Precedência Máxima: Seleção principal do médico em "Tipo de exame físico / mental" (exTipo)
  if (exTipo === 'exame mental' || (exTipo.includes('mental') && !exTipo.includes('físic') && !exTipo.includes('fisic'))) {
    return 'em';
  }
  if (exTipo.includes('osteomuscular') || exTipo.includes('conjutivo') || exTipo.includes('conjuntivo') || exTipo.includes('ortop')) {
    return 'aoal';
  }
  if (exTipo.includes('circulat') || exTipo.includes('cardio')) return 'ac';
  if (exTipo.includes('respirat') || exTipo.includes('pulmon')) return 'ar';
  if (exTipo.includes('pele') || exTipo.includes('fânero') || exTipo.includes('fanero') || exTipo.includes('subcut') || exTipo.includes('dermat')) return 'tcspf';
  if (exTipo.includes('digest') || exTipo.includes('gastr')) return 'ad';
  if (exTipo.includes('genit') || exTipo.includes('urin') || exTipo.includes('renal')) return 'agu';
  if (exTipo.includes('hemolin') || exTipo.includes('hemat')) return 'ahp';
  if (exTipo.includes('endocrin') || exTipo.includes('metabol') || exTipo.includes('diabet')) return 'ae';
  if (exTipo.includes('nervoso') || exTipo.includes('neurol')) return 'sn';
  if (exTipo.includes('sentidos') || exTipo.includes('oftalm') || exTipo.includes('otol')) return 'os';

  // 3. Subtipos selecionados quando a opção "Outros" foi detalhada pelo médico (chips das 12 áreas clínicas)
  if (outrosSub.includes('osteomuscular') || outrosSub.includes('ortop') || outrosSub.includes('conjutivo') || outrosSub.includes('conjuntivo')) return 'aoal';
  if (outrosSub.includes('mental') || outrosSub.includes('psiqui')) return 'em';
  if (outrosSub.includes('circulat') || outrosSub.includes('cardio')) return 'ac';
  if (outrosSub.includes('respirat') || outrosSub.includes('pulmon')) return 'ar';
  if (outrosSub.includes('pele') || outrosSub.includes('fânero') || outrosSub.includes('fanero') || outrosSub.includes('subcut') || outrosSub.includes('dermat')) return 'tcspf';
  if (outrosSub.includes('digest') || outrosSub.includes('gastr')) return 'ad';
  if (outrosSub.includes('genit') || outrosSub.includes('urin') || outrosSub.includes('renal')) return 'agu';
  if (outrosSub.includes('hemolin') || outrosSub.includes('hemat')) return 'ahp';
  if (outrosSub.includes('endocrin') || outrosSub.includes('metabol') || outrosSub.includes('diabet')) return 'ae';
  if (outrosSub.includes('nervoso') || outrosSub.includes('neurol')) return 'sn';
  if (outrosSub.includes('sentidos') || outrosSub.includes('oftalm') || outrosSub.includes('otol')) return 'os';

  // 4. Verificação pelo conteúdo do texto clínico registrado (exame físico padrão / achados)
  const exameFisicoTexto = (String(texto || '').match(/\(\*\)\s*Exame Físico Geral:?\s*\n\s*([\s\S]*?)(?=\n\s*(?:Descrição das Alterações|Descri[çc][ãa]o das Altera[çc][õo]es|\(\*\)Descrição da\(s\) Limitação|\(\*\)Parecer Médico|Limitação|$))/i) || [])[1] || exDesc || '';
  const efLower = exameFisicoTexto.toLowerCase();
  const exameFisicoLinha1 = (exameFisicoTexto.match(/^[^\n\r]+/i) || [])[0]?.toLowerCase() || '';

  if (exameFisicoLinha1.includes('osteomuscular') || exameFisicoLinha1.includes('conjutivo') || exameFisicoLinha1.includes('conjuntivo')) return 'aoal';
  if (exameFisicoLinha1.startsWith('exame mental') || efLower.startsWith('exame mental')) return 'em';
  if ((exameFisicoLinha1.includes('circulat') || efLower.includes('circulat')) && !efLower.includes('bom do estado geral') && !efLower.includes('ap.respirat')) return 'ac';
  if ((exameFisicoLinha1.includes('respirat') || efLower.includes('respirat')) && !efLower.includes('bom do estado geral') && !efLower.includes('cardio')) return 'ar';
  if (exameFisicoLinha1.includes('pele') || exameFisicoLinha1.includes('subcut') || efLower.includes('pele') || efLower.includes('subcut')) return 'tcspf';
  if (exameFisicoLinha1.includes('digest') || efLower.includes('digest')) return 'ad';
  if (exameFisicoLinha1.includes('genit') || efLower.includes('genit')) return 'agu';
  if (exameFisicoLinha1.includes('hemolin') || efLower.includes('hemolin')) return 'ahp';
  if (exameFisicoLinha1.includes('endocrin') || efLower.includes('endocrin')) return 'ae';
  if (exameFisicoLinha1.includes('nervoso') || efLower.includes('nervoso')) return 'sn';
  if (exameFisicoLinha1.includes('sentidos') || efLower.includes('sentidos')) return 'os';

  // Achados semiológicos específicos
  if (/(?:las[eèé]gue|paravertebral|flexo[-\s]?extens|mobilidade ativa|amplitude articular|dor [aà] palpa[çc]|tendinite|bursite|epicondil|coluna lombar|coluna cervical|joelho|ombro|cotovelo|punho|quadril|tornozelo|mmii|mmss|for[çc]a motriz|grau v)/i.test(efLower)) {
    return 'aoal';
  }
  if (/(?:humor|afeto|ansiedade|pensamento ruminante|depressiv|psicomotor|labilidade|insight|suicida|delir|alucin|f[aá]cies entristecida|hipot[íi]mic)/i.test(efLower)) {
    return 'em';
  }
  if (/(?:murm[uú]rio vesicular|mv\+|ru[íi]dos advent[íi]cios|estertores|sibilos|roncos|dispneia)/i.test(efLower)) {
    return 'ar';
  }
  if (/(?:bulhas r[íi]tmicas|rcr em 2t|bnf|sopros)/i.test(efLower)) {
    return 'ac';
  }
  if (/(?:les[ãa]o cut[âa]nea|eritema|prurido|m[aá]cula|p[aá]pula|cicatriz cir[úu]rgica|ferida operat[óo]ria)/i.test(efLower)) {
    return 'tcspf';
  }

  // 5. Fallback inteligente baseado no código CID-10
  if (cUpper) {
    if (cUpper.startsWith('F')) return 'em';
    if (cUpper.startsWith('M') || cUpper.startsWith('S') || cUpper.startsWith('T')) return 'aoal';
    if (cUpper.startsWith('I')) return 'ac';
    if (cUpper.startsWith('J')) return 'ar';
    if (cUpper.startsWith('L')) return 'tcspf';
    if (cUpper.startsWith('K')) return 'ad';
    if (cUpper.startsWith('N')) return 'agu';
    if (cUpper.startsWith('D5') || cUpper.startsWith('D6') || cUpper.startsWith('D7')) return 'ahp';
    if (cUpper.startsWith('E')) return 'ae';
    if (cUpper.startsWith('G')) return 'sn';
    if (cUpper.startsWith('H')) return 'os';
  }

  return 'outro';
}

function cleanQueixaDuracao(text, atdDate) {
  if (!text) return '';
  let t = String(text);

  // Remover vazamento de strings de dicionários Python (ex: [{'dosagem': ...}])
  t = t.replace(/\[\s*\{[\s\S]*?\}\s*\]|\{\s*'(?:dosagem|frequência|frequencia|medicamento|nome|observação|observacao)'[\s\S]*?\}/gi, "");

  // Remove fragmentos órfãos de posologia/medicação sem nome de fármaco (ex.: ". (controle pressórico) e Ácido Acetilsalicílico 100 mg...")
  t = t.replace(/(?:^|[.!?]\s*)(?:1|[2-9]|\d+)\s+comprimidos?\s+[^.!?]*\./gi, ".");
  t = t.replace(/(?:^|[.!?]\s*)(?:em caso de dor\s+)?forte\s*\([^)]*\)\.?/gi, ".");
  t = t.replace(/([.!?]\s*)\([^)]+\)\s+e\s+[^.!?]+?\([^)]+\)\./gi, "$1");

  const atd = String(atdDate || state?.aux?.dataAtd || $("dataAtd")?.value || today()).trim();
  const atdBr = typeof formatDate === "function" ? formatDate(atd) : "";
  const todayStr = typeof today === "function" ? today() : "";
  const todayBr = typeof formatDate === "function" ? formatDate(todayStr) : "";

  // If there's an artifact start date matching attendance date or today, remove it
  [atdBr, atd, todayBr, todayStr].filter(Boolean).forEach(dt => {
    const escaped = dt.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const rxArtifact = new RegExp(`,?\\s*sendo\\s+que\\s+iniciou-se\\s+seu\\s+tratamento\\s+em\\s+` + escaped, 'gi');
    t = t.replace(rxArtifact, '');
    const rxArtifact2 = new RegExp(`,?\\s*iniciou-se\\s+seu\\s+tratamento\\s+em\\s+` + escaped, 'gi');
    t = t.replace(rxArtifact2, '');
  });

  const intro = /(?:[Rr]efere\s+in[íi]cio\s+d[eo]\s+tratamento\s+(?:em|no\s+dia|desde|a\s+partir\s+de|h[áa])\s+[^,.;\n]+)/;
  const introDirect = /(?:[Ii]n[íi]cio\s+d[eo]\s+tratamento\s+(?:em|no\s+dia|desde|a\s+partir\s+de)\s+[^,.;\n]+)/;
  [intro, introDirect].forEach(rx => {
    t = t.replace(new RegExp('[\\.\\;]\\s*' + rx.source + '[\\.\\;]', 'gi'), '.');
    t = t.replace(new RegExp('[\\.\\;]\\s*' + rx.source + ',\\s*', 'gi'), '. ');
    t = t.replace(new RegExp(',\\s*' + rx.source + '(?=,)', 'gi'), '');
    t = t.replace(new RegExp(',\\s*' + rx.source + '[\\.\\;]', 'gi'), '.');
    t = t.replace(new RegExp('^\\s*' + rx.source + '[\\.,]?\\s*', 'gi'), '');
    t = t.replace(new RegExp('\\b' + rx.source, 'gi'), '');
  });
  // 1. Elimina repetições de "Servidor(a), não readaptado(a), de X anos, relatou não ser readaptado(a)"
  t = t.replace(/\b(Servidor|Servidora),\s*não\s+readaptad([oa]),\s*de\s+(\d+\s+anos),?\s*(?:relatou\s+não\s+ser\s+readaptad[oa],?|\(?\s*não\s+readaptad[oa]\s*\)?,?)?\s*/gi, "$1 de $3, relatou não ser readaptad$2, ");
  t = t.replace(/\b(Servidor|Servidora),\s*relatou\s+não\s+ser\s+readaptad([oa]),\s*de\s+(\d+\s+anos),?\s*/gi, "$1 de $3, relatou não ser readaptad$2, ");

  // 2. Se houver "Servidor(a) de X anos" seguido de repetições de [não readaptado / relatou não ser readaptado]
  t = t.replace(/\b(Servidor|Servidora)\s+de\s+(\d+\s+anos)(?:,?\s*(?:\(?\s*não\s+readaptad([oa])\s*\)?|relatou\s+não\s+ser\s+readaptad([oa])))+/gi, function(m, serv, anos) {
    const suff = serv.toLowerCase() === 'servidora' ? 'a' : 'o';
    return `${serv} de ${anos}, relatou não ser readaptad${suff}`;
  });

  // 2b. Concordância de gênero de readaptação com Servidor/Servidora
  t = t.replace(/(\bServidor\b[^\.\n\r]*?\brelatou\s+(?:não\s+)?ser\s+)readaptada\b/gi, "$1readaptado");
  t = t.replace(/(\bServidora\b[^\.\n\r]*?\brelatou\s+(?:não\s+)?ser\s+)readaptado\b/gi, "$1readaptada");

  // 3. Normaliza cargo e tempo: "relatou não ser readaptado(a), é [cargo] há [tempo]"
  t = t.replace(/(\b(?:Servidor|Servidora)\s+de\s+\d+\s+anos,\s*relatou\s+não\s+ser\s+readaptad[oa]),?\s*(?:,\s*)?([A-ZÁ-Úa-zà-ú\s\d/]+?\s+há\s+\d+\s+(?:anos|meses|dias))/gi, function(m, servBlock, cargoTempo) {
    let ct = String(cargoTempo || '').trim();
    if (ct.toLowerCase().startsWith('é ') || ct.toLowerCase().startsWith('e ')) {
      ct = ct.slice(2).trim();
    }
    return `${servBlock}, é ${ct}`;
  });

  // 4. Limpa qualquer duplicação de 'é é' ou 'é, é'
  t = t.replace(/\bé\s+é\b/gi, "é");
  t = t.replace(/,?\s*é\s*,\s*é\b/gi, ", é");

  // 5. Remove parênteses artificiais em "(Não relatou...)", "(Não readaptado)" e "(e não realiza...)"
  t = t.replace(/\(\s*n[ãa]o\s+readaptad([oa])\s*\)/gi, "não readaptad$1");
  t = t.replace(/\(\s*(Não relatou troca de alteração de dosagem da medicação\.?)\s*\)/gi, "$1");
  t = t.replace(/\(\s*e\s+não\s+realiza\s+(psicoterapia|fisioterapia)\.?\s*\)/gi, "e não realiza $1.");
  t = t.replace(/,\s*[Il],\s*\(?n[ãa]o\s+readaptad([oa])\)?\s*nvestigador\b/gi, ", relatou não ser readaptad$1, é Investigador");
  t = t.replace(/,\s*[Il],\s*nvestigador\b/gi, ", é Investigador");
  t = t.replace(/\b[Il],\s*\(?n[ãa]o\s+readaptad([oa])\)?\s*nvestigador\b/gi, "relatou não ser readaptad$1, é Investigador");
  t = t.replace(/,\s*[Il],\s*(?=(?:não\s+readaptad[oa]|investigador|[a-zà-ú]))/gi, ", ");

  // 6. Elimina prefixos anômalos e redundâncias: "Queixa-se de A periciada refere que", "Queixa-se de Relata que", etc.
  t = t.replace(/\b(?:Queixa-se\s+de|Refere|Relata\s+que)\s+((?:[Aa]\s+periciada|[Oo]\s+periciado|[Aa]\s+servidora|[Oo]\s+servidor)\s+(?:refere|relata|informa|apresenta|menciona|descreve|acompanha)\b)/gi, "$1");
  t = t.replace(/\bQueixa-se\s+de\s+([Aa]\s+periciada|[Oo]\s+periciado|[Aa]\s+servidora|[Oo]\s+servidor)\b/gi, "$1");
  t = t.replace(/\bQueixa-se de\s+[Rr]elata(?:r|ndo)?\s+que\b/gi, "Relata que");
  t = t.replace(/\bQueixa-se de\s+[Rr]efere(?:\s+que)?\b/gi, "Refere que");
  t = t.replace(/\bQueixa-se de\s+[Ii]nforma(?:\s+que)?\b/gi, "Informa que");
  t = t.replace(/\bQueixa-se de\s+[Qq]ueixa-se de\b/gi, "Queixa-se de");
  t = t.replace(/\bQueixa-se de\s+[Aa]presenta\b/gi, "Apresenta");

  // 6b. Corrige estrutura colada em "com queixa de periciando submetido a [procedimento] apresenta [achados]"
  t = t.replace(/\bcom\s+queixa\s+de\s+(?:o\s+|a\s+)?(?:periciand[oa]|periciad[oa]|servidor[a]?|paciente)\s+submetid[oa]\s+a\s+([^,.]+?)\s+(?:que\s+)?apresenta(?:ndo)?\s+([^.,;]+)/gi, "com queixa de $2 no pós-operatório de $1");
  t = t.replace(/\bcom\s+queixa\s+de\s+(?:o\s+|a\s+)?(?:periciand[oa]|periciad[oa]|servidor[a]?|paciente)\s+(?:apresenta(?:ndo)?|relata(?:ndo)?|refere|com)\s+/gi, "com queixa de ");

  // 7. Unifica início de tratamento/acompanhamento quebrado por ponto final indevido
  t = t.replace(/([\w\)])\.\s*[Dd]esde\s+(\d{4})\b/gi, "$1 desde $2");
  t = t.replace(/([\w\)])\.\s*[Dd]esde\s+(\d{1,2}\/\d{1,2}\/\d{4})/gi, "$1, desde $2");
  t = t.replace(/([\w\)])\s+desde\s+(\d{1,2}\/\d{1,2}\/\d{4})/gi, "$1, desde $2");
  t = t.replace(/(com\s+queixa\s+de\s+[^.]*?\b(?:in[íi]cio\s+da\s+gesta[çc][ãa]o|gesta[çc][ãa]o|sangramento\s+uterino|acidente\s+de\s+tr[âa]nsito|contus[ãa]o|entorse|fratura|p[óo]s-operat[óo]rio\s+de\s+(?:vasectomia|blefaroplastia))[^.]*?),\s*desde\s+\d{4}(?=\s*\.)/gi, "$1");
  t = t.replace(/,\s*,+/g, ",");

  // 8. Normalização de perícia de Acompanhante (CID Z76.3 / dependente enfermo)
  t = t.replace(/,\s*com\s+queixa\s+de\s+[Aa]companhamento\s+de\s+pessoa\s+doente,?\s*/gi, ", para acompanhamento de familiar enfermo, ");
  t = t.replace(/,\s*com\s+queixa\s+de\s+[Aa]companhante\b,?\s*/gi, ", para acompanhamento de familiar enfermo, ");
  if (/\b(?:acompanha\s+a\s+filha|familiar\s+enfermo|pessoa\s+doente|dependente)\b/i.test(t)) {
    t = t.replace(/\bNegou\s+uso\s+de\s+medica[çc][õo]es\./gi, /servidora/i.test(t) ? "A servidora negou uso de medicações próprias de uso contínuo." : "O servidor negou uso de medicações próprias de uso contínuo.");
  }

  // 9. Concordância de gênero do cargo quando a periciada for mulher ("Servidora")
  if (/\bServidora\b/i.test(t)) {
    t = t.replace(/\bé\s+(?:PEB|Peb)\s+([IVXLCDM]+)\b/gi, "é Professora de Educação Básica $1");
    t = t.replace(/\bé\s+(?:PEB|Peb)\b/gi, "é Professora de Educação Básica");
    t = t.replace(/\bé\s+Supervisor\s+Educacional\b/gi, "é Supervisora Educacional");
    t = t.replace(/\bé\s+Supervisor\b/gi, "é Supervisora");
    t = t.replace(/\bé\s+Coordenador\s+Pedag[óo]gico\b/gi, "é Coordenadora Pedagógica");
    t = t.replace(/\bé\s+Orientador\s+Educacional\b/gi, "é Orientadora Educacional");
    t = t.replace(/\bé\s+T[ée]cnico\s+(?:de|em)\s+Enfermagem\b/gi, "é Técnica de Enfermagem");
    t = t.replace(/\bé\s+T[ée]cnico\s+em\s+Administra[çc][ãa]o\b/gi, "é Técnica em Administração");
    t = t.replace(/\bé\s+T[ée]cnico\s+de\b/gi, "é Técnica de");
    t = t.replace(/\bé\s+T[ée]cnico\s+em\b/gi, "é Técnica em");
    t = t.replace(/\bé\s+T[ée]cnico\b/gi, "é Técnica");
    t = t.replace(/\bé\s+Professor\s+(?:de\s+)?Educa[çc][ãa]o\s+B[áa]sica(?:\s+([IVXLCDM]+))?\b/gi, "é Professora de Educação Básica $1");
    t = t.replace(/\bé\s+Professor\s+de\s+Ensino\s+Fundamental\s+e\s+M[ée]dio\b/gi, "é Professora de Ensino Fundamental e Médio");
    t = t.replace(/\bé\s+Professor\b/gi, "é Professora");
    t = t.replace(/\bé\s+Enfermeiro\b/gi, "é Enfermeira");
    t = t.replace(/\bé\s+M[ée]dico\b/gi, "é Médica");
    t = t.replace(/\bé\s+Psic[óo]logo\b/gi, "é Psicóloga");
    t = t.replace(/\bé\s+Diretor\b/gi, "é Diretora");
    t = t.replace(/\bé\s+Coordenador\b/gi, "é Coordenadora");
    t = t.replace(/\bé\s+Inspetor\b/gi, "é Inspetora");
    t = t.replace(/\bé\s+Investigador\b/gi, "é Investigadora");
    t = t.replace(/\bé\s+Escriv[ãa]o\b/gi, "é Escrivã");
    t = t.replace(/\bé\s+Assistente\s+T[ée]cnico\b/gi, "é Assistente Técnica");
    t = t.replace(/\bé\s+Auxiliar\s+T[ée]cnico\b/gi, "é Auxiliar Técnica");
    t = t.replace(/\bé\s+Oficial\s+Administrativo\b/gi, "é Oficial Administrativa");
  } else {
    t = t.replace(/\bé\s+(?:PEB|Peb)\s+([IVXLCDM]+)\b/gi, "é Professor de Educação Básica $1");
    t = t.replace(/\bé\s+(?:PEB|Peb)\b/gi, "é Professor de Educação Básica");
  }

  // Preposição em "Professor(a) Educação Básica" -> "Professor(a) de Educação Básica"
  t = t.replace(/\bé\s+(Professora?)\s+Educa[çc][ãa]o\s+B[áa]sica(?:\s+([IVXLCDM]+))?\b/gi, "é $1 de Educação Básica $2");

  // Concordância nominal e ortografia clínica em Queixa e Duração
  t = t.replace(/\baltera[çc][ãa]o\s+([a-zà-ú]+ais)\b/gi, "alterações $1");
  t = t.replace(/\baltera[çc][ãa]o\s+press[óo]rico\b/gi, "alteração pressórica");
  t = t.replace(/\bmenos\s+valia\b/gi, "menos-valia");
  t = t.replace(/\bdor\s+de\s+edema\b/gi, "dor e edema");
  t = t.replace(/\bp[áa]lpebrais\b/gi, "palpebrais");
  t = t.replace(/\bp[áa]lpebral\b/gi, "palpebral");
  t = t.replace(/\bdor\s+em\s+lombar\b/gi, "dor em região lombar");
  t = t.replace(/\bdevido\s+c[âa]ncer\b/gi, "devido a câncer");
  t = t.replace(/\bdevido\s+neoplasia\b/gi, "devido a neoplasia");
  t = t.replace(/\bimuno\s+biol[óo]gic([oa]s?)\b/gi, "imunobiológic$1");
  t = t.replace(/\bpembrulizumab([e]?)\b/gi, "pembrolizumab$1");
  t = t.replace(/\bmal\s+estar\b/gi, "mal-estar");
  t = t.replace(/\bbem\s+estar\b/gi, "bem-estar");

  // Normalização de "Periciando(a) apresenta" e frases formais de limitação vazadas na Queixa e Duração
  t = t.replace(/([\.\;]\s*)(?:[Oo]\s+|[Aa]\s+)?Periciand[oa]\s+apresenta\b/gi, "$1Refere");
  t = t.replace(/Refere\s+([^.]+)\.\s*Apresenta\s+limita[çc][ãa]o\s+funcional\s+tempor[áa]ria\s+para\s+([^,]+),\s*em\s+decorr[êe]ncia\s+de\s+([^,.]+?)(?:\s+ap[óo]s\s+[^,.]+)?(?:,\s*comprometendo\s+[^.]+)?\./gi, "Refere $1, $3, com limitação para $2.");
  t = t.replace(/([\.\;]\s*)Apresenta\s+limita[çc][ãa]o\s+funcional\s+tempor[áa]ria\s+para\s+([^,]+),\s*em\s+decorr[êe]ncia\s+de\s+([^,.]+?)(?:\s+ap[óo]s\s+[^,.]+)?(?:,\s*comprometendo\s+[^.]+)?\./gi, "$1Refere $3, com limitação para $2.");

  t = t.replace(/([\.\;]\s*)Apresenta\s+(dor\s+e\s+edema|dor|edema)\s+em\s+([^.]+)\./gi, function(m, punct, achado, local, offset) {
    const prefixText = t.slice(0, offset).toLowerCase();
    if (prefixText.includes(String(local || "").trim().toLowerCase())) {
      return `${punct}Refere ${achado} no local afetado.`;
    }
    return `${punct}Refere ${achado} em ${String(local || "").trim()}.`;
  });

  // Deduplicação de sintomas repetidos entre "com queixa de [X]." e "Refere [Y]."
  t = t.replace(/(com\s+queixa\s+de\s+[^.]+\.)(\s*Refere\s+)([^.]+)\./gi, function(m, queixaPart, referePrefix, sintomasPart) {
    const rawItems = sintomasPart.split(/,\s*|\s+e\s+/).map(x => x.trim()).filter(Boolean);
    if (rawItems.length >= 4) {
      const qLow = queixaPart.toLowerCase();
      const filtered = rawItems.filter(it => !(it.length >= 4 && qLow.includes(it.toLowerCase())));
      if (filtered.length >= 3 && filtered.length < rawItems.length) {
        const joined = filtered.slice(0, -1).join(", ") + " e " + filtered[filtered.length - 1];
        return `${queixaPart}${referePrefix}${joined}.`;
      }
    }
    return m;
  });

  // Deduplicação de sintomas repetidos ou sinônimos no mesmo parágrafo
  if (/dor\s+na\s+regi[ãa]o\s+cervical|cervicalgia/i.test(t) && /dor\s+(?:em|no)\s+ouvido/i.test(t)) {
    t = t.replace(/,\s*cervicalgia,\s*dor\s+em\s+ouvido\b/gi, "");
  }
  if (/taquicardia/i.test(t)) {
    t = t.replace(/(\btaquicardia\b[^.]+?),\s*taquicardia\b/gi, "$1");
  }
  if (/dorm[êe]ncia\s+nas\s+m[ãa]os\s+e\s+bra[çc]os/i.test(t)) {
    t = t.replace(/,\s*parestesia\s+em\s+m[ãa]os\s+e\s+bra[çc]os\b/gi, "");
  }
  if (/dor\s+difusa\s+pelo\s+corpo/i.test(t)) {
    t = t.replace(/,\s*dor\s+generalizada\b/gi, "");
  }

  // 10. Concordância de tempo de serviço singular ("há 1 anos" -> "há 1 ano")
  t = t.replace(/\bh[áa]\s+1\s+anos\b/gi, "há 1 ano");
  t = t.replace(/\bh[áa]\s+1\s+meses\b/gi, "há 1 mês");
  t = t.replace(/\bh[áa]\s+1\s+dias\b/gi, "há 1 dia");

  // 11. Normaliza posologias aglutinadas (ex.: "10 mgdia" -> "10 mg/dia")
  t = t.replace(/\b(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|ml|gotas?|comp(?:rimidos?)?|c[áa]ps(?:ulas?)?)dia\b/gi, "$1 $2/dia");
  t = t.replace(/\b(mg|g|mcg|ml)dia\b/gi, "$1/dia");
  t = t.replace(/\b(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|ml)(?:\/)?(noite|m[eê]s|semana)\b/gi, "$1 $2/$3");

  // 12. Limpa barras soltas em dosagens (ex.: "1 g/", "50 mg/") sem tocar em posologia diária como /dia
  t = t.replace(/\b(\d+(?:[.,]\d+)?\s*(?:g|mg|mcg|ml))\s*\/(?=\s*(?:,|[.]|\(|\bse\s+dor\b|\bpara\b|\bsob\b|$))/gi, "$1");
  t = t.replace(/\b(\d+(?:[.,]\d+)?\s*(?:g|mg|mcg|ml))\s*\/(?=\s*$)/gi, "$1");

  // 13. Ajustes de dosagem:
  // Consolidação de múltiplas medicações sem dosagem ("Em uso de A, não informado sua dosagem, B, não informado sua dosagem..." -> "Em uso de A, B, e não foram informadas suas dosagens.")
  t = t.replace(/([Ee]m uso de\s+)([^.]+?)\./g, function(match, prefix, content) {
    const uninformedPat = /,?\s*n[ãa]o\s+informad[oa]\s+sua\s+dosagem\b/gi;
    const matches = content.match(uninformedPat);
    if (matches && matches.length >= 2) {
      const hasOtherDose = /\b\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|ml)\b/i.test(content);
      if (!hasOtherDose) {
        const cleaned = content.replace(uninformedPat, "");
        const rawItems = cleaned.split(/[,e]\s+/).map(x => x.trim()).filter(Boolean);
        const items = rawItems.map(x => x.length > 1 ? x.charAt(0).toUpperCase() + x.slice(1) : x.toUpperCase());
        let medsList = "";
        if (items.length >= 2) {
          medsList = items.slice(0, -1).join(", ") + " e " + items[items.length - 1];
        } else if (items.length === 1) {
          medsList = items[0];
        } else {
          medsList = cleaned.trim();
        }
        return `${prefix}${medsList}, e não foram informadas suas dosagens.`;
      } else {
        let cleaned = content.replace(uninformedPat, "");
        cleaned = cleaned.replace(/\s*,\s*/g, ", ").replace(/,\s*e\b/g, " e").replace(/\b(e\s+)+/g, "e ").replace(/\s{2,}/g, " ").replace(/^[, ]+|[, ]+$/g, "");
        return `${prefix}${cleaned}, e não foram informadas suas dosagens.`;
      }
    }
    return match;
  });

  // Duplicação "não informado sua dosagem Não informada" e placeholders como "Não especificada"
  t = t.replace(/\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\s+[Nn][ãa]o\s+(?:informad[oa]|especificad[oa])\.?/gi, "não informada sua dosagem.");
  t = t.replace(/\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\s+[Nn][ãa]o\s+(?:informad[oa]|especificad[oa])\b/gi, "não informada sua dosagem");
  t = t.replace(/,?\s*\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\s+(lavagem\s+nasal(?:\s+com\s+soro\s+fisiol[óo]gico)?)\b/gi, " ($1)");
  t = t.replace(/(\b(?:Soro\s+fisiol[óo]gico|solu[çc][ãa]o\s+fisiol[óo]gica|Nebacetin|pomada|creme|col[íi]rio|spray\s+nasal)\b[^.,;]*?),?\s*\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\b/gi, "$1");
  t = t.replace(/\b(conforme\s+(?:prescri[çc][ãa]o|orienta[çc][ãa]o|necessidade)),?\s*n[ãa]o\s+informad[oa]\s+sua\s+dosagem\b/gi, "$1");
  t = t.replace(/\s+\bN[ãa]o\s+especificad[oa]\b(?=\s*(?:[,.)(;]|$))/gi, "");
  t = t.replace(/\bajustad[oa]\s+para,\s*lavagem\s+nasal\s+e\s+nasal\.?/gi, "ajustada para lavagem nasal.");
  t = t.replace(/\bRecebeu\s+prescri[çc][ãa]o,\s+e\s+/gi, "Recebeu prescrição de ");
  t = t.replace(/\s+h[áa]\s+0\s+(?:anos?|meses?|m[êe]s|dias?)\b/gi, "");
  t = t.replace(/\bexercendo\s+atualmente\s+(?:as\s+)?atividades\s+de\s+Atividades\b/gi, "exercendo atualmente atividades");
  t = t.replace(/\b(\d+)\.(\d+)(?=\s*(?:mg|g|mcg|ml|ui)\b)/gi, "$1,$2");
  t = t.replace(/\btroca\s+de\s+altera[çc][ãa]o\s+de\s+dosagem\s+da\s+medica[çc][ãa]o\b/gi, "troca de medicação ou alteração de dosagem");

  // Normaliza "não informado sua dosagem Analgesia" -> "não informado sua dosagem, para analgesia"
  t = t.replace(/\bn[ãa]o\s+informad[oa]\s+sua\s+dosagem\s+Analgesia\b/gi, "não informado sua dosagem, para analgesia");
  t = t.replace(/,\s*Analgesia\b/gi, ", para analgesia");

  // Pontuação adequada antes de nova medicação e antes de posologia
  t = t.replace(/(não informad[oa]\s+sua\s+dosagem)\s+e\s+([A-ZÁ-Ú])/g, "$1, e $2");
  t = t.replace(/(não informad[oa]\s+sua\s+dosagem)\s+(a\s+cada\s+\d+|de\s+\d+\/\d+h|se\s+dor|\d+x\s+ao\s+dia|para\s+analgesia)/gi, "$1, $2");

  // 14. Remoção de contradição de troca/alteração de dosagem quando o servidor relatou aumento/alteração
  const temRelatoAltDose = /\b(?:informa\s+altera[çc][ãa]o\s+recente\s+na\s+prescri[çc][ãa]o\s+medicamentosa|altera[çc][ãa]o\s+(?:recente\s+)?na\s+prescri[çc][ãa]o(?:\s+medicamentosa)?|receita\s+(?:foi\s+)?ajustada|ajuste\s+medicamentoso|substitui[çc][ãa]o\s+d[eo]s?\s+(?:antibi[óo]ticos?|medica[çc][ãa]o|f[áa]rmaco)|novos?\s+antibi[óo]ticos?|troca\s+d[eo]\s+antibi[óo]ticos?)\b|\b(?:aumentad[oa]|aumento|ajustad[oa]|ajuste|reduzid[oa]|redução|reducao|trocad[oa]|troca)\s+(?:a\s+medica[çc][ãa]o|de\s+medica[çc][ãa]o|d[ae]\s+dosagem|d[ae]\s+dose)\b|\b(?:foi\s+aumentada\s+a\s+medica[çc][ãa]o|aumentou\s+a\s+dose|trocou\s+a\s+medica[çc][ãa]o|ajustou\s+a\s+dose)\b|\b(?:recentemente\s+foi\s+aumentada\s+a\s+medica[çc][ãa]o)\b|\b(?:ajuste\s+recente\s+de\s+dose|ajuste\s+de\s+dose|altera[çc][ãa]o\s+de\s+dosagem|altera[çc][ãa]o\s+de\s+dose|troca\s+de\s+medica[çc][ãa]o)\b/i.test(t);
  if (temRelatoAltDose) {
    t = t.replace(/\s*\(?\s*Não relatou troca de (?:medica[çc][ãa]o\s+ou\s+)?alteração de dosagem(?: da medicação)?\.?\s*\)?\s*/gi, " ");
    t = t.replace(/\s*\(?\s*Não relatou troca de alteração de dosagem da medicação\.?\s*\)?\s*/gi, " ");
  }

  // Deduplicação de negação de medicações (ex: 'Não relatou uso... Negou uso...')
  if (/\b(?:n[ãa]o\s+relatou\s+uso\s+de\s+medica[çc][õo]es|sem\s+uso\s+de\s+medica[çc][õo]es)\b/i.test(t)) {
    t = t.replace(/\s*\bNegou\s+uso\s+de\s+medica[çc][õo]es\.?\s*/gi, " ");
  }

  // 14b. Quando não há menção a uso ou negação de medicações mas consta "Não relatou troca de alteração de dosagem da medicação.", insere "Negou uso de medicações."
  const hasAntineoplasicoDuracao = /\b(?:infus[ãa]o|infus[õo]es|imunobiol[óo]gic[oa]|imunoterapia|quimioterapia|quimioter[áa]pic[oa]|antineopl[áa]sic[oa]|bevacizumab[e]?|pembrolizumab[e]?|trastuzumab[e]?|rituximab[e]?)\b/i.test(t);
  if (hasAntineoplasicoDuracao) {
    t = t.replace(/\b(?:[Aa]\s+servidora|[Oo]\s+servidor)?\s*Negou\s+uso\s+de\s+medica[çc][õo]es(?:\s+pr[óo]prias\s+de\s+uso\s+cont[íi]nuo)?\.?\s*/gi, "");
  } else if (/\bcom\s+queixa\s+de\b/i.test(t) && /Não relatou troca de alteração de dosagem da medicação/i.test(t)) {
    if (!/\b(?:Em\s+uso\s+de|fez\s+uso\s+de|faz\s+uso\s+de|uso\s+de\s+medica[çc][õo]es|Negou\s+uso\s+de\s+medica[çc][õo]es|negou\s+uso\s+de\s+medica[çc][õo]es)\b/i.test(t)) {
      t = t.replace(/(Não relatou troca de alteração de dosagem da medicação\.?)/i, "Negou uso de medicações. $1");
    }
  }

  t = t.replace(/(?:\bNegou\s+uso\s+de\s+medica[çc][õo]es\.?\s*){2,}/gi, "Negou uso de medicações. ");
  t = t.replace(/(\b(?:A\s+servidora|O\s+servidor)\s+negou\s+uso\s+de\s+medica[çc][õo]es\s+pr[óo]prias\s+de\s+uso\s+cont[íi]nuo\.?\s*){2,}/gi, "$1");

  // 15. Elimina repetição de "com queixa de ... Queixa-se de"
  if (/\bcom\s+queixa\b/i.test(t)) {
    t = t.replace(/([\.\;]\s*)[Qq]ueixa-se\s+de\s+(?!des[âa]nimo\b)/g, "$1Refere ");
  }

  // Artigo definido antes de menções a periciado(a) ou servidor(a)
  t = t.replace(/([\.\;]\s*)Periciado\s+refere\b/g, "$1O periciado refere");
  t = t.replace(/([\.\;]\s*)Periciada\s+refere\b/g, "$1A periciada refere");
  t = t.replace(/([\.\;]\s*)Servidor\s+refere\b/g, "$1O servidor refere");
  t = t.replace(/([\.\;]\s*)Servidora\s+refere\b/g, "$1A servidora refere");

  // 16. Jargões, grafia de medicamentos, parênteses e crase
  t = t.replace(/\bsensibilidade\s+a\s+luz\b/gi, "sensibilidade à luz");
  t = t.replace(/\(\s*Uso\s+sintom[áa]tico\s+s\/n\s*\)/gi, "(uso sintomático se necessário)");
  t = t.replace(/\(\s*Sintom[áa]tico\s*\)/gi, "(para alívio sintomático)");
  t = t.replace(/\bs\/n\b/gi, "se necessário");
  t = t.replace(/\(\s*e\s+cessou\s+terapia[^\)]*\.?\s*\)/gi, (m) => m.replace(/[\(\)]/g, '').trim() + '.');
  t = t.replace(/\blaser\s+terapia\b/gi, "laserterapia");
  t = t.replace(/\bceacalm\b/gi, "Seacalm");
  t = t.replace(/\bultragestan\b/gi, "Utrogestan");
  t = t.replace(/\bdoxaciclina\b/gi, "Doxiciclina");
  t = t.replace(/\bclonazepan\b/gi, "Clonazepam");
  t = t.replace(/\bamoxacilina\b/gi, "Amoxicilina");
  t = t.replace(/\bbevacizumab[e]?\b/gi, "bevacizumabe");
  t = t.replace(/\bpembrolizumab[e]?\b|\bpembrulizumab[e]?\b/gi, "pembrolizumabe");
  t = t.replace(/\btrastuzumab[e]?\b/gi, "trastuzumabe");
  t = t.replace(/\bConforme\s+prescri[çc][ãa]o\s+m[ée]dica\s+Mensal\b/gi, "conforme prescrição médica mensal");

  // Deduplicação de terapia antineoplásica ou indicação repetida com prescrição mensal
  t = t.replace(/(\bEm\s+uso\s+de\s+[A-Za-zÀ-ÿ]+)\s+conforme\s+prescri[çc][ãa]o\s+m[ée]dica\s+mensal,\s*para\s+terapia\s+antineopl[áa]sica,?\s*e\s+([A-Za-zÀ-ÿ]+)\s+conforme\s+prescri[çc][ãa]o\s+m[ée]dica\s+mensal,\s*para\s+terapia\s+antineopl[áa]sica\b/gi, "$1 e $2 conforme prescrição médica mensal, para terapia antineoplásica");
  t = t.replace(/(\bpara\s+terapia\s+antineopl[áa]sica)\s+e\s+([^,.]+?)\s+para\s+terapia\s+antineopl[áa]sica\b/gi, "e $2 $1");

  // Deduplicação de indicação medicamentosa repetida (ex: "A para tratamento psiquiátrico e B para tratamento psiquiátrico" -> "A e B para tratamento psiquiátrico")
  t = t.replace(/(\bpara\s+tratamento\s+([a-zà-ú]+))\s+e\s+([^,.]+?)\s+para\s+tratamento\s+\2\b/gi, "e $3 $1");
  // Deduplicação de especificação redundante na alteração de dose quando já informada na medicação
  t = t.replace(/,\s*com\s+(aumento|redução|reducao|ajuste|troca)\s+de\s+dose\s+recente\s+no\s+tratamento\s+([a-zà-ú]+)/gi, ", com $1 de dose recente");
  t = t.replace(/,\s*para\s+analgesia\s+e\s+/gi, ", para analgesia, e ");

  // Deduplicação de frases repetidas de medicação e terapias
  t = t.replace(/\bRefere\s+(?:[Aa]\s+)?Servidora\s+(?:relata|refere|informa)\b/gi, "A servidora relata");
  t = t.replace(/\bRefere\s+(?:[Oo]\s+)?Servidor\s+(?:relata|refere|informa)\b/gi, "O servidor relata");
  t = t.replace(/\bRefere\s+(?:[Aa]\s+)?Periciada\s+(?:relata|refere|informa)\b/gi, "A periciada relata");
  t = t.replace(/\bRefere\s+(?:[Oo]\s+)?Periciado\s+(?:relata|refere|informa)\b/gi, "O periciado relata");
  t = t.replace(/(\bEm uso de [^.]+?\.)(?:\s*Em uso de [^.]+?\.)+/gi, "$1");
  const mEmUsoDup = t.match(/\bEm\s+uso\s+de\s+([^.]+)\./i);
  if (mEmUsoDup && typeof mEmUsoDup.index === "number" && mEmUsoDup.index > 0) {
    const normM = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
    const medTerms = [];
    mEmUsoDup[1].split(/,|\be\b/i).forEach((seg) => {
      const cleanSeg = seg.replace(/\([^)]*\)/g, "").trim();
      const mN = cleanSeg.match(/^([A-ZÀ-Ýa-zà-ý]+(?:\s+[A-ZÀ-Ýa-zà-ý]+)?)/);
      if (mN) {
        const full = normM(mN[1]);
        if (full.length >= 4 && !medTerms.includes(full)) medTerms.push(full);
        const first = full.split(" ")[0];
        if (first.length >= 5 && !["acido", "cloridrato", "sulfato", "maleato", "sodio", "calcio"].includes(first) && !medTerms.includes(first)) medTerms.push(first);
      }
    });
    const hasMed = (frag) => {
      const fn = normM(frag);
      return medTerms.some((mt) => new RegExp(`\\b${mt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(fn));
    };
    const pref = t.slice(0, mEmUsoDup.index);
    const suf = t.slice(mEmUsoDup.index);
    if (medTerms.length && hasMed(pref)) {
      const frs = pref.split(/(?<=[.!?])\s+/).map((f) => f.trim()).filter(Boolean);
      const outFrs = [];
      for (const fr of frs) {
        if (!hasMed(fr)) { outFrs.push(fr); continue; }
        if (/^(?:Em\s+uso\s+de|Faz(?:endo)?\s+uso\s+de|Utiliza(?:ndo)?\s+|Medica[çc][õo]es\s*:)/i.test(fr)) continue;
        let fc = fr.replace(/,\s*(?:sendo(?:-lhe)?\s+prescrit[oa]s?|com\s+prescri[çc][ãa]o\s+de|prescrit[oa]s?)\s+[^.;]+/gi, (seg) => {
          if (!hasMed(seg)) return seg;
          return /\bdomiciliar\b/i.test(seg) ? ", com prescrição medicamentosa para uso domiciliar" : ", com prescrição medicamentosa complementar";
        });
        fc = fc.replace(/\s+(?:com|à\s+base\s+de|a\s+base\s+de|utilizando|usando)\s+(?:uso\s+de\s+)?[^.,;]+(?:,(?!\s*com\s+prescri[çc][ãa]o)\s*[^.,;]+)*(?:\s+e\s+[^.,;]+)?/gi, (seg) => hasMed(seg) ? "" : seg);
        fc = fc.replace(/\s{2,}/g, " ").replace(/\s+([.,;])/g, "$1").replace(/,\s*,+/g, ",").replace(/,\s*\./g, ".").trim();
        if (fc && !/[.!?]$/.test(fc)) fc += ".";
        if (fc.replace(/[^\w]/g, "").length >= 12) outFrs.push(fc);
      }
      if (outFrs.length) t = (outFrs.join(" ") + " " + suf.trim()).trim();
    }
  }
  t = t.replace(/(Não relatou troca de medicação ou alteração de dosagem\.?)(?:\s*\1)+/gi, "$1");
  t = t.replace(/(Não alegou fazer fisioterapia e psicoterapia\.?)(?:\s*\1)+/gi, "$1");
  t = t.replace(/\bRealiza\s+(psicoterapia|fisioterapia),\s*([^.]+?),\s*e\s+n[ãa]o\s+realiza\s+(psicoterapia|fisioterapia)\./gi, function(_, terAtiva, miolo, terNeg) {
    const freqMap = { "1": "uma vez por semana", "2": "duas vezes por semana", "3": "três vezes por semana", "4": "quatro vezes por semana", "5": "cinco vezes por semana" };
    const mNx = String(miolo || "").match(/\(?\b([1-5])\s*x\b(?:\s*(?:por|\/)\s*semana)?\)?/i);
    const mExt = String(miolo || "").match(/\b((?:uma|duas|tr[êe]s|quatro|cinco)\s+vez(?:es)?\s+por\s+semana|semanal(?:mente)?|quinzenal(?:mente)?|mensal(?:mente)?)\b/i);
    const mMod = String(miolo || "").match(/\b(motora|analg[ée]sica|respirat[óo]ria|p[ée]lvica)\b/i);
    const extras = [];
    if (mMod) extras.push(mMod[1].toLowerCase());
    if (mNx) extras.push(freqMap[mNx[1]]);
    else if (mExt) {
      let w = mExt[1].toLowerCase();
      if (w === "semanal" || w === "quinzenal" || w === "mensal") w += "mente";
      extras.push(w);
    }
    return `Realiza ${terAtiva.toLowerCase()}${extras.length ? " " + extras.join(" ") : ""} e não realiza ${terNeg.toLowerCase()}.`;
  });
  t = t.replace(/\(\s*([1-5])\s*x\s*\)/gi, (_, n) => ({ "1": "uma vez por semana", "2": "duas vezes por semana", "3": "três vezes por semana", "4": "quatro vezes por semana", "5": "cinco vezes por semana" }[n] || ""));
  t = t.replace(/(\bcom\s+queixa\s+de\s+)([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+)/g, (_, p, w) => p + w.charAt(0).toLowerCase() + w.slice(1));
  t = t.replace(/\bcom\s+queixa\s+de\s+sintomatologia\s+depressiva\b/gi, "com queixa de transtorno depressivo");
  t = t.replace(/\bcompat[íi]vel\s+com\s+sintomatologia\s+depressiva\b/gi, "compatível com transtorno depressivo");

  // Deduplicação sistemática de frases repetidas ou quase idênticas no parágrafo
  const rawFrases = t.split(/(?<=[.!?])\s+/).map(f => f.trim()).filter(Boolean);
  if (rawFrases.length > 1) {
    const frasesUnicas = [];
    const chavesVistas = [];
    for (const frase of rawFrases) {
      const fNorm = frase.toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
      if (fNorm.length < 15) {
        frasesUnicas.push(frase);
        continue;
      }
      let isDup = false;
      for (const cv of chavesVistas) {
        if (fNorm === cv || (cv.length > 40 && (fNorm.includes(cv) || cv.includes(fNorm)))) {
          isDup = true;
          break;
        }
      }
      if (!isDup) {
        chavesVistas.push(fNorm);
        frasesUnicas.push(frase);
      }
    }
    t = frasesUnicas.join(" ");
  }

  t = t.replace(/\s{2,}/g, ' ');
  t = t.replace(/\.\s*\./g, '.');
  t = t.replace(/,\s*,+/g, ',');
  t = t.replace(/\s*,\s*\./g, '.');
  t = t.replace(/\.\s*,/g, '.');
  t = t.replace(/\.\s*([a-zà-ú])/gi, (m, c) => '. ' + c.toUpperCase());
  return t.trim();
}

function copiarLaudoEsislaAtendimento() {
  syncState();
  const v = values();

  // Mapear quesitos e parecer
  const isRetroInv = Boolean(
    state.aux?.retroacaoInvalida
    || state.retroacaoInvalida
    || (typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(state.justificativa || state.aux?.justificativa || $("agilJustificativa")?.value || state.fichaEsisla || ""))
  );
  const parecerCode = ((state.parecer === 'FAVORÁVEL' || state.parecer === 'Favorável') && !isRetroInv) ? 'F' : 'C';
  const isReadap = String(state.readaptado || state.aux?.readaptado || v.readaptado || '').trim().toLowerCase() === 'sim';
  let q1 = 'S';
  let q2 = isRetroInv ? 'S' : (parecerCode === 'C' ? (isReadap ? 'S' : 'N') : 'S');
  let q3 = isRetroInv ? 'S' : (parecerCode === 'C' ? 'N' : 'S');

  // 1. Queixa e Duração (max 2000)
  let queixaTexto = state.aux?.queixaDuracao || v.queixaDuracao || '';
  if (!queixaTexto || queixaTexto.length < 80 || queixaTexto === state.aux?.doencaMotivo) {
    queixaTexto = (typeof gerarNarrativaQueixaMelhoriaContinua === "function") ? gerarNarrativaQueixaMelhoriaContinua(state, v) : queixaTexto;
  }
  let cat = sanitizeText(cleanQueixaDuracao(queixaTexto, state.aux?.dataAtd || v.dataAtendimento), 2000);

  // Se houver relatos reais de exames complementares (não boilerplates nem "Em anexo"), integra em queixas conforme solicitado
  const altRaw = String(state.alteracoesClinicasExames || v.alteracoesClinicasExames || '').trim();
  const cleanAltRaw = altRaw.replace(/^(?:em\s+anexo\.?|não\s+foram\s+apresentados[^\n\r]*|nao\s+foram\s+apresentados[^\n\r]*|aus[êeē]ncia\s+de\s+exames[^\n\r]*|nada\s+consta[^\n\r]*|sem\s+exames[^\n\r]*)\s*$/i, '').trim();
  const isSemExamesRaw = /^(?:em\s+anexo\.?|não\s+foram\s+apresentados|nao\s+foram\s+apresentados|aus[êeē]ncia\s+de\s+exames|nada\s+consta|sem\s+exames|n[ãa]o\s+h[áa]\s+exames|n[ãa]o\s+apresentou)/i.test(cleanAltRaw) || /aus[êeē]ncia\s+de\s+exames/i.test(cleanAltRaw);
  if (cleanAltRaw && !cleanAltRaw.toLowerCase().includes('em anexo') && !isSemExamesRaw && cleanAltRaw.length > 5) {
    if (!cat.includes(cleanAltRaw)) {
      cat = sanitizeText((cat ? cat + '\n\n' : '') + 'Exames apresentados: ' + cleanAltRaw, 2000);
    }
  }
  cat = cat.replace(/Exames apresentados:\s*Aus[êeē]ncia[^\n\r]*[\.\,]?/gi, '').trim();
  cat = cat.replace(/Exames apresentados:\s*N[ãa]o foram[^\n\r]*[\.\,]?/gi, '').trim();

  // 2. Antecedentes Mórbidos (max 2000)
  const apVal = (state.aux?.historicoPregresso || v.historicoPregresso || $("agilHistoricoPregresso")?.value || '').trim();
  const fraseNegaCompleta = "Nega antecedentes mórbidos relevantes, cirurgias prévias, neoplasias ou hábitos tabágicos e etilistas.";
  const apFinal = (apVal && !/^nega\.?$/i.test(apVal) && apVal.length > 30)
    ? ((typeof gerarNarrativaAntecedentesMelhoriaContinua === "function") ? gerarNarrativaAntecedentesMelhoriaContinua(state, v) : apVal)
    : ((typeof gerarNarrativaAntecedentesMelhoriaContinua === "function") ? gerarNarrativaAntecedentesMelhoriaContinua(state, v) : fraseNegaCompleta);
  const ap = sanitizeText(apFinal, 2000);

  // 3. Atestado / Relatório / Exames Complementares (Tipo-Data-Resultado) (max 2500)
  // Diretriz oficial e-SISLA: sempre "Em anexo."
  let hda = 'Em anexo.';
  const narratAtd = (typeof gerarNarrativaAtestadoMelhoriaContinua === "function") ? gerarNarrativaAtestadoMelhoriaContinua(state, v) : '';
  if (narratAtd && !narratAtd.includes('condizente com o CID')) {
    hda = narratAtd;
  }

  // 4. Exame Físico Geral / Descrição das Alterações Clínicas e Exames (max 2500)
  // No e-SISLA o campo voMedico.parRlExApres (idExameApres) deve conter exclusivamente os achados do Exame Físico Geral direto
  let exApres = '';
  if (state.fichaEsisla) {
    const m = state.fichaEsisla.match(/\(\*\)\s*Exame Físico Geral:?\s*([\s\S]*?)(?=\n\s*(?:Descrição das Alterações|Descri[çc][ãa]o das Altera[çc][õo]es|\(\*\)Descrição da\(s\) Limitação|\(\*\)Parecer Médico|Limitação|$))/i);
    if (m && m[1].trim()) exApres = m[1].trim();
    if (!exApres) {
      const m2 = state.fichaEsisla.match(/Descrição das Alterações (?:Clínicas|Médicas)?[^:]*:\s*([\s\S]*?)(?=\n\s*(?:\(\*\)Descrição da\(s\) Limitação|\(\*\)Parecer Médico|Limitação|$))/i);
      if (m2 && m2[1].trim()) exApres = m2[1].trim();
    }
  }
  if (!exApres) {
    exApres = (state.exameFisicoDescricao || v.exameFisicoDescricao || '').trim();
  }
  // Remove "Em anexo" boilerplate e prefixos indesejados como "Aparelho E outros:"
  exApres = exApres.replace(/^(?:[\s\r\n]*em\s+anexo\.?[\s\r\n]*)+$/gi, '').trim();
  exApres = exApres.replace(/^\s*(?:Aparelho\s+)?(?:E\s+)?Outros\s*:\s*/i, '').trim();
  exApres = sanitizeText(exApres, 2500);

  // 5. Descrição da(s) Limitação(ções) Física(s) e/ou Mental(is) (max 2500)
  let reqExComp = '';
  if (state.fichaEsisla) {
    const m = state.fichaEsisla.match(/\(\*\)Descrição da\(s\) Limitação\(ções\) Física\(s\) e\/ou Mental\(is\) encontrada\(s\):\s*([\s\S]*?)(?=\n\s*(?:\(\*\)Parecer Médico|Nº Dias|$))/i);
    if (m && m[1].trim()) reqExComp = m[1].trim();
  }
  if (!reqExComp) {
    const limList = [v.descLimitacao, v.atividadesComprometidas, v.sintomasLimitacao, v.obsLimitacoes].filter(x => String(x || '').trim());
    reqExComp = limList.join(' | ') || state.aux?.descLimitacao || v.descLimitacao || state.aux?.sintomasLimitacao || v.sintomasLimitacao || '';
  }
  const parecerVal = String(state.parecer || v.parecer || (typeof getRadio === 'function' ? getRadio('parecer') : '') || '').toUpperCase();
  const isFav = parecerVal === 'F' || parecerVal.startsWith('FAV') || isRetroInv;
  if (isFav && isContraryLimitationText(reqExComp)) {
    reqExComp = (typeof gerarNarrativaLimitacoesMelhoriaContinua === "function") ? gerarNarrativaLimitacoesMelhoriaContinua(state, v) : '';
  } else if (!reqExComp || reqExComp.length < 15) {
    reqExComp = (typeof gerarNarrativaLimitacoesMelhoriaContinua === "function") ? gerarNarrativaLimitacoesMelhoriaContinua(state, v) : reqExComp;
  }
  reqExComp = sanitizeText(reqExComp, 2500);

  // 6. Justificativa Parecer Médico (max 2000)
  let justif = '';
  if (state.fichaEsisla) {
    const m = state.fichaEsisla.match(/\(\*\)Justificativa Parecer Médico\s*:\s*([\s\S]*?)(?=\n\s*(?:\(\*\) Parecer Final|$))/i);
    if (m && m[1].trim()) justif = m[1].trim();
  }
  if (!isRetroInv && typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(justif)) {
    justif = '';
  }
  if (!justif) justif = state.aux?.justificativa || v.justificativa || '';
  if (!isRetroInv && typeof isTextoJustificativaRetroacao === "function" && isTextoJustificativaRetroacao(justif)) {
    justif = state.aux?._preRetroJustificativa || '';
  }
  if (!justif || justif.length < 25) {
    justif = (typeof gerarNarrativaJustificativaMelhoriaContinua === "function") ? gerarNarrativaJustificativaMelhoriaContinua(state, v) : justif;
  }
  if (isRetroInv) {
    justif = aprimorarJustificativaRetroacaoEsislaJS(state, v, justif);
  } else {
    justif = removerParentesesTextoJS(justif);
  }
  justif = sanitizeText(justif, 2000);

  // 7. CRM e Nome Médico Assistente
  const crmDigits = String(state.aux?.crmCro || v.crmCro || '').replace(/\D/g, '').slice(0, 9);
  const nomeAssist = state.aux?.nomeMedicoAssistente || v.nomeMedicoAssistente || '';
  const nomeMed = sanitizeText(nomeAssist ? removerParentesesTextoJS(nomeAssist) : (crmDigits ? `Dr. CRM ${crmDigits}` : ''), 60);

  // 8. Pressão Arterial e Pulso
  const paSis = String(state.aux?.pressaoSistolica || v.pressaoSistolica || '').replace(/\D/g, '').slice(0, 3);
  const paDia = String(state.aux?.pressaoDiastolica || v.pressaoDiastolica || '').replace(/\D/g, '').slice(0, 3);
  const pulso = String(state.aux?.pulso || v.pulso || '').replace(/\D/g, '').slice(0, 3);

  // 9. Biotipo
  let altura = '00';
  const rawAlt = state.aux?.altura || $("agilAltura")?.value || '';
  if (rawAlt) {
    let s = String(rawAlt).trim().replace(/[^\d,\.]/g, '');
    if (s && s !== '0' && s !== '00') {
      if (s.includes('.')) s = s.replace('.', ',');
      else if (!s.includes(',') && s.length >= 3) s = s.slice(0, 1) + ',' + s.slice(1, 3);
      altura = s.slice(0, 4);
    }
  }
  let peso = '00';
  const rawPeso = state.aux?.peso || $("agilPeso")?.value || '';
  if (rawPeso) {
    let pStr = String(rawPeso).trim().replace(',', '.');
    let fPeso = parseFloat(pStr);
    if (!isNaN(fPeso) && fPeso > 0) {
      if (fPeso >= 300 && fPeso <= 2500) fPeso = fPeso / 10.0;
      if (fPeso <= 250) {
        peso = fPeso % 1 === 0 ? String(Math.round(fPeso)) : String(fPeso.toFixed(1)).replace('.', ',');
      }
    }
  }

  // 10. Checkboxes Sistemas (estritamente o sistema escolhido no atendimento, sem marcação inadvertida de Exame Mental)
  const cidCode = (state.aux?.cid || v.cid || '').toUpperCase();
  const sistemaEscolhido = detectarSistemaExameFisico(state, state.aux || v, state.fichaEsisla, cidCode);
  const cb = {
    'voMedico.parEdtcspf': sistemaEscolhido === 'tcspf' ? 'X' : '',
    'voMedico.parEdAc': sistemaEscolhido === 'ac' ? 'X' : '',
    'voMedico.parEdAr': sistemaEscolhido === 'ar' ? 'X' : '',
    'voMedico.parEdAHp': sistemaEscolhido === 'ahp' ? 'X' : '',
    'voMedico.parEdAd': sistemaEscolhido === 'ad' ? 'X' : '',
    'voMedico.parEdAgu': sistemaEscolhido === 'agu' ? 'X' : '',
    'voMedico.parEdAoal': sistemaEscolhido === 'aoal' ? 'X' : '',
    'voMedico.parEdAe': sistemaEscolhido === 'ae' ? 'X' : '',
    'voMedico.parEdSn': sistemaEscolhido === 'sn' ? 'X' : '',
    'voMedico.parEdOs': sistemaEscolhido === 'os' ? 'X' : '',
    'voMedico.parEdEm': sistemaEscolhido === 'em' ? 'X' : '',
    'voMedico.parEdOutro': sistemaEscolhido === 'outro' ? 'X' : ''
  };
  if (!Object.values(cb).some(Boolean) && exApres.trim()) {
    cb['voMedico.parEdOutro'] = 'X';
  }

  // 11. Concessão CIDs
  const cid1 = sanitizeText(state.aux?.cid || v.cid || '', 5);
  const descrCid1 = sanitizeText($("cidDescricao")?.textContent || state.aux?.doencaMotivo || v.doencaMotivo || '', 65);
  const cidsSec = state.cidsSecundarios || v.cidsSecundarios || [];
  let cid2 = '', descrCid2 = '';
  if (Array.isArray(cidsSec) && cidsSec.length > 0) {
    cid2 = sanitizeText(cidsSec[0].codigo || cidsSec[0].cid || '', 5);
    descrCid2 = sanitizeText(cidsSec[0].descricao || cidsSec[0].nome || '', 65);
  }
  let diasSol = String(state.aux?.diasConcedidos || state.aux?.diasSolicitados || v.diasSolicitados || '').replace(/\D/g, '').slice(0, 3);
  if (parecerVal === 'C') {
    diasSol = '0';
  } else if (parecerVal === 'F' && (!diasSol || diasSol === '0')) {
    diasSol = '1';
  }
  const dtIniSol = formatDate(state.aux?.dataDocumento || v.dataDocumento || today());

  const camposEsisla = {
    'voMedico.parRlCat': cat,
    'voMedico.parRlAp': ap,
    'voMedico.parRlHda': hda,
    'voMedico.parRlExApres': exApres,
    'voMedico.parRlReqExComp': reqExComp,
    'voMedico.parRlComp': justif,
    'voResult.numCrm': '',
    'voResult.strNomeMedico': nomeMed,
    'voMedico.lgPressArterialMax': paSis,
    'voMedico.lgPressArterialMin': paDia,
    'voMedico.lgPulsacao': pulso,
    'voMedico.lgAltura': altura || '00',
    'voMedico.lgPeso': peso || '00',
    'lgPressArterialMax': paSis,
    'lgPressArterialMin': paDia,
    'lgPulsacao': pulso,
    'lgAltura': altura || '00',
    'lgPeso': peso || '00',
    'fl_d_prev': q1,
    'fl_limit': q2,
    'fl_imped': q3,
    'voResult.voParecerFinal.flPfinal': parecerVal,
    'voResult.voParecerFinal.qtDiasPm': diasSol,
    'voResult.voParecerFinal.dtIniPm': dtIniSol,
    'cdCidPm': cid1,
    'nmCidPm': descrCid1,
    'cdCid2Pm': cid2,
    'voResult.voParecerFinal.nmCidPm2': descrCid2,
    'voResult.voParecerFinal.cdCidPm': cid1,
    'voResult.voParecerFinal.nmCidPm': descrCid1,
    'voResult.voParecerFinal.cdCid2Pm': cid2,
    'voResult.voParecerFinal.nmCid2Pm': descrCid2,
    ...cb
  };

  const payload = {
    protocolo: state.atendimento || v.atendimento || "SEM-PROTOCOLO",
    servidor: state.aux?.nomePaciente || state.nomePaciente || v.nomePaciente || "",
    cpf: state.aux?.cpfPaciente || state.cpfPaciente || v.cpfPaciente || "",
    ...camposEsisla,
    campos_esisla: camposEsisla,
    timestamp: new Date().toISOString()
  };

  const jsonStr = JSON.stringify(payload, null, 2);
  try {
    localStorage.setItem('ambiental_esisla_current_payload', jsonStr);
    window.postMessage({ type: 'AMBIENTAL_ESISLA_PAYLOAD', payload: payload }, '*');
  } catch(_) {}

  navigator.clipboard.writeText(jsonStr).then(() => {
    toast("⚡ Dados do Laudo sincronizados com a Extensão e-SISLA! Na aba do e-SISLA, basta clicar em '⚡ Preencher'.");
  }).catch(() => {
    const ta = document.createElement("textarea");
    ta.value = jsonStr;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("⚡ Dados do Laudo sincronizados com a Extensão e-SISLA! Na aba do e-SISLA, basta clicar em '⚡ Preencher'.");
  });
}

window.addEventListener("keydown", (e) => {
  // Ctrl + S (ou Cmd + S): Salvar rascunho
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveNow();
    return;
  }

  // Ctrl + Enter: Finalizar atendimento
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    if (typeof currentAttendanceMode !== "undefined" && currentAttendanceMode === "agil") {
      finalizarAtendimentoAgil();
    } else {
      finalizeFromHeader();
    }
    return;
  }

  // Alt + G: Inserir texto padrão de Exame Físico Geral
  if (e.altKey && e.key.toLowerCase() === "g") {
    e.preventDefault();
    inserirExameFisicoGeralPadrao();
    return;
  }

  // Alt + J: Gerar Justificativa com IA
  if (e.altKey && e.key.toLowerCase() === "j") {
    e.preventDefault();
    if ($("btnAgilJustificativaIA") && $("btnAgilJustificativaIA").style.display !== "none") {
      gerarJustificativaAgilIA();
    } else if (typeof gerarJustificativaIA === "function") {
      gerarJustificativaIA();
    }
    return;
  }
});
