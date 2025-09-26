document.addEventListener('DOMContentLoaded', function() {

    // --- SELETORES DE ELEMENTOS ---
    const menuPrincipal = document.getElementById('menu-principal');
    const carrosselContainer = document.querySelector('.carrossel-datas');
    const gridEventosContainer = document.querySelector('.grid-eventos');
    const prevDateBtn = document.getElementById('prevDate');
    const nextDateBtn = document.getElementById('nextDate');
    const secaoFiltros = document.querySelector('.secao-filtros');
    const btnAbrirCalendario = document.getElementById('btnAbrirCalendario');
    const viewPrincipal = document.getElementById('view-principal');
    const viewMeusEventos = document.getElementById('view-meus-eventos');
    const logoHeader = document.getElementById('logo-header');
    
    // --- ESTADO GLOBAL ---
    let hoje = new Date();
    // ===== CORREÇÃO DE ROBUSTEZ: Zera a hora para evitar problemas de fuso horário =====
    hoje.setHours(0, 0, 0, 0); 
    
    let dataAtualCarrossel = new Date(hoje);
    let dataAtualCalendario = new Date(hoje);
    let eventosDB = {};
    let categoriaAtiva = 'Todos';
    let usuarioLogado = null;
    let editandoEventoId = null;
    const diasDaSemanaNomes = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const mesesNomes = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    
    // =============================================
    // FUNÇÕES DE GERENCIAMENTO DE ESTADO (LOGIN)
    // =============================================
    function verificarEstadoLogin() {
        const usuario = sessionStorage.getItem('usuarioLogado');
        usuarioLogado = usuario ? JSON.parse(usuario) : null;
        renderizarCabecalho();
    }

    function renderizarCabecalho() {
        if (!menuPrincipal) return;
        const containerBusca = `<div class="container-busca"><input type="search" id="barraBusca" placeholder="Buscar evento..."></div>`;
        if (usuarioLogado) {
            menuPrincipal.innerHTML = containerBusca + `
                <span class="saudacao">Olá, ${usuarioLogado.nome.split(' ')[0]}!</span>
                <a href="#" id="linkMeusEventos">Meus Eventos</a>
                <button id="btnDivulgueEvento" class="botao-principal">Divulgue seu Evento</button>
                <a href="#" id="linkSair">Sair</a>`;
        } else {
            menuPrincipal.innerHTML = containerBusca + `
                <a href="#" id="linkFaleConosco">Fale Conosco</a>
                <a href="#" id="linkEntrar">Entrar</a>
                <button id="linkCadastro" class="botao-principal">Cadastre-se</button>`;
        }
    }

    function fazerLogout() {
        sessionStorage.removeItem('usuarioLogado');
        verificarEstadoLogin();
        mostrarViewPrincipal();
    }

    // =============================================
    // FUNÇÕES DE GERENCIAMENTO DE VIEWS
    // =============================================
    function mostrarViewPrincipal() {
        if (viewPrincipal) viewPrincipal.classList.remove('hidden');
        if (viewMeusEventos) viewMeusEventos.classList.add('hidden');
    }

    async function mostrarViewMeusEventos() {
        if (!usuarioLogado) return;
        if (viewPrincipal) viewPrincipal.classList.add('hidden');
        if (viewMeusEventos) viewMeusEventos.classList.remove('hidden');
        const listaContainer = document.getElementById('lista-meus-eventos');
        if(!listaContainer) return;
        listaContainer.innerHTML = '<p>Carregando seus eventos...</p>';

        try {
            const response = await fetch(`/api/meus-eventos/${usuarioLogado.id}`);
            if (!response.ok) throw new Error("Não foi possível buscar seus eventos.");
            const eventos = await response.json();
            
            await carregarEventosDB();

            listaContainer.innerHTML = '';
            if(eventos.length === 0) {
                listaContainer.innerHTML = '<p>Você ainda não divulgou nenhum evento.</p>';
                return;
            }

            eventos.sort((a, b) => new Date(a.data) - new Date(b.data));

            eventos.forEach(evento => {
                const item = document.createElement('div');
                item.className = 'meu-evento-item';
                item.innerHTML = `
                    <img src="${evento.imagem}" alt="${evento.nome}">
                    <div class="meu-evento-info">
                        <h4>${evento.nome}</h4>
                        <span>${new Date(evento.data + 'T00:00:00').toLocaleDateString()} - ${evento.local}</span>
                    </div>
                    <div class="meu-evento-acoes">
                        <button class="btn-acao btn-editar" data-id="${evento.id}" data-data="${evento.data}">Editar</button>
                        <button class="btn-acao btn-excluir" data-id="${evento.id}">Excluir</button>
                    </div>`;
                listaContainer.appendChild(item);
            });
        } catch (error) {
            console.error(error);
            listaContainer.innerHTML = `<p class="form-feedback erro" style="display:block;">${error.message}</p>`;
        }
    }

    // =============================================
    // FUNÇÕES PRINCIPAIS DA APLICAÇÃO
    // =============================================
    function formatarDataParaDB(date) {
        if (!date || !(date instanceof Date)) return null;
        const ano = date.getFullYear();
        const mes = String(date.getMonth() + 1).padStart(2, '0');
        const dia = String(date.getDate()).padStart(2, '0');
        return `${ano}-${mes}-${dia}`;
    }

    function selecionarData(dataAlvo) {
        if(!carrosselContainer) return;
        const dataAtivaAtual = carrosselContainer.querySelector('.active');
        if (dataAtivaAtual) dataAtivaAtual.classList.remove('active');
        let dataFormatada;
        if (typeof dataAlvo === 'string') {
            dataFormatada = dataAlvo;
            const itemParaAtivar = Array.from(carrosselContainer.children).find(item => item.dataset.dataCompleta === dataFormatada);
            if (itemParaAtivar) itemParaAtivar.classList.add('active');
        } else {
            dataAlvo.classList.add('active');
            dataFormatada = dataAlvo.dataset.dataCompleta;
        }
        const barraBusca = document.getElementById('barraBusca');
        carregarEventos(dataFormatada, barraBusca ? barraBusca.value : '', categoriaAtiva);
    }

    function carregarEventos(data, termoBusca = '', categoriaFiltro = 'Todos') {
        if(!gridEventosContainer) return;
        gridEventosContainer.innerHTML = '';
        if (!data) return;
        
        const eventosDoDia = eventosDB[data] || [];
        const termoBuscaFormatado = termoBusca ? termoBusca.trim().toLowerCase() : '';

        const eventosFiltradosPorCategoria = eventosDoDia.filter(evento => 
            categoriaFiltro === 'Todos' || evento.categoria === categoriaFiltro
        );

        const eventosFiltradosFinal = eventosFiltradosPorCategoria.filter(evento => {
            if (!termoBuscaFormatado) return true;
            return (
                (evento.nome && evento.nome.toLowerCase().includes(termoBuscaFormatado)) ||
                (evento.local && evento.local.toLowerCase().includes(termoBuscaFormatado)) ||
                (evento.descricao && evento.descricao.toLowerCase().includes(termoBuscaFormatado))
            );
        });

        if (eventosFiltradosFinal.length === 0) {
            gridEventosContainer.innerHTML = `<p class="mensagem-sem-eventos">Nenhum evento encontrado para esta data ou filtro.</p>`;
            return;
        }

        eventosFiltradosFinal.forEach(evento => {
            const quadroEvento = document.createElement('div');
            quadroEvento.className = 'quadro-evento';
            quadroEvento.dataset.eventoId = evento.id;
            quadroEvento.innerHTML = `
                <img src="${evento.imagem}" alt="Flyer do evento ${evento.nome}">
                <div class="quadro-evento-info">
                    <h4>${evento.nome}</h4>
                    <p>${evento.local}</p>
                    <p class="hora"><strong>${evento.hora}</strong></p>
                </div>
            `;
            quadroEvento.addEventListener('click', () => abrirModal('modalEvento', { eventoId: evento.id, data }));
            gridEventosContainer.appendChild(quadroEvento);
        });
    }

    function gerarItensCarrossel(dataInicial, numDiasVisiveis = 5) {
        if(!carrosselContainer) return;
        carrosselContainer.innerHTML = '';
        for (let i = 0; i < numDiasVisiveis; i++) {
            const dataExibicao = new Date(dataInicial);
            dataExibicao.setDate(dataInicial.getDate() + i);
            const dataItem = document.createElement('div');
            dataItem.className = 'data-item';
            const nomeDiaSemana = diasDaSemanaNomes[dataExibicao.getDay()];
            const diaDoMes = String(dataExibicao.getDate()).padStart(2, '0');
            const mes = String(dataExibicao.getMonth() + 1).padStart(2, '0');
            dataItem.textContent = `${nomeDiaSemana}, ${diaDoMes}/${mes}`;
            dataItem.dataset.dataCompleta = formatarDataParaDB(dataExibicao);
            dataItem.addEventListener('click', () => selecionarData(dataItem));
            carrosselContainer.appendChild(dataItem);
        }
    }
    
    // =============================================
    // LÓGICA DE MODAIS
    // =============================================
    function abrirModal(modalId, dados = {}) {
        const modal = document.getElementById(modalId);
        if (!modal) return;
        
        const form = modal.querySelector('form');
        if (form) form.reset();
        
        const feedback = modal.querySelector('.form-feedback');
        if(feedback) {
            feedback.style.display = 'none';
            feedback.textContent = '';
            feedback.className = 'form-feedback';
        }

        if (modalId === 'modalEvento') {
            const corpoModal = modal.querySelector('#detalhes-evento-corpo');
            if(corpoModal){
                const evento = eventosDB[dados.data]?.find(e => e.id === dados.eventoId);
                if(evento) {
                    const dataObj = new Date(dados.data + 'T00:00:00');
                    const dataFormatada = `${diasDaSemanaNomes[dataObj.getDay()]}, ${dataObj.getDate()} de ${mesesNomes[dataObj.getMonth()]} às ${evento.hora}`;
                    const linkIngressoHTML = evento.linkIngresso && evento.linkIngresso !== '#'
                        ? `<a href="${evento.linkIngresso}" target="_blank" class="botao-link-evento">Ver Ingressos</a>`
                        : '';

                    corpoModal.innerHTML = `
                        <img src="${evento.imagem}" alt="Imagem do Evento">
                        <h2>${evento.nome}</h2>
                        <p>${evento.descricao}</p>
                        <p>📍 ${evento.local}</p>
                        <p>🕒 ${dataFormatada}</p>
                        ${linkIngressoHTML}`;
                }
            }
        }
        
        if (modalId === 'modalCalendario') renderizarCalendario();

        modal.style.display = 'flex';
    }

    function fecharModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.style.display = 'none';
    }

    // =============================================
    // FUNÇÕES DE FORMULÁRIOS E AUTENTICAÇÃO
    // =============================================
    async function handleAuthForm(event, url, feedbackId) {
        event.preventDefault();
        const form = event.target;
        const feedback = document.getElementById(feedbackId);
        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        feedback.style.display = 'none';

        const formData = new FormData(form);
        const dados = Object.fromEntries(formData.entries());

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dados)
            });
            const resultado = await response.json();
            if (!response.ok) throw new Error(resultado.message);
            
            if(url.includes('login')) {
                sessionStorage.setItem('usuarioLogado', JSON.stringify(resultado.usuario));
                verificarEstadoLogin();
                fecharModal('modalLogin');
            } else { // Registro
                feedback.textContent = resultado.message + ' Você já pode fazer o login.';
                feedback.className = 'form-feedback sucesso';
                feedback.style.display = 'block';
                form.reset();
                setTimeout(() => { fecharModal('modalCadastro'); abrirModal('modalLogin'); }, 2000);
            }
        } catch (error) {
            feedback.textContent = error.message || 'Ocorreu um erro.';
            feedback.className = 'form-feedback erro';
            feedback.style.display = 'block';
        } finally {
            submitButton.disabled = false;
        }
    }

    async function handleSugestaoSubmit(event) {
        event.preventDefault();
        const form = event.target;
        const feedbackContainer = document.getElementById('form-feedback-sugestao');
        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;

        const formData = new FormData(form);
        if(usuarioLogado) formData.append('userId', usuarioLogado.id);
        
        if (!formData.get('nome') || !formData.get('local') || !formData.get('data') || !formData.get('hora') || !formData.get('categoria') || !formData.get('descricao')) {
            feedbackContainer.textContent = 'Por favor, preencha todos os campos obrigatórios (*).';
            feedbackContainer.className = 'form-feedback erro';
            feedbackContainer.style.display = 'block';
            submitButton.disabled = false;
            return;
        }
        
        try {
            const url = editandoEventoId ? `/api/eventos/${editandoEventoId}` : '/api/sugerir-evento';
            const method = editandoEventoId ? 'PUT' : 'POST';
            
            const response = await fetch(url, { method: method, body: formData });
            const resultado = await response.json();
            if (!response.ok) throw new Error(resultado.message);
            
            feedbackContainer.textContent = editandoEventoId ? 'Evento atualizado com sucesso!' : 'Obrigado! Sua sugestão foi enviada com sucesso.';
            feedbackContainer.className = 'form-feedback sucesso';
            feedbackContainer.style.display = 'block';
            form.reset();

            setTimeout(() => {
                fecharModal('modalSugerirEvento');
                editandoEventoId = null;
                if (!viewMeusEventos.classList.contains('hidden')) {
                    mostrarViewMeusEventos();
                } else {
                    inicializarApp();
                }
            }, 2000);
        } catch (error) {
            console.error('Erro ao enviar sugestão:', error);
            feedbackContainer.textContent = error.message || 'Ocorreu um erro. Tente novamente.';
            feedbackContainer.className = 'form-feedback erro';
            feedbackContainer.style.display = 'block';
        } finally {
            submitButton.disabled = false;
        }
    }

    function renderizarCalendario() {
        const calendarioComponente = document.getElementById('calendario-componente');
        if(!calendarioComponente) return;
        if(!calendarioComponente.innerHTML) {
             calendarioComponente.innerHTML = `
                <div class="calendario-cabecalho">
                    <button id="prevMonth">&lt;</button>
                    <span id="mesAnoAtual"></span>
                    <button id="nextMonth">&gt;</button>
                </div>
                <div class="calendario-dias-semana">
                    <span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span>
                </div>
                <div id="calendario-dias"></div>`;
            document.getElementById('prevMonth').addEventListener('click', () => { dataAtualCalendario.setMonth(dataAtualCalendario.getMonth() - 1); renderizarCalendario(); });
            document.getElementById('nextMonth').addEventListener('click', () => { dataAtualCalendario.setMonth(dataAtualCalendario.getMonth() + 1); renderizarCalendario(); });
        }
        
        const calendarioDiasContainer = document.getElementById('calendario-dias');
        const mesAnoAtualSpan = document.getElementById('mesAnoAtual');
        calendarioDiasContainer.innerHTML = '';
        mesAnoAtualSpan.textContent = `${mesesNomes[dataAtualCalendario.getMonth()]} ${dataAtualCalendario.getFullYear()}`;
        const primeiroDiaDoMes = new Date(dataAtualCalendario.getFullYear(), dataAtualCalendario.getMonth(), 1).getDay();
        const diasNoMes = new Date(dataAtualCalendario.getFullYear(), dataAtualCalendario.getMonth() + 1, 0).getDate();
        
        for (let i = 0; i < primeiroDiaDoMes; i++) { calendarioDiasContainer.insertAdjacentHTML('beforeend', `<div class="dia-inativo"></div>`); }
        
        for (let dia = 1; dia <= diasNoMes; dia++) {
            const diaElement = document.createElement('div');
            diaElement.textContent = dia;
            const dataCompleta = formatarDataParaDB(new Date(dataAtualCalendario.getFullYear(), dataAtualCalendario.getMonth(), dia));
            diaElement.dataset.dataCompleta = dataCompleta;
            const dataSelecionada = carrosselContainer.querySelector('.active')?.dataset.dataCompleta;
            if (dataCompleta === formatarDataParaDB(hoje)) diaElement.classList.add('dia-hoje');
            if (dataCompleta === dataSelecionada) diaElement.classList.add('dia-selecionado');
            
            diaElement.addEventListener('click', () => {
                const dataClicada = new Date(dataAtualCalendario.getFullYear(), dataAtualCalendario.getMonth(), dia);
                dataAtualCarrossel = dataClicada;
                gerarItensCarrossel(dataAtualCarrossel);
                selecionarData(formatarDataParaDB(dataClicada));
                fecharModal('modalCalendario');
            });

            calendarioDiasContainer.appendChild(diaElement);
        }
    }

    // =============================================
    // EVENT LISTENERS GERAIS
    // =============================================
    
    if (menuPrincipal) {
        menuPrincipal.addEventListener('click', (e) => {
            const target = e.target;

            // Identifica o alvo do clique pelo ID e previne a ação padrão para links
            switch(target.id) {
                case 'linkEntrar':
                    e.preventDefault();
                    abrirModal('modalLogin');
                    break;
                case 'linkCadastro':
                    e.preventDefault();
                    abrirModal('modalCadastro');
                    break;
                case 'linkSair':
                    e.preventDefault();
                    fazerLogout();
                    break;
                case 'linkMeusEventos':
                    e.preventDefault();
                    mostrarViewMeusEventos();
                    break;
                case 'btnDivulgueEvento':
                    e.preventDefault();
                    editandoEventoId = null;
                    const form = document.getElementById('formSugerirEvento');
                    if (form) {
                        form.reset();
                        form.querySelector('h2').textContent = 'Divulgue seu Evento';
                        form.querySelector('button[type="submit"]').textContent = 'Enviar Sugestão';
                    }
                    if (usuarioLogado) {
                        abrirModal('modalSugerirEvento');
                    } else {
                        alert('Você precisa estar logado para divulgar um evento.');
                        abrirModal('modalLogin');
                    }
                    break;
                // ===== CORREÇÃO DE FUNCIONALIDADE: Adiciona ação para o Fale Conosco =====
                case 'linkFaleConosco':
                    e.preventDefault();
                    window.location.href = "mailto:peradevlles@gmail.com?subject=Contato sobre o Portal Fenda Urbana";
                    break;
            }
        });

        // Adiciona listener para a barra de busca separadamente
        menuPrincipal.addEventListener('input', (e) => {
            if (e.target.id === 'barraBusca') {
                const dataAtiva = carrosselContainer.querySelector('.active')?.dataset.dataCompleta;
                if (dataAtiva) {
                    carregarEventos(dataAtiva, e.target.value, categoriaAtiva);
                }
            }
        });
    }

    if(logoHeader) logoHeader.addEventListener('click', () => mostrarViewPrincipal());

    if(prevDateBtn) prevDateBtn.addEventListener('click', () => {
        dataAtualCarrossel.setDate(dataAtualCarrossel.getDate() - 5);
        gerarItensCarrossel(dataAtualCarrossel);
        selecionarData(carrosselContainer.children[0]);
    });

    if(nextDateBtn) nextDateBtn.addEventListener('click', () => {
        dataAtualCarrossel.setDate(dataAtualCarrossel.getDate() + 5);
        gerarItensCarrossel(dataAtualCarrossel);
        selecionarData(carrosselContainer.children[0]);
    });
    
    if(secaoFiltros) secaoFiltros.addEventListener('click', (event) => {
        if (event.target.classList.contains('btn-filtro')) {
            categoriaAtiva = event.target.dataset.categoria;
            secaoFiltros.querySelector('.active').classList.remove('active');
            event.target.classList.add('active');
            const dataAtiva = carrosselContainer.querySelector('.active')?.dataset.dataCompleta;
            const barraBusca = document.getElementById('barraBusca');
            if (dataAtiva && barraBusca) carregarEventos(dataAtiva, barraBusca.value, categoriaAtiva);
        }
    });

    if(btnAbrirCalendario) btnAbrirCalendario.addEventListener('click', () => abrirModal('modalCalendario'));

    document.querySelectorAll('.modal').forEach(modal => {
        const fecharBtn = modal.querySelector('.fechar-modal');
        if (fecharBtn) fecharBtn.addEventListener('click', () => fecharModal(modal.id));
        modal.addEventListener('click', (e) => { 
            if (e.target.classList.contains('modal')) fecharModal(e.target.id); 
        });
    });
    
    document.addEventListener('click', (e) => {
        if (e.target.id === 'linkParaCadastro') { e.preventDefault(); fecharModal('modalLogin'); abrirModal('modalCadastro'); }
        if (e.target.id === 'linkParaLogin') { e.preventDefault(); fecharModal('modalCadastro'); abrirModal('modalLogin'); }
    });
    
    document.getElementById('formLogin')?.addEventListener('submit', (e) => handleAuthForm(e, '/api/login', 'form-feedback-login'));
    document.getElementById('formCadastro')?.addEventListener('submit', (e) => handleAuthForm(e, '/api/registrar', 'form-feedback-cadastro'));
    document.getElementById('formSugerirEvento')?.addEventListener('submit', handleSugestaoSubmit);

    document.getElementById('lista-meus-eventos')?.addEventListener('click', async (e) => {
        const target = e.target.closest('.btn-acao');
        if (!target || !target.dataset.id) return;
        
        const eventoId = parseInt(target.dataset.id);
        
        if (target.classList.contains('btn-excluir')) {
            if (confirm('Tem certeza que deseja excluir este evento?')) {
                try {
                    const response = await fetch(`/api/eventos/${eventoId}`, {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ userId: usuarioLogado.id })
                    });
                    if (!response.ok) {
                        const err = await response.json();
                        throw new Error(err.message || 'Falha ao excluir.');
                    }
                    mostrarViewMeusEventos();
                } catch (error) { alert(error.message); }
            }
        }

        if (target.classList.contains('btn-editar')) {
            const dataDoEvento = target.dataset.data;
            const evento = eventosDB[dataDoEvento]?.find(ev => ev.id === eventoId);
            if (evento) {
                editandoEventoId = evento.id;
                abrirModal('modalSugerirEvento');
                const form = document.getElementById('formSugerirEvento');
                form.querySelector('#form-nome').value = evento.nome;
                form.querySelector('#form-local').value = evento.local;
                form.querySelector('#form-data').value = dataDoEvento;
                form.querySelector('#form-hora').value = evento.hora;
                form.querySelector('#form-categoria').value = evento.categoria;
                form.querySelector('#form-descricao').value = evento.descricao;
                form.querySelector('#form-linkIngresso').value = evento.linkIngresso || '';
                
                form.querySelector('h2').textContent = 'Editar Evento';
                form.querySelector('button[type="submit"]').textContent = 'Salvar Alterações';
            } else {
                alert("Erro: Evento não encontrado. Tente atualizar a página.");
            }
        }
    });

    // =============================================
    // INICIALIZAÇÃO DA APLICAÇÃO
    // =============================================
    async function carregarEventosDB() {
        try {
            const response = await fetch('/api/eventos');
            if (!response.ok) throw new Error(`Erro de rede: ${response.statusText}`);
            eventosDB = await response.json();
        } catch (error) {
            console.error('Falha ao carregar os dados dos eventos:', error);
            if (gridEventosContainer) gridEventosContainer.innerHTML = `<p class="mensagem-sem-eventos">Erro ao carregar eventos. Verifique a conexão com o servidor.</p>`;
            eventosDB = {}; 
        }
    }

    async function inicializarApp() {
        mostrarViewPrincipal();
        await carregarEventosDB();
        
        if(carrosselContainer) {
            gerarItensCarrossel(dataAtualCarrossel);
            const dataDeHojeFormatada = formatarDataParaDB(hoje);
            selecionarData(dataDeHojeFormatada);
        }
    }
    
    verificarEstadoLogin();
    inicializarApp();
});