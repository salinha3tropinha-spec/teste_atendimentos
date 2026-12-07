// Background Service Worker - Ambiental e-SISLA AutoFill (Manifest V3)
// Gerenciador de Fila Inteligente de Atendimentos Multi-Laudos e Sincronização

function applyDisplayMode(mode) {
  const useSidePanel = mode !== 'popup';
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: useSidePanel }).catch(() => {});
  }
  if (chrome.action && chrome.action.setPopup) {
    chrome.action.setPopup({ popup: useSidePanel ? '' : 'popup.html' }).catch(() => {});
  }
}

function initSidePanelBehavior() {
  chrome.storage.local.get(['ambiental_ext_display_mode'], (res) => {
    applyDisplayMode(res.ambiental_ext_display_mode || 'sidepanel');
  });
}

initSidePanelBehavior();

function appendActivityLog(type, title, detail) {
  chrome.storage.local.get(['ambiental_esisla_activity_log'], (res) => {
    const list = Array.isArray(res.ambiental_esisla_activity_log) ? res.ambiental_esisla_activity_log : [];
    list.unshift({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      type: type || 'info',
      title: title || 'Evento',
      detail: detail || '',
      ts: new Date().toISOString()
    });
    chrome.storage.local.set({ ambiental_esisla_activity_log: list.slice(0, 30) });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  initSidePanelBehavior();
  console.log('[Ambiental e-SISLA] Extensão instalada em modo Side Panel.');
  chrome.storage.local.get(['ambiental_esisla_queue'], (res) => {
    updateBadge(res.ambiental_esisla_queue || []);
  });
});

function updateBadge(queue) {
  const pendingCount = (queue || []).filter(item => item.status !== 'preenchido').length;
  if (pendingCount > 0) {
    chrome.action.setBadgeText({ text: String(pendingCount) });
    chrome.action.setBadgeBackgroundColor({ color: '#00C95A' });
    chrome.action.setTitle({
      title: `Ambiental e-SISLA: ${pendingCount} laudo(s) pendente(s) na fila do dia`
    });
  } else if ((queue || []).length > 0) {
    chrome.action.setBadgeText({ text: '✓' });
    chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
    chrome.action.setTitle({ title: 'Ambiental e-SISLA: Todos os laudos da fila foram preenchidos' });
  } else {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setTitle({ title: 'Ambiental ⚡ e-SISLA AutoFill' });
  }
}

// Atualiza o badge do ícone quando houver alterações na fila
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local') {
    if (changes.ambiental_esisla_queue) {
      updateBadge(changes.ambiental_esisla_queue.newValue || []);
    } else if (changes.ambiental_latest_esisla && !changes.ambiental_esisla_queue) {
      const val = changes.ambiental_latest_esisla.newValue;
      if (val && val.protocolo) {
        chrome.action.setBadgeText({ text: '1' });
        chrome.action.setBadgeBackgroundColor({ color: '#00C95A' });
      }
    }
  }
});

