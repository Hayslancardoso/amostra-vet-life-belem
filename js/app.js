/* Vet Life · Centro Veterinário — amostra demonstrativa
   "Backend" simulado no navegador: auth, db, agenda, notify, vac.
   Nada aqui envia dados a servidor algum: tudo fica no localStorage. */
(function () {
  'use strict';
  var LS_USER = 'vetlife_user', LS_DB = 'vetlife_db_v2', LS_GCAL = 'vetlife_gcal';
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var qs = new URLSearchParams(location.search);

  /* ---------- utilidades de data ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var HOJE = new Date(); HOJE.setHours(0, 0, 0, 0);
  function dia(n) { var d = new Date(HOJE); d.setDate(d.getDate() + n); return ymd(d); }
  function parse(s) { return new Date(s + 'T12:00:00'); }
  function diffDias(s) { return Math.round((parse(s) - new Date(HOJE.getTime() + 12 * 3600e3)) / 864e5); }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var fmt = {
    money: function (v) { return v === 0 ? 'Incluso' : 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    data: function (s) { var d = parse(s); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); },
    curta: function (s) { var d = parse(s); return d.getDate() + ' ' + MES3[d.getMonth()]; },
    longa: function (s) { var d = parse(s); return SEMANA[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()]; },
    rel: function (s) {
      var n = diffDias(s);
      if (n === 0) return 'hoje'; if (n === 1) return 'amanhã'; if (n === -1) return 'ontem';
      return n > 0 ? 'em ' + n + ' dias' : 'há ' + (-n) + ' dias';
    },
    idade: function (p) { var n = +p.idadeN || 0; return p.idadeU === 'meses' ? n + (n === 1 ? ' mês' : ' meses') : n + (n === 1 ? ' ano' : ' anos'); },
    especie: function (e) { return e === 'cao' ? 'Cão' : e === 'gato' ? 'Gato' : 'Outro'; }
  };

  /* ---------- auth ---------- */
  var auth = {
    user: function () { try { return JSON.parse(localStorage.getItem(LS_USER)); } catch (e) { return null; } },
    login: function (nome, email, perfil) {
      var u = { nome: nome.trim(), email: email.trim().toLowerCase(), perfil: perfil || 'tutor', desde: new Date().toISOString() };
      localStorage.setItem(LS_USER, JSON.stringify(u)); return u;
    },
    logout: function () { localStorage.removeItem(LS_USER); location.href = 'login.html'; },
    primeiroNome: function () { var u = auth.user(); return u ? u.nome.split(' ')[0] : ''; },
    guard: function () {
      if (page === 'login.html' || page === 'index.html') return true;
      if (qs.get('demo') === '1' && !auth.user()) auth.login('Hayslan', 'demo@exemplo.com', qs.get('perfil') || 'tutor');
      if (!auth.user()) { location.replace('login.html?volta=' + encodeURIComponent(page + location.search)); return false; }
      return true;
    }
  };

  /* ---------- dados fictícios ---------- */
  function seed() {
    var vacPet = function (petId, vacId, nome, aplicadaHa, intervalo) {
      return { id: 'v' + petId + vacId, petId: petId, vacId: vacId, nome: nome, aplicada: dia(-aplicadaHa), proxima: dia(intervalo - aplicadaHa), lote: 'L' + (2400 + hash(petId + vacId) % 900) };
    };
    var s = {
      servicos: [
        { id: 'consulta', tipo: 'consulta', nome: 'Consulta clínica', dur: 40, preco: 160, esp: 'ambos', desc: 'Avaliação completa, do focinho à ponta do rabo.' },
        { id: 'felina', tipo: 'consulta', nome: 'Consulta felina', dur: 40, preco: 170, esp: 'gato', desc: 'Sala calma e manejo gentil, sem cachorro por perto.' },
        { id: 'checkup', tipo: 'consulta', nome: 'Check-up sênior', dur: 60, preco: 290, esp: 'ambos', desc: 'Consulta e exames de rotina para pets acima de 7 anos.' },
        { id: 'derma', tipo: 'consulta', nome: 'Dermatologia', dur: 50, preco: 220, esp: 'ambos', desc: 'Coceira, queda de pelo, alergias e otites.' },
        { id: 'retorno', tipo: 'consulta', nome: 'Retorno', dur: 20, preco: 0, esp: 'ambos', desc: 'Reavaliação em até 15 dias após a consulta.' },
        { id: 'v10', tipo: 'vacina', nome: 'V10 (polivalente canina)', dur: 20, preco: 120, esp: 'cao', desc: 'Protege contra cinomose, parvovirose e mais.' },
        { id: 'raiva', tipo: 'vacina', nome: 'Antirrábica', dur: 15, preco: 80, esp: 'ambos', desc: 'Dose anual para cães e gatos.' },
        { id: 'gripe', tipo: 'vacina', nome: 'Gripe canina', dur: 15, preco: 110, esp: 'cao', desc: 'Indicada para quem frequenta creche e banho.' },
        { id: 'v5', tipo: 'vacina', nome: 'V5 (quíntupla felina)', dur: 20, preco: 140, esp: 'gato', desc: 'Rinotraqueíte, calicivirose, panleucopenia e mais.' },
        { id: 'felv', tipo: 'vacina', nome: 'FeLV (leucemia felina)', dur: 20, preco: 150, esp: 'gato', desc: 'Após teste negativo para FeLV.' },
        { id: 'banho', tipo: 'banho', nome: 'Banho', dur: 60, preco: 65, esp: 'ambos', desc: 'Shampoo hipoalergênico, secagem e perfume suave.' },
        { id: 'banho-tosa', tipo: 'banho', nome: 'Banho + tosa higiênica', dur: 90, preco: 95, esp: 'ambos', desc: 'Patinhas, barriga e região íntima aparadas.' },
        { id: 'tosa', tipo: 'banho', nome: 'Banho + tosa completa', dur: 120, preco: 140, esp: 'cao', desc: 'Na máquina ou na tesoura, do jeito que você pedir.' },
        { id: 'hidrata', tipo: 'banho', nome: 'Banho + hidratação', dur: 90, preco: 110, esp: 'ambos', desc: 'Pelagem macia e brilhante por mais tempo.' }
      ],
      profissionais: [
        { id: 'marina', nome: 'Dra. Marina Lobato', cargo: 'Clínica geral e felinos', tipos: ['consulta', 'vacina'], cor: '#2FA36B', ini: 'ML' },
        { id: 'rafael', nome: 'Dr. Rafael Tavares', cargo: 'Cirurgia e ortopedia', tipos: ['consulta'], cor: '#0E5E6F', ini: 'RT' },
        { id: 'camila', nome: 'Dra. Camila Pinheiro', cargo: 'Dermatologia e vacinas', tipos: ['consulta', 'vacina'], cor: '#D9930F', ini: 'CP' },
        { id: 'bruno', nome: 'Dr. Bruno Siqueira', cargo: 'Plantão e internação 24h', tipos: ['consulta', 'vacina'], cor: '#1B8A8F', ini: 'BS' },
        { id: 'jessica', nome: 'Jéssica Moraes', cargo: 'Banho e groomer', tipos: ['banho'], cor: '#E8704A', ini: 'JM' },
        { id: 'wesley', nome: 'Wesley Farias', cargo: 'Tosador', tipos: ['banho'], cor: '#6C63C9', ini: 'WF' }
      ],
      pets: [
        { id: 'p1', nome: 'Thor', especie: 'cao', raca: 'Beagle', idadeN: 4, idadeU: 'anos', sexo: 'Macho', peso: '13 kg', foto: 'img/pet-thor.webp' },
        { id: 'p2', nome: 'Luna', especie: 'gato', raca: 'SRD (sem raça definida)', idadeN: 2, idadeU: 'anos', sexo: 'Fêmea', peso: '3,8 kg', foto: 'img/pet-luna.webp' }
      ],
      vacinas: [
        vacPet('p1', 'v10', 'V10 (polivalente)', 340, 365),
        vacPet('p1', 'raiva', 'Antirrábica', 362, 365),
        vacPet('p1', 'gripe', 'Gripe canina', 400, 365),
        vacPet('p2', 'v5', 'V5 (quíntupla felina)', 200, 365),
        vacPet('p2', 'raiva', 'Antirrábica', 300, 365),
        vacPet('p2', 'felv', 'FeLV', 375, 365)
      ],
      lembretes: [
        { id: 'l1', petId: 'p1', titulo: 'Vermífugo do Thor', data: dia(6), tipo: 'remedio', feito: false },
        { id: 'l2', petId: 'p1', titulo: 'Antipulgas do Thor', data: dia(11), tipo: 'remedio', feito: false },
        { id: 'l3', petId: 'p2', titulo: 'Escovar os dentes da Luna', data: dia(1), tipo: 'cuidado', feito: false }
      ],
      clientes: [
        { tutor: 'Ana Beatriz Costa', pet: 'Mel', esp: 'cao', raca: 'Corgi', vac: 'V10 (polivalente)', vence: dia(2), foto: 'img/pet-mel.webp' },
        { tutor: 'Carlos Eduardo Nunes', pet: 'Pipoca', esp: 'gato', raca: 'Persa', vac: 'V5 (quíntupla felina)', vence: dia(-3) },
        { tutor: 'Fernanda Ramos', pet: 'Bob', esp: 'cao', raca: 'Shih-tzu', vac: 'Antirrábica', vence: dia(5) },
        { tutor: 'Lucas Monteiro', pet: 'Nina', esp: 'gato', raca: 'Siamês', vac: 'FeLV', vence: dia(9) },
        { tutor: 'Patrícia Alves', pet: 'Zeca', esp: 'cao', raca: 'Labrador', vac: 'Gripe canina', vence: dia(-12) },
        { tutor: 'Rodrigo Sena', pet: 'Amora', esp: 'cao', raca: 'Lhasa apso', vac: 'V10 (polivalente)', vence: dia(13) }
      ],
      internados: [
        { pet: 'Pipoca', esp: 'gato', motivo: 'Pós-operatório', status: 'Estável', hora: '14:00', cor: 'ok' },
        { pet: 'Zeca', esp: 'cao', motivo: 'Gastroenterite', status: 'Em observação', hora: '13:30', cor: 'warn' },
        { pet: 'Frida', esp: 'cao', motivo: 'Fluidoterapia', status: 'Melhorando', hora: '12:45', cor: 'ok' }
      ],
      depoimentos: [
        { nome: 'Ana Beatriz C.', pet: 'Mel', texto: 'A Mel chegou com medo e saiu abanando o rabo. Atendimento carinhoso do começo ao fim.', foto: 'img/pet-mel.webp' },
        { nome: 'Lucas M.', pet: 'Nina', texto: 'A sala só para gatos fez toda a diferença. A Nina nem precisou ir para a caixa de transporte chorando.', foto: 'img/pet-luna.webp' },
        { nome: 'Fernanda R.', pet: 'Bob', texto: 'Recebo lembrete das vacinas e agendo o banho pelo celular. Muito prático para quem trabalha o dia todo.', foto: 'img/pet-thor.webp' }
      ],
      historico: [
        { data: dia(-21), petId: 'p1', titulo: 'Banho + hidratação', por: 'Jéssica Moraes' },
        { data: dia(-48), petId: 'p2', titulo: 'Consulta felina', por: 'Dra. Marina Lobato' },
        { data: dia(-95), petId: 'p1', titulo: 'Consulta clínica (otite)', por: 'Dra. Camila Pinheiro' }
      ],
      notificacoes: [
        { t: 'Novo agendamento pelo site', d: 'Mel · Consulta clínica · hoje 08:30', h: 'há 4 min', ic: 'calendar' },
        { t: 'Vacina vencendo', d: 'Bob · Antirrábica vence em 5 dias', h: 'há 22 min', ic: 'syringe' },
        { t: 'Novo contato', d: 'Rodrigo S. perguntou sobre o plano Mais Saúde', h: 'há 1 h', ic: 'message' },
        { t: 'Banho concluído', d: 'Amora está pronta para buscar', h: 'há 2 h', ic: 'droplet' }
      ],
      agendamentos: []
    };
    var plano = [
      [0, '08:30', 'consulta', 'marina', 'Mel', 'Ana Beatriz Costa'], [0, '09:20', 'v10', 'camila', 'Amora', 'Rodrigo Sena'],
      [0, '10:00', 'banho-tosa', 'jessica', 'Bob', 'Fernanda Ramos'], [0, '11:00', 'felina', 'marina', 'Nina', 'Lucas Monteiro'],
      [0, '14:00', 'checkup', 'rafael', 'Zeca', 'Patrícia Alves'], [0, '15:30', 'raiva', 'bruno', 'Pipoca', 'Carlos Eduardo Nunes'],
      [0, '16:30', 'derma', 'camila', 'Bidu', 'Juliana Prado'], [1, '09:00', 'tosa', 'wesley', 'Frida', 'Marcos Vieira'],
      [1, '10:30', 'consulta', 'bruno', 'Paçoca', 'Renata Lima'], [2, '08:00', 'v5', 'marina', 'Mimi', 'Sofia Barros'],
      [3, '10:00', 'banho', 'jessica', 'Thor', '__user', 'p1']
    ];
    plano.forEach(function (p, i) {
      s.agendamentos.push({ id: 'a' + i, data: dia(p[0]), hora: p[1], servId: p[2], profId: p[3], petNome: p[4], tutor: p[5], petId: p[6] || null, origem: i % 3 ? 'Site' : 'Instagram', criado: new Date().toISOString() });
    });
    return s;
  }

  var db = {
    _c: null,
    load: function () {
      if (db._c) return db._c;
      try { db._c = JSON.parse(localStorage.getItem(LS_DB)); } catch (e) { db._c = null; }
      if (!db._c || !db._c.servicos) { db._c = seed(); db.save(); }
      return db._c;
    },
    save: function () { try { localStorage.setItem(LS_DB, JSON.stringify(db._c)); } catch (e) { notify('Memória do navegador cheia: tente uma foto menor.', 'erro'); } },
    get: function (k) { return db.load()[k] || []; },
    set: function (k, v) { db.load()[k] = v; db.save(); },
    reset: function () { localStorage.removeItem(LS_DB); db._c = null; },
    servico: function (id) { return db.get('servicos').filter(function (x) { return x.id === id; })[0]; },
    prof: function (id) { return db.get('profissionais').filter(function (x) { return x.id === id; })[0]; },
    pet: function (id) { return db.get('pets').filter(function (x) { return x.id === id; })[0]; },
    meusAgendamentos: function () {
      var ids = db.get('pets').map(function (p) { return p.id; });
      return db.get('agendamentos').filter(function (a) { return a.tutor === '__user' || (a.petId && ids.indexOf(a.petId) > -1); })
        .sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); });
    }
  };

  /* ---------- vacinas ---------- */
  var vac = {
    protocolo: {
      cao: [['v10', 'V10 (polivalente)'], ['raiva', 'Antirrábica'], ['gripe', 'Gripe canina']],
      gato: [['v5', 'V5 (quíntupla felina)'], ['raiva', 'Antirrábica'], ['felv', 'FeLV']],
      outro: [['raiva', 'Antirrábica']]
    },
    doPet: function (petId) { return db.get('vacinas').filter(function (v) { return v.petId === petId; }); },
    status: function (v) {
      if (!v.aplicada) return { k: 'pend', t: 'A aplicar' };
      var n = diffDias(v.proxima);
      if (n < 0) return { k: 'venc', t: 'Vencida' };
      if (n <= 30) return { k: 'breve', t: 'Vence ' + fmt.rel(v.proxima) };
      return { k: 'ok', t: 'Em dia' };
    },
    proxima: function (petId) {
      var l = vac.doPet(petId).slice().sort(function (a, b) { return a.proxima.localeCompare(b.proxima); });
      return l[0];
    },
    criarProtocolo: function (pet) {
      var filhote = pet.idadeU === 'meses' && +pet.idadeN < 12;
      var lista = db.get('vacinas');
      (vac.protocolo[pet.especie] || vac.protocolo.outro).forEach(function (p, i) {
        lista.push({ id: 'v' + pet.id + p[0], petId: pet.id, vacId: p[0], nome: p[1], aplicada: null, proxima: dia(filhote ? 3 + i * 21 : 7 + i * 3), lote: '' });
      });
      db.set('vacinas', lista);
    },
    registrar: function (id) {
      var lista = db.get('vacinas');
      lista.forEach(function (v) { if (v.id === id) { v.aplicada = dia(0); v.proxima = dia(365); v.lote = 'L' + (2400 + hash(id + Date.now()) % 900); } });
      db.set('vacinas', lista);
    },
    alertasClinica: function () {
      var out = db.get('clientes').map(function (c) { return { tutor: c.tutor, pet: c.pet, esp: c.esp, raca: c.raca, vac: c.vac, vence: c.vence, foto: c.foto }; });
      var u = auth.user();
      db.get('pets').forEach(function (p) {
        vac.doPet(p.id).forEach(function (v) {
          if (v.aplicada && diffDias(v.proxima) <= 30) out.push({ tutor: u ? u.nome : 'Você', pet: p.nome, esp: p.especie, raca: p.raca, vac: v.nome, vence: v.proxima, foto: p.foto, seu: true });
        });
      });
      return out.filter(function (x) { return diffDias(x.vence) <= 30; }).sort(function (a, b) { return a.vence.localeCompare(b.vence); });
    }
  };

  /* ---------- agenda ---------- */
  var agenda = {
    aberto: function (s) { var d = parse(s); return d.getDay() !== 0 && diffDias(s) >= 0; },
    horarios: function (dataStr, profId) {
      var d = parse(dataStr), dow = d.getDay();
      if (dow === 0) return [];
      var fim = dow === 6 ? 17 : 20, out = [], agora = new Date(), ehHoje = diffDias(dataStr) === 0;
      var ocup = db.get('agendamentos').filter(function (a) { return a.data === dataStr && (!profId || a.profId === profId); }).map(function (a) { return a.hora; });
      for (var h = 8; h < fim; h++) {
        ['00', '30'].forEach(function (m) {
          var hora = pad(h) + ':' + m;
          var livre = hash(dataStr + (profId || 'x') + hora) % 3 !== 0 && ocup.indexOf(hora) < 0;
          if (ehHoje && (h < agora.getHours() + 1)) livre = false;
          out.push({ hora: hora, livre: livre });
        });
      }
      return out;
    },
    criar: function (dados) {
      var ag = Object.assign({ id: 'a' + Date.now(), criado: new Date().toISOString(), origem: 'Site' }, dados);
      var l = db.get('agendamentos'); l.push(ag); db.set('agendamentos', l);
      var s = db.servico(ag.servId);
      var n = db.get('notificacoes'); n.unshift({ t: 'Novo agendamento pelo site', d: ag.petNome + ' · ' + (s ? s.nome : '') + ' · ' + fmt.curta(ag.data) + ' ' + ag.hora, h: 'agora', ic: 'calendar', novo: true });
      db.set('notificacoes', n.slice(0, 12));
      return ag;
    },
    datas: function (ag) {
      var s = db.servico(ag.servId), ini = ag.data.replace(/-/g, '') + 'T' + ag.hora.replace(':', '') + '00';
      var dt = new Date(ag.data + 'T' + ag.hora + ':00'); dt.setMinutes(dt.getMinutes() + (s ? s.dur : 40));
      var fim = ymd(dt).replace(/-/g, '') + 'T' + pad(dt.getHours()) + pad(dt.getMinutes()) + '00';
      return { ini: ini, fim: fim };
    },
    gcalUrl: function (ag) {
      var s = db.servico(ag.servId), p = db.prof(ag.profId), t = agenda.datas(ag);
      var det = 'Pet: ' + ag.petNome + '\nServiço: ' + (s ? s.nome : '') + '\nProfissional: ' + (p ? p.nome : 'Sem preferência') +
        '\n\nAgendamento demonstrativo feito no site de amostra da Vet Life (dados fictícios).';
      return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
        '&text=' + encodeURIComponent('Vet Life · ' + (s ? s.nome : 'Atendimento') + ' · ' + ag.petNome) +
        '&dates=' + t.ini + '/' + t.fim + '&details=' + encodeURIComponent(det) +
        '&location=' + encodeURIComponent('Vet Life Centro Veterinário, Belém - PA') + '&ctz=America/Sao_Paulo';
    },
    gcalLembrete: function (titulo, data, detalhe) {
      var d = data.replace(/-/g, ''), d2 = ymd(new Date(parse(data).getTime() + 864e5)).replace(/-/g, '');
      return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(titulo) + '&dates=' + d + '/' + d2 +
        '&details=' + encodeURIComponent((detalhe || '') + '\n\nLembrete demonstrativo do site de amostra da Vet Life.') + '&ctz=America/Sao_Paulo';
    },
    ics: function (ag) {
      var s = db.servico(ag.servId), p = db.prof(ag.profId), t = agenda.datas(ag);
      var txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vet Life//Amostra//PT-BR', 'BEGIN:VEVENT',
        'UID:' + ag.id + '@vetlife-demo', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z',
        'DTSTART;TZID=America/Sao_Paulo:' + t.ini, 'DTEND;TZID=America/Sao_Paulo:' + t.fim,
        'SUMMARY:Vet Life · ' + (s ? s.nome : '') + ' · ' + ag.petNome,
        'DESCRIPTION:Profissional: ' + (p ? p.nome : 'Sem preferência') + '\\nAgendamento demonstrativo (dados fictícios).',
        'LOCATION:Vet Life Centro Veterinário\\, Belém - PA', 'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Lembrete', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' }));
      a.download = 'vetlife-' + ag.petNome.toLowerCase().replace(/\s+/g, '-') + '-' + ag.data + '.ics';
      document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
    },
    gcal: {
      on: function () { return localStorage.getItem(LS_GCAL) === '1'; },
      set: function (v) { localStorage.setItem(LS_GCAL, v ? '1' : '0'); }
    }
  };

  /* ---------- notify (toasts) ---------- */
  function notify(msg, tipo) {
    var box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    var t = document.createElement('div'); t.className = 'toast ' + (tipo || 'ok');
    t.innerHTML = icon(tipo === 'erro' ? 'alert' : tipo === 'info' ? 'bell' : 'check') + '<span>' + msg + '</span>';
    box.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('in'); });
    setTimeout(function () { t.classList.remove('in'); setTimeout(function () { t.remove(); }, 400); }, 4200);
  }

  /* ---------- ícones (traço, estilo Lucide) ---------- */
  var P = {
    paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    pulse: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    syringe: '<path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5M9 11l4 4M5 19l-3 3M14 4l6 6"/>',
    steth: '<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
    droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    insta: '<rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37zM17.5 6.5h.01"/>',
    star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    siren: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1zM21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.93 4.93l.71.71M12 12v6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    thermo: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M8 14v.5M16 14v.5M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
    dog: '<path d="M10 5.172C10 3.782 8.423 2.679 6.5 3c-2.823.47-4.113 6.006-4 7 .08.703 1.725 1.722 3.656 1 1.261-.472 1.96-1.45 2.344-2.5M14.267 5.172c0-1.39 1.577-2.493 3.5-2.172 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5M8 14v.5M16 14v.5M11.25 16.25h1.5L12 17l-.75-.75Z"/><path d="M4.42 11.247A13.152 13.152 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444c0-1.061-.162-2.2-.493-3.309m-9.243-6.082A8.801 8.801 0 0 1 12 5c.78 0 1.5.108 2.161.306"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    bone: '<path d="M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    google: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18M9.5 15.5l1.8 1.8 3.7-3.8"/>'
  };
  function icon(n, cls) { return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || P.paw) + '</svg>'; }
  /* patinha decorativa (preenchida) */
  function pata(cls) {
    return '<svg class="pata ' + (cls || '') + '" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 34c-9 0-17 8.5-17 16 0 5 4 7 8 7 3.5 0 6-2 9-2s5.5 2 9 2c4 0 8-2 8-7 0-7.5-8-16-17-16Z"/><ellipse cx="13" cy="30" rx="6" ry="8" transform="rotate(-22 13 30)"/><ellipse cx="24" cy="15" rx="6.2" ry="8.6" transform="rotate(-8 24 15)"/><ellipse cx="40" cy="15" rx="6.2" ry="8.6" transform="rotate(8 40 15)"/><ellipse cx="51" cy="30" rx="6" ry="8" transform="rotate(22 51 30)"/></svg>';
  }
  /* mascote: cachorrinho com rabinho balançando */
  function mascote(cls) {
    return '<svg class="mascote ' + (cls || '') + '" viewBox="0 0 120 120" aria-hidden="true">' +
      '<g class="rabo"><path d="M86 88c12-2 18-12 16-26" fill="none" stroke="#E7A915" stroke-width="9" stroke-linecap="round"/></g>' +
      '<ellipse cx="60" cy="88" rx="30" ry="24" fill="#FFC93C"/>' +
      '<rect x="40" y="96" width="12" height="18" rx="6" fill="#F4B92A"/><rect x="66" y="96" width="12" height="18" rx="6" fill="#F4B92A"/>' +
      '<ellipse cx="60" cy="92" rx="14" ry="12" fill="#FFF3D1"/>' +
      '<path d="M38 66h44" stroke="#2FA36B" stroke-width="7" stroke-linecap="round"/><circle cx="60" cy="72" r="5" fill="#FFF3D1" stroke="#0E5E6F" stroke-width="2"/>' +
      '<circle cx="60" cy="44" r="25" fill="#FFC93C"/>' +
      '<g class="orelha-e"><path d="M38 28c-10 2-14 16-10 28 4 3 9 0 11-6l4-16z" fill="#0E5E6F"/></g>' +
      '<g class="orelha-d"><path d="M82 28c10 2 14 16 10 28-4 3-9 0-11-6l-4-16z" fill="#0E5E6F"/></g>' +
      '<ellipse cx="60" cy="54" rx="13" ry="10" fill="#FFF3D1"/>' +
      '<g class="olhos"><circle cx="50" cy="42" r="3.6" fill="#173B42"/><circle cx="70" cy="42" r="3.6" fill="#173B42"/><circle cx="51.2" cy="40.8" r="1.1" fill="#fff"/><circle cx="71.2" cy="40.8" r="1.1" fill="#fff"/></g>' +
      '<ellipse cx="60" cy="50" rx="5" ry="3.6" fill="#173B42"/>' +
      '<path d="M54 56c3 3 9 3 12 0" fill="none" stroke="#173B42" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path class="lingua" d="M57 58h6v5a3 3 0 0 1-6 0z" fill="#FF8A80"/>' +
      '</svg>';
  }
  function avatarPet(p, cls) {
    if (p && p.foto) return '<img class="pet-av ' + (cls || '') + '" src="' + esc(p.foto) + '" alt="Foto de ' + esc(p.nome) + '">';
    return '<span class="pet-av sem-foto ' + (cls || '') + ' ' + (p && p.especie === 'gato' ? 'gato' : '') + '">' + icon(p && p.especie === 'gato' ? 'cat' : 'dog') + '</span>';
  }

  /* ---------- carteirinha de vacinação ---------- */
  function carteira(p, acoes) {
    var u = auth.user() || {}, qr = '';
    for (var i = 0; i < 49; i++) {
      var r = Math.floor(i / 7), c = i % 7, canto = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
      qr += '<i' + (canto || hash(p.id + i) % 2 ? '' : ' class="v"') + '></i>';
    }
    var vs = vac.doPet(p.id).slice().sort(function (a, b) { return a.proxima.localeCompare(b.proxima); });
    var rows = vs.map(function (v) {
      var st = vac.status(v);
      var acao = '';
      if (acoes) {
        acao = '<td><div class="acoes-v">' +
          (st.k !== 'ok' ? '<a class="mini-btn" title="Agendar esta dose" aria-label="Agendar ' + esc(v.nome) + '" href="agenda.html?tipo=vacina&pet=' + p.id + '&serv=' + v.vacId + '">' + icon('calendar') + '</a>' +
            '<button class="mini-btn" data-reg="' + v.id + '" title="Registrar dose aplicada (demonstração)" aria-label="Registrar dose de ' + esc(v.nome) + '">' + icon('check') + '</button>' : '') +
          '<a class="mini-btn" target="_blank" rel="noopener" title="Lembrete no Google Agenda" aria-label="Lembrete no Google Agenda" href="' + agenda.gcalLembrete('Vacina ' + v.nome + ' · ' + p.nome, v.proxima, 'Próxima dose de ' + v.nome + ' do(a) ' + p.nome + ' na Vet Life.') + '">' + icon('bell') + '</a></div></td>';
      }
      return '<tr><td>' + esc(v.nome) + '<small>' + (v.aplicada ? 'Aplicada em ' + fmt.data(v.aplicada) + (v.lote ? ' · lote ' + v.lote : '') : 'Ainda não aplicada') + '</small></td>' +
        '<td>' + fmt.data(v.proxima) + '<small>' + fmt.rel(v.proxima) + '</small></td><td><span class="chip ' + st.k + '">' + st.t + '</span></td>' + acao + '</tr>';
    }).join('');
    if (!rows) rows = '<tr><td colspan="4">Nenhuma vacina registrada ainda.</td></tr>';
    return '<div class="carteira"><div class="cart-topo">' + pata() + '<small>Carteirinha digital de vacinação</small><h4>' + icon('shield') + 'Vet Life · Belém/PA</h4></div>' +
      '<div class="cart-id">' + avatarPet(p) + '<div><h3>' + esc(p.nome) + '</h3><p>' + fmt.especie(p.especie) + (p.raca ? ' · ' + esc(p.raca) : '') + ' · ' + fmt.idade(p) + '</p></div><div class="cart-qr" aria-hidden="true">' + qr + '</div></div>' +
      '<div class="cart-tab-wrap"><table class="cart-tab"><thead><tr><th>Vacina</th><th>Próxima dose</th><th>Situação</th>' + (acoes ? '<th><span class="sr">Ações</span></th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="cart-pe"><span>Tutor: ' + esc(u.nome || '') + '</span><span>Registro demonstrativo · dados fictícios</span></div></div>';
  }

  /* ---------- layout ---------- */
  var NAV =[['index.html', 'Início'], ['servicos.html', 'Serviços'], ['banho-tosa.html', 'Banho & tosa'], ['planos.html', 'Planos'], ['meus-pets.html', 'Meus pets'], ['sobre.html', 'Equipe'], ['contato.html', 'Contato']];
  function header() {
    var u = auth.user();
    var demoHref = function (h) { return (page === 'index.html' || qs.get('demo') === '1') && h !== 'index.html' ? h + '?demo=1' : h; };
    var links = NAV.map(function (n) { return '<a href="' + demoHref(n[0]) + '"' + (page === n[0] ? ' class="on" aria-current="page"' : '') + '>' + n[1] + '</a>'; }).join('');
    var h = document.createElement('header'); h.className = 'topo';
    h.innerHTML = '<div class="topo-in">' +
      '<a class="marca" href="index.html" aria-label="Vet Life, página inicial"><img src="img/logo-mark.png" alt="" width="46" height="46"><span><b>Vet Life</b><small>Centro Veterinário · Belém</small></span></a>' +
      '<nav class="nav" aria-label="Principal">' + links + '</nav>' +
      '<div class="topo-acoes"><a class="btn btn-sol btn-sm" href="' + demoHref('agenda.html') + '">' + icon('calendar') + 'Agendar</a>' +
      '<button class="usuario" aria-haspopup="true" aria-expanded="false"><span class="ini">' + esc((u && u.nome ? u.nome : 'V').charAt(0).toUpperCase()) + '</span><span class="nm">' + esc(auth.primeiroNome()) + '</span>' + icon('down') + '</button>' +
      '<div class="user-pop" role="menu"><p><b>' + esc(u ? u.nome : '') + '</b><small>' + esc(u ? u.email : '') + '</small></p>' +
      '<a href="' + demoHref('painel.html') + '">' + icon('home') + 'Meu painel</a><a href="' + demoHref('meus-pets.html') + '">' + icon('paw') + 'Meus pets e vacinas</a><a href="' + demoHref('agenda.html') + '">' + icon('calendar') + 'Agendar</a><a href="' + demoHref('emergencia.html') + '" class="em">' + icon('siren') + 'Emergência</a>' +
      '<button class="sair">' + icon('logout') + 'Sair</button></div>' +
      '<button class="burger" aria-label="Abrir menu" aria-expanded="false"><span></span><span></span><span></span></button></div></div>' +
      '<div class="menu-mobile"><nav>' + links + '<a href="' + demoHref('painel.html') + '"' + (page === 'painel.html' ? ' class="on"' : '') + '>Meu painel</a><a href="' + demoHref('agenda.html') + '"' + (page === 'agenda.html' ? ' class="on"' : '') + '>Agendar</a></nav>' +
      '<div class="mm-pe"><a class="btn btn-em" href="' + demoHref('emergencia.html') + '">' + icon('siren') + 'Emergência</a><button class="btn btn-linha sair">' + icon('logout') + 'Sair</button></div>' + pata('mm-pata') + '</div>';
    document.body.prepend(h);
    var burger = h.querySelector('.burger');
    burger.addEventListener('click', function () { var o = document.body.classList.toggle('menu-aberto'); burger.setAttribute('aria-expanded', o); });
    var ub = h.querySelector('.usuario'), pop = h.querySelector('.user-pop');
    ub.addEventListener('click', function (e) { e.stopPropagation(); var o = pop.classList.toggle('in'); ub.setAttribute('aria-expanded', o); });
    document.addEventListener('click', function (e) { if (!pop.contains(e.target)) { pop.classList.remove('in'); ub.setAttribute('aria-expanded', 'false'); } });
    h.querySelectorAll('.sair').forEach(function (b) { b.addEventListener('click', auth.logout); });
    var onScroll = function () { h.classList.toggle('solido', scrollY > 20); };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
  function footer() {
    var f = document.createElement('footer'); f.className = 'rodape';
    f.innerHTML = '<svg class="onda" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40c120 30 240 45 360 30S600 10 720 12s240 40 360 44 240-18 360-30v64H0z"/></svg>' +
      '<div class="wrap rodape-in"><div class="rp-marca"><img src="img/logo-branco.png" alt="Vet Life Centro Veterinário" width="150"><p>Aqui seu pet é família. Consultas, cirurgias, internação 24h, vacinas e pet shop em Belém/PA.</p>' +
      '<a class="rp-insta" href="https://www.instagram.com/vetlifebelem/" target="_blank" rel="noopener">' + icon('insta') + '@vetlifebelem</a></div>' +
      '<div><h4>Navegue</h4><a href="servicos.html">Serviços</a><a href="banho-tosa.html">Banho & tosa</a><a href="planos.html">Planos de saúde pet</a><a href="meus-pets.html">Carteirinha de vacinação</a><a href="sobre.html">Equipe</a></div>' +
      '<div><h4>Atendimento</h4><p>Seg a sex · 8h às 20h<br>Sábado · 8h às 17h<br><b>Internação 24h</b></p><a href="contato.html">Fale com a gente</a></div>' +
      '<div><h4>Seu pet passou mal?</h4><p>Veja o passo a passo de primeiros socorros e fale com o plantão.</p><a class="btn btn-em btn-sm" href="emergencia.html">' + icon('siren') + 'Emergência</a></div></div>' +
      '<div class="wrap rp-base"><span>© ' + new Date().getFullYear() + ' Vet Life Centro Veterinário · Belém/PA</span><span class="demo-tag">Site demonstrativo · dados fictícios</span></div>';
    document.body.appendChild(f);
  }
  function botoesFixos() {
    if (page !== 'emergencia.html') {
      var e = document.createElement('a'); e.className = 'fab-em'; e.href = 'emergencia.html';
      e.innerHTML = '<span class="fab-anel"></span>' + icon('siren') + '<b>EMERGÊNCIA</b>';
      e.setAttribute('aria-label', 'Emergência: primeiros socorros e plantão');
      document.body.appendChild(e);
    }
    var w = document.createElement('button'); w.className = 'fab-chat'; w.setAttribute('aria-label', 'Abrir conversa simulada');
    w.innerHTML = icon('message') + '<span class="fab-dica">Conversa simulada</span>';
    w.addEventListener('click', chatSimulado);
    document.body.appendChild(w);
  }

  /* ---------- modal ---------- */
  function modal(html, cls) {
    var m = document.createElement('div'); m.className = 'modal ' + (cls || '');
    m.innerHTML = '<div class="modal-fundo"></div><div class="modal-caixa" role="dialog" aria-modal="true"><button class="modal-x" aria-label="Fechar">' + icon('x') + '</button>' + html + '</div>';
    document.body.appendChild(m);
    var fechar = function () { m.classList.remove('in'); setTimeout(function () { m.remove(); }, 300); document.removeEventListener('keydown', escK); };
    var escK = function (e) { if (e.key === 'Escape') fechar(); };
    m.querySelector('.modal-x').addEventListener('click', fechar);
    m.querySelector('.modal-fundo').addEventListener('click', fechar);
    document.addEventListener('keydown', escK);
    requestAnimationFrame(function () { m.classList.add('in'); });
    m.fechar = fechar;
    return m;
  }
  function chatSimulado() {
    var m = modal('<div class="chat"><div class="chat-topo"><img src="img/logo-mark.png" alt=""><div><b>Vet Life</b><small><i class="ponto"></i> conversa simulada · ninguém recebe esta mensagem</small></div></div>' +
      '<div class="chat-corpo"><div class="bolha eles">Oi! Aqui é a recepção da Vet Life 🐾 Como podemos ajudar você e seu pet hoje?</div></div>' +
      '<div class="chat-sug"><button>Quero agendar uma consulta</button><button>Valor do banho</button><button>Meu pet passou mal</button></div>' +
      '<form class="chat-form"><input placeholder="Escreva sua mensagem…" aria-label="Mensagem"><button aria-label="Enviar">' + icon('send') + '</button></form></div>', 'modal-chat');
    var corpo = m.querySelector('.chat-corpo');
    function responder(txt) {
      corpo.insertAdjacentHTML('beforeend', '<div class="bolha eu">' + esc(txt) + '</div><div class="bolha eles digitando"><i></i><i></i><i></i></div>');
      corpo.scrollTop = corpo.scrollHeight;
      setTimeout(function () {
        var t = corpo.querySelector('.digitando'); if (!t) return;
        var low = txt.toLowerCase(), r = 'Anotado! Na versão real, nossa equipe continuaria a conversa por aqui. Quer <a href="agenda.html">escolher um horário</a> agora?';
        if (/banho|tosa/.test(low)) r = 'O banho começa em R$ 65 para porte pequeno (valor de exemplo). Veja a tabela em <a href="banho-tosa.html">Banho & tosa</a>.';
        else if (/mal|emerg|vomit|sangr|urg/.test(low)) r = 'Se for urgente, abra agora o <a href="emergencia.html">passo a passo de emergência</a>. A internação funciona 24h.';
        else if (/consulta|agend|vacina/.test(low)) r = 'Perfeito! Você escolhe o tipo, o pet, o dia e o horário em <a href="agenda.html">Agendar</a>. Leva menos de 1 minuto.';
        else if (/plano/.test(low)) r = 'Temos 3 planos de saúde pet de exemplo. Compare em <a href="planos.html">Planos</a>.';
        t.classList.remove('digitando'); t.innerHTML = r; corpo.scrollTop = corpo.scrollHeight;
      }, 1100);
    }
    m.querySelectorAll('.chat-sug button').forEach(function (b) { b.addEventListener('click', function () { responder(b.textContent); }); });
    m.querySelector('.chat-form').addEventListener('submit', function (e) { e.preventDefault(); var i = this.querySelector('input'); if (i.value.trim()) { responder(i.value.trim()); i.value = ''; } });
  }

  /* ---------- efeitos ---------- */
  function reveal(root) {
    var els = (root || document).querySelectorAll('.rv:not(.in)');
    if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    els.forEach(function (e) { io.observe(e); });
  }
  function counters(root) {
    var els = (root || document).querySelectorAll('[data-count]');
    var run = function (el) {
      var alvo = parseFloat(el.dataset.count), dec = (el.dataset.count.split('.')[1] || '').length, t0 = null, dur = 1500;
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = alvo.toFixed(dec).replace('.', ','); return; }
      var step = function (ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / dur), v = alvo * (1 - Math.pow(1 - p, 3)); el.textContent = v.toFixed(dec).replace('.', ','); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    if (!('IntersectionObserver' in window)) { els.forEach(run); return; }
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { run(x.target); io.unobserve(x.target); } }); }, { threshold: 0.4 });
    els.forEach(function (e) { io.observe(e); });
  }
  function hydrate(root) {
    (root || document).querySelectorAll('i[data-ic]').forEach(function (i) { i.outerHTML = icon(i.dataset.ic, i.className); });
    (root || document).querySelectorAll('i[data-pata]').forEach(function (i) { i.outerHTML = pata(i.className); });
    (root || document).querySelectorAll('i[data-mascote]').forEach(function (i) { i.outerHTML = mascote(i.className); });
  }
  function acordeoes(root) {
    (root || document).querySelectorAll('.acord-item > button').forEach(function (b) {
      b.addEventListener('click', function () { var it = b.parentElement, o = it.classList.toggle('aberto'); b.setAttribute('aria-expanded', o); });
    });
  }

  /* ---------- foto do pet (reduz no navegador) ---------- */
  function lerFoto(file, cb) {
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var S = 360, c = document.createElement('canvas'); c.width = c.height = S;
        var k = Math.max(S / img.width, S / img.height), w = img.width * k, h = img.height * k;
        c.getContext('2d').drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
        cb(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = function () { notify('Não consegui ler essa imagem. Tente outra.', 'erro'); };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  /* ---------- inicialização ---------- */
  var ok = auth.guard();
  window.VL = { auth: auth, db: db, agenda: agenda, vac: vac, notify: notify, modal: modal, icon: icon, pata: pata, mascote: mascote, avatarPet: avatarPet, carteira: carteira, fmt: fmt, esc: esc, dia: dia, ymd: ymd, diffDias: diffDias, parse: parse, hydrate: hydrate, reveal: reveal, lerFoto: lerFoto, chat: chatSimulado, page: page, qs: qs, MESES: MESES, pad: pad };
  if (!ok) return;
  document.documentElement.classList.add('js');
  // A página inicial já tem sua própria navegação e rodapé comerciais.
  // Evita duplicá-los; as demais páginas continuam usando o shell do app.
  if (page !== 'login.html') {
    if (page !== 'index.html') { header(); footer(); }
    botoesFixos();
  }
  hydrate(); acordeoes();
  document.querySelectorAll('[data-chat]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); chatSimulado(); }); });
  requestAnimationFrame(function () { reveal(); counters(); });
})();
