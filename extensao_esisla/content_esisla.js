// Content Script: Motor de Preenchimento Inteligente e-SISLA (Manifest V3)
// Desenvolvido para o Sistema Ambiental - Perícia Médica do Estado de São Paulo

(function() {
  // Evita injeção dupla na mesma janela/frame
  if (window.__AMBIENTAL_ESISLA_INJECTED__) return;
  window.__AMBIENTAL_ESISLA_INJECTED__ = true;

  console.log('[Ambiental e-SISLA Extension] Content script carregado no frame:', window.location.href);

  // ==========================================
  // 1. LOCALIZADOR ROBUSTO DE DOM / FRAMES
  // ==========================================
  function findTargetDoc() {
    // 1. Verifica no próprio documento
    if (isEsislaDoc(document)) return { doc: document, win: window };

    // 2. Procura em window.frames
    for (var i = 0; i < window.frames.length; i++) {
      try {
        var w = window.frames[i];
        if (w && isEsislaDoc(w.document)) return { doc: w.document, win: w };
      } catch(_) {}
    }

    // 3. Procura em iframes e frames do DOM
    var iframes = document.querySelectorAll('iframe, frame');
    for (var j = 0; j < iframes.length; j++) {
      try {
        var ifrDoc = iframes[j].contentDocument || (iframes[j].contentWindow && iframes[j].contentWindow.document);
        var ifrWin = iframes[j].contentWindow || window;
        if (ifrDoc && isEsislaDoc(ifrDoc)) return { doc: ifrDoc, win: ifrWin };
      } catch(_) {}
    }

    // Se nenhum iframe específico tiver os campos, retorna o documento atual como contingência
    return { doc: document, win: window };
  }

  function isEsislaDoc(d) {
    if (!d) return false;
    try {
      return !!(
        d.querySelector('textarea[name="voMedico.parRlCat"]') ||
        d.getElementById('blocoGeral') ||
        d.querySelector('input[name="fl_d_prev"]') ||
        d.querySelector('input[name*="flPfinal"]') ||
        d.getElementById('idParEdtcspf') ||
        d.querySelector('input[name="voResult.numCrm"]') ||
        d.getElementById('justificaPericia') ||
        d.getElementById('strProtocolo') ||
        d.querySelector('input[name="strProtocolo"]') ||
        d.querySelector('input[type="image"][src*="btn_Buscar"]')
      );
    } catch(_) {
      return false;
    }
  }

  function isLaudoDoc(d) {
    if (!d) return false;
    try {
      return !!(
        d.querySelector('textarea[name="voMedico.parRlCat"]') ||
        d.getElementById('blocoGeral') ||
        d.querySelector('input[name="fl_d_prev"]') ||
        d.querySelector('input[name*="flPfinal"]') ||
        d.getElementById('idParEdtcspf') ||
        d.getElementById('justificaPericia')
      );
    } catch(_) {
      return false;
    }
  }

  // ==========================================
  // 2. MOTOR DE PREENCHIMENTO OFICIAL DPME
  // ==========================================
  function executarPreenchimento(payloadObj) {
    if (!payloadObj) {
      mostrarToast('❌ Nenhuma ficha encontrada. Gere a ficha no sistema Ambiental ou cole o JSON.', 'erro');
      return { success: false, error: 'Payload vazio' };
    }

    const { doc, win } = findTargetDoc();
    var campos = payloadObj.campos_esisla || payloadObj || {};
    var preenchidos = 0;
    var camposDetalhados = [];

    function trigger(el) {
      if (!el) return;
      try {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
      } catch(_) {}
    }

    function destacarElemento(el) {
      if (!el) return;
      try {
        el.classList.add('ambiental-filled-glow');
        setTimeout(() => el.classList.remove('ambiental-filled-glow'), 3500);
      } catch(_) {}
    }

    function setInput(sel, val, nomeAmigavel) {
      if (val === undefined || val === null || val === '') return;
      var el = (typeof sel === 'string' && sel.startsWith('#')) ? doc.getElementById(sel.slice(1)) : doc.querySelector(sel);
      if (!el && typeof sel === 'string' && !sel.startsWith('#') && !sel.includes('[')) {
        el = doc.getElementById(sel) || doc.querySelector('[name="' + sel + '"]');
      }
      if (el) {
        if (el.hasAttribute('disabled')) el.removeAttribute('disabled');
        el.disabled = false;
        el.value = val;
        trigger(el);
        destacarElemento(el);
        preenchidos++;
        if (nomeAmigavel) camposDetalhados.push(nomeAmigavel);
      }
    }

    function setRadio(name, val, id, nomeAmigavel) {
      if (!val) return;
      var el = id ? doc.getElementById(id) : null;
      if (!el) el = doc.querySelector('input[type="radio"][name="' + name + '"][value="' + val + '"]');
      if (el) {
        el.checked = true;
        try { el.click(); } catch(_) {}
        el.checked = true;
        trigger(el);
        destacarElemento(el);
        preenchidos++;
        if (nomeAmigavel) camposDetalhados.push(nomeAmigavel);
      }
    }

    function setCheckbox(name, id, checked) {
      var el = id ? doc.getElementById(id) : null;
      if (!el) el = doc.querySelector('input[type="checkbox"][name="' + name + '"]');
      if (el) {
        var shouldCheck = !!checked && checked !== '0' && checked !== 0;
        if (el.checked !== shouldCheck) {
          try { el.click(); } catch(_) { el.checked = shouldCheck; }
        }
        el.checked = shouldCheck;
        trigger(el);
        if (shouldCheck) {
          destacarElemento(el);
          preenchidos++;
        }
      }
    }

    function sanitizeText(v, max) {
      if (!v) return '';
      var s = String(v);
      if (max && s.length > max) {
        console.warn(`[Ambiental e-SISLA] Truncado para caber no limite Oracle (${max} carac.):`, s.slice(0, 30) + '...');
        return s.slice(0, max);
      }
      return s;
    }

    try {
      // 1. Textareas Principais (Limites de 2.000 / 2.500 caracteres da Oracle/Prodesp)
      setInput('textarea[name="voMedico.parRlCat"]', sanitizeText(campos['voMedico.parRlCat'], 2000), 'Queixa e Duração');
      setInput('textarea[name="voMedico.parRlAp"]', sanitizeText(campos['voMedico.parRlAp'], 2000), 'Antecedentes');
      setInput('textarea[name="voMedico.parRlHda"]', sanitizeText(campos['voMedico.parRlHda'], 2500), 'Histórico (HDA)');

      // 2. Exame Físico Geral (12 Checkboxes Oficiais DPME + Textarea #idExameApres)
      var cbs = [
        { n: 'voMedico.parEdtcspf', id: 'idParEdtcspf', key: 'tcspf' },
        { n: 'voMedico.parEdAc', id: 'idParEdAc', key: 'ac' },
        { n: 'voMedico.parEdAr', id: 'idParEdAr', key: 'ar' },
        { n: 'voMedico.parEdAHp', id: 'idParEdAHp', key: 'ahp' },
        { n: 'voMedico.parEdAd', id: 'idParEdAd', key: 'ad' },
        { n: 'voMedico.parEdAgu', id: 'idParEdAgu', key: 'agu' },
        { n: 'voMedico.parEdAoal', id: 'idParEdAoal', key: 'aoal' },
        { n: 'voMedico.parEdAe', id: 'idParEdAe', key: 'ae' },
        { n: 'voMedico.parEdSn', id: 'idParEdSn', key: 'sn' },
        { n: 'voMedico.parEdOs', id: 'idParEdOs', key: 'os' },
        { n: 'voMedico.parEdEm', id: 'idParEdEm', key: 'em' },
        { n: 'voMedico.parEdOutro', id: 'idParEdOutro', key: 'outro' }
      ];

      function inferirSistemaExameFallback() {
        var tipoRaw = String(payloadObj.exameFisicoTipo || campos.exameFisicoTipo || '').toLowerCase();
        var exTxt = String(campos['voMedico.parRlExApres'] || '').toLowerCase();
        var cidRaw = String(campos['voResult.voParecerFinal.cdCidPm'] || campos['cdCidPm'] || '').trim().toUpperCase();
        var combo = tipoRaw + ' ' + exTxt.slice(0, 260);
        if (cidRaw.startsWith('Z76')) return 'outro';
        if (tipoRaw === 'exame mental' || (tipoRaw.includes('mental') && !tipoRaw.includes('físic') && !tipoRaw.includes('fisic'))) return 'em';
        if (combo.includes('osteomuscular') || combo.includes('conjutivo') || combo.includes('conjuntivo') || combo.includes('ortop')) return 'aoal';
        if (combo.includes('circulat') || combo.includes('cardio')) return 'ac';
        if (combo.includes('respirat') || combo.includes('pulmon')) return 'ar';
        if (combo.includes('pele') || combo.includes('fânero') || combo.includes('fanero') || combo.includes('subcut') || combo.includes('dermat')) return 'tcspf';
        if (combo.includes('digest') || combo.includes('gastr')) return 'ad';
        if (combo.includes('genit') || combo.includes('urin') || combo.includes('renal')) return 'agu';
        if (combo.includes('hemolin') || combo.includes('hemat')) return 'ahp';
        if (combo.includes('endocrin') || combo.includes('endócrin') || combo.includes('metabol') || combo.includes('diabet')) return 'ae';
        if (combo.includes('nervoso') || combo.includes('neurol')) return 'sn';
        if (combo.includes('sentidos') || combo.includes('oftalm') || combo.includes('otol')) return 'os';
        if (exTxt.startsWith('exame mental') || /(?:humor|afeto|ansiedade|pensamento ruminante|depressiv|psicomotor|labilidade|insight)/i.test(exTxt)) return 'em';
        if (/(?:las[eèé]gue|paravertebral|mobilidade ativa|amplitude articular|tendinite|bursite|coluna lombar|coluna cervical|joelho|ombro|mmii|mmss)/i.test(exTxt)) return 'aoal';
        if (cidRaw.startsWith('F')) return 'em';
        if (cidRaw.startsWith('M') || cidRaw.startsWith('S') || cidRaw.startsWith('T')) return 'aoal';
        if (cidRaw.startsWith('I')) return 'ac';
        if (cidRaw.startsWith('J')) return 'ar';
        if (cidRaw.startsWith('L')) return 'tcspf';
        if (cidRaw.startsWith('K')) return 'ad';
        if (cidRaw.startsWith('N')) return 'agu';
        if (cidRaw.startsWith('D5') || cidRaw.startsWith('D6') || cidRaw.startsWith('D7')) return 'ahp';
        if (cidRaw.startsWith('E')) return 'ae';
        if (cidRaw.startsWith('G')) return 'sn';
        if (cidRaw.startsWith('H')) return 'os';
        return 'outro';
      }

      var desejados = {};
      var temAlgumExplicitamenteMarcado = false;
      cbs.forEach(function(item) {
        var val = campos[item.n] !== undefined ? campos[item.n] : campos[item.id];
        var isOn = !!(val && val !== '0' && val !== 0 && String(val).toLowerCase() !== 'false');
        desejados[item.n] = isOn;
        if (isOn) temAlgumExplicitamenteMarcado = true;
      });
      if (!temAlgumExplicitamenteMarcado && (campos['voMedico.parRlExApres'] || payloadObj.exameFisicoTipo || campos['cdCidPm'] || campos['voResult.voParecerFinal.cdCidPm'])) {
        var infKey = inferirSistemaExameFallback();
        var matchCb = cbs.find(function(x) { return x.key === infKey; }) || cbs[cbs.length - 1];
        if (matchCb) {
          desejados[matchCb.n] = true;
          temAlgumExplicitamenteMarcado = true;
        }
      }

      // Fase A: desmarca os não selecionados; Fase B: marca o(s) selecionado(s) disparando onclick="verificarCheck(this);"
      cbs.forEach(function(item) {
        if (!desejados[item.n]) setCheckbox(item.n, item.id, false);
      });
      var temAlgumMarcado = false;
      cbs.forEach(function(item) {
        if (desejados[item.n]) {
          setCheckbox(item.n, item.id, true);
          temAlgumMarcado = true;
        }
      });

      if (temAlgumMarcado) {
        var hidNaoAp = doc.querySelector('input[name="voMedico.parNaoApEx"]');
        if (hidNaoAp) hidNaoAp.value = '';
        if (typeof win.exameApresentado === 'function') {
          try { win.exameApresentado(); } catch(_) {}
        }
      }

      var exApres = doc.getElementById('idExameApres') || doc.querySelector('textarea[name="voMedico.parRlExApres"]');
      if (exApres) {
        exApres.removeAttribute('disabled');
        exApres.disabled = false;
        exApres.readOnly = false;
      }
      var textoExApres = sanitizeText(campos['voMedico.parRlExApres'], 2500);
      setInput('textarea[name="voMedico.parRlExApres"]', textoExApres, 'Exame Físico');
      setInput('#idExameApres', textoExApres);
      if (temAlgumMarcado && exApres && textoExApres) {
        setTimeout(function() {
          try {
            exApres.removeAttribute('disabled');
            exApres.disabled = false;
            if (!exApres.value) {
              exApres.value = textoExApres;
              trigger(exApres);
            }
          } catch(_) {}
        }, 120);
      }

      // 3. Descrição das Limitações
      setInput('textarea[name="voMedico.parRlReqExComp"]', sanitizeText(campos['voMedico.parRlReqExComp'], 2500), 'Limitações');

      // 4. Médico Assistente: Conforme diretriz oficial, o CRM do médico assistente NÃO deve ser colado no e-SISLA para evitar colar o CRM da perita
      // O campo de CRM do médico assistente permanece intocado
      setInput('input[name="voResult.strNomeMedico"]', sanitizeText(campos['voResult.strNomeMedico'], 60), 'Nome Assistente');

      // 5. Pressão Arterial e Pulso
      var sis = (campos['voMedico.lgPressArterialMax'] || campos['lgPressArterialMax'] || '').toString().replace(/\D/g, '').slice(0, 3);
      var dia = (campos['voMedico.lgPressArterialMin'] || campos['lgPressArterialMin'] || '').toString().replace(/\D/g, '').slice(0, 3);
      var pul = (campos['voMedico.lgPulsacao'] || campos['lgPulsacao'] || '').toString().replace(/\D/g, '').slice(0, 3);
      setInput('input[name="voMedico.lgPressArterialMax"]', sis, 'PA Máx');
      setInput('input[name="lgPressArterialMax"]', sis);
      setInput('#sistolicaPressao', sis);
      setInput('input[name="voMedico.lgPressArterialMin"]', dia, 'PA Mín');
      setInput('input[name="lgPressArterialMin"]', dia);
      setInput('#diastolicaPressao', dia);
      setInput('input[name="voMedico.lgPulsacao"]', pul, 'Pulso');
      setInput('input[name="lgPulsacao"]', pul);
      setInput('#pulsoPressao', pul);

      // 6. Biometria (Altura com vírgula, peso, IMC)
      var alt = campos['voMedico.lgAltura'] || campos['lgAltura'] || '';
      if (alt) {
        alt = String(alt).trim().replace(/[^\d,\.]/g, '');
        if (alt.includes('.')) alt = alt.replace('.', ',');
        else if (!alt.includes(',') && alt.length >= 3) alt = alt.slice(0, 1) + ',' + alt.slice(1, 3);
        alt = alt.slice(0, 4);
      }
      var peso = (campos['voMedico.lgPeso'] || campos['lgPeso'] || '').toString().replace(/\D/g, '').slice(0, 3);
      setInput('input[name="voMedico.lgAltura"]', alt, 'Altura');
      setInput('input[name="lgAltura"]', alt);
      setInput('#alturaBiotipo', alt);
      setInput('input[name="voMedico.lgPeso"]', peso, 'Peso');
      setInput('input[name="lgPeso"]', peso);
      setInput('#pesoBiotipo', peso);
      if (typeof win.TextoIMC === 'function') {
        try { win.TextoIMC(); } catch(_) {}
      }
      if (typeof win.calcularIMC === 'function') {
        try { win.calcularIMC(); } catch(_) {}
      }

      // 7. Quesitos Oficiais DPME
      var q1 = campos['fl_d_prev'] || 'N';
      var q2 = campos['fl_limit'] || 'N';
      var q3 = campos['fl_imped'] || 'N';
      var parecerVal = campos['voResult.voParecerFinal.flPfinal'] || 'F';

      setRadio('fl_d_prev', q1, q1 === 'S' ? 'idFl_d_prevS' : 'idFl_d_prevN', 'Quesito 1');
      if (typeof win.limpaCamposQuesitos === 'function') { try { win.limpaCamposQuesitos(q1); } catch(_) {} }
      setRadio('fl_limit', q2, q2 === 'S' ? 'idFl_limitS' : 'idFl_limitN', 'Quesito 2');
      if (typeof win.limpaCamposQuesitos === 'function') { try { win.limpaCamposQuesitos(q2); } catch(_) {} }
      setRadio('fl_imped', q3, q3 === 'S' ? 'idFl_impedS' : 'idFl_impedN', 'Quesito 3');
      if (typeof win.limpaCamposQuesitos === 'function') { try { win.limpaCamposQuesitos(q3); } catch(_) {} }

      // 8. Parecer Médico-Pericial (Suporta Radio e Checkbox do e-SISLA)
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

        if (otherEl) {
          otherEl.checked = false;
          trigger(otherEl);
        }

        if (targetEl) {
          if (targetEl.hasAttribute('disabled')) targetEl.removeAttribute('disabled');
          targetEl.disabled = false;
          if (!targetEl.checked) {
            try { targetEl.click(); } catch(_) {}
          }
          targetEl.checked = true;
          trigger(targetEl);
          destacarElemento(targetEl);
          preenchidos++;
          camposDetalhados.push('Parecer ' + (isFav ? 'Favorável' : 'Contrário'));
        }

        if (typeof win.mudaSituacao === 'function') { try { win.mudaSituacao(); } catch(_) {} }
        if (typeof win.escondeCampos === 'function') { try { win.escondeCampos(targetVal); } catch(_) {} }

        if (targetEl) {
          targetEl.checked = true;
          trigger(targetEl);
        }
        if (otherEl) otherEl.checked = false;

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

      // 9. Concessão (Dias, Início, CIDs)
      var diasSol = (campos['voResult.voParecerFinal.qtDiasPm'] || '').toString().replace(/\D/g, '').slice(0, 3);
      var dtIniSol = sanitizeText(campos['voResult.voParecerFinal.dtIniPm'], 10);
      setInput('input[name="voResult.voParecerFinal.qtDiasPm"]', diasSol, 'Dias');
      setInput('#qtDiasPm', diasSol);
      setInput('input[name="voResult.voParecerFinal.dtIniPm"]', dtIniSol, 'Data Início');
      if (typeof win.preenchePeriodo2 === 'function') {
        try { win.preenchePeriodo2(); } catch(_) {}
      }

      // CID 1
      var cid1 = sanitizeText(campos['cdCidPm'] || campos['voResult.voParecerFinal.cdCidPm'], 5);
      var descrCid1 = sanitizeText(campos['nmCidPm'] || campos['voResult.voParecerFinal.nmCidPm'], 65);
      setInput('input[name="cdCidPm"]', cid1, 'CID Principal');
      setInput('input[name="voResult.voParecerFinal.cdCidPm"]', cid1);
      setInput('#cdCidPm', cid1);
      var elNmCid1 = doc.getElementById('nmCidPm') || doc.querySelector('input[name="nmCidPm"]') || doc.querySelector('input[name="voResult.voParecerFinal.nmCidPm"]');
      if (elNmCid1) {
        elNmCid1.removeAttribute('disabled');
        elNmCid1.disabled = false;
        elNmCid1.value = descrCid1;
        trigger(elNmCid1);
        destacarElemento(elNmCid1);
      }
      setInput('#descrCidx', descrCid1);
      if (cid1 && typeof win.carregaAjaxCid === 'function') {
        try { win.carregaAjaxCid('cdCidPm', 'nmCidPm'); } catch(_) {}
      }

      // CID 2 (Secundário)
      var cid2 = sanitizeText(campos['cdCid2Pm'] || campos['voResult.voParecerFinal.cdCid2Pm'], 5);
      var descrCid2 = sanitizeText(campos['voResult.voParecerFinal.nmCidPm2'] || campos['voResult.voParecerFinal.nmCid2Pm'] || campos['nmCidPm2'], 65);
      if (cid2) {
        setInput('input[name="cdCid2Pm"]', cid2, 'CID Secundário');
        setInput('input[name="voResult.voParecerFinal.cdCid2Pm"]', cid2);
        setInput('#cdCid2Pm', cid2);
        var elNmCid2 = doc.getElementById('nmCid2Pm') || doc.querySelector('input[name="voResult.voParecerFinal.nmCidPm2"]') || doc.querySelector('input[name="voResult.voParecerFinal.nmCid2Pm"]');
        if (elNmCid2) {
          elNmCid2.removeAttribute('disabled');
          elNmCid2.disabled = false;
          elNmCid2.value = descrCid2;
          trigger(elNmCid2);
          destacarElemento(elNmCid2);
        }
        setInput('#descrCid2x', descrCid2);
        if (cid2 && typeof win.carregaAjaxCid === 'function') {
          try { win.carregaAjaxCid('cdCid2Pm', 'nmCid2Pm'); } catch(_) {}
        }
      }

      // 10. Justificativa Parecer Médico
      var elJust = doc.getElementById('justificaPericia') || doc.querySelector('textarea[name="voMedico.parRlComp"]');
      if (elJust) {
        elJust.removeAttribute('disabled');
        elJust.disabled = false;
      }
      setInput('textarea[name="voMedico.parRlComp"]', sanitizeText(campos['voMedico.parRlComp'], 2000), 'Justificativa');
      setInput('#justificaPericia', sanitizeText(campos['voMedico.parRlComp'], 2000));

      // 11. Rolagem suave para conferência médica
      var bg = doc.getElementById('blocoGeral') || doc.querySelector('fieldset') || doc.querySelector('textarea[name="voMedico.parRlCat"]');
      if (bg) {
        bg.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      // 12. Notificação visual de sucesso
      var proto = payloadObj.protocolo || 'Laudo';
      mostrarToast(`✅ ${proto}: ${preenchidos} campos preenchidos com sucesso! Role a página para conferir antes de concluir.`, 'sucesso');

      return { success: true, count: preenchidos };
    } catch(err) {
      console.error('[Ambiental e-SISLA] Erro durante o preenchimento:', err);
      mostrarToast('❌ Erro ao preencher campos do e-SISLA: ' + err.message, 'erro');
      return { success: false, error: err.message };
    }
  }

  // ==========================================
  // 3. WIDGET FLUTUANTE NA TELA DO E-SISLA
  // ==========================================
  // ==========================================
  // 3. WIDGET FLUTUANTE NA TELA DO E-SISLA & RECONHECIMENTO INTELIGENTE
  // ==========================================
  var activeMatchedPayload = null;
  var currentQueue = [];

  function normalizarTexto(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim();
  }

  function extrairIdentificacaoTela() {
    var { doc } = findTargetDoc();
    var protocolos = new Set();
    var nomes = new Set();
    var textos = [];

    function scan(d) {
      if (!d) return;
      try {
        // 1. Inputs e campos
        var inps = d.querySelectorAll('input, textarea, select');
        inps.forEach(el => {
          var n = (el.name || el.id || '').toLowerCase();
          var v = String(el.value || '').trim();
          if (/protocolo|atendimento|requerimento|laudo/.test(n) && v) {
            var m = v.match(/\d{6,12}/);
            if (m) protocolos.add(m[0]);
          }
          if (/servidor|paciente|periciado|nome/.test(n) && v && v.length >= 5 && !/crm|medico|perito|assistente/i.test(n)) {
            nomes.add(v);
          }
        });

        // 2. Células de tabelas e spans do cabeçalho
        var cells = d.querySelectorAll('td, th, span, b, div, p, font');
        cells.forEach(el => {
          var t = (el.textContent || '').trim();
          if (t.length >= 4 && t.length <= 160) {
            var mProt = t.match(/(?:protocolo|atendimento|requerimento|n[ºo])\s*[:\.]?\s*(\d{6,12})/i);
            if (mProt) protocolos.add(mProt[1]);
            
            var mNome = t.match(/(?:servidor|paciente|periciado|nome|nome\s+do\s+servidor)\s*[:\.]?\s*([A-ZÀ-Ú\s]{5,60})/i);
            if (mNome && !/perito|m[ée]dico|crm|assistente|diretor|unidade/i.test(mNome[1])) {
              nomes.add(mNome[1].trim());
            }

            if (/^\d{8,10}$/.test(t)) {
              protocolos.add(t);
            }
          }
        });

        var bodyTxt = (d.body ? d.body.innerText || d.body.textContent : '') || '';
        textos.push(bodyTxt.slice(0, 6000));
      } catch(_) {}
    }

    scan(document);
    if (doc !== document) scan(doc);

    try {
      var ifrs = document.querySelectorAll('iframe, frame');
      ifrs.forEach(ifr => {
        try {
          var ifrDoc = ifr.contentDocument || (ifr.contentWindow && ifr.contentWindow.document);
          if (ifrDoc) scan(ifrDoc);
        } catch(_) {}
      });
    } catch(_) {}

    return {
      protocolos: Array.from(protocolos),
      nomes: Array.from(nomes),
      rawText: textos.join(' ')
    };
  }

  function encontrarMatchNaTela(fila, ident) {
    if (!Array.isArray(fila) || !fila.length) return null;

    var rawLower = normalizarTexto(ident.rawText);

    // Passo 1: Busca por Protocolo (exatidão de 100%)
    for (var i = 0; i < fila.length; i++) {
      var item = fila[i];
      var protoDigits = String(item.protocolo || '').replace(/\D/g, '');
      if (protoDigits.length >= 6) {
        if (ident.protocolos.includes(protoDigits) || rawLower.includes(protoDigits)) {
          return { laudo: item, motivo: 'protocolo' };
        }
      }
    }

    // Passo 2: Busca por Nome do Servidor (exatidão de 95%)
    for (var j = 0; j < fila.length; j++) {
      var it = fila[j];
      var nomeNorm = normalizarTexto(it.servidor || it.paciente || '');
      var partes = nomeNorm.split(/\s+/).filter(w => w.length >= 3);
      if (partes.length >= 2) {
        var nomeCompletoNoTexto = rawLower.includes(nomeNorm);
        var primeiroEUltimoNoTexto = rawLower.includes(partes[0]) && rawLower.includes(partes[partes.length - 1]);
        
        var nomeNasCelulas = ident.nomes.some(n => {
          var nNorm = normalizarTexto(n);
          return nNorm.includes(nomeNorm) || (nNorm.includes(partes[0]) && nNorm.includes(partes[partes.length - 1]));
        });

        if (nomeCompletoNoTexto || (primeiroEUltimoNoTexto && (nomeNasCelulas || ident.nomes.length > 0))) {
          return { laudo: it, motivo: 'nome' };
        }
      }
    }

    return null;
  }

  // ==========================================
  // 3. HUD DE VERIFICAÇÃO PERICIAL (CHECKLIST)
  // ==========================================
  function verificarChecklistLaudoEsisla(targetDoc) {
    var { doc } = targetDoc ? { doc: targetDoc } : findTargetDoc();
    var checks = [];

    // 1. Identificação do Servidor
    var ident = extrairIdentificacaoTela();
    var hasProto = ident.protocolos.length > 0;
    var hasServ = ident.nomes.length > 0;
    checks.push({
      campo: 'Identificação do Periciado',
      el: null,
      ok: hasProto || hasServ,
      detalhe: hasProto ? `Prot. ${ident.protocolos[0]}` : (hasServ ? ident.nomes[0] : 'Não identificado')
    });

    // 2. Queixa e Duração
    var elQueixa = doc.querySelector('textarea[name="voMedico.parRlCat"]');
    var valQueixa = elQueixa ? elQueixa.value.trim() : '';
    checks.push({
      campo: 'Queixa e Duração',
      el: elQueixa,
      ok: valQueixa.length >= 20,
      detalhe: valQueixa ? `${valQueixa.length} caracteres` : 'Pendente de preenchimento'
    });

    // 3. Exame Físico Geral
    var elExame = doc.querySelector('textarea[name="voMedico.parRlExApres"]');
    var valExame = elExame ? elExame.value.trim() : '';
    checks.push({
      campo: 'Exame Físico Geral',
      el: elExame,
      ok: valExame.length >= 10,
      detalhe: valExame ? `${valExame.length} caracteres` : 'Pendente de preenchimento'
    });

    // 4. Parecer Médico
    var radFav = doc.querySelector('input[name*="flPfinal"][value="1"], #flPfinal1, input[name*="flPfinal"][value="S"]');
    var radContr = doc.querySelector('input[name*="flPfinal"][value="2"], #flPfinal2, input[name*="flPfinal"][value="N"]');
    var isFav = radFav && radFav.checked;
    var isContr = radContr && radContr.checked;
    var parecerDefinido = isFav || isContr;
    checks.push({
      campo: 'Parecer Médico',
      el: radFav || radContr,
      ok: parecerDefinido,
      detalhe: isFav ? 'FAVORÁVEL' : (isContr ? 'CONTRÁRIO' : 'Não selecionado')
    });

    // 5. Dias Concedidos
    var elDias = doc.querySelector('input[name="voResult.voParecerFinal.qtDiasPm"], input[name*="qtDias"]');
    var valDias = elDias ? parseInt(elDias.value, 10) : 0;
    var diasOk = isContr ? true : (valDias > 0);
    checks.push({
      campo: 'Dias Concedidos',
      el: elDias,
      ok: diasOk,
      detalhe: isContr ? '0 dias (Contrário)' : (valDias > 0 ? `${valDias} dias` : 'Obrigatório > 0 para parecer favorável')
    });

    // 6. CID-10 Principal
    var elCid = doc.querySelector('input[name="voResult.voParecerFinal.cdCidPm"], input[name*="cdCid"]');
    var valCid = elCid ? elCid.value.trim().toUpperCase() : '';
    checks.push({
      campo: 'CID-10 Principal',
      el: elCid,
      ok: valCid.length >= 3,
      detalhe: valCid || 'Código CID não inserido'
    });

    // 7. Resposta aos Quesitos
    var q1 = doc.querySelector('input[name*="Quesito1"]:checked, input[name*="flQ1"]:checked');
    var q2 = doc.querySelector('input[name*="Quesito2"]:checked, input[name*="flQ2"]:checked');
    var q3 = doc.querySelector('input[name*="Quesito3"]:checked, input[name*="flQ3"]:checked');
    var quesitosOk = !!(q1 && q2 && q3);
    checks.push({
      campo: 'Resposta aos 3 Quesitos',
      el: q1 || doc.querySelector('input[name*="Quesito1"]'),
      ok: quesitosOk,
      detalhe: quesitosOk ? '1, 2 e 3 respondidos' : 'Quesitos pendentes'
    });

    // 8. Justificativa Parecer Médico
    var elJust = doc.getElementById('justificaPericia') || doc.querySelector('textarea[name*="justifica"]');
    var valJust = elJust ? elJust.value.trim() : '';
    checks.push({
      campo: 'Justificativa Pericial DPME',
      el: elJust,
      ok: valJust.length >= 25,
      detalhe: valJust ? `${valJust.length} caracteres` : 'Fundamentação pericial pendente'
    });

    return checks;
  }

  function abrirModalChecklistSeguranca() {
    var old = document.getElementById('ambientalChecklistModal');
    if (old) old.remove();

    var checks = verificarChecklistLaudoEsisla();
    var okCount = checks.filter(c => c.ok).length;
    var totalCount = checks.length;
    var isAllOk = okCount === totalCount;

    var modal = document.createElement('div');
    modal.id = 'ambientalChecklistModal';
    modal.className = 'ambiental-paste-modal-backdrop';

    var itemsHtml = checks.map(c => `
      <div class="ambiental-checklist-item ${c.ok ? 'item-ok' : 'item-warn'}" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:8px;background:${c.ok ? '#F0FDF4' : '#FFFBEB'};border:1px solid ${c.ok ? '#BBF7D0' : '#FDE68A'};margin-bottom:8px;cursor:pointer" title="Clique para rolar até este campo no formulário">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:16px">${c.ok ? '✅' : '⚠️'}</span>
          <div>
            <strong style="font-size:12.5px;color:${c.ok ? '#166534' : '#92400E'};display:block">${c.campo}</strong>
            <span style="font-size:11px;color:${c.ok ? '#15803D' : '#B45309'}">${c.detalhe}</span>
          </div>
        </div>
        <span style="font-size:11px;font-weight:700;color:${c.ok ? '#16A34A' : '#D97706'}">${c.ok ? 'Conforme' : 'Ajustar ↗'}</span>
      </div>
    `).join('');

    modal.innerHTML = `
      <div class="ambiental-paste-dialog" style="max-width:540px">
        <div class="ambiental-paste-head" style="background:${isAllOk ? '#F0FDF4' : '#FFFBEB'};border-bottom:1px solid ${isAllOk ? '#BBF7D0' : '#FDE68A'}">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="font-size:22px">${isAllOk ? '🛡️' : '📋'}</span>
            <div>
              <strong style="color:${isAllOk ? '#166534' : '#92400E'};font-size:14px;display:block">HUD de Verificação Pericial e-SISLA</strong>
              <span style="font-size:11px;color:${isAllOk ? '#15803D' : '#B45309'}">${isAllOk ? '100% dos campos obrigatórios conferidos e prontos para gravação!' : `${totalCount - okCount} campo(s) pendente(s) antes de salvar`}</span>
            </div>
          </div>
          <button type="button" class="ambiental-paste-close" id="ambientalChecklistClose">✕</button>
        </div>
        <div class="ambiental-paste-body" style="max-height:360px;overflow-y:auto;padding:16px">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;font-size:12px;color:#475569">
            <span>Status dos requisitos DPME:</span>
            <strong style="color:${isAllOk ? '#16A34A' : '#D97706'}">${okCount} de ${totalCount} requisitos atendidos</strong>
          </div>
          ${itemsHtml}
        </div>
        <div class="ambiental-paste-foot">
          <button type="button" class="ambiental-btn-sec" id="ambientalChecklistFechar">Fechar</button>
          <button type="button" class="ambiental-btn-pri" id="ambientalChecklistReescanear">🔄 Re-verificar</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('ambientalChecklistClose').addEventListener('click', () => modal.remove());
    document.getElementById('ambientalChecklistFechar').addEventListener('click', () => modal.remove());
    document.getElementById('ambientalChecklistReescanear').addEventListener('click', () => {
      modal.remove();
      abrirModalChecklistSeguranca();
    });

    modal.querySelectorAll('.ambiental-checklist-item').forEach((row, idx) => {
      row.addEventListener('click', () => {
        var c = checks[idx];
        if (c && c.el) {
          try {
            c.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            c.el.focus();
            destacarElemento(c.el);
            modal.remove();
          } catch(_) {}
        }
      });
    });
  }

  // ==========================================
  // 4. SCRAPER DE AGENDA E-SISLA (1-CLIQUE)
  // ==========================================
  function extrairAgendaEsislaDaTela(targetDoc) {
    var d = targetDoc || document;
    var rows = [];
    var tables = d.querySelectorAll('table');

    tables.forEach(table => {
      var trs = table.querySelectorAll('tr');
      if (trs.length < 2) return;

      var headerText = (table.querySelector('tr')?.innerText || table.innerText || '').toLowerCase();
      var looksLikeAgenda = /hor[áa]rio|protocolo|servidor|periciando|paciente|requerente/i.test(headerText);
      if (!looksLikeAgenda) return;

      trs.forEach((tr, rIdx) => {
        var tds = tr.querySelectorAll('td');
        if (tds.length < 3) return;
        var textRow = (tr.innerText || '').trim();

        var mProto = textRow.match(/(?:20\d{2}[\.\/]?\d{2}[\.\/]?\d{4,8}|\b\d{8,12}\b)/);
        var mHora = textRow.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/);
        var mCpf = textRow.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/);
        var mRg = textRow.match(/\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dX]\b/i);

        var possivelNome = '';
        tds.forEach(td => {
          var txt = (td.innerText || '').trim();
          if (txt.length >= 6 && txt.length <= 60 && !/\d{4}/.test(txt) && !/protocolo|hor[áa]rio|status|compareceu|agendado/i.test(txt)) {
            if (/^[A-ZÀ-Ú\s]+$/i.test(txt) && txt.split(/\s+/).length >= 2) {
              if (!possivelNome || txt.length > possivelNome.length) possivelNome = txt;
            }
          }
        });

        if (mProto || (mHora && possivelNome)) {
          rows.push({
            id: mProto ? mProto[0].replace(/\D/g, '') : `agenda_${rIdx}`,
            protocolo: mProto ? mProto[0] : '',
            horario: mHora ? mHora[0] : '08:00',
            servidor: possivelNome || 'Servidor',
            cpf: mCpf ? mCpf[0] : '',
            rg: mRg ? mRg[0] : '',
            cargo: '',
            tipo: 'Perícia Médica e-SISLA'
          });
        }
      });
    });

    return rows;
  }

  function importarAgendaEsisla(agendaRows) {
    if (!agendaRows || !agendaRows.length) {
      mostrarToast('Nenhum agendamento detectado nesta tela do e-SISLA.', 'erro');
      return;
    }

    var hoje = new Date().toISOString().split('T')[0];
    var payload = {
      data: hoje,
      itens: agendaRows
    };

    chrome.storage.local.set({
      ambiental_esisla_scraped_agenda: payload,
      ambiental_esisla_last_scraped_at: new Date().toISOString()
    }, () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(JSON.stringify(payload, null, 2)).catch(() => {});
      }

      chrome.runtime.sendMessage({
        action: 'AGENDA_ESISLA_CAPTURADA',
        payload: payload
      });

      mostrarToast(`✅ ${agendaRows.length} agendamentos extraídos da agenda e-SISLA! Sincronizados com o Ambiental.`, 'sucesso');
    });
  }

  function criarWidgetFlutuante() {
    if (window.top !== window && !isEsislaDoc(document)) return;
    if (document.getElementById('ambientalEsislaWidget')) return;

    var widget = document.createElement('div');
    widget.id = 'ambientalEsislaWidget';
    widget.className = 'ambiental-widget-container';
    
    widget.innerHTML = `
      <div class="ambiental-widget-pill" id="ambientalWidgetPill">
        <div class="ambiental-widget-brand" id="ambientalWidgetTrigger" title="Clique para verificar correspondência e preencher">
          <span class="ambiental-widget-bolt">⚡</span>
          <span class="ambiental-widget-title">Ambiental e-SISLA</span>
          <span class="ambiental-widget-status-dot" id="ambientalWidgetDot"></span>
        </div>
        <div class="ambiental-widget-info" id="ambientalWidgetInfo">
          <span id="ambientalWidgetProto">Analisando periciado...</span>
        </div>
        <button type="button" class="ambiental-widget-btn-check" id="ambientalWidgetBtnCheck" style="display:none" title="Conferir Checklist de Segurança do Laudo (HUD)">
          📋 Checklist
        </button>
        <button type="button" class="ambiental-widget-btn-agenda" id="ambientalWidgetBtnAgenda" style="display:none" title="Importar grade de perícias do dia para o Ambiental">
          📅 Importar Agenda
        </button>
        <button type="button" class="ambiental-widget-btn-fill disabled" id="ambientalWidgetBtnFill" title="Aguardando identificação do periciado" disabled>
          🔒 Bloqueado
        </button>
        <button type="button" class="ambiental-widget-btn-menu" id="ambientalWidgetBtnMenu" title="Fila de laudos do dia e opções">
          ▾
        </button>
      </div>

      <div class="ambiental-widget-dropdown" id="ambientalWidgetDropdown" style="display:none">
        <div id="ambientalQueueContainer"></div>
        <div class="ambiental-widget-menu-item" id="ambientalMenuChecklist" style="display:none">
          📋 Checklist Pericial (HUD de Segurança)
        </div>
        <div class="ambiental-widget-menu-item" id="ambientalMenuImportarAgenda" style="display:none">
          📅 Importar Agenda do e-SISLA
        </div>
        <div class="ambiental-widget-menu-item" id="ambientalMenuColarClip">
          📋 Colar da Área de Transferência
        </div>
        <div class="ambiental-widget-menu-item" id="ambientalMenuColarManual">
          ✍️ Inserir JSON Manualmente
        </div>
        <div class="ambiental-widget-menu-item" id="ambientalMenuRecarregar">
          🔄 Re-escanear Periciado na Tela
        </div>
        <div class="ambiental-widget-menu-divider"></div>
        <div class="ambiental-widget-menu-item" id="ambientalMenuMinimizar">
          ➖ Minimizar Botão
        </div>
      </div>
    `;

    document.body.appendChild(widget);

    atualizarInfoWidget();

    var btnFill = document.getElementById('ambientalWidgetBtnFill');
    var btnTrigger = document.getElementById('ambientalWidgetTrigger');
    var btnMenu = document.getElementById('ambientalWidgetBtnMenu');
    var dropdown = document.getElementById('ambientalWidgetDropdown');
    var btnCheck = document.getElementById('ambientalWidgetBtnCheck');
    var btnAgenda = document.getElementById('ambientalWidgetBtnAgenda');
    var menuChecklist = document.getElementById('ambientalMenuChecklist');
    var menuAgenda = document.getElementById('ambientalMenuImportarAgenda');

    if (btnCheck) btnCheck.addEventListener('click', abrirModalChecklistSeguranca);
    if (menuChecklist) menuChecklist.addEventListener('click', abrirModalChecklistSeguranca);
    if (btnAgenda) btnAgenda.addEventListener('click', () => {
      var agRows = extrairAgendaEsislaDaTela();
      importarAgendaEsisla(agRows);
    });
    if (menuAgenda) menuAgenda.addEventListener('click', () => {
      var agRows = extrairAgendaEsislaDaTela();
      importarAgendaEsisla(agRows);
    });

    btnFill.addEventListener('click', dispararPreenchimentoAtual);
    btnTrigger.addEventListener('click', () => {
      if (activeMatchedPayload) {
        dispararPreenchimentoAtual();
      } else {
        dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
      }
    });

    btnMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
    });

    document.addEventListener('click', () => {
      if (dropdown) dropdown.style.display = 'none';
    });

    document.getElementById('ambientalMenuColarClip').addEventListener('click', colarDoClipboard);
    document.getElementById('ambientalMenuColarManual').addEventListener('click', abrirModalColagemManual);
    document.getElementById('ambientalMenuRecarregar').addEventListener('click', () => {
      atualizarInfoWidget();
      mostrarToast('🔄 Tela do e-SISLA re-escaneada!', 'sucesso');
    });
    document.getElementById('ambientalMenuMinimizar').addEventListener('click', () => {
      widget.classList.toggle('minimized');
    });

    tornarArrastavel(widget);
  }

  function renderizarListaFilaNoDropdown(fila) {
    var container = document.getElementById('ambientalQueueContainer');
    if (!container) return;

    if (!fila || !fila.length) {
      container.innerHTML = `
        <div class="ambiental-widget-menu-header">
          <span>📋 Fila de Laudos do Dia (0)</span>
        </div>
        <div style="padding:10px 14px;font-size:11px;color:#94A3B8;line-height:1.35">
          Nenhuma ficha na fila.<br>No sistema Ambiental, abra a Ficha e confirme para adicionar à fila.
        </div>
        <div class="ambiental-widget-menu-divider"></div>
      `;
      return;
    }

    var htmlItens = fila.map((it, idx) => {
      var isMatch = activeMatchedPayload && String(activeMatchedPayload.protocolo || '') === String(it.protocolo || '');
      var isDone = it.status === 'preenchido';
      var pac = it.servidor || it.paciente || 'Servidor';
      return `
        <div class="ambiental-queue-item ${isMatch ? 'active-match' : ''}" data-idx="${idx}" title="Clique para selecionar este laudo manualmente">
          <div class="queue-item-row">
            <strong style="color:${isMatch ? '#00C95A' : '#0F172A'}">${it.protocolo || 'Sem prot.'}</strong>
            <span class="queue-status ${isDone ? 'preenchido' : 'pendente'}">${isDone ? '✓ Preenchido' : 'Pendente'}</span>
          </div>
          <div class="queue-item-name">${pac}</div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="ambiental-widget-menu-header">
        <span>📋 Fila do Dia (${fila.length})</span>
        <button type="button" id="btnLimparFilaDropdown" style="background:transparent;border:none;color:#EF4444;cursor:pointer;font-size:11px;font-weight:700;padding:2px 4px" title="Limpar todos os laudos da fila">🗑️ Limpar</button>
      </div>
      <div class="ambiental-queue-items-list" id="ambientalQueueList">
        ${htmlItens}
      </div>
      <div class="ambiental-widget-menu-divider"></div>
    `;

    var btnClear = document.getElementById('btnLimparFilaDropdown');
    if (btnClear) {
      btnClear.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm('Deseja limpar todos os laudos da fila da extensão?')) {
          chrome.runtime.sendMessage({ action: 'LIMPAR_FILA' }, () => {
            atualizarInfoWidget();
          });
        }
      });
    }

    var items = container.querySelectorAll('.ambiental-queue-item');
    items.forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        var idx = Number(el.dataset.idx);
        if (fila[idx]) {
          selecionarLaudoManualmente(fila[idx]);
          var dropdown = document.getElementById('ambientalWidgetDropdown');
          if (dropdown) dropdown.style.display = 'none';
        }
      });
    });
  }

  var isSearchModeActive = false;
  var currentSearchCandidate = null;
  var autoFillPollingInterval = null;

  function detectarCampoPesquisaProtocolo() {
    function findInDoc(d) {
      if (!d) return null;
      try {
        var inp = d.getElementById('strProtocolo') ||
                  d.querySelector('input[name="strProtocolo"]') ||
                  d.querySelector('input[name="protocolo"]') ||
                  d.querySelector('input[name*="Protocolo"]');
        if (inp) return { input: inp, doc: d };
      } catch(_) {}
      return null;
    }

    var res = findInDoc(document);
    if (res) return res;

    // Busca em frames e iframes
    var iframes = document.querySelectorAll('iframe, frame');
    for (var i = 0; i < iframes.length; i++) {
      try {
        var idoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
        var r = findInDoc(idoc);
        if (r) return r;
      } catch(_) {}
    }

    return null;
  }

  function clicarBotaoBuscarEsisla(targetDoc) {
    function findBtn(d) {
      if (!d) return null;
      try {
        return d.querySelector('input[type="image"][src*="btn_Buscar"]') ||
               d.querySelector('input.botao_side[src*="Buscar"]') ||
               d.querySelector('input.botao_side[title="Buscar"]') ||
               d.querySelector('input[type="image"][title="Buscar"]') ||
               d.querySelector('input[src*="btn_Buscar"]') ||
               d.querySelector('input[src*="Buscar"]') ||
               d.querySelector('input[value="Buscar"]') ||
               d.querySelector('button[title="Buscar"]');
      } catch(_) {
        return null;
      }
    }

    var btn = findBtn(targetDoc || document);
    if (btn) {
      btn.click();
      return true;
    }

    var iframes = document.querySelectorAll('iframe, frame');
    for (var i = 0; i < iframes.length; i++) {
      try {
        var idoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
        var b = findBtn(idoc);
        if (b) {
          b.click();
          return true;
        }
      } catch(_) {}
    }

    return false;
  }

  function renderizarAssistenteBuscaInline(input, candidate, doc) {
    if (!input || !candidate) return;
    var d = doc || document;

    var existing = d.getElementById('ambientalSearchInlineCard');
    var proto = candidate.protocolo || 'Sem Prot.';
    var pac = candidate.servidor || candidate.paciente || 'Servidor';

    if (existing) {
      var protoStrong = existing.querySelector('strong');
      var pacSmall = existing.querySelector('small');
      if (protoStrong) protoStrong.textContent = `Próximo da Fila: Prot. ${proto}`;
      if (pacSmall) pacSmall.textContent = pac;
      return;
    }

    var card = d.createElement('div');
    card.id = 'ambientalSearchInlineCard';
    card.className = 'ambiental-search-inline-card';
    card.innerHTML = `
      <div class="search-inline-info">
        <span class="search-inline-bolt">⚡</span>
        <div>
          <strong>Próximo da Fila: Prot. ${proto}</strong>
          <small>${pac}</small>
        </div>
      </div>
      <button type="button" class="btn-search-entrar-preencher" id="btnSearchInlineEntrarPreencher" title="Preenche o protocolo, pesquisa e preenche o laudo automaticamente ao abrir">
        ⚡ Entrar e Preencher
      </button>
    `;

    var parentP = input.closest('p') || input.parentElement;
    if (parentP && parentP.parentElement) {
      parentP.parentElement.insertBefore(card, parentP.nextSibling);
    } else if (input.parentElement) {
      input.parentElement.appendChild(card);
    }

    var btn = card.querySelector('#btnSearchInlineEntrarPreencher');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        acionarEntrarEPreencher(candidate, { input: input, doc: d });
      });
    }
  }

  function acionarEntrarEPreencher(payload, searchContext) {
    if (!payload || !payload.protocolo) {
      mostrarToast('❌ Nenhum protocolo válido encontrado para busca.', 'erro');
      return;
    }

    var protoDigits = String(payload.protocolo).replace(/\D/g, '');
    var pac = payload.servidor || payload.paciente || 'Servidor';

    // 1. Preenche o campo de protocolo na tela
    var sc = searchContext || detectarCampoPesquisaProtocolo();
    if (sc && sc.input) {
      sc.input.focus();
      sc.input.value = protoDigits;
      try {
        sc.input.dispatchEvent(new Event('input', { bubbles: true }));
        sc.input.dispatchEvent(new Event('change', { bubbles: true }));
        sc.input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
      } catch(_) {}
      try {
        sc.input.classList.add('ambiental-filled-glow');
        setTimeout(() => sc.input.classList.remove('ambiental-filled-glow'), 2000);
      } catch(_) {}
    }

    // 2. Salva a diretiva para preenchimento automático assim que a ficha abrir
    chrome.storage.local.set({
      ambiental_auto_fill_target: {
        protocolo: protoDigits,
        servidor: pac,
        payload: payload,
        timestamp: Date.now()
      }
    }, () => {
      mostrarToast(`⏳ Protocolo ${protoDigits} preenchido. Clicando em Buscar...`, 'info');

      // 3. Clica no botão Buscar após 160ms
      setTimeout(() => {
        var clicou = clicarBotaoBuscarEsisla(sc ? sc.doc : document);
        if (!clicou && sc && sc.input && sc.input.form) {
          sc.input.form.submit();
        }

        // Inicia observador para preencher assim que o formulário do laudo aparecer
        iniciarObservadorAutoFill();
      }, 160);
    });
  }

  function verificarAutoFillPendente() {
    chrome.storage.local.get(['ambiental_auto_fill_target'], (res) => {
      var target = res.ambiental_auto_fill_target;
      if (!target || !target.payload) return;

      if (Date.now() - (target.timestamp || 0) > 120000) {
        chrome.storage.local.remove(['ambiental_auto_fill_target']);
        return;
      }

      var { doc } = findTargetDoc();
      if (isLaudoDoc(doc)) {
        if (autoFillPollingInterval) {
          clearInterval(autoFillPollingInterval);
          autoFillPollingInterval = null;
        }

        chrome.storage.local.remove(['ambiental_auto_fill_target'], () => {
          var execRes = executarPreenchimento(target.payload);
          if (execRes && execRes.success) {
            chrome.runtime.sendMessage({
              action: 'MARCAR_FICHA_PREENCHIDA',
              protocolo: target.protocolo,
              servidor: target.servidor
            });
            mostrarToast(`🎉 Atendimento de ${target.servidor} (Prot. ${target.protocolo}) preenchido com sucesso!`, 'sucesso');
            atualizarInfoWidget();
          }
        });
      }
    });
  }

  function iniciarObservadorAutoFill() {
    if (autoFillPollingInterval) clearInterval(autoFillPollingInterval);
    var attempts = 0;
    autoFillPollingInterval = setInterval(() => {
      attempts++;
      verificarAutoFillPendente();
      if (attempts >= 40) {
        clearInterval(autoFillPollingInterval);
        autoFillPollingInterval = null;
      }
    }, 300);
  }

  function selecionarLaudoManualmente(item) {
    if (!item) return;
    activeMatchedPayload = item;
    var btnFill = document.getElementById('ambientalWidgetBtnFill');
    var protoEl = document.getElementById('ambientalWidgetProto');
    var dot = document.getElementById('ambientalWidgetDot');
    var pac = item.servidor || item.paciente || 'Servidor';
    var pacShort = pac.length > 18 ? pac.slice(0, 18) + '…' : pac;

    var sc = detectarCampoPesquisaProtocolo();
    if (sc && sc.input) {
      currentSearchCandidate = item;
      isSearchModeActive = true;
      renderizarAssistenteBuscaInline(sc.input, item, sc.doc);
      if (protoEl) {
        protoEl.innerHTML = `<span style="color:#0284C7;font-weight:800">🔍 Prot. ${item.protocolo}</span> · ${pacShort}`;
        protoEl.title = `Laudo de ${pac} (${item.protocolo}) selecionado para busca. Clique em Entrar e Preencher!`;
      }
      if (dot) {
        dot.style.background = '#0284C7';
        dot.style.boxShadow = '0 0 8px rgba(2, 132, 199, 0.6)';
      }
      if (btnFill) {
        btnFill.disabled = false;
        btnFill.classList.remove('disabled');
        btnFill.classList.add('search-mode');
        btnFill.style.opacity = '1';
        btnFill.style.pointerEvents = 'auto';
        btnFill.innerHTML = '⚡ Entrar e Preencher';
        btnFill.title = `Preencher protocolo ${item.protocolo}, clicar em Buscar e preencher a ficha ao abrir`;
      }
      mostrarToast(`⚡ Laudo de ${pac} (${item.protocolo}) selecionado para busca. Clique em Entrar e Preencher!`, 'info');
      return;
    }

    if (protoEl) {
      protoEl.innerHTML = `<span style="color:#0284C7;font-weight:800">📋 ${item.protocolo}</span> · ${pacShort}`;
      protoEl.title = `Laudo selecionado manualmente: ${pac} (${item.protocolo})`;
    }
    if (dot) {
      dot.style.background = '#0284C7';
      dot.style.boxShadow = '0 0 8px rgba(2, 132, 199, 0.6)';
    }
    if (btnFill) {
      btnFill.disabled = false;
      btnFill.classList.remove('disabled');
      btnFill.classList.remove('search-mode');
      btnFill.style.opacity = '1';
      btnFill.style.pointerEvents = 'auto';
      btnFill.innerHTML = '⚡ Preencher';
      btnFill.title = `Preencher laudo de ${pac}`;
    }
    mostrarToast(`⚡ Laudo de ${pac} (${item.protocolo}) selecionado manualmente. Clique em Preencher!`, 'sucesso');
  }

  function atualizarInfoWidget() {
    chrome.storage.local.get(['ambiental_esisla_queue', 'ambiental_latest_esisla'], (result) => {
      var fila = Array.isArray(result.ambiental_esisla_queue) ? result.ambiental_esisla_queue : [];
      if (!fila.length && result.ambiental_latest_esisla) {
        fila = [result.ambiental_latest_esisla];
      }
      currentQueue = fila;

      var ident = extrairIdentificacaoTela();
      var matchResult = encontrarMatchNaTela(fila, ident);

      var protoEl = document.getElementById('ambientalWidgetProto');
      var dot = document.getElementById('ambientalWidgetDot');
      var btnFill = document.getElementById('ambientalWidgetBtnFill');
      var btnCheck = document.getElementById('ambientalWidgetBtnCheck');
      var btnAgenda = document.getElementById('ambientalWidgetBtnAgenda');
      var menuChecklist = document.getElementById('ambientalMenuChecklist');
      var menuAgenda = document.getElementById('ambientalMenuImportarAgenda');

      var { doc } = findTargetDoc();

      // 1. HUD Checklist de Segurança Pericial (visível em telas de laudo)
      if (isLaudoDoc(doc)) {
        var checks = verificarChecklistLaudoEsisla(doc);
        var okCount = checks.filter(c => c.ok).length;
        var totalCount = checks.length;
        if (btnCheck) {
          btnCheck.style.display = 'inline-flex';
          btnCheck.innerHTML = `📋 ${okCount}/${totalCount}`;
          if (okCount === totalCount) {
            btnCheck.classList.remove('has-warnings');
            btnCheck.title = 'Checklist 100% Conforme! Pronto para gravar.';
          } else {
            btnCheck.classList.add('has-warnings');
            btnCheck.title = `${totalCount - okCount} requisito(s) pendente(s) no laudo. Clique para conferir!`;
          }
        }
        if (menuChecklist) menuChecklist.style.display = 'block';
      } else {
        if (btnCheck) btnCheck.style.display = 'none';
        if (menuChecklist) menuChecklist.style.display = 'none';
      }

      // 2. Importação 1-Clique da Grade do e-SISLA (visível em telas de agendamento/tabelas)
      var agRows = extrairAgendaEsislaDaTela(doc);
      if (agRows && agRows.length > 0) {
        if (btnAgenda) {
          btnAgenda.style.display = 'inline-flex';
          btnAgenda.innerHTML = `📅 Importar (${agRows.length})`;
          btnAgenda.title = `Clique para importar ${agRows.length} agendamentos desta tela para o Ambiental`;
        }
        if (menuAgenda) {
          menuAgenda.style.display = 'block';
          menuAgenda.innerHTML = `📅 Importar Agenda (${agRows.length} itens)`;
        }
      } else {
        if (btnAgenda) btnAgenda.style.display = 'none';
        if (menuAgenda) menuAgenda.style.display = 'none';
      }

      renderizarListaFilaNoDropdown(fila);

      // CASO 1: Encontrou tela de laudo com match de paciente/protocolo
      if (matchResult && matchResult.laudo) {
        isSearchModeActive = false;
        currentSearchCandidate = null;
        activeMatchedPayload = matchResult.laudo;
        var laudo = matchResult.laudo;
        var proto = laudo.protocolo || '';
        var pac = laudo.servidor || laudo.paciente || 'Servidor';
        var pacShort = pac.length > 18 ? pac.slice(0, 18) + '…' : pac;

        if (protoEl) {
          protoEl.innerHTML = `<span style="color:#00C95A;font-weight:800">✓ ${proto}</span> · ${pacShort}`;
          protoEl.title = `Periciado identificado na tela: ${pac} (Prot. ${proto}) [via ${matchResult.motivo}]`;
        }
        if (dot) {
          dot.style.background = '#00E676';
          dot.style.boxShadow = '0 0 8px #00E676';
        }
        if (btnFill) {
          btnFill.disabled = false;
          btnFill.classList.remove('disabled');
          btnFill.classList.remove('search-mode');
          btnFill.style.opacity = '1';
          btnFill.style.pointerEvents = 'auto';
          btnFill.innerHTML = '⚡ Preencher';
          btnFill.title = `Clique para preencher o laudo de ${pac}`;
        }
        return;
      }

      // CASO 2: Tela de busca de protocolo (strProtocolo + btn_Buscar)
      var sc = detectarCampoPesquisaProtocolo();
      if (sc && sc.input && fila.length > 0) {
        var candidate = currentSearchCandidate || fila.find(f => f.status !== 'preenchido') || fila[0];
        currentSearchCandidate = candidate;
        isSearchModeActive = true;
        activeMatchedPayload = null;

        var candProto = candidate.protocolo || '';
        var candPac = candidate.servidor || candidate.paciente || 'Servidor';
        var candShort = candPac.length > 18 ? candPac.slice(0, 18) + '…' : candPac;

        renderizarAssistenteBuscaInline(sc.input, candidate, sc.doc);

        if (protoEl) {
          protoEl.innerHTML = `<span style="color:#0284C7;font-weight:800">🔍 Prot. ${candProto}</span> · ${candShort}`;
          protoEl.title = `Pronto para buscar e preencher: ${candPac} (Prot. ${candProto}). Clique em 'Entrar e Preencher'!`;
        }
        if (dot) {
          dot.style.background = '#0284C7';
          dot.style.boxShadow = '0 0 8px rgba(2, 132, 199, 0.6)';
        }
        if (btnFill) {
          btnFill.disabled = false;
          btnFill.classList.remove('disabled');
          btnFill.classList.add('search-mode');
          btnFill.style.opacity = '1';
          btnFill.style.pointerEvents = 'auto';
          btnFill.innerHTML = '⚡ Entrar e Preencher';
          btnFill.title = `Preencher protocolo ${candProto}, clicar em Buscar e preencher a ficha ao abrir!`;
        }
        return;
      }

      // CASO 3: Sem match / bloqueado
      isSearchModeActive = false;
      currentSearchCandidate = null;
      activeMatchedPayload = null;
      if (dot) dot.style.boxShadow = 'none';

      if (btnFill) {
        btnFill.disabled = true;
        btnFill.classList.add('disabled');
        btnFill.classList.remove('search-mode');
        btnFill.style.opacity = '0.55';
        btnFill.style.pointerEvents = 'none';
        btnFill.innerHTML = '🔒 Bloqueado';
        btnFill.title = 'Abra no e-SISLA a tela de busca ou a tela do periciado que possui laudo na fila para liberar o preenchimento.';
      }

      if (protoEl) {
        if (fila.length > 0) {
          protoEl.innerHTML = `<span style="color:#F59E0B">⚠️ Periciado não bate</span> <small style="color:#94A3B8">(${fila.length} na fila)</small>`;
          protoEl.title = `${fila.length} laudo(s) disponível(is) na fila, mas nenhum coincide com o protocolo/nome desta tela. Abra a tela de busca ou selecione manualmente no menu ▾.`;
          if (dot) dot.style.background = '#F59E0B';
        } else {
          protoEl.textContent = 'Fila vazia (gere no Ambiental)';
          protoEl.title = 'Gere a ficha de um periciado no sistema Ambiental para adicionar à fila.';
          if (dot) dot.style.background = '#94A3B8';
        }
      }
    });
  }

  function dispararPreenchimentoAtual() {
    if (isSearchModeActive && currentSearchCandidate) {
      var sc = detectarCampoPesquisaProtocolo();
      acionarEntrarEPreencher(currentSearchCandidate, sc);
      return;
    }

    if (!activeMatchedPayload) {
      mostrarToast('🔒 Nenhum periciado correspondente identificado na tela do e-SISLA. Selecione um laudo no menu ▾.', 'erro');
      return;
    }
    var res = executarPreenchimento(activeMatchedPayload);
    if (res && res.success) {
      chrome.runtime.sendMessage({
        action: 'MARCAR_FICHA_PREENCHIDA',
        protocolo: activeMatchedPayload.protocolo,
        servidor: activeMatchedPayload.servidor || activeMatchedPayload.paciente
      });
      atualizarInfoWidget();
    }
  }

  function colarDoClipboard() {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(text => {
        try {
          var parsed = JSON.parse(text);
          if (parsed && (parsed.campos_esisla || parsed['voMedico.parRlCat'] || parsed.protocolo)) {
            chrome.runtime.sendMessage({ action: 'ADICIONAR_FICHA_FILA', payload: parsed }, () => {
              executarPreenchimento(parsed);
              atualizarInfoWidget();
            });
          } else {
            abrirModalColagemManual();
          }
        } catch(_) {
          abrirModalColagemManual();
        }
      }).catch(() => {
        abrirModalColagemManual();
      });
    } else {
      abrirModalColagemManual();
    }
  }

  function abrirModalColagemManual() {
    var old = document.getElementById('ambientalPasteModal');
    if (old) old.remove();

    var modal = document.createElement('div');
    modal.id = 'ambientalPasteModal';
    modal.className = 'ambiental-paste-modal-backdrop';
    modal.innerHTML = `
      <div class="ambiental-paste-dialog">
        <div class="ambiental-paste-head">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:20px">⚡</span>
            <strong>Preencher e-SISLA com JSON</strong>
          </div>
          <button type="button" class="ambiental-paste-close" id="ambientalPasteClose">✕</button>
        </div>
        <div class="ambiental-paste-body">
          <p>Cole o JSON do laudo gerado no sistema <strong>Ambiental</strong> abaixo e clique em <em>Preencher Agora</em>:</p>
          <textarea id="ambientalPasteText" placeholder='Cole aqui com Ctrl + V {"protocolo": ...}'></textarea>
        </div>
        <div class="ambiental-paste-foot">
          <button type="button" class="ambiental-btn-sec" id="ambientalPasteCancel">Cancelar</button>
          <button type="button" class="ambiental-btn-pri" id="ambientalPasteExec">⚡ Preencher Agora</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    var ta = document.getElementById('ambientalPasteText');
    ta.focus();

    function fechar() { modal.remove(); }
    document.getElementById('ambientalPasteClose').onclick = fechar;
    document.getElementById('ambientalPasteCancel').onclick = fechar;

    document.getElementById('ambientalPasteExec').onclick = () => {
      var val = ta.value.trim();
      if (!val) { alert('Por favor, cole o JSON do laudo.'); return; }
      try {
        var obj = JSON.parse(val);
        chrome.runtime.sendMessage({ action: 'SALVAR_FICHA', payload: obj });
        executarPreenchimento(obj);
        atualizarInfoWidget();
        fechar();
      } catch(e) {
        alert('JSON inválido: ' + e.message);
      }
    };
  }

  function mostrarToast(msg, tipo) {
    var old = document.getElementById('ambientalToast');
    if (old) old.remove();

    var toast = document.createElement('div');
    toast.id = 'ambientalToast';
    toast.className = 'ambiental-floating-toast ' + (tipo || 'sucesso');
    toast.textContent = msg;

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translate(-50%, -15px)';
      setTimeout(() => toast.remove(), 400);
    }, 5500);
  }

  function tornarArrastavel(el) {
    var isDragging = false;
    var currentX, currentY, initialX, initialY;
    var pill = el.querySelector('#ambientalWidgetPill');

    pill.addEventListener('mousedown', dragStart);

    function dragStart(e) {
      if (e.target.closest('button') || e.target.closest('.ambiental-widget-dropdown')) return;
      initialX = e.clientX - el.offsetLeft;
      initialY = e.clientY - el.offsetTop;
      isDragging = true;
      document.addEventListener('mousemove', drag);
      document.addEventListener('mouseup', dragEnd);
    }

    function drag(e) {
      if (!isDragging) return;
      e.preventDefault();
      currentX = e.clientX - initialX;
      currentY = e.clientY - initialY;
      
      // Restringe aos limites da janela
      currentX = Math.max(10, Math.min(window.innerWidth - el.offsetWidth - 10, currentX));
      currentY = Math.max(10, Math.min(window.innerHeight - el.offsetHeight - 10, currentY));

      el.style.left = currentX + 'px';
      el.style.top = currentY + 'px';
      el.style.right = 'auto';
    }

    function dragEnd() {
      isDragging = false;
      document.removeEventListener('mousemove', drag);
      document.removeEventListener('mouseup', dragEnd);
    }
  }

  // =========================================================================
  // 5. MÁQUINA DE ESTADOS BLINDADA (1-CLIQUE GESTÃO + SOBREPOSIÇÃO + BAIXA)
  // =========================================================================
  const LIMIAR_DIAS_SOBREPOSICAO_FAV = 60;
  const FRASE_CONTRARIO_SOBREPOSICAO = 'Parecer contrário, devido período de sobreposição no período.';

  function _normStrCmp(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\b(?:dr|dra|doutor|doutora)\.?\b/gi, '')
      .replace(/\s*-\s*crm.*$/i, '')
      .replace(/[^a-z0-9\s]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function _parseBrDateObj(str) {
    const m = String(str || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return null;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return isNaN(d.getTime()) ? null : d;
  }

  function _fmtBrDateObj(dt) {
    if (!dt || isNaN(dt.getTime())) return '';
    return String(dt.getDate()).padStart(2, '0') + '/' +
      String(dt.getMonth() + 1).padStart(2, '0') + '/' +
      String(dt.getFullYear());
  }

  function _coletarDocsEsisla() {
    const docs = [document];
    try {
      document.querySelectorAll('iframe, frame').forEach(fr => {
        try {
          if (fr.contentDocument) docs.push(fr.contentDocument);
        } catch (_) {}
      });
    } catch (_) {}
    return docs;
  }

  function _exibirBannerMissaoEsisla(tipo, titulo, detalhe, extraHtml) {
    const old = document.getElementById('ambientalMissaoBanner');
    if (old) old.remove();
    const cores = {
      info: { bg: '#EFF6FF', bd: '#2563EB', tx: '#1E3A8A', ico: '🔐' },
      danger: { bg: '#FEF2F2', bd: '#DC2626', tx: '#991B1B', ico: '⛔' },
      warn: { bg: '#FFFBEB', bd: '#D97706', tx: '#92400E', ico: '⚠️' },
      success: { bg: '#ECFDF5', bd: '#059669', tx: '#065F46', ico: '✅' }
    };
    const c = cores[tipo] || cores.info;
    const box = document.createElement('div');
    box.id = 'ambientalMissaoBanner';
    box.style.cssText = `
      position: fixed; top: 14px; left: 50%; transform: translateX(-50%);
      z-index: 2147483646; width: min(640px, 94vw);
      background: ${c.bg}; border: 2px solid ${c.bd}; color: ${c.tx};
      border-radius: 12px; padding: 12px 16px;
      box-shadow: 0 12px 32px rgba(15,23,42,0.22);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    `;
    box.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:flex-start;gap:10px;">
          <span style="font-size:20px;line-height:1.1">${c.ico}</span>
          <div>
            <div style="font-size:13.5px;font-weight:800;line-height:1.3">${titulo}</div>
            <div style="font-size:12px;margin-top:3px;line-height:1.45">${detalhe}</div>
            ${extraHtml || ''}
          </div>
        </div>
        <button type="button" id="btnFecharMissaoBanner" style="background:transparent;border:none;color:${c.tx};font-size:16px;font-weight:900;cursor:pointer;padding:0 4px;" title="Fechar aviso">✕</button>
      </div>
    `;
    document.body.appendChild(box);
    box.querySelector('#btnFecharMissaoBanner')?.addEventListener('click', () => box.remove());
  }

  function lerMedicoLogadoEsisla() {
    const docs = _coletarDocsEsisla();
    for (const d of docs) {
      const userEl = d.querySelector('#user p, #user');
      if (userEl && userEl.textContent) {
        const cleaned = userEl.textContent.replace(/Usu[áa]rio\s*:/i, '').replace(/\u00a0/g, ' ').trim();
        if (cleaned) return cleaned;
      }
      const rodape = d.getElementById('simMedicoPeritoRodape');
      if (rodape && rodape.textContent.trim()) return rodape.textContent.trim();
    }
    return '';
  }

  function _medicosCompativeis(esperado, logado) {
    const e = _normStrCmp(esperado);
    const l = _normStrCmp(logado);
    if (!e || !l) return true; // Se não houver médico esperado definido, não bloqueia
    if (e === l || l.includes(e) || e.includes(l)) return true;
    const eToks = e.split(' ').filter(w => w.length > 2);
    const lToks = l.split(' ').filter(w => w.length > 2);
    if (eToks.length >= 2 && lToks.length >= 2) {
      return eToks[0] === lToks[0] && eToks[eToks.length - 1] === lToks[lToks.length - 1];
    }
    return false;
  }

  function monitorarRenovacaoSessaoEsisla() {
    const docs = _coletarDocsEsisla();
    for (const d of docs) {
      const modalExp = d.getElementById('modalExpiracao');
      if (modalExp && d.defaultView && d.defaultView.getComputedStyle(modalExp).display !== 'none') {
        const btnRen = d.getElementById('btnRenovar');
        if (btnRen) {
          btnRen.click();
          mostrarToast('🔄 Sessão do e-SISLA renovada automaticamente!', 'info');
        }
      }
      const timerEl = d.getElementById('timerCorpo');
      if (timerEl) {
        const m = String(timerEl.textContent || '').trim().match(/^(\d{1,2}):(\d{2})$/);
        if (m && (Number(m[1]) * 60 + Number(m[2])) <= 120 && (Number(m[1]) * 60 + Number(m[2])) > 0) {
          const btnMan = d.getElementById('btnRenovarManual');
          if (btnMan) btnMan.click();
        }
      }
    }
  }

  function lerDataFimUltimaLicenca(payload) {
    const docs = _coletarDocsEsisla();
    let encontrouCampoOficial = false;

    for (const d of docs) {
      // 1. Campo oficial exato do e-SISLA (Última Licença -> Fim)
      const oficial = d.querySelector('input[name="voResult.strDtFimProvimento"]') || d.getElementById('simUltLicFim');
      if (oficial) {
        encontrouCampoOficial = true;
        const val = String(oficial.value || '').trim();
        if (_parseBrDateObj(val)) return val;
        // Se o campo oficial existe na tela mas está vazio, o servidor não tem licença anterior ativa!
        return '';
      }

      // 2. Nomes alternativos explícitos de fim de última licença
      const direct = d.querySelector('input[name*="dtFimUlt" i], input[name*="fimUltima" i], input[name*="dtFimLic" i]');
      if (direct) {
        encontrouCampoOficial = true;
        const val = String(direct.value || '').trim();
        return _parseBrDateObj(val) ? val : '';
      }
    }

    // 3. Fallback folha seguro (somente <p> ou <tr> sem containers filhos, NUNCA <div> pai da página!)
    for (const d of docs) {
      const rows = d.querySelectorAll('p, tr');
      for (const row of rows) {
        if (row.querySelector('p, tr, div, fieldset, table')) continue;
        const txt = String(row.textContent || '');
        if (/Última\s+Licen[çc]a/i.test(txt) && /Fim\s*:/i.test(txt)) {
          const inps = Array.from(row.querySelectorAll('input[type="text"], input:not([type])'));
          if (inps.length <= 6) {
            for (let i = inps.length - 1; i >= 0; i--) {
              const v = String(inps[i].value || '').trim();
              if (_parseBrDateObj(v)) return v;
            }
          }
          const mFim = txt.match(/Fim\s*:\s*(\d{2}\/\d{2}\/\d{4})/i);
          if (mFim) return mFim[1];
        }
      }
    }

    if (encontrouCampoOficial) return '';
    const fromPayload = String(payload?.ultima_licenca_fim || payload?.ultimaLicencaFim || '').trim();
    return _parseBrDateObj(fromPayload) ? fromPayload : '';
  }

  function lerDataInicioAtestadoAtual(payload) {
    const campos = payload?.campos_esisla || payload || {};
    const docs = _coletarDocsEsisla();
    for (const d of docs) {
      // 1. Campo oficial exato do e-SISLA (Data de emissão do atestado)
      const oficial = d.querySelector('input[name="voResult.strDtInicioAtestado"]') || d.getElementById('simDtInicioAtestado');
      if (oficial) {
        const val = String(oficial.value || '').trim();
        if (_parseBrDateObj(val)) return val;
      }
    }
    // 2. Fallback: data de início enviada no payload do sistema Ambiental
    const fromPayload = String(campos['voResult.voParecerFinal.dtIniPm'] || '').trim();
    if (_parseBrDateObj(fromPayload)) return fromPayload;
    for (const d of docs) {
      const inpIni = d.querySelector('input[name="voResult.voParecerFinal.dtIniPm"]') || d.getElementById('dtIniPm');
      if (inpIni && _parseBrDateObj(inpIni.value)) return String(inpIni.value).trim();
    }
    return '';
  }

  function avaliarSobreposicaoDatas(payload) {
    const campos = payload?.campos_esisla || payload || {};
    const parecer = String(campos['voResult.voParecerFinal.flPfinal'] || 'F').trim().toUpperCase();
    if (parecer !== 'F') return { sobreposicao: false };

    const dtIniStr = lerDataInicioAtestadoAtual(payload);
    const diasOrig = parseInt(String(campos['voResult.voParecerFinal.qtDiasPm'] || '').replace(/\D/g, ''), 10) || 0;
    const dtFimUltStr = lerDataFimUltimaLicenca(payload);

    const dtIni = _parseBrDateObj(dtIniStr);
    const dtFimUlt = _parseBrDateObj(dtFimUltStr);
    try {
      console.log(`[Ambiental e-SISLA] Verificação de sobreposição: Fim Última Licença="${dtFimUltStr || 'vazio'}" vs Emissão Atestado="${dtIniStr || 'vazio'}" (dias=${diasOrig})`);
    } catch (_) {}

    if (!dtIni || !dtFimUlt || diasOrig <= 0) return { sobreposicao: false, dtIniOrig: dtIniStr, dtFimUltStr };

    // Sem sobreposição quando o atestado atual começa DEPOIS do fim da última licença (ex.: 24/11/2026 > 29/09/2026)
    if (dtIni.getTime() > dtFimUlt.getTime()) {
      return { sobreposicao: false, dtIniOrig: dtIniStr, dtFimUltStr };
    }

    // Sobreposição confirmada! Nova data = fimUltimaLicenca + 1 dia
    const novaData = new Date(dtFimUlt.getFullYear(), dtFimUlt.getMonth(), dtFimUlt.getDate() + 1);
    const diffDias = Math.round((novaData.getTime() - dtIni.getTime()) / 86400000);
    const diasRestantes = diasOrig - diffDias;
    const novaDataBr = _fmtBrDateObj(novaData);

    // Regra oficial definida: a partir de 60 dias -> reduz dias e adianta data; < 60 dias ou sem saldo -> Contrário
    if (diasOrig >= LIMIAR_DIAS_SOBREPOSICAO_FAV && diasRestantes > 0) {
      return {
        sobreposicao: true,
        acao: 'reduzir_favoravel',
        diasOrig,
        diasSobrepostos: diffDias,
        diasRestantes,
        dtIniOrig: dtIniStr,
        dtFimUltStr,
        novaDataBr
      };
    }

    return {
      sobreposicao: true,
      acao: 'converter_contrario',
      diasOrig,
      diasSobrepostos: diffDias,
      diasRestantes: Math.max(0, diasRestantes),
      dtIniOrig: dtIniStr,
      dtFimUltStr
    };
  }

  function aplicarAjusteSobreposicaoNoPayload(payload, aval) {
    const clone = JSON.parse(JSON.stringify(payload || {}));
    const campos = clone.campos_esisla || clone;
    if (aval.acao === 'reduzir_favoravel') {
      campos['voResult.voParecerFinal.flPfinal'] = 'F';
      campos['voResult.voParecerFinal.qtDiasPm'] = String(aval.diasRestantes);
      campos['voResult.voParecerFinal.dtIniPm'] = aval.novaDataBr;
    } else if (aval.acao === 'converter_contrario') {
      campos['voResult.voParecerFinal.flPfinal'] = 'C';
      campos['voResult.voParecerFinal.qtDiasPm'] = '0';
      const justAtual = String(campos['voMedico.parRlComp'] || '').trim();
      if (!/sobreposi[çc][ãa]o/i.test(justAtual)) {
        campos['voMedico.parRlComp'] = justAtual
          ? `${FRASE_CONTRARIO_SOBREPOSICAO} ${justAtual}`
          : FRASE_CONTRARIO_SOBREPOSICAO;
      }
    }
    return clone;
  }

  function _reportarProgressoGestao(mission, step, status, title, detail, resultado) {
    try {
      chrome.runtime.sendMessage({
        action: 'REPORTAR_STATUS_MISSAO',
        step,
        status,
        title,
        detail,
        protocolo: mission?.protocolo || '',
        servidor: mission?.servidor || '',
        resultado: resultado || null
      }, () => {});
    } catch (_) {}
  }

  function _resolverCodigoTipoPericia(tipoStr) {
    const t = _normStrCmp(tipoStr || '');
    if (t.includes('reconsidera')) return { val: '10', label: 'RECONSIDERAÇÃO' };
    if (t.includes('recurso')) return { val: '15', label: 'RECURSO LTS' };
    if (t.includes('readapta')) return { val: 'GPM-RE', label: 'READAPTAÇÃO' };
    return { val: '1', label: 'LICENÇA' };
  }

  function _coletarResumoPreenchidoDOM(d, mission, avalSob) {
    const valOf = (sel) => String(d.querySelector(sel)?.value || '').trim();
    const parecerF = d.querySelector('input[name="voResult.voParecerFinal.flPfinal"][value="F"]')?.checked;
    const parecerC = d.querySelector('input[name="voResult.voParecerFinal.flPfinal"][value="C"]')?.checked;
    return {
      protocolo: mission?.protocolo || d.getElementById('simProtoTexto')?.textContent?.trim() || '',
      servidor: mission?.servidor || d.getElementById('simNomeCompleto')?.value?.trim() || '',
      medico_perito: lerMedicoLogadoEsisla() || mission?.medicoEsperado || '',
      crm: d.getElementById('simCrmRodape')?.textContent?.trim() || mission?.crmEsperado || '',
      tipo_pericia: _resolverCodigoTipoPericia(mission?.tipoPericia).label,
      parecer_final: parecerC ? 'CONTRÁRIO' : (parecerF ? 'FAVORÁVEL' : ''),
      dias_concedidos: valOf('input[name="voResult.voParecerFinal.qtDiasPm"]'),
      data_inicio: valOf('input[name="voResult.voParecerFinal.dtIniPm"]'),
      cid_primario: valOf('input[name="voResult.voParecerFinal.cdCidPm"]'),
      cid_primario_desc: valOf('input[name="voResult.voParecerFinal.nmCidPm"]'),
      cid_secundario: valOf('input[name="voResult.voParecerFinal.cdCid2Pm"]'),
      cid_secundario_desc: valOf('input[name="voResult.voParecerFinal.nmCid2Pm"]'),
      sobreposicao_ajuste: avalSob?.sobreposicao
        ? (avalSob.acao === 'reduzir_favoravel'
            ? `Reduzido ${avalSob.diasOrig}d -> ${avalSob.diasRestantes}d (início ${avalSob.novaDataBr})`
            : `Convertido para CONTRÁRIO (<60d, orig ${avalSob.diasOrig}d)`)
        : 'Não',
      queixa_resumo: valOf('textarea[name="voMedico.parRlCat"]').slice(0, 220),
      justificativa: valOf('#justificaPericia, textarea[name="voMedico.parRlComp"]').slice(0, 320),
      status: 'CONCLUIDO_ESISLA'
    };
  }

  function destacarEObservarBotaoConcluir(mission, autoClick = true, avalSob = null) {
    const docs = _coletarDocsEsisla();
    for (const d of docs) {
      const btn = d.querySelector(
        'input[src*="btn_Concluir_Pericia"], input[data-real-src*="btn_Concluir_Pericia"], input[onclick*="compareDataInicio"], #btnConcluirPericiaSim'
      );
      if (!btn) continue;
      btn.style.outline = '3px solid #10B981';
      btn.style.outlineOffset = '3px';
      btn.style.borderRadius = '6px';
      btn.style.boxShadow = '0 0 0 6px rgba(16, 185, 129, 0.25)';

      if (btn.dataset.ambientalHooked !== '1') {
        btn.dataset.ambientalHooked = '1';
        btn.addEventListener('click', () => {
          setTimeout(() => {
            const erroEl = Array.from(d.querySelectorAll('.esisla-erro, .erro, .error, [id*="erro" i]')).find(el => {
              const st = d.defaultView ? d.defaultView.getComputedStyle(el) : null;
              return st && st.display !== 'none' && el.textContent.trim().length > 0;
            });
            if (erroEl) {
              const msgErro = erroEl.textContent.trim();
              mostrarToast('⚠️ Bloqueio no e-SISLA: ' + msgErro, 'erro');
              _reportarProgressoGestao(mission, 'conclusao', 'error', 'Bloqueio ao concluir no e-SISLA', msgErro);
              return;
            }
            const resumo = _coletarResumoPreenchidoDOM(d, mission, avalSob);
            // Registra o resultado preenchido para exportação nas Configurações, SEM alterar o status no Ambiental
            chrome.runtime.sendMessage({ action: 'REGISTRAR_RESULTADO_ESISLA', resultado: resumo }, () => {});
            chrome.runtime.sendMessage({
              action: 'MARCAR_FICHA_PREENCHIDA',
              protocolo: mission.protocolo || '',
              servidor: mission.servidor || ''
            }, () => {});
            _reportarProgressoGestao(
              mission,
              'conclusao',
              'success',
              mission.batchId
                ? `Lote (${(mission.batchIndex || 0) + 1}/${mission.batchTotal || 1}): Perícia concluída!`
                : 'Perícia concluída com sucesso no e-SISLA!',
              `Protocolo ${resumo.protocolo} (${resumo.servidor}) · ${resumo.parecer_final} · ${resumo.dias_concedidos || '0'} dia(s) · CID ${resumo.cid_primario || '—'}.`,
              resumo
            );

            if (mission.batchId) {
              const temMais = ((mission.batchIndex || 0) + 1) < (mission.batchTotal || 1);
              _exibirBannerMissaoEsisla(
                'success',
                `Lote ${(mission.batchIndex || 0) + 1}/${mission.batchTotal}: Protocolo ${mission.protocolo} concluído!`,
                temMais
                  ? 'Voltando automaticamente para <strong>Resultado → Perícias</strong> para lançar o próximo colaborador da fila...'
                  : '🎉 Todas as perícias da fila foram concluídas e registradas para exportação!'
              );
              setTimeout(() => {
                chrome.runtime.sendMessage({
                  action: 'AVANCAR_PROXIMO_LOTE_ESISLA',
                  batchId: mission.batchId,
                  batchIndex: mission.batchIndex || 0,
                  protocolo: mission.protocolo || '',
                  servidor: mission.servidor || '',
                  itemStatus: 'concluido',
                  detail: `${resumo.parecer_final} · ${resumo.dias_concedidos || '0'}d · CID ${resumo.cid_primario || '—'}`,
                  resultado: resumo
                }, () => {});
              }, 850);
            } else {
              chrome.runtime.sendMessage({ action: 'LIMPAR_MISSAO_ESISLA' }, () => {});
              _exibirBannerMissaoEsisla(
                'success',
                'Perícia concluída no e-SISLA!',
                `Protocolo <strong>${mission.protocolo || '—'}</strong> (${mission.servidor || 'Servidor'}) concluído e salvo no log de exportação. <em>(Status no Ambiental mantido sem alteração.)</em>`
              );
            }
          }, 550);
        });
      }

      if (autoClick) {
        _reportarProgressoGestao(mission, 'conclusao', 'progress', 'Concluindo perícia no e-SISLA...', `Acionando botão Concluir Perícia para ${mission.servidor}`);
        setTimeout(() => {
          try {
            btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
            btn.click();
          } catch (err) {
            _reportarProgressoGestao(mission, 'conclusao', 'error', 'Falha ao clicar em Concluir Perícia', String(err?.message || err));
          }
        }, 450);
      }
      return true;
    }
    return false;
  }

  let _missaoEmProcessamento = false;
  function processarMissaoAtivaEsisla(missionOverride) {
    if (_missaoEmProcessamento) return;
    const rodar = (mission, credenciais) => {
      if (!mission || mission.status !== 'ativa') return;
      if (mission.expiresAt && Date.now() > mission.expiresAt) {
        chrome.runtime.sendMessage({ action: 'LIMPAR_MISSAO_ESISLA' }, () => {});
        _reportarProgressoGestao(mission, 'timeout', 'error', 'Tempo limite do lançamento excedido', 'A missão expirou após 15 minutos. Clique novamente em Lançar.');
        return;
      }

      monitorarRenovacaoSessaoEsisla();
      const docs = _coletarDocsEsisla();
      const credsList = Array.isArray(credenciais) ? credenciais : [];
      const credMatch = credsList.find(c => _medicosCompativeis(mission.medicoEsperado, c.nome)) || (mission.medicoEsperado ? null : credsList[0]);

      // 1. TELA DE LOGIN / SESSÃO EXPIRADA -> Auto-login com credencial local cadastrada
      for (const d of docs) {
        const pwd = d.querySelector('input[type="password"]');
        if (pwd && pwd.offsetParent !== null) {
          if (credMatch && credMatch.cpf && credMatch.senha) {
            _missaoEmProcessamento = true;
            _reportarProgressoGestao(mission, 'login', 'progress', 'Realizando login automático no e-SISLA...', `Acessando como ${credMatch.nome}`);
            const cpf9 = credMatch.cpf.slice(0, 9);
            const cpf2 = credMatch.cpf.slice(9, 11);
            const inpCpf = d.getElementById('strCpf') || d.querySelector('input[name*="cpf" i]:not([name*="dig" i])');
            const inpDig = d.getElementById('strDigCpf') || d.querySelector('input[name*="dig" i]');
            if (inpCpf) {
              inpCpf.value = inpDig ? cpf9 : credMatch.cpf;
              inpCpf.dataset.medicoNome = credMatch.nome;
              inpCpf.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (inpDig) {
              inpDig.value = cpf2;
              inpDig.dispatchEvent(new Event('input', { bubbles: true }));
            }
            pwd.value = credMatch.senha;
            pwd.dispatchEvent(new Event('input', { bubbles: true }));
            _exibirBannerMissaoEsisla('info', 'Autenticando no e-SISLA...', `Entrando como <strong>${credMatch.nome}</strong> para lançar o protocolo <strong>${mission.protocolo}</strong>.`);
            const btnEntrar = d.getElementById('btnEntrarLogin') || d.querySelector('input[type="submit"], button[type="submit"], input[value*="Entrar" i]');
            setTimeout(() => {
              if (btnEntrar) btnEntrar.click();
              setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(); }, 750);
            }, 350);
            return;
          }
          _exibirBannerMissaoEsisla(
            'info',
            'Sessão do e-SISLA expirada — aguardando login',
            `Faça login com <strong>${mission.medicoEsperado || 'o médico responsável'}</strong> (ou cadastre o login na aba Configurações da extensão para entrar sozinho). Protocolo <strong>${mission.protocolo}</strong> seguirá automaticamente.`
          );
          _reportarProgressoGestao(
            mission,
            'login',
            'error',
            'Login necessário no e-SISLA',
            `O e-SISLA está na tela de login e não há credencial local salva para ${mission.medicoEsperado || 'este médico'}. Faça login manualmente ou cadastre em Configurações da Extensão.`
          );
          return;
        }
      }

      // 2. TRAVA CRÍTICA: Outro médico logado -> se tiver credencial local, reinicia pelo Sair/Login automaticamente; senão bloqueia
      const medicoLogado = lerMedicoLogadoEsisla();
      if (mission.medicoEsperado && medicoLogado && !_medicosCompativeis(mission.medicoEsperado, medicoLogado)) {
        if (credMatch) {
          for (const d of docs) {
            const linkSair = d.getElementById('linkSairEsisla') || d.querySelector('#menu a[href*="/noauth/login/prepare.do"]');
            if (linkSair) {
              _missaoEmProcessamento = true;
              _reportarProgressoGestao(mission, 'login', 'progress', 'Trocando login médico no e-SISLA...', `Saindo de ${medicoLogado} para entrar como ${mission.medicoEsperado}`);
              _exibirBannerMissaoEsisla('warn', 'Trocando de médico automaticamente...', `Saindo de <strong>${medicoLogado}</strong> para entrar como <strong>${mission.medicoEsperado}</strong>.`);
              setTimeout(() => {
                linkSair.click();
                setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(); }, 750);
              }, 350);
              return;
            }
          }
        }
        _exibirBannerMissaoEsisla(
          'danger',
          'BLOQUEADO: Outro médico está logado no e-SISLA!',
          `Este atendimento pertence a <strong>${mission.medicoEsperado}</strong>, mas o e-SISLA está logado em <strong>${medicoLogado}</strong>.<br>Troque o login para <strong>${mission.medicoEsperado}</strong> — o protocolo <strong>${mission.protocolo}</strong> continuará aguardando aqui.`
        );
        _reportarProgressoGestao(
          mission,
          'login',
          'error',
          'Outro médico logado no e-SISLA',
          `Atendimento de ${mission.medicoEsperado}, mas o e-SISLA está logado como ${medicoLogado}. Troque o login ou cadastre a credencial local na extensão.`
        );
        return;
      }

      // 2b. Se veio do avanço de LOTE (voltarParaPericias = true), sair da ficha concluída anterior voltando a Resultado -> Perícias!
      if (mission.voltarParaPericias) {
        for (const d of docs) {
          const linkPericias = d.querySelector('#menu a[href*="eSislaPericiaInicial.do"]');
          if (linkPericias && linkPericias.offsetParent !== null) {
            _missaoEmProcessamento = true;
            const nextMission = { ...mission, voltarParaPericias: false };
            chrome.storage.local.set({ ambiental_esisla_active_mission: nextMission }, () => {
              _reportarProgressoGestao(
                nextMission,
                'navegacao',
                'progress',
                `Lote ${(nextMission.batchIndex || 0) + 1}/${nextMission.batchTotal || 1}: Voltando para Perícias...`,
                `Iniciando lançamento de ${nextMission.servidor} (Prot. ${nextMission.protocolo})`
              );
              _exibirBannerMissaoEsisla(
                'info',
                `Lote ${(nextMission.batchIndex || 0) + 1}/${nextMission.batchTotal || 1} — Voltando para Perícias...`,
                `Preparando próximo lançamento: <strong>${nextMission.servidor}</strong> (Prot. <strong>${nextMission.protocolo}</strong>).`
              );
              setTimeout(() => {
                linkPericias.click();
                setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(nextMission); }, 700);
              }, 350);
            });
            return;
          }
        }
      }

      // 3. TELA DO LAUDO (Registrar Resultado de Perícia) -> Sobreposição + Preencher + Concluir
      const hasLaudo = docs.some(d => {
        const el = d.querySelector('textarea[name="voMedico.parRlCat"], #justificaPericia');
        return el && el.offsetParent !== null;
      });
      if (hasLaudo) {
        _missaoEmProcessamento = true;
        try {
          _reportarProgressoGestao(mission, 'preenchimento', 'progress', 'Preenchendo campos do laudo...', `Analisando sobreposição e injetando dados de ${mission.servidor}`);
          const avalSob = avaliarSobreposicaoDatas(mission.payload);
          const payloadFinal = avalSob.sobreposicao
            ? aplicarAjusteSobreposicaoNoPayload(mission.payload, avalSob)
            : mission.payload;

          executarPreenchimento(payloadFinal);
          destacarEObservarBotaoConcluir(mission, true, avalSob);

          if (avalSob.sobreposicao && avalSob.acao === 'reduzir_favoravel') {
            _exibirBannerMissaoEsisla(
              'warn',
              `Sobreposição ajustada (≥ 60 dias): ${avalSob.diasRestantes} dias a partir de ${avalSob.novaDataBr}`,
              `Última licença encerrava em <strong>${avalSob.dtFimUltStr}</strong> (original: ${avalSob.diasOrig} dias a partir de ${avalSob.dtIniOrig}). Concluindo perícia...`
            );
          } else if (avalSob.sobreposicao && avalSob.acao === 'converter_contrario') {
            _exibirBannerMissaoEsisla(
              'warn',
              `Sobreposição (< 60 dias): convertido para CONTRÁRIO`,
              `Última licença encerrava em <strong>${avalSob.dtFimUltStr}</strong> (original: ${avalSob.diasOrig} dias). Parecer alterado para CONTRÁRIO com justificativa padrão. Concluindo...`
            );
          }
        } catch (err) {
          _reportarProgressoGestao(mission, 'preenchimento', 'error', 'Erro ao preencher o laudo no e-SISLA', String(err?.message || err));
        } finally {
          setTimeout(() => { _missaoEmProcessamento = false; }, 1200);
        }
        return;
      }

      // 4. TELA DE BUSCA DE PROTOCOLO (#strProtocolo)
      for (const d of docs) {
        const inpProto = d.getElementById('strProtocolo') || d.querySelector('input[name="strProtocolo"]');
        if (inpProto && inpProto.offsetParent !== null && mission.protocolo) {
          _missaoEmProcessamento = true;
          const digits = String(mission.protocolo).replace(/\D/g, '');
          inpProto.value = digits;
          inpProto.dispatchEvent(new Event('input', { bubbles: true }));
          inpProto.dispatchEvent(new Event('change', { bubbles: true }));
          const btnB = d.getElementById('btnBuscarProto') ||
            d.querySelector('input[type="image"][src*="btn_Buscar"], input[title="Buscar"], input[value="Buscar"]');
          _reportarProgressoGestao(mission, 'busca', 'progress', `Buscando protocolo ${digits}...`, `Abrindo ficha de ${mission.servidor}`);
          _exibirBannerMissaoEsisla('info', `Buscando protocolo ${digits}...`, `Abrindo ficha de <strong>${mission.servidor}</strong> automaticamente.`);
          setTimeout(() => {
            if (btnB) btnB.click();
            setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(); }, 700);
          }, 300);
          return;
        }
      }

      // 5. TELA DE TIPO PERÍCIA (#tipoPericia: LICENÇA / RECONSIDERAÇÃO / RECURSO LTS)
      for (const d of docs) {
        const selTipo = d.getElementById('tipoPericia');
        if (selTipo && selTipo.offsetParent !== null) {
          _missaoEmProcessamento = true;
          const tipoObj = _resolverCodigoTipoPericia(mission.tipoPericia);
          selTipo.value = tipoObj.val;
          selTipo.dispatchEvent(new Event('change', { bubbles: true }));
          const linkB = d.getElementById('linkBuscarTipo') || d.querySelector('a[href*="buscar("], a[onclick*="buscar("]');
          const formGuia = d.forms && d.forms['RegistrarGuiaForm'];
          _reportarProgressoGestao(mission, 'navegacao', 'progress', `Selecionando Tipo Perícia: ${tipoObj.label}`, `Avançando para busca do protocolo ${mission.protocolo}`);
          _exibirBannerMissaoEsisla('info', `Tipo Perícia: ${tipoObj.label}...`, `Navegando automaticamente para a busca do protocolo <strong>${mission.protocolo}</strong>.`);
          setTimeout(() => {
            try {
              const isRealEsisla = /esisla\.sp\.gov\.br|\/eSisla\//i.test(String(d.location?.href || ''));
              if (isRealEsisla && formGuia) {
                const actionMap = {
                  '1': '/eSisla/esisla/argumento/pericia/resultado.do',
                  '10': '/eSisla/esisla/argumento/pericia/resultado10.do',
                  '15': '/eSisla/esisla/argumento/pericia/resultado15.do',
                  'GPM-JM': '/eSisla/esisla/eSislaRegistrarInicio43.do?DOCUMENTO=GPM-JM'
                };
                formGuia.action = actionMap[tipoObj.val] || ('/eSisla/esisla/eSislaRegistrarInicio.do?DOCUMENTO=' + tipoObj.val);
                formGuia.submit();
              } else if (linkB) {
                linkB.click();
              } else if (formGuia) {
                if (typeof formGuia.requestSubmit === 'function') formGuia.requestSubmit();
                else formGuia.submit();
              }
            } catch (_) {
              if (linkB) linkB.click();
            }
            setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(); }, 700);
          }, 300);
          return;
        }
      }

      // 6. OUTRA TELA LOGADA (#menu presente) -> Clica em Perícias; se menu não existir, reinicia pelo Sair/Login
      for (const d of docs) {
        const linkPericias = d.querySelector('#menu a[href*="eSislaPericiaInicial.do"]');
        if (linkPericias && linkPericias.offsetParent !== null) {
          _missaoEmProcessamento = true;
          _reportarProgressoGestao(mission, 'navegacao', 'progress', 'Navegando para Resultado → Perícias...', `Saindo da tela atual para abrir o protocolo ${mission.protocolo}`);
          _exibirBannerMissaoEsisla('info', 'Abrindo menu Resultado → Perícias...', `Navegando automaticamente até o protocolo <strong>${mission.protocolo}</strong>.`);
          setTimeout(() => {
            linkPericias.click();
            setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(); }, 700);
          }, 300);
          return;
        }
      }

      // 7. Tela desconhecida sem menu -> reinicia pelo link Sair se existir, ou reporta erro claro
      for (const d of docs) {
        const linkSair = d.getElementById('linkSairEsisla') || d.querySelector('a[href*="/noauth/login/prepare.do"]');
        if (linkSair) {
          _missaoEmProcessamento = true;
          _reportarProgressoGestao(mission, 'login', 'progress', 'Reiniciando navegação pelo Login...', 'Tela inesperada detectada; retornando ao início.');
          setTimeout(() => {
            linkSair.click();
            setTimeout(() => { _missaoEmProcessamento = false; processarMissaoAtivaEsisla(); }, 750);
          }, 300);
          return;
        }
      }
      _reportarProgressoGestao(mission, 'navegacao', 'error', 'Tela do e-SISLA não reconhecida', 'Abra o portal e-SISLA na tela de login ou inicial e tente novamente.');
    };

    chrome.storage.local.get(['ambiental_esisla_active_mission', 'ambiental_esisla_credenciais'], (res) => {
      const m = missionOverride || res?.ambiental_esisla_active_mission;
      if (m) rodar(m, res?.ambiental_esisla_credenciais || []);
    });
  }

  // ==========================================
  // 4. LISTENER PARA MENSAGENS EXTERNAS / POPUP
  // ==========================================
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'EXECUTAR_MISSAO_ESISLA') {
      processarMissaoAtivaEsisla(request.mission);
      sendResponse({ status: 'ok' });
      return true;
    }
    if (request.action === 'EXEC_PREENCHIMENTO') {
      var res = executarPreenchimento(request.payload);
      sendResponse(res);
      return true;
    }
    if (request.action === 'PING') {
      sendResponse({ status: 'alive' });
      return true;
    }
    if (request.action === 'GET_ESISLA_SCREEN_STATE') {
      try {
        const hasLaudoForm = !!document.querySelector('[name*="parRlCat"], [name*="flPfinal"], textarea[name*="parRl"]');
        const hasConsulta = !hasLaudoForm && (
          !!document.querySelector('input[name*="protocolo" i], input[id*="protocolo" i]') ||
          /Consulta Per[ií]cia/i.test(document.body?.innerText?.slice(0, 1500) || '')
        );
        sendResponse({
          ok: true,
          screen: hasLaudoForm ? 'pericia' : (hasConsulta ? 'consulta' : 'portal'),
          hasLaudoForm,
          hasConsulta
        });
      } catch (_) {
        sendResponse({ ok: false, screen: 'portal' });
      }
      return true;
    }
  });

  // Escuta atualizações de storage para atualizar o widget instantaneamente
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local') {
      if (changes.ambiental_latest_esisla || changes.ambiental_esisla_queue) {
        atualizarInfoWidget();
      }
      if (changes.ambiental_auto_fill_target && changes.ambiental_auto_fill_target.newValue) {
        verificarAutoFillPendente();
        iniciarObservadorAutoFill();
      }
    }
  });

  // Re-escaneia periodicamente a tela para detectar trocas de abas ou formulários no e-SISLA sem reload
  setInterval(() => {
    atualizarInfoWidget();
    verificarAutoFillPendente();
    monitorarRenovacaoSessaoEsisla();
  }, 3000);

  function inicializarModuloEsisla() {
    criarWidgetFlutuante();
    verificarAutoFillPendente();
    iniciarObservadorAutoFill();
    processarMissaoAtivaEsisla();
    monitorarRenovacaoSessaoEsisla();
  }

  // Inicializa o widget flutuante e verificação de auto-fill quando o DOM estiver pronto
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarModuloEsisla);
  } else {
    inicializarModuloEsisla();
  }

})();