// Receptor de mensagens
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // 1. Salvar ou Adicionar laudo na Fila Inteligente do Dia
  if (request.action === 'ADICIONAR_FICHA_FILA' || request.action === 'SALVAR_FICHA') {
    chrome.storage.local.get(['ambiental_esisla_queue'], (res) => {
      let queue = Array.isArray(res.ambiental_esisla_queue) ? res.ambiental_esisla_queue : [];
      const novo = {
        ...request.payload,
        status: 'pendente',
        timestamp: request.payload?.timestamp || new Date().toISOString()
      };
      const proto = String(novo.protocolo || '').trim();
      const idx = queue.findIndex(item => String(item.protocolo || '').trim() === proto && proto);
      if (idx !== -1) {
        queue[idx] = novo; // Atualiza laudo existente
      } else {
        queue.unshift(novo); // Insere no início da fila
      }
      if (queue.length > 50) queue = queue.slice(0, 50);

      chrome.storage.local.set({
        ambiental_esisla_queue: queue,
        ambiental_latest_esisla: novo
      }, () => {
        updateBadge(queue);
        appendActivityLog('queue', `Ficha #${proto || 'S/N'} na fila`, novo.servidor || novo.paciente || 'Servidor');
        sendResponse({ status: 'ok', count: queue.length });
      });
    });
    return true;
  }

  // 2. Obter toda a Fila do Dia
  if (request.action === 'OBTER_FILA') {
    chrome.storage.local.get(['ambiental_esisla_queue'], (result) => {
      sendResponse({ fila: Array.isArray(result.ambiental_esisla_queue) ? result.ambiental_esisla_queue : [] });
    });
    return true;
  }

  // 3. Obter Ficha Única (compatibilidade)
  if (request.action === 'OBTER_FICHA') {
    chrome.storage.local.get(['ambiental_latest_esisla', 'ambiental_esisla_queue'], (result) => {
      sendResponse({ 
        payload: result.ambiental_latest_esisla || (result.ambiental_esisla_queue?.[0] || null),
        fila: result.ambiental_esisla_queue || []
      });
    });
    return true;
  }

  // 4. Marcar Ficha como Preenchida no e-SISLA
  if (request.action === 'MARCAR_FICHA_PREENCHIDA') {
    chrome.storage.local.get(['ambiental_esisla_queue'], (res) => {
      let queue = Array.isArray(res.ambiental_esisla_queue) ? res.ambiental_esisla_queue : [];
      const proto = String(request.protocolo || '').trim();
      const nome = String(request.servidor || request.paciente || '').trim().toLowerCase();
      
      queue.forEach(item => {
        const itemProto = String(item.protocolo || '').trim();
        const itemNome = String(item.servidor || item.paciente || '').trim().toLowerCase();
        if ((proto && itemProto === proto) || (nome && itemNome === nome)) {
          item.status = 'preenchido';
          item.preenchido_em = new Date().toISOString();
        }
      });

      chrome.storage.local.set({ ambiental_esisla_queue: queue }, () => {
        updateBadge(queue);
        appendActivityLog('success', `Preenchido no e-SISLA (#${proto || 'S/N'})`, request.servidor || request.paciente || '');
        sendResponse({ status: 'ok' });
      });
    });
    return true;
  }

  // 5. Remover Laudo Específico da Fila
  if (request.action === 'REMOVER_FICHA_FILA') {
    chrome.storage.local.get(['ambiental_esisla_queue'], (res) => {
      let queue = Array.isArray(res.ambiental_esisla_queue) ? res.ambiental_esisla_queue : [];
      queue = queue.filter(item => String(item.protocolo || '').trim() !== String(request.protocolo || '').trim());
      chrome.storage.local.set({ ambiental_esisla_queue: queue }, () => {
        updateBadge(queue);
        appendActivityLog('info', `Removido #${request.protocolo || 'S/N'}`, request.servidor || '');
        sendResponse({ status: 'ok' });
      });
    });
    return true;
  }

  // 6. Limpar Toda a Fila
  if (request.action === 'LIMPAR_FILA' || request.action === 'LIMPAR_FICHA') {
    chrome.storage.local.remove(['ambiental_latest_esisla', 'ambiental_esisla_queue'], () => {
      updateBadge([]);
      appendActivityLog('info', 'Fila do dia limpa', 'Todos os laudos removidos');
      sendResponse({ status: 'ok' });
    });
    return true;
  }

  // 7. Executar Preenchimento na Aba Ativa
  if (request.action === 'PREENCHER_TAB_ATIVA') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs || !tabs.length) {
        sendResponse({ status: 'error', message: 'Nenhuma aba ativa encontrada.' });
        return;
      }
      const activeTab = tabs[0];
      
      chrome.tabs.sendMessage(activeTab.id, { 
        action: 'EXEC_PREENCHIMENTO', 
        payload: request.payload 
      }, (resp) => {
        if (chrome.runtime.lastError) {
          chrome.scripting.executeScript({
            target: { tabId: activeTab.id, allFrames: true },
            files: ['content_esisla.js']
          }).then(() => {
            setTimeout(() => {
              chrome.tabs.sendMessage(activeTab.id, { 
                action: 'EXEC_PREENCHIMENTO', 
                payload: request.payload 
              }, (resp2) => {
                sendResponse(resp2 || { status: 'ok' });
              });
            }, 300);
          }).catch(err => {
            sendResponse({ 
              status: 'error', 
              message: 'Não foi possível injetar o script na aba ativa: ' + err.message 
            });
          });
        } else {
          sendResponse(resp || { status: 'ok' });
        }
      });
    });
    return true;
  }

  // 8. Sincronizar Agenda Capturada do e-SISLA com as Abas do Ambiental
  if (request.action === 'AGENDA_ESISLA_CAPTURADA') {
    const qtd = Array.isArray(request.payload?.itens) ? request.payload.itens.length : (Array.isArray(request.payload) ? request.payload.length : 0);
    appendActivityLog('info', 'Agenda e-SISLA capturada', qtd ? `${qtd} registro(s) sincronizado(s)` : 'Sincronizada com o Ambiental');
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        try {
          if (tab.url && (tab.url.includes('localhost') || tab.url.includes('127.0.0.1') || tab.url.includes('gestao') || tab.url.includes('ambiental') || tab.url.includes('vercel.app'))) {
            chrome.tabs.sendMessage(tab.id, {
              action: 'AGENDA_ESISLA_DISPONIVEL',
              payload: request.payload
            }, () => {
              if (chrome.runtime.lastError) {}
            });
          }
        } catch(_) {}
      });
    });
    sendResponse({ status: 'ok' });
    return true;
  }

  // 9. Consultar status da aba ativa para o Side Panel
  if (request.action === 'OBTER_STATUS_ABA_ESISLA') {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab) {
        sendResponse({ ok: false, kind: 'none', title: 'Nenhuma aba ativa', url: '' });
        return;
      }
      const url = String(tab.url || '');
      const title = String(tab.title || 'Sem título');
      const isEsisla = /sisla|sp\.gov\.br|prodesp/i.test(url) || /e-?sisla|dpme/i.test(title);
      const isAmbiental = /localhost|127\.0\.0\.1|gestao|ambiental|vercel\.app/i.test(url);
      const baseResp = {
        ok: true,
        kind: isEsisla ? 'esisla' : (isAmbiental ? 'ambiental' : 'other'),
        screen: 'portal',
        title,
        url,
        tabId: tab.id
      };
      if (isEsisla && tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'GET_ESISLA_SCREEN_STATE' }, (screenResp) => {
          if (!chrome.runtime.lastError && screenResp && screenResp.ok) {
            baseResp.screen = screenResp.screen || 'portal';
          }
          sendResponse(baseResp);
        });
      } else {
        sendResponse(baseResp);
      }
    });
    return true;
  }

  // 10. Limpar histórico de atividades do Side Panel
  if (request.action === 'LIMPAR_HISTORICO_LOG') {
    chrome.storage.local.remove(['ambiental_esisla_activity_log'], () => {
      sendResponse({ status: 'ok' });
    });
    return true;
  }

  // 11. Alternar modo de exibição entre Side Panel e Popup normal
  if (request.action === 'SET_DISPLAY_MODE') {
    const mode = request.mode === 'popup' ? 'popup' : 'sidepanel';
    chrome.storage.local.set({ ambiental_ext_display_mode: mode }, () => {
      applyDisplayMode(mode);
      sendResponse({ status: 'ok', mode });
    });
    return true;
  }

  // 12. Lançamento Direto 1-Clique da Gestão -> Máquina de Estados no e-SISLA
  if (request.action === 'LANCAR_DIRETO_ESISLA') {
    const payload = request.payload || {};
    const proto = String(payload.protocolo || '').trim();
    const mission = {
      id: 'm_' + Date.now(),
      payload,
      atendimentoId: String(request.atendimentoId || payload.atendimentoId || proto || ''),
      protocolo: proto,
      servidor: String(payload.servidor || payload.paciente || 'Servidor'),
      tipoPericia: String(request.tipoPericia || payload.tipoPericia || 'LICENÇA').trim(),
      medicoEsperado: String(request.medicoEsperado || payload.medicoEsperado || payload.medico || '').trim(),
      crmEsperado: String(request.crmEsperado || payload.crmEsperado || payload.crmPerito || '').trim(),
      originTabId: sender?.tab?.id || null,
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000,
      status: 'ativa'
    };

    chrome.storage.local.get(['ambiental_esisla_queue'], (res) => {
      let queue = Array.isArray(res.ambiental_esisla_queue) ? res.ambiental_esisla_queue : [];
      const novo = { ...payload, status: 'pendente', timestamp: new Date().toISOString() };
      const idx = queue.findIndex(item => proto && String(item.protocolo || '').trim() === proto);
      if (idx !== -1) queue[idx] = novo;
      else queue.unshift(novo);
      if (queue.length > 50) queue = queue.slice(0, 50);

      chrome.storage.local.set({
        ambiental_esisla_queue: queue,
        ambiental_latest_esisla: novo,
        ambiental_esisla_active_mission: mission
      }, () => {
        updateBadge(queue);
        appendActivityLog('queue', `Lançamento 1-clique #${proto || 'S/N'}`, mission.servidor);

        chrome.tabs.query({}, (tabs) => {
          const esislaTabs = (tabs || []).filter(t => {
            const u = String(t.url || '');
            const ti = String(t.title || '');
            return /esisla\.sp\.gov\.br|simulador[-_]esisla|\/eSisla\//i.test(u) || /e-?sisla\s*-\s*dpme/i.test(ti);
          });

          if (esislaTabs.length > 0) {
            const targetTab = esislaTabs[0];
            chrome.tabs.update(targetTab.id, { active: true }, () => {
              if (targetTab.windowId) {
                chrome.windows.update(targetTab.windowId, { focused: true }).catch?.(() => {});
              }
              chrome.tabs.sendMessage(targetTab.id, {
                action: 'EXECUTAR_MISSAO_ESISLA',
                mission
              }, () => {
                if (chrome.runtime.lastError) {
                  chrome.scripting.executeScript({
                    target: { tabId: targetTab.id, allFrames: true },
                    files: ['content_esisla.js']
                  }).then(() => {
                    setTimeout(() => {
                      chrome.tabs.sendMessage(targetTab.id, { action: 'EXECUTAR_MISSAO_ESISLA', mission }, () => {});
                    }, 350);
                  }).catch(() => {});
                }
              });
              sendResponse({ status: 'ok', mode: 'focused_existing', tabId: targetTab.id });
            });
          } else {
            const targetUrl = String(request.esislaUrl || 'https://www.esisla.sp.gov.br/');
            chrome.tabs.create({ url: targetUrl, active: true }, (newTab) => {
              sendResponse({ status: 'ok', mode: 'opened_new_tab', tabId: newTab?.id || null });
            });
          }
        });
      });
    });
    return true;
  }

  // 13. Encerrar ou cancelar Missão Ativa
  if (request.action === 'LIMPAR_MISSAO_ESISLA') {
    chrome.storage.local.remove(['ambiental_esisla_active_mission'], () => {
      sendResponse({ status: 'ok' });
    });
    return true;
  }

  // 14. Baixa Automática no Ambiental após Concluir Perícia no e-SISLA
  if (request.action === 'NOTIFICAR_BAIXA_AMBIENTAL') {
    const proto = String(request.protocolo || '').trim();
    const atendimentoId = String(request.atendimentoId || proto || '').trim();
    const servidor = String(request.servidor || '').trim();

    chrome.storage.local.get(['ambiental_esisla_queue', 'ambiental_esisla_active_mission'], (res) => {
      let queue = Array.isArray(res.ambiental_esisla_queue) ? res.ambiental_esisla_queue : [];
      queue.forEach(item => {
        if (proto && String(item.protocolo || '').trim() === proto) {
          item.status = 'preenchido';
          item.preenchido_em = new Date().toISOString();
        }
      });
      const originTabId = res.ambiental_esisla_active_mission?.originTabId || null;

      chrome.storage.local.set({ ambiental_esisla_queue: queue }, () => {
        chrome.storage.local.remove(['ambiental_esisla_active_mission'], () => {
          updateBadge(queue);
          appendActivityLog('success', `Baixa automática #${proto || 'S/N'}`, servidor || 'Concluído no e-SISLA');

          chrome.tabs.query({}, (tabs) => {
            (tabs || []).forEach(tab => {
              const u = String(tab.url || '');
              const isAmb = tab.id === originTabId || /localhost|127\.0\.0\.1|gestao|ambiental|vercel\.app/i.test(u);
              if (isAmb && !/simulador[-_]esisla/i.test(u)) {
                chrome.tabs.sendMessage(tab.id, {
                  action: 'ESISLA_BAIXA_CONCLUIDA',
                  atendimentoId,
                  protocolo: proto,
                  servidor
                }, () => { if (chrome.runtime.lastError) {} });
              }
            });
          });
          sendResponse({ status: 'ok' });
        });
      });
    });
    return true;
  }

  // 15. Retransmitir Progresso / Erro / Sucesso da Missão para as Abas da Gestão (Animação em Tempo Real)
  if (request.action === 'REPORTAR_STATUS_MISSAO') {
    const evt = {
      action: 'ESISLA_MISSAO_EVENTO',
      step: request.step || '',
      status: request.status || 'progress',
      title: request.title || '',
      detail: request.detail || '',
      protocolo: request.protocolo || '',
      servidor: request.servidor || '',
      resultado: request.resultado || null
    };
    if (evt.status === 'error') {
      appendActivityLog('error', `Erro #${evt.protocolo || 'S/N'}`, evt.title || evt.detail);
    } else if (evt.status === 'success') {
      appendActivityLog('success', `Concluído #${evt.protocolo || 'S/N'}`, evt.servidor || evt.title);
    }
    chrome.tabs.query({}, (tabs) => {
      (tabs || []).forEach(tab => {
        const u = String(tab.url || '');
        if (/localhost|127\.0\.0\.1|gestao|ambiental|vercel\.app/i.test(u) && !/simulador[-_]esisla/i.test(u)) {
          chrome.tabs.sendMessage(tab.id, evt, () => { if (chrome.runtime.lastError) {} });
        }
      });
    });
    sendResponse({ status: 'ok' });
    return true;
  }

  // 16. Histórico Estruturado de Resultados Preenchidos no e-SISLA (Exportação CSV)
  if (request.action === 'REGISTRAR_RESULTADO_ESISLA') {
    chrome.storage.local.get(['ambiental_esisla_resultados_log'], (res) => {
      const list = Array.isArray(res.ambiental_esisla_resultados_log) ? res.ambiental_esisla_resultados_log : [];
      const item = {
        id: 'res_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        data_hora: new Date().toISOString(),
        ...(request.resultado || {})
      };
      list.unshift(item);
      chrome.storage.local.set({ ambiental_esisla_resultados_log: list.slice(0, 500) }, () => {
        sendResponse({ status: 'ok', count: Math.min(list.length, 500) });
      });
    });
    return true;
  }

  if (request.action === 'OBTER_RESULTADOS_ESISLA') {
    chrome.storage.local.get(['ambiental_esisla_resultados_log'], (res) => {
      sendResponse({
        status: 'ok',
        resultados: Array.isArray(res.ambiental_esisla_resultados_log) ? res.ambiental_esisla_resultados_log : []
      });
    });
    return true;
  }

  if (request.action === 'LIMPAR_RESULTADOS_ESISLA') {
    chrome.storage.local.remove(['ambiental_esisla_resultados_log'], () => {
      sendResponse({ status: 'ok' });
    });
    return true;
  }

  // 17. Cofre Local de Credenciais de Login Médico do e-SISLA (armazenado apenas neste navegador)
  if (request.action === 'SALVAR_CREDENCIAL_MEDICO') {
    chrome.storage.local.get(['ambiental_esisla_credenciais'], (res) => {
      const list = Array.isArray(res.ambiental_esisla_credenciais) ? res.ambiental_esisla_credenciais : [];
      const nome = String(request.nome || '').trim();
      const cpf = String(request.cpf || '').replace(/\D/g, '').slice(0, 11);
      const senha = String(request.senha || '');
      if (!nome || cpf.length !== 11 || !senha) {
        sendResponse({ status: 'error', message: 'Preencha Nome, CPF (11 dígitos) e Senha.' });
        return;
      }
      const keyNorm = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const idx = list.findIndex(c => String(c.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === keyNorm || c.cpf === cpf);
      const entry = { nome, cpf, senha, updatedAt: new Date().toISOString() };
      if (idx >= 0) list[idx] = entry;
      else list.push(entry);
      chrome.storage.local.set({ ambiental_esisla_credenciais: list }, () => {
        sendResponse({ status: 'ok', count: list.length });
      });
    });
    return true;
  }

  if (request.action === 'OBTER_CREDENCIAIS_MEDICO') {
    chrome.storage.local.get(['ambiental_esisla_credenciais'], (res) => {
      sendResponse({
        status: 'ok',
        credenciais: Array.isArray(res.ambiental_esisla_credenciais) ? res.ambiental_esisla_credenciais : []
      });
    });
    return true;
  }

  if (request.action === 'REMOVER_CREDENCIAL_MEDICO') {
    chrome.storage.local.get(['ambiental_esisla_credenciais'], (res) => {
      let list = Array.isArray(res.ambiental_esisla_credenciais) ? res.ambiental_esisla_credenciais : [];
      list = list.filter(c => c.cpf !== String(request.cpf || '').replace(/\D/g, ''));
      chrome.storage.local.set({ ambiental_esisla_credenciais: list }, () => {
        sendResponse({ status: 'ok', count: list.length });
      });
    });
    return true;
  }

  // =========================================================================
  // 18. MOTOR DE LANÇAMENTO CONTÍNUO EM LOTE (FILA DPME)
  // =========================================================================
  function _broadcastParaGestao(msgObj) {
    chrome.tabs.query({}, (tabs) => {
      (tabs || []).forEach(tab => {
        const u = String(tab.url || '');
        if (/localhost|127\.0\.0\.1|gestao|ambiental|vercel\.app/i.test(u) && !/simulador[-_]esisla/i.test(u)) {
          chrome.tabs.sendMessage(tab.id, msgObj, () => { if (chrome.runtime.lastError) {} });
        }
      });
    });
  }

  function _dispararItemDoLote(batch, idx, voltarParaPericias) {
    if (!batch || !Array.isArray(batch.itens) || idx >= batch.itens.length) {
      chrome.storage.local.remove(['ambiental_esisla_batch', 'ambiental_esisla_active_mission'], () => {
        appendActivityLog('success', 'Lote e-SISLA concluído!', `${(batch?.results || []).length} perícia(s) processada(s)`);
        _broadcastParaGestao({
          action: 'ESISLA_LOTE_CONCLUIDO',
          batchId: batch?.batchId || '',
          total: batch?.itens?.length || 0,
          results: batch?.results || []
        });
      });
      return;
    }

    const item = batch.itens[idx];
    const payload = item.payload || {};
    const proto = String(item.protocolo || payload.protocolo || '').trim();
    const mission = {
      id: 'm_' + Date.now() + '_' + idx,
      batchId: batch.batchId,
      batchIndex: idx,
      batchTotal: batch.itens.length,
      voltarParaPericias: Boolean(voltarParaPericias),
      payload,
      atendimentoId: String(item.atendimentoId || payload.atendimentoId || proto || ''),
      protocolo: proto,
      servidor: String(item.servidor || payload.servidor || payload.paciente || 'Servidor'),
      tipoPericia: String(item.tipoPericia || payload.tipoPericia || 'LICENÇA').trim(),
      medicoEsperado: String(item.medicoEsperado || payload.medicoEsperado || '').trim(),
      crmEsperado: String(item.crmEsperado || payload.crmEsperado || '').trim(),
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000,
      status: 'ativa'
    };

    batch.currentIndex = idx;
    batch.running = true;
    batch.paused = false;

    chrome.storage.local.set({
      ambiental_esisla_batch: batch,
      ambiental_esisla_active_mission: mission,
      ambiental_latest_esisla: { ...payload, status: 'pendente', timestamp: new Date().toISOString() }
    }, () => {
      _broadcastParaGestao({
        action: 'ESISLA_LOTE_STATUS',
        batchId: batch.batchId,
        currentIndex: idx,
        total: batch.itens.length,
        itemStatus: 'running',
        protocolo: proto,
        servidor: mission.servidor,
        results: batch.results || []
      });

      chrome.tabs.query({}, (tabs) => {
        const esislaTabs = (tabs || []).filter(t => {
          const u = String(t.url || '');
          const ti = String(t.title || '');
          return /esisla\.sp\.gov\.br|simulador[-_]esisla|\/eSisla\//i.test(u) || /e-?sisla\s*-\s*dpme/i.test(ti);
        });
        if (esislaTabs.length > 0) {
          const targetTab = esislaTabs[0];
          chrome.tabs.update(targetTab.id, { active: true }, () => {
            if (targetTab.windowId) chrome.windows.update(targetTab.windowId, { focused: true }).catch?.(() => {});
            chrome.tabs.sendMessage(targetTab.id, { action: 'EXECUTAR_MISSAO_ESISLA', mission }, () => {
              if (chrome.runtime.lastError) {
                chrome.scripting.executeScript({
                  target: { tabId: targetTab.id, allFrames: true },
                  files: ['content_esisla.js']
                }).then(() => {
                  setTimeout(() => {
                    chrome.tabs.sendMessage(targetTab.id, { action: 'EXECUTAR_MISSAO_ESISLA', mission }, () => {});
                  }, 350);
                }).catch(() => {});
              }
            });
          });
        } else {
          chrome.tabs.create({ url: 'https://www.esisla.sp.gov.br/', active: true }, () => {});
        }
      });
    });
  }

  if (request.action === 'INICIAR_LOTE_ESISLA') {
    const itens = Array.isArray(request.itens) ? request.itens : [];
    if (!itens.length) {
      sendResponse({ status: 'error', message: 'Nenhuma ficha apta enviada no lote.' });
      return true;
    }
    const batch = {
      batchId: String(request.batchId || ('batch_' + Date.now())),
      itens,
      currentIndex: 0,
      running: true,
      paused: false,
      startedAt: new Date().toISOString(),
      results: []
    };
    appendActivityLog('queue', `Lote iniciado (${itens.length} perícias)`, `Batch ${batch.batchId}`);
    _dispararItemDoLote(batch, 0, false);
    sendResponse({ status: 'ok', batchId: batch.batchId, total: itens.length });
    return true;
  }

  if (request.action === 'AVANCAR_PROXIMO_LOTE_ESISLA') {
    chrome.storage.local.get(['ambiental_esisla_batch'], (res) => {
      const batch = res?.ambiental_esisla_batch;
      if (!batch || !batch.running) {
        sendResponse({ status: 'ignored' });
        return;
      }
      const idxAtual = typeof request.batchIndex === 'number' ? request.batchIndex : (batch.currentIndex || 0);
      const itemAtual = batch.itens[idxAtual] || {};
      batch.results = Array.isArray(batch.results) ? batch.results : [];
      batch.results.push({
        index: idxAtual,
        protocolo: request.protocolo || itemAtual.protocolo || '',
        servidor: request.servidor || itemAtual.servidor || '',
        status: request.itemStatus || 'concluido',
        detail: request.detail || '',
        resultado: request.resultado || null
      });
      _broadcastParaGestao({
        action: 'ESISLA_LOTE_STATUS',
        batchId: batch.batchId,
        currentIndex: idxAtual,
        total: batch.itens.length,
        itemStatus: request.itemStatus || 'concluido',
        protocolo: request.protocolo || itemAtual.protocolo || '',
        servidor: request.servidor || itemAtual.servidor || '',
        detail: request.detail || '',
        results: batch.results
      });
      const nextIdx = idxAtual + 1;
      setTimeout(() => {
        _dispararItemDoLote(batch, nextIdx, true);
      }, 650);
      sendResponse({ status: 'ok', nextIndex: nextIdx });
    });
    return true;
  }

  if (request.action === 'PARAR_LOTE_ESISLA') {
    chrome.storage.local.get(['ambiental_esisla_batch'], (res) => {
      const batch = res?.ambiental_esisla_batch;
      chrome.storage.local.remove(['ambiental_esisla_batch', 'ambiental_esisla_active_mission'], () => {
        appendActivityLog('info', 'Lote interrompido pelo operador', batch?.batchId || '');
        _broadcastParaGestao({
          action: 'ESISLA_LOTE_CONCLUIDO',
          batchId: batch?.batchId || '',
          stopped: true,
          total: batch?.itens?.length || 0,
          results: batch?.results || []
        });
        sendResponse({ status: 'ok' });
      });
    });
    return true;
  }

  if (request.action === 'PULAR_ITEM_LOTE_ESISLA') {
    chrome.storage.local.get(['ambiental_esisla_batch'], (res) => {
      const batch = res?.ambiental_esisla_batch;
      if (!batch) { sendResponse({ status: 'error' }); return; }
      const idxAtual = batch.currentIndex || 0;
      const itemAtual = batch.itens[idxAtual] || {};
      batch.results = Array.isArray(batch.results) ? batch.results : [];
      batch.results.push({
        index: idxAtual,
        protocolo: itemAtual.protocolo || '',
        servidor: itemAtual.servidor || '',
        status: 'pulado',
        detail: 'Pulado pelo operador após aviso de erro.'
      });
      _dispararItemDoLote(batch, idxAtual + 1, true);
      sendResponse({ status: 'ok' });
    });
    return true;
  }
});

chrome.runtime.onStartup.addListener(() => {
  initSidePanelBehavior();
});
