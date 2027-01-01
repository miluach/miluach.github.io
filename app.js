(function () {
const M = window.Motor;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const he = t => `<span class="he" lang="he">${t}</span>`;
const bi = (es, h) => `${es} ${he(h)}`;
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DOW = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

/* ---------- estado ---------- */
let S, demo = true, vista = 'inicio', cur, modoCal = 'mes', sel, privado = false, viajeSel = null, fichaId = null, plan_ = null, ubicEstado = '', bSel = null;
const hoyCivil = () => new Intl.DateTimeFormat('en-CA', { timeZone: M.CIUDADES[S?.perfil.ciudad]?.[2] || 'America/Argentina/Buenos_Aires' }).format(new Date());
const hoy = () => M.rd(hoyCivil());
const horaAhora = () => new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: M.CIUDADES[S.perfil.ciudad][2] }).format(new Date());

const RECS = [['separacion','Onot','עונות פרישה'],['haflaga','Onat Haflagá','עונת הפלגה'],['jodesh','Onat Hajodesh','עונת החודש'],['beinonit','Onat Benonit','עונה בינונית'],['hefsek','Hefsek Tahará y Moj Dajuk','הפסק טהרה'],['manana','Bediká de la mañana','בדיקת שחרית'],['tarde','Bediká de la tarde','בדיקת ערבית'],['limpios','Siete días limpios','שבעה נקיים'],['mikve','Noche de mikve','ליל טבילה'],['pastilla','Anticonceptivo','גלולה']];

function nuevoEstado() {
  return { v: 3, anti: { ajustes: {}, elegido: false, tipo: 'combinada', plan: null, nombre: '', activos: 21, pausa: 7, desfase: 3, inicio: '', hora: '21:00', tomas: {} }, perfil: { nombre: '', nac: '', nacHe: '', boda: '', ciudad: 'Buenos Aires', idioma: 'es', extra: '', anticonc: false, mostrarHe: false, ubicAuto: true, gps: null, tema: 'celeste' },
    criterios: { ...M.CRITERIOS_BASE }, periodos: [], purif: [], cumpl: {}, intimidad: [], viajes: [],
    recordatorios: Object.fromEntries(RECS.map(r => [r[0], { on: r[0] !== 'pastilla', hora: r[0] === 'manana' ? '08:00' : '' }])) };
}
function datosDemo() {
  S = nuevoEstado(); const t = hoy();
  Object.assign(S.perfil, { nombre: 'Miriam (demo)', nac: '1994-03-14', nacHe: M.hd(M.rd('1994-03-14')).renderGematriya(), boda: '2019-06-18' });
  [122, 94, 66, 37, 9].forEach((k, i) => S.periodos.push({ id: 'd' + i, inicio: M.iso(t - k), hora: '11:30', parte: 'dia', dia: t - k, fin: M.iso(t - k + 4), notas: i === 4 ? 'Nota ficticia de ejemplo.' : '' }));
  const hf = { id: 'h1', periodoId: 'd4', fecha: M.iso(t - 5), hora: '18:30', resultado: 'limpio', notas: '', bedikot: {}, mikveHecha: false };
  for (let n = 1; n <= 4; n++) hf.bedikot[n] = { m: { estado: 'hecha', res: 'limpio' }, t: { estado: n === 4 ? 'pendiente' : 'hecha', res: n === 4 ? '' : 'limpio' } };
  S.purif.push(hf);
  [-33, -27, -21, -15].forEach(k => S.intimidad.push({ id: uid(), fecha: M.iso(t + k), notas: '' }));
  S.perfil.anticonc = true; Object.assign(S.anti, { elegido: true, nombre: 'Anticonceptivo de ejemplo', inicio: M.iso(t - 32) });
  for (let i = 0; i < 32; i++) if (i < 21 || i >= 28) S.anti.tomas[M.iso(t - 32 + i)] = true;
  S.viajes.push({ id: 'v0', destino: 'Ciudad de Panamá', salida: '2027-03-02', regreso: '2027-03-15' });
  S.viajes.push({ id: 'v1', destino: 'Jerusalén', salida: M.iso(t + 15), regreso: M.iso(t + 25) });
}
/* Deshacer: guarda el estado anterior a cada cambio (la ubicación automática no cuenta). */
let pasos = [], ultimaFoto = '', vistas = [];
const sinGps = j => { const o = JSON.parse(j); delete o.push; delete o.preguntado; delete o.perfil.gps; delete o.perfil.ciudad; return JSON.stringify(o); };
function guardar() { const j = JSON.stringify(S); if (ultimaFoto && sinGps(j) !== sinGps(ultimaFoto)) { pasos.push(ultimaFoto); if (pasos.length > 20) pasos.shift(); } ultimaFoto = j; Almacen.guardar(S); sincronizarAvisos(); }

/* ---------- derivados ---------- */
const periodos = () => M.ordenar(S.periodos);
const ultimo = () => periodos().at(-1);
const purifDe = id => S.purif.find(x => x.periodoId === id);
function todasVestot() {
  const p = periodos(); let out = [], consultas = [];
  p.forEach((x, i) => {
    const r = M.vestot(x, p[i - 1], S.criterios), sig = p[i + 1];
    out = out.concat(r.vestot.filter(v => !sig || v.dia < sig.dia));
    if (!sig) consultas = r.consultas;
  });
  return { vestot: out, consultas };
}
/* Foto de todas las fechas calculadas, para avisar qué cambió tras una edición. */
function foto() {
  const out = {}, p = periodos();
  p.forEach((x, i) => {
    const k = `Ciclo del ${x.inicio.split('-').reverse().join('/')}`;
    if (i) out[`${x.id}|int`] = [k, 'Intervalo', `${x.dia - p[i - 1].dia + 1} días`];
    for (const v of M.vestot(x, p[i - 1], S.criterios).vestot) { const id = `${x.id}|${v.tipo}`; const t = `${fg(v.dia)} (${v.parte === 'dia' ? 'diurna' : 'nocturna'})`; out[id] = [k, M.TIPOS[v.tipo][0], out[id] ? `${out[id][2]} y ${t}` : t]; }
    const h = purifDe(x.id), pl = h && planDe(h);
    if (pl?.valido) { out[`${x.id}|lim`] = [k, 'Siete días limpios', `${fg(pl.limpios[0].dia)} → ${fg(pl.limpios[6].dia)}`]; out[`${x.id}|mk`] = [k, 'Mikve', `noche del ${fg(M.rd(pl.mikve.fechaCivil))}`]; }
  });
  return out;
}
function cambios(antes) {
  const ahora = foto(), l = [];
  for (const id of new Set([...Object.keys(antes), ...Object.keys(ahora)])) {
    const a = antes[id], b = ahora[id]; if (a?.[2] === b?.[2] || !a) continue;
    l.push(`<tr><td>${a[1]}<br><small>${a[0]}</small></td><td><s>${a[2]}</s><br><b>${b ? b[2] : 'eliminada'}</b></td></tr>`);
  }
  return l.length ? `<h2 style="margin-top:4px">Fechas que cambiaron</h2><div class="card"><table>${l.join('')}</table></div>` : '';
}
const planDe = hf => { const p = S.periodos.find(x => x.id === hf.periodoId); return p && M.purificacion(p, hf, S.perfil.ciudad, S.criterios); };

/* Todos los acontecimientos entre dos días hebreos (R.D.) */
function eventos(desde, hasta) {
  const ev = [], add = e => { if (e.dia >= desde && e.dia <= hasta) ev.push(e); };
  for (const p of S.periodos) {
    const n = p.fin ? M.rd(p.fin) - M.rd(p.inicio) + 1 : Math.max(1, Math.min(7, hoy() - p.dia + 1));
    for (let i = 0; i < n; i++) add({ dia: p.dia + i, parte: i ? 'dia' : p.parte, cat: 'periodo', es: i ? `Período, día ${i + 1}` : 'Inicio del período', he: '', kind: 'reg', ref: p.id });
  }
  for (const v of todasVestot().vestot) add({ ...v, cat: v.tipo, es: M.TIPOS[v.tipo][0], he: M.TIPOS[v.tipo][1], kind: 'hal', vest: v });
  for (const hf of S.purif) {
    const pl = planDe(hf); if (!pl) continue;
    add({ dia: M.rd(hf.fecha), parte: 'dia', cat: 'hefsek', es: 'Hefsek Tahará', he: 'הפסק טהרה', kind: 'reg' });
    if (!pl.valido) continue;
    for (const l of pl.limpios) add({ dia: l.dia, parte: 'dia', cat: 'limpio', es: `Día limpio ${l.n} · Bediká mañana y tarde`, he: 'שבעה נקיים', kind: 'hal', ref: hf.id, n: l.n });
    add({ dia: pl.mikve.dia, parte: 'noche', cat: 'mikve', es: hf.mikveHecha ? 'Inmersión realizada' : 'Noche de mikve prevista', he: 'טבילה במקווה', kind: 'hal', ref: hf.id });
  }
  if (simActiva()) {
    const dur = Math.round(M.estadisticas(S.periodos).promDur || 5), pl = S.anti.plan;
    const pinta = (l, cat, es, kind) => { for (const x of l) if (x.sangrado && x.sangrado >= hoy()) for (let i = 0; i < dur; i++) add({ dia: x.sangrado + i, parte: 'dia', cat, es: i ? es + ', continúa' : es, he: '', kind, centro: i === 0 }); };
    for (const x of M.blisters(S.anti, 0, 0, 30)) { if (x.finActivas >= hoy()) add({ dia: x.finActivas, parte: 'dia', cat: 'pastilla', es: 'Última pastilla activa', he: 'גלולה', kind: 'reg' }); if (x.inicio > hoy()) add({ dia: x.inicio, parte: 'dia', cat: 'pastilla', es: 'Empezás blíster nuevo', he: 'גלולה', kind: 'reg' }); }
    pinta(M.blisters(S.anti, 0, 0, 30), 'estimado', pl ? 'Sangrado sin cambios' : 'Sangrado estimado por blíster', 'est');
    if (pl) pinta(M.blisters(S.anti, pl.extra, pl.k, 30, pl.inicio), 'sim', 'Sangrado en tu escenario', 'sim');
  } else for (const e of M.estimados(S.periodos, hasta)) for (let d = e.desde; d <= e.hasta; d++) add({ dia: d, parte: 'dia', cat: 'estimado', es: d === e.inicio ? 'Período estimado' : 'Ventana estimada', he: '', kind: 'est', centro: d === e.inicio });
  return ev.sort((a, b) => a.dia - b.dia || (a.parte === 'noche' ? -1 : 1));
}

/* ---------- formato ---------- */
const fg = n => { const g = M.greg(n); return `${DOW[g.getDay()]} ${g.getDate()} ${MESES[g.getMonth()].slice(0, 3)} ${g.getFullYear()}`; };
const fhe = n => { const h = M.hd(n); return h.render('es').replace('º', '') + ` <span class="he">· ${h.renderGematriya()}</span>`; };
const onaTxt = p => p === 'dia' ? bi('Oná diurna', 'עונת יום') : bi('Oná nocturna', 'עונת לילה');
const diaNoche = p => p === 'noche' ? '<b>de noche</b>' : '<b>de día</b>';
const cuando = e => `${e.vest ? diaNoche(e.parte) + ' · ' : ''}${e.parte === 'noche' ? 'noche previa al ' : ''}${fg(e.dia)} · ${fhe(e.dia)}`;
const faltan = n => { const d = n - hoy(); return d === 0 ? 'hoy' : d === 1 ? 'mañana' : d > 0 ? `en ${d} días` : `hace ${-d} días`; };
const KIND = { sim: '<span class="tag sim">Simulación, no es un cálculo halájico</span>', hal: '<span class="tag hal">Cálculo halájico</span>', est: '<span class="tag est">Estimación, no halájica</span>', reg: '<span class="tag">Registrado</span>' };
const civil = e => e.parte === 'noche' ? e.dia - 1 : e.dia;
const itemEv = e => `<div class="item" data-a="dia" data-v="${e.dia}"><i class="dot" style="background:var(--c-${e.cat})"></i><div><b>${e.es}</b> ${he(e.he)}<br><small>${cuando(e)}</small><br>${KIND[e.kind]}</div><small>${faltan(civil(e))}</small></div>`;
const validado = () => S.criterios.validadoPor ? `<small>Criterios revisados por ${esc(S.criterios.validadoPor)} (${esc(S.criterios.validadoFecha)}), según registraste.</small>` : `<div class="warn">Criterios <b>sin validar</b> por una autoridad halájica. No uses estas fechas como definitivas. <button class="link" data-a="ir" data-v="ajustes">Revisar criterios</button></div>`;

function estadoActual() {
  const p = ultimo(), t = hoy();
  if (!p) return ['Sin registros todavía', 'Registrá tu primer período para empezar.', 'periodo'];
  const hf = purifDe(p.id);
  if (!hf) return t <= p.dia + S.criterios.minDias - 1 ? [`Período — día ${Math.max(1, t - p.dia + 1)}`, `Hefsek Tahará posible desde el día ${S.criterios.minDias}: ${fg(p.dia + S.criterios.minDias - 1)}.`, 'periodo'] : ['Falta registrar el Hefsek Tahará', 'Cuando lo realices, cargalo en tu ficha.', 'hefsek'];
  const pl = planDe(hf);
  if (!pl.valido) return ['Hefsek a consultar', 'No se inició el conteo.', 'hefsek'];
  if (hf.mikveHecha) return ['Inmersión realizada', 'Los próximos días a observar figuran abajo.', 'mikve'];
  const n = t - M.rd(hf.fecha);
  if (n <= 0) return ['Hefsek Tahará registrado', 'Mañana comienza el primer día limpio.', 'hefsek'];
  if (n <= 7) return [`Siete días limpios — día ${n}`, `Mikve prevista la noche del ${fg(M.rd(pl.mikve.fechaCivil))}, desde las ${pl.mikve.tzeit}.`, 'limpio'];
  return ['Inmersión pendiente de marcar', 'El conteo terminó. Marcala en tu ficha cuando la realices.', 'mikve'];
}

/* ---------- vistas ---------- */
function vInicio() {
  const t = hoy(), ev = eventos(t, t + 60), [tit, sub] = estadoActual(), p = ultimo();
  const sep = ev.find(e => e.vest), mk = ev.find(e => e.cat === 'mikve' && !/realizada/.test(e.es));
  let bed = 'Sin bedikot pendientes';
  for (const hf of S.purif) { const pl = planDe(hf); if (!pl?.valido || hf.mikveHecha) continue;
    for (const l of pl.limpios) { if (l.dia < t) continue; const b = hf.bedikot[l.n] || {}; const k = ['m', 't'].find(k => !b[k] || b[k].estado === 'pendiente'); if (k) { bed = `${k === 'm' ? 'Mañana' : 'Tarde'} del día ${l.n} (${faltan(l.dia)})`; break; } } }
  const vb = ev.find(e => e.vest?.bedika && !S.cumpl[e.vest.id]?.bedika); if (bed === 'Sin bedikot pendientes' && vb) bed = `Por ${vb.es}, ${diaNoche(vb.parte)} (${faltan(civil(vb))})`;
  const z = M.zmanim(hoyCivil(), S.perfil.ciudad);
  const prox = ev.filter(e => !['limpio', 'periodo', 'estimado'].includes(e.cat)).slice(0, 7);
  const kpi = (k, v, a) => `<div class="card kpi" ${a || ''}><h3>${k}</h3><p>${v}</p></div>`;
  return `<div class="hero"><p class="sobre">${fg(t)} · ${fhe(horaAhora() >= z.shkia ? t + 1 : t)}</p><h1>${tit}</h1><p>${sub}</p>
  <div class="row">${p ? '<button class="claro" data-a="abrirFicha">Abrir ficha</button>' : ''}<button class="borde" data-a="nuevoPeriodo">Registrar período</button></div></div>
  <p class="lugar">${lugarTxt()}<br>Sol ${z.netz} – ${z.shkia} · estrellas ${z.tzeit}</p>
  ${avisoPatron()}${recordatoriosHoy()}${S.anti.elegido ? '' : preguntaPastillas()}
  <div class="grid kpis">
  ${kpi('Próxima Oná', sep ? `${fg(civil(sep))} · ${sep.es} · ${faltan(civil(sep))} · ${diaNoche(sep.parte)}` : 'Sin fecha')}
  ${kpi('Próxima bediká', bed)}
  ${kpi('Próxima mikve', mk ? `${fg(mk.dia - 1)} a la noche · ${faltan(mk.dia - 1)}` : 'Sin fecha')}
  </div>
  ${simActiva() ? '<button class="pri ancho" data-a="irAjuste">Agregar o sacar pastillas</button>' : ''}
  <div class="two" style="margin-top:14px"><div class="card">${mes(cur, true)}<button class="link" data-a="ir" data-v="calendario">Abrir calendario completo</button></div>
  <div class="card"><h3>Lo que viene</h3>${prox.map(itemEv).join('') || '<p class="muted">Sin fechas próximas.</p>'}</div></div>`;
}
const lugarTxt = () => S.perfil.ubicAuto ? (ubicEstado === 'gps' ? 'Tu ubicación actual' : `${esc(S.perfil.ciudad)} · según la zona horaria del teléfono`) : `${esc(S.perfil.ciudad)} · elegida a mano`;
const preguntaPastillas = () => `<div class="card"><h3>¿Tomás pastillas anticonceptivas?</h3>${RAV_PASTILLAS}<p class="muted">Según tu respuesta, la app muestra unas opciones u otras.</p><div class="row" style="margin-top:8px"><button class="pri" data-a="pastillas" data-v="si">Sí, tomo</button><button data-a="pastillas" data-v="no">No tomo</button></div></div>`;
/* Por defecto, los avisos de la tarde salen 30 minutos antes de la Shekiá. */
const antesShkia = n => { const [h, m] = M.zmanim(M.iso(n), S.perfil.ciudad).shkia.split(':').map(Number), x = h * 60 + m - 30; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
function recordatoriosHoy() {
  const t = hoy(), R = S.recordatorios, l = [];
  const cuandoEs = n => n === t ? 'Hoy' : 'Mañana';
  for (const e of eventos(t, t + 2)) {
    const c = civil(e); if (c < t || c > t + 1) continue;
    if (e.vest) { if (R.separacion.on && R[e.cat]?.on !== false) l.push(`<b>${cuandoEs(c)} ${e.parte === 'noche' ? 'de noche' : 'de día'}: ${e.es}</b> · aviso ${R[e.cat]?.hora || antesShkia(c)}`); }
    else if (e.cat === 'limpio') { if (R.limpios.on) l.push(`<b>${cuandoEs(c)}: Bediká a la mañana (${R.manana.hora || '08:00'}) y a la tarde (${R.tarde.hora || antesShkia(c)})</b> · día limpio ${e.n}`); }
    else if (e.cat === 'mikve' && R.mikve.on) l.push(`<b>${cuandoEs(c)} a la noche: Mikve</b>`);
  }
  const p = ultimo();
  if (R.hefsek.on && p && !purifDe(p.id) && t >= p.dia + S.criterios.minDias - 1) l.push(`<b>Hefsek Tahará pendiente</b> · antes de ${antesShkia(t)}. Recordá el Moj Dajuk.`);
  if (R.pastilla.on && simActiva() && !S.anti.tomas[hoyCivil()]) { const b = M.blisters(S.anti, 0, null, 40).filter(x => x.inicio <= t).at(-1); if (b && t <= b.finActivas) l.push(`Hoy a las ${S.anti.hora}: recordatorio`); }
  return l.length ? `<div class="warn">${[...new Set(l)].join('<br>')}<br><button class="link" data-a="dia" data-v="${t}">Ver detalle</button></div>` : '';
}
function avisoPatron() {
  const x = S.criterios.seguimiento === 'irregular' && M.patron(S.periodos);
  return x ? `<div class="warn"><b>Se repitió un patrón 3 veces:</b> ${x.tipo === 'intervalo' ? `un intervalo de ${x.valor} días` : `el día ${x.valor} del mes hebreo`}. Consultá con tu Rav si ya es veset kavúa. Si te lo confirma, cambiá a "mujer regular". <button class="link" data-a="ir" data-v="ajustes">Configurar</button></div>` : '';
}

const mesInfo = c => { const [y, m] = c.split('-').map(Number); return { y, m, ini: M.rd(`${c}-01`), n: new Date(y, m, 0).getDate() }; };
function celda(d, ev, out) {
  const g = M.greg(d), h = M.hd(d), es = ev.filter(e => e.dia === d);
  const cls = ['periodo', 'mikve', 'limpio', 'estimado'].find(c => es.some(e => e.cat === c)) || '';
  const viaje = S.viajes.some(v => d >= M.rd(v.salida) && d <= M.rd(v.regreso));
  const dots = parte => [...new Set(es.filter(e => e.parte === parte || (parte === 'dia' && ['periodo', 'limpio', 'estimado'].includes(e.cat))).map(e => e.cat))].filter(c => parte === 'dia' || !['limpio', 'estimado'].includes(c)).map(c => `<i style="background:var(--c-${c})"></i>`).join('');
  return `<button class="day ${cls} ${out ? 'out' : ''} ${d === hoy() ? 'today' : ''} ${viaje ? 'viaje' : ''}" data-a="dia" data-v="${d}" aria-label="${fg(d)}"><span class="top"><span class="g">${g.getDate()}</span><span class="h">${h.getDate()}</span></span><span class="on-n" title="Oná nocturna"><span class="dots">${dots('noche')}</span></span><span class="on-d" title="Oná diurna"><span class="dots">${dots('dia')}</span></span></button>`;
}
function rejilla(desde, dias, ev, fuera) {
  return `<div class="cal">${DOW.map(d => `<div class="dow">${d}</div>`).join('')}${Array.from({ length: dias }, (_, i) => celda(desde + i, ev, fuera?.(desde + i))).join('')}</div>`;
}
function mes(c, mini) {
  const { y, m, ini, n } = mesInfo(c), off = M.greg(ini).getDay(), total = Math.ceil((off + n) / 7) * 7, d0 = ini - off;
  const ha = M.hd(ini), hb = M.hd(ini + n - 1);
  return `<div class="row between"><button data-a="nav" data-v="-1" aria-label="Anterior">‹</button><div style="text-align:center"><h3>${MESES[m - 1]} ${y}</h3><small>${ha.getMonthName()} – ${hb.getMonthName()} ${hb.getFullYear()}</small></div><button data-a="nav" data-v="1" aria-label="Siguiente">›</button></div>
  <div style="margin-top:8px">${rejilla(d0, total, eventos(d0, d0 + total), d => d < ini || d >= ini + n)}</div>${mini ? '' : leyenda()}`;
}
const leyenda = () => `<div class="legend">${[['periodo','Período'],['estimado','Estimado'],['haflaga','Haflagá'],['jodesh','Hajodesh'],['beinonit','Benonit'],['orzarua','Or Zarúa'],['hefsek','Hefsek'],['limpio','Días limpios y bedikot'],['mikve','Mikve'],['sim','Simulado'],['pastilla','Pastillas: empezar y frenar'],['viaje','Viaje (línea inferior)']].map(([c, t]) => `<span><i style="background:var(--c-${c})"></i>${t}</span>`).join('')}</div>`;
function vCalendario() {
  let cuerpo = '';
  if (modoCal === 'mes') cuerpo = mes(cur);
  if (modoCal === 'semana') { const d0 = sel - M.greg(sel).getDay(), ev = eventos(d0, d0 + 6);
    cuerpo = `<div class="row between"><button data-a="sem" data-v="-7">‹</button><h3>Semana del ${fg(d0)}</h3><button data-a="sem" data-v="7">›</button></div>${rejilla(d0, 7, ev)}
    ${Array.from({ length: 7 }, (_, i) => { const d = d0 + i, es = ev.filter(e => e.dia === d); const z = M.zmanim(M.iso(d), S.perfil.ciudad); return `<h3 style="margin-top:14px">${fg(d)}</h3><small>${fhe(d)}<br>sol ${z.netz} – ${z.shkia} · estrellas ${z.tzeit}</small>${es.map(itemEv).join('') || '<p class="muted">Sin anotaciones.</p>'}`; }).join('')}`; }
  if (modoCal === 'agenda') { const ev = eventos(hoy() - 7, hoy() + 120).filter(e => e.cat !== 'estimado' || e.centro); cuerpo = `<h3>Agenda</h3>${ev.map(itemEv).join('')}`; }
  if (modoCal === 'año') { const y = +cur.slice(0, 4);
    cuerpo = `<div class="row between"><button data-a="anio" data-v="-1">‹</button><h3>${y}</h3><button data-a="anio" data-v="1">›</button></div><div class="year">${MESES.map((nom, i) => { const c = `${y}-${String(i + 1).padStart(2, '0')}`, { ini, n } = mesInfo(c), ev = eventos(ini, ini + n - 1);
      return `<div data-a="mesDe" data-v="${c}" style="cursor:pointer"><b>${nom}</b><div class="mini">${'<span></span>'.repeat(M.greg(ini).getDay())}${Array.from({ length: n }, (_, k) => { const e = ev.filter(e => e.dia === ini + k), x = ['mikve','periodo','haflaga','jodesh','beinonit','hefsek','limpio','estimado'].find(c => e.some(z => z.cat === c)); return `<span style="${x ? `background:var(--c-${x});color:#fff` : ''}">${k + 1}</span>`; }).join('')}</div></div>`; }).join('')}</div>${leyenda()}`; }
  return `<h1>Calendario ${he('לוח')}</h1><div class="row" style="margin:10px 0">${['mes','semana','agenda','año'].map(x => `<button class="${modoCal === x ? 'on' : ''}" data-a="modo" data-v="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div><div class="card">${cuerpo}</div>`;
}

const diaSem = n => ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][M.greg(n).getDay()];
const fgc = n => { const g = M.greg(n); return `${g.getDate()}/${g.getMonth() + 1}/${g.getFullYear()}`; };
const dato = (k, v) => `<div class="dato"><span>${k}</span><b>${v}</b></div>`;
const periodoFicha = () => S.periodos.find(x => x.id === fichaId) || ultimo();

function vFicha() {
  const p = periodoFicha();
  if (!p) return `<h1>Ficha del ciclo</h1><div class="card"><p>Registrá el inicio del período y la ficha se crea sola.</p><button class="pri" data-a="nuevoPeriodo">Registrar período</button></div>`;
  const l = periodos(), i = l.findIndex(x => x.id === p.id), q = l[i - 1], hf = purifDe(p.id), pl = hf && planDe(hf), t = hoy();
  const r = M.vestot(p, q, S.criterios);
  let out = `${avisoPatron()}<div class="row between"><button data-a="pasar" data-v="-1" ${i ? '' : 'disabled'}>‹ Anterior</button><small>Ficha ${i + 1} de ${l.length}</small><button data-a="pasar" data-v="1" ${i < l.length - 1 ? '' : 'disabled'}>Siguiente ›</button></div>
  <h1 style="margin-top:10px">Ficha del ${fgc(M.rd(p.inicio))}</h1><p><button class="pri ancho" data-a="rav">Enviar al Rav</button></p>
  <section class="hoja"><div class="titulo"><span>Período</span><button class="link" data-a="editPeriodo" data-v="${p.id}">Editar</button></div>
  ${dato('Fecha gregoriana', `${diaSem(M.rd(p.inicio))} ${fgc(M.rd(p.inicio))}`)}${dato('Fecha hebrea', fhe(p.dia) + (p.parte === 'noche' ? `<br><small>Empezó la noche del ${fgc(M.rd(p.inicio) < p.dia ? M.rd(p.inicio) : p.dia - 1)}</small>` : ''))}${dato('Oná', p.parte === 'dia' ? bi('Diurna', 'עונת יום') : bi('Nocturna', 'עונת לילה'))}${dato('Hora', p.hora ? esc(p.hora) : '—')}${dato('Intervalo desde el anterior', q ? `${p.dia - q.dia + 1} días` : '—')}${p.notas ? dato('Notas', esc(p.notas)) : ''}</section>`;

  const ref = p.dia + S.criterios.minDias - 1;
  out += `<section class="hoja"><div class="titulo"><span>Hefsek Tahará ${he('הפסק טהרה')}</span><button class="link" data-a="hefsek">${hf ? 'Editar' : 'Completar'}</button></div>
  ${dato('Se puede hacer', `a partir del día ${S.criterios.minDias} · ${fgc(ref)}`)}<small>Recordá colocar el Moj Dajuk, según te indique tu Rav.</small>
  ${hf ? dato('Fecha gregoriana', `${diaSem(M.rd(hf.fecha))} ${fgc(M.rd(hf.fecha))}`) + dato('Fecha hebrea', fhe(M.rd(hf.fecha))) + dato('Día del período', pl.diaFlujo) + dato('Hora y resultado', `${esc(hf.hora)} · ${{ limpio: 'limpio', duda: 'para consultar', no: 'no limpio' }[hf.resultado]}`) + (hf.moj ? dato('Moj Dajuk', '✓ Colocado') : '') + (hf.notas ? dato('Notas', esc(hf.notas)) : '') : '<p class="muted">Pendiente. Al completarlo se crean los siete días limpios.</p>'}
  ${pl ? pl.avisos.map(a => `<div class="warn">${a}</div>`).join('') : ''}</section>`;

  if (pl?.valido) {
    const celdaB = (b, n, k) => { const x = b[k] || { estado: 'pendiente' }; const ic = x.res === 'consulta' ? '?' : x.estado === 'hecha' ? '✓' : x.estado === 'omitida' ? '✕' : '○'; return `<button class="bed ${x.res === 'consulta' ? 'consulta' : x.estado}" data-a="bedika" data-v="${n}|${k}" aria-label="Día ${n}, ${k === 'm' ? 'mañana' : 'tarde'}: ${x.estado}">${ic}</button>`; };
    out += `<section class="hoja"><div class="titulo"><span>Siete días limpios ${he('שבעה נקיים')}</span><button class="link" data-a="borrarHefsek">Anular conteo</button></div>
    <table class="siete"><tr><th>Día</th><th>Fecha</th><th>Mañana<br>${he('שחרית')}</th><th>Tarde<br>${he('ערבית')}</th><th>Obs.</th></tr>${pl.limpios.map(li => { const b = hf.bedikot[li.n] || {}; return `<tr class="${li.dia === t ? 'hoy' : ''}"><td><b>${li.n}</b></td><td>${diaSem(li.dia).slice(0, 3)} ${M.greg(li.dia).getDate()}/${M.greg(li.dia).getMonth() + 1}<br><small>${M.hd(li.dia).getDate()} ${M.hd(li.dia).getMonthName()}</small></td><td>${celdaB(b, li.n, 'm')}</td><td>${celdaB(b, li.n, 't')}</td><td><button class="bed" data-a="obs" data-v="${li.n}" aria-label="Observaciones">${b.obs ? '•••' : '+'}</button></td></tr>`; }).join('')}</table>
    <small>✓ realizada · ○ pendiente · ✕ omitida · ? marcada para consultar. Mañana: después de la salida del sol. Tarde: antes de la puesta.</small>
    ${pl.limpios.filter(li => hf.bedikot[li.n]?.obs).map(li => `<p><small>Día ${li.n}: ${esc(hf.bedikot[li.n].obs)}</small></p>`).join('')}</section>`;
    const m = pl.mikve;
    out += `<section class="hoja"><div class="titulo"><span>Mikve ${he('מקווה')}</span><button class="link" data-a="mikveEdit">Hora y notas</button></div>
    ${dato('Fecha gregoriana', `Noche del ${diaSem(M.rd(m.fechaCivil))} ${fgc(M.rd(m.fechaCivil))}`)}${dato('Fecha hebrea', fhe(m.dia))}${dato('Salida de las estrellas', m.tzeit)}${hf.mikveHora ? dato('Hora elegida', esc(hf.mikveHora)) : ''}${dato('Estado', hf.mikveHecha ? '✓ Realizada' : 'Pendiente')}${hf.mikveNotas ? dato('Notas', esc(hf.mikveNotas)) : ''}
    <button class="${hf.mikveHecha ? '' : 'pri'}" data-a="mikveHecha">${hf.mikveHecha ? 'Volver a pendiente' : 'Marcar realizada'}</button></section>`;
  }

  const sig = l[i + 1];
  out += `<h2>Tus Onot ${he('עונות פרישה')}</h2><small>Seguimiento: mujer ${S.criterios.seguimiento} · <button class="link" data-a="ir" data-v="ajustes">configurar</button>${sig ? ' · ya hay un período posterior: estas fechas quedan como historial' : ''}</small>${r.consultas.map(c => `<div class="warn">${c}</div>`).join('')}`;
  if (S.criterios.haflaga === 'manual' && S.criterios.seguimiento === 'irregular') out += `<p><button data-a="manualHaflaga">Cargar fecha de Haflagá</button></p>`;
  out += r.vestot.map(v => { const c = S.cumpl[v.id] || {}; return `<section class="hoja"><div class="titulo"><span><i class="dot" style="background:var(--c-${v.tipo})"></i> ${M.TIPOS[v.tipo][0]} ${he(M.TIPOS[v.tipo][1])}</span></div>
    ${v.intervalo && v.tipo === 'haflaga' ? dato('Intervalo', `${v.intervalo} días`) : ''}${dato('Día de la semana', diaSem(v.dia))}${dato('Fecha gregoriana', fgc(v.dia))}${dato('Fecha hebrea', fhe(v.dia))}${dato('Oná', v.parte === 'dia' ? 'Diurna' : 'Nocturna (empieza la tarde anterior)')}
    <details><summary>¿Cómo se calculó?</summary>${v.regla}<br>${v.datos}<br>${v.criterio}</details>
    <div class="row" style="margin-top:8px"><button class="${c.sep ? 'on' : ''}" data-a="cumpl" data-v="${v.id}|sep">${c.sep ? '✓ Oná cumplida' : 'Marcar Oná cumplida'}</button>${v.bedika ? `<button class="${c.bedika ? 'on' : ''}" data-a="cumpl" data-v="${v.id}|bedika">${c.bedika ? '✓ Bediká hecha' : 'Bediká pendiente'}</button>` : ''}</div></section>`; }).join('');
  return out + `<p><small>Esta ficha registra y calcula fechas según tu configuración. No interpreta situaciones ni reemplaza una consulta.</small></p>`;
}

function vHistorial() {
  const p = periodos(), e = M.estadisticas(S.periodos);
  const st = (k, v, sobre) => `<div class="card stat"><b>${v ?? '—'}</b><small>${k}<br><span>${sobre}</span></small></div>`;
  const ni = Math.min(6, e.intervalos.length), nd = p.filter(x => x.fin).length;
  const sobreI = ni ? `Sobre ${ni} intervalo${ni > 1 ? 's' : ''} (últimos ${ni + 1} períodos)` : 'Faltan períodos';
  return `<h1>Historial</h1><p class="muted">${p.length} períodos registrados</p><div class="row" style="margin:10px 0"><button class="pri" data-a="nuevoPeriodo">Registrar período</button></div>
  <div class="grid">${st('Días entre inicios, promedio', e.promCiclo, sobreI)}${st('Variación, mínimo y máximo', e.min ? `${e.min}–${e.max}` : null, sobreI)}${st('Días de duración, promedio', e.promDur, `Sobre ${nd} períodos con fin anotado`)}</div>
  <div class="card" style="margin-top:12px">${p.map((x, i) => { const h = purifDe(x.id), pl = h && planDe(h); return `<div class="item" data-a="ficha" data-v="${x.id}"><div><b>${diaSem(M.rd(x.inicio))} ${fgc(M.rd(x.inicio))}</b> · ${x.parte === 'dia' ? 'día' : 'noche'}<br><small>${fhe(x.dia)}</small><br><small>Intervalo: ${i ? x.dia - p[i - 1].dia + 1 + ' días' : '—'} · Duración: ${x.fin ? M.rd(x.fin) - M.rd(x.inicio) + 1 + ' días' : '—'} · Mikve: ${pl?.valido ? fgc(M.rd(pl.mikve.fechaCivil)) + (h.mikveHecha ? ' ✓' : '') : '—'}</small></div><small>Ver ficha ›</small></div>`; }).reverse().join('') || 'Sin registros.'}</div>
  <small>El intervalo cuenta ambos días de inicio; el promedio es informativo.</small>`;
}

/* ---------- anticonceptivos (organización y simulación) ---------- */
const simActiva = () => S.perfil.anticonc && S.anti.inicio;
const RAV_PASTILLAS = '<div class="warn"><b>Es necesario tener permiso de un Rav.</b> No empieces, frenes ni cambies anticonceptivos sin su permiso. Consultá también con tu médico.</div>';
const AVISO = RAV_PASTILLAS + '<div class="warn">Es una cuenta de calendario, no una indicación médica. Antes de cambiar la toma hablá con tu médico. El sangrado puede aparecer en otra fecha, incluso durante el viaje.</div>';
const largoSang = () => Math.round(M.estadisticas(S.periodos).promDur || 5);
const blisterHoy = () => Math.max(0, M.blisters(S.anti, 0, 0, 60).filter(b => b.inicio <= hoy()).length - 1);

/* Blíster en curso (o el primero, si todavía no empezó) y los límites para ajustarlo. */
function actual() {
  const a = S.anti, t = hoy(), l = M.blisters(a, 0, 0, 60), b = l.filter(x => x.inicio <= t).at(-1) || l[0];
  const dia = t - b.inicio + 1;
  return { l, b, dia, minimo: Math.max(1, dia), abierto: t <= b.finActivas };
}
/* Blísters que todavía se pueden ajustar (el actual y los próximos) y el elegido. */
function ajustables() {
  const { l } = actual(), lista = l.filter(x => x.finActivas >= hoy()).slice(0, 6);
  const x = lista.find(x => x.i === bSel) || lista[0];
  return { lista, x, minimo: Math.max(1, hoy() - x.inicio + 1) };
}
function ajustar(activos, indice) {
  if (indice !== undefined) bSel = indice;
  const a = S.anti, { x, minimo } = ajustables();
  const n = Math.max(minimo, Math.min(120, activos)), extra = n - Number(a.activos);
  if (extra) a.ajustes[x.i] = extra; else delete a.ajustes[x.i];
  a.deshacer = null;
  a.plan = null; plan_ = null; guardar(); pintar();
}

function tarjetaAjuste() {
  const a = S.anti, t = hoy(), { lista, x } = ajustables();
  const sinEste = M.blisters({ ...a, ajustes: { ...a.ajustes, [x.i]: 0 } }, 0, 0, x.i + 1)[x.i];
  return `<div class="card" style="margin-top:12px" id="ajuste"><h3>Agregar o sacar pastillas</h3><p class="muted">1. Elegí qué mes querés cambiar</p>
  <div class="meses">${lista.map(y => `<button class="${y.i === x.i ? 'on' : ''}" data-a="elegirMes" data-v="${y.i}">${y.inicio <= t ? 'Este blíster' : 'El de ' + MESES[M.greg(y.sangrado || y.inicio).getMonth()]}<small>${y.sangrado ? `vendría el ${M.greg(y.sangrado).getDate()}/${M.greg(y.sangrado).getMonth() + 1}` : `desde ${fgc(y.inicio)}`}</small></button>`).join('')}</div>
  <p class="muted">2. Sumá o restá pastillas activas</p>
  <div class="paso"><button data-a="masmenos" data-v="-1" aria-label="Sacar una">−</button><div><b>${x.activos}</b><small>activas</small></div><button data-a="masmenos" data-v="1" aria-label="Agregar una">+</button></div>
  <div class="row centro"><button data-a="masmenos" data-v="-7">Sacar 7</button><button data-a="masmenos" data-v="7">Agregar 7</button>${x.ajuste ? `<button data-a="sinAjuste">Volver a ${a.activos}</button>` : ''}</div>
  ${x.ajuste ? `<p class="efecto">${x.ajuste > 0 ? 'Agregaste ' + x.ajuste : 'Sacaste ' + -x.ajuste}. ${x.pausa ? `El sangrado pasa del <s>${fgc(sinEste.sangrado)}</s> al <b>${fgc(x.sangrado)}</b>.` : ''}</p>` : ''}
  ${dato('Última activa', fg(x.finActivas))}${x.pausa ? dato('Te vendría aprox.', fg(x.sangrado)) : ''}${dato('Blíster siguiente', fg(x.inicio + x.activos + x.pausa))}
  <div class="warn">Esto anota lo que decidiste; no es una recomendación. Agregar o sacar pastillas puede cambiar el sangrado y la protección: hablalo antes con tu Rav y tu médico.${a.tipo !== 'combinada' ? ' Con tu tipo de pastilla, consultalo sí o sí.' : ''}</div></div>`;
}

function vAnti() {
  const a = S.anti, t = hoy();
  if (!a.elegido) return `<h1>Anticonceptivos</h1>${preguntaPastillas()}`;
  if (!S.perfil.anticonc) return `<h1>Anticonceptivos</h1>${RAV_PASTILLAS}<div class="card"><h3>No tomo pastillas</h3><p>Los próximos períodos se estiman con tu historial y no hay nada que modificar.</p><div class="row"><button data-a="ir" data-v="planificar">Ver próximos períodos</button><button data-a="pastillas" data-v="si">Ahora sí tomo</button></div></div>`;
  if (!a.inicio) return `<h1>Mis pastillas</h1><div class="card"><h3>¿Cuándo empezaste el blíster?</h3><div class="row"><button class="pri" data-a="empiezoHoy">Empecé hoy</button><button data-a="editAnti">Otra fecha</button></div></div>`;
  const { l, b, dia, abierto } = actual(), total = b.activos + b.pausa, hk = M.iso(t), tomada = a.tomas[hk] === true;
  const empezado = t >= b.inicio, titulo = !empezado ? `Empezás el ${fgc(b.inicio)}` : abierto ? `Día ${dia} de ${b.activos}` : `Descanso, día ${dia - b.activos} de ${b.pausa}`;
  let out = `<h1>Mis pastillas</h1>${RAV_PASTILLAS}
  <div class="hero"><p class="sobre">${esc(a.nombre || 'Blíster actual')} · desde el ${fgc(b.inicio)}</p><h1>${titulo}</h1>
  ${empezado && abierto ? `<div class="row"><button class="${tomada ? 'borde' : 'claro'}" data-a="tomaHoy">${tomada ? '✓ Tomada hoy (deshacer)' : 'Tomé la de hoy · ' + esc(a.hora)}</button></div>` : ''}</div>

  ${tarjetaAjuste()}

  <div class="card"><h3>Tu blíster</h3><small>Tocá cualquier pastilla.</small><div class="pastillas">${Array.from({ length: total }, (_, i) => { const d = b.inicio + i, v = a.tomas[M.iso(d)]; return `<button class="${v === 'olv' ? 'olv' : v ? 'on' : ''} ${i >= b.activos ? 'placebo' : ''} ${d === t ? 'hoy' : ''}" data-a="pastilla" data-v="${d}" aria-label="Día ${i + 1}, ${fg(d)}">${v === 'olv' ? '✕' : i + 1}</button>`; }).join('')}</div>
  <small>Negra: tomada · ✕ olvidada · punteada: descanso o placebo</small>
  ${Object.entries(a.tomas).some(([k, v]) => v === 'olv' && M.rd(k) >= b.inicio) ? '<div class="warn">Marcaste una toma olvidada. Revisá el prospecto o consultá a tu médico.</div>' : ''}</div>`;

  const previos = l.filter(x => x.i < b.i).slice(-6).reverse();
  if (previos.length) out += `<div class="card"><h3>Blísters anteriores</h3><table>${previos.map(x => `<tr><td>${fgc(x.inicio)} – ${fgc(x.inicio + x.activos + x.pausa - 1)}</td><td>${Array.from({ length: x.activos }, (_, i) => a.tomas[M.iso(x.inicio + i)]).filter(v => v === true).length}/${x.activos}</td></tr>`).join('')}</table></div>`;
  return out + `<div class="row"><button class="pri" data-a="ir" data-v="planificar">Planificar un viaje</button><button data-a="editAnti">Editar mis datos</button><button class="link" data-a="pastillas" data-v="no">Ya no tomo pastillas</button></div>`;
}
function fichaPastilla(d) {
  const a = S.anti, t = hoy(), { b, abierto } = actual(), n = d - b.inicio + 1, v = a.tomas[M.iso(d)];
  const op = (val, txt) => `<button class="${(v === true ? 'si' : v || '') === val ? 'on' : ''}" data-a="marcar" data-v="${d}|${val}">${txt}</button>`;
  hoja(`<h2 style="margin-top:4px">Pastilla ${n}</h2><p>${fg(d)} · ${n > b.activos ? 'descanso o placebo' : 'activa'}</p>
  ${d <= t ? `<div class="opciones">${op('si', 'La tomé')}${op('olv', 'Me la olvidé')}${op('', 'Sin marcar')}</div>` : '<p class="muted">Todavía no llegó ese día.</p>'}
  ${abierto && d >= t && n !== b.activos ? `<div class="opciones"><button data-a="hastaAca" data-v="${n}">${n > b.activos ? `Agregar pastillas hasta este día (${n} activas)` : `Sacar pastillas: cortar acá (${n} activas)`}</button></div><small>Conversalo antes con tu Rav y tu médico.</small>` : ''}`);
}

function proximos() {
  const t = hoy(), a = S.anti;
  if (simActiva()) {
    const pl = a.plan, base = M.blisters(a, 0, 0, 60), sim = pl ? M.blisters(a, pl.extra, pl.k, 60, pl.inicio) : null;
    const f = l => l.filter(b => b.sangrado && b.sangrado >= t).slice(0, 6);
    if (!+a.pausa) return '<p>Con toma continua no hay un sangrado programado para estimar.</p>';
    return `<table><tr><th></th><th>Sin cambios</th>${pl ? '<th>Tu escenario</th>' : ''}</tr>${f(base).map((b, i) => `<tr><td>${i + 1}</td><td>${fg(b.sangrado)}</td>${pl ? `<td><b>${f(sim)[i] ? fg(f(sim)[i].sangrado) : '—'}</b></td>` : ''}</tr>`).join('')}</table><small>Según tu blíster.</small>`;
  }
  const l = M.estimados(S.periodos, t + 220).filter(e => e.inicio >= t).slice(0, 6), e = M.estadisticas(S.periodos), n = Math.min(6, e.intervalos.length);
  return l.length ? `<table><tr><th></th><th>Fecha estimada</th><th>Puede empezar entre</th></tr>${l.map((x, i) => { const m = Math.max(1, Math.ceil((e.max - e.min) / 2)); return `<tr><td>${i + 1}</td><td><b>${fg(x.inicio)}</b></td><td>${fgc(x.inicio - m)} y ${fgc(x.inicio + m)}</td></tr>`; }).join('')}</table><small>Sobre tus últimos ${n + 1} períodos. Cuanto más lejos, menos preciso.</small>` : '<p>Hacen falta al menos dos períodos registrados.</p>';
}

/* Plan para que todo el proceso (sangrado, Hefsek, siete días limpios y mikve) quede fuera del viaje. */
const diaHefsek = () => Math.max(Number(S.criterios.minDias), largoSang());
const MINIMO_ACTIVAS = 14;
function calcularPlan(desde, hasta, margen, modo = plan_?.modo || 'todas') {
  plan_ = { desde, hasta, margen, modo, cambios: {} };
  if (hasta < desde || M.rd(desde) <= hoy()) { plan_.error = 'Elegí una salida posterior a hoy y un regreso posterior a la salida.'; return; }
  const [d, h, largo] = rangoPlan();
  plan_.necesario = choques(S.anti.ajustes).length > 0;
  plan_.opciones = plan_.necesario ? M.opciones(S.anti, blisterHoy(), d, h, largo, hoy(), MINIMO_ACTIVAS) : [];
  elegirModo(modo);
}
const rangoPlan = () => [M.rd(plan_.desde), M.rd(plan_.hasta) + plan_.margen, diaHefsek() + 7 + plan_.margen];
function choques(aj) {
  const [d, h, largo] = rangoPlan();
  return M.blisters({ ...S.anti, ajustes: aj }, 0, 0, 60).filter(b => b.sangrado && b.sangrado <= h && b.sangrado + largo - 1 >= d);
}
const visibles = () => { const l = plan_.opciones.filter(o => plan_.modo === 'sacar' ? o.total < 0 : plan_.modo === 'agregar' ? o.total > 0 : true); const cortas = l.filter(o => Math.abs(o.total) <= 28); return (cortas.length ? cortas : l).slice(0, 4); };
function elegirModo(modo) {
  plan_.modo = modo; plan_.cambios = {};
  if (modo !== 'mano') { const o = visibles()[0]; plan_.sel = 0; if (o) plan_.cambios = { ...o.cambios }; }
}
const ajustesPlan = () => { const aj = { ...S.anti.ajustes }; for (const [k, n] of Object.entries(plan_.cambios)) aj[k] = (Number(aj[k]) || 0) + n; return aj; };
const verboPlan = n => `${n > 0 ? 'Agregar' : 'Sacar'} ${Math.abs(n)} ${Math.abs(n) === 1 ? 'pastilla' : 'pastillas'}`;
function cronograma(aj) {
  const h = diaHefsek(), hasta = M.rd(plan_.hasta), t = hoy(), out = [];
  for (const b of M.blisters({ ...S.anti, ajustes: aj }, 0, 0, 60)) {
    if (b.inicio + b.activos + b.pausa <= t) continue;
    const s = b.sangrado, hef = s + h - 1, mk = hef + 7, extra = b.ajuste;
    out.push(`<div class="mesplan ${extra ? 'cambia' : ''}"><h3>Blíster del ${fgc(b.inicio)}</h3>
    ${dato(b.inicio > t ? 'Empezás a tomar' : 'Empezaste', fg(b.inicio))}${dato('Cantidad de activas', `${b.activos}${extra ? ` <span class="tag sim">${extra > 0 ? '+' + extra : extra}</span>` : ''}`)}${dato('Última activa: después frenás', fg(b.finActivas))}${dato('Sin activas', `${fgc(b.finActivas + 1)} al ${fgc(b.finActivas + b.pausa)}`)}
    <p class="sub">Estimado</p>${dato('Sangrado', fg(s))}${dato('Hefsek Tahará', fg(hef))}${dato('Siete días limpios', `${fgc(hef + 1)} al ${fgc(hef + 7)}`)}${dato('Mikve', `noche del ${fg(mk)}`)}</div>`);
    if (s > hasta) break;
  }
  return out.join('');
}
/* Sacar pastillas solo acorta el ciclo: si el viaje más los días previos no entran entre dos sangrados, no puede alcanzar. */
function porQueNoSacar() {
  const [d, h, largo] = rangoPlan(), hacen = h + 1 - d + largo, ciclo = Number(S.anti.activos) + Number(S.anti.pausa);
  const sinMargen = plan_.margen > 0 && M.opciones(S.anti, blisterHoy(), M.rd(plan_.desde), M.rd(plan_.hasta), diaHefsek() + 7, hoy(), MINIMO_ACTIVAS).some(o => o.total < 0);
  return `${hacen > ciclo ? `<p><b>Por qué:</b> entre un sangrado y el siguiente harían falta ${hacen} días y tu ciclo es de ${ciclo}. Sacar pastillas lo acorta todavía más.</p>` : ''}${sinMargen ? '<p><b>Sí se puede sacando</b> si elegís ir a la mikve "al menos la noche anterior" (arriba) y tocás "Armar mi plan".</p>' : ''}`;
}
function resultadoPlan() {
  if (!plan_) return '';
  if (plan_.error) return `<div class="warn">${plan_.error}</div>`;
  const aj = ajustesPlan(), mal = choques(aj), hay = Object.values(plan_.cambios).some(n => n), mano = plan_.modo === 'mano';
  const lista = M.blisters({ ...S.anti, ajustes: aj }, 0, 0, 60);
  const sep = eventos(M.rd(plan_.desde), M.rd(plan_.hasta)).filter(e => e.vest);
  const modos = [['todas', 'Lo más fácil'], ['sacar', 'Sacando'], ['agregar', 'Agregando'], ['mano', 'Lo armo yo']];
  let cuerpo = '';
  if (mano) {
    cuerpo = `<p class="nota">Sumá o sacá en el blíster que quieras y mirá cómo queda.</p>` + lista.filter((b, i) => M.blisters(S.anti, 0, 0, 60)[i].finActivas >= hoy()).slice(0, 4).map(b => { const n = plan_.cambios[b.i] || 0; return `<div class="paso"><div><b>Blíster del ${fgc(b.inicio)}</b><small>${b.activos} activas · frenás el ${fgc(b.finActivas)}</small></div>
    <div class="cuenta"><button data-a="planPaso" data-v="${b.i}:-1" ${b.activos <= MINIMO_ACTIVAS || b.finActivas <= hoy() ? 'disabled' : ''} aria-label="Sacar una">−</button><span>${n > 0 ? '+' + n : n}</span><button data-a="planPaso" data-v="${b.i}:1" aria-label="Agregar una">+</button></div></div>`; }).join('');
  } else if (plan_.necesario) {
    const ops = visibles();
    cuerpo = ops.map((o, i) => `<button class="opcion ${i === plan_.sel ? 'on' : ''}" data-a="planOpcion" data-v="${i}"><b>${verboPlan(o.total)}${o.activos.length > 1 ? ' en total' : ''}</b>${Object.entries(o.cambios).map(([k, n], j) => `<small>${n > 0 ? '+' : '−'}${Math.abs(n)} en el blíster del ${fgc(M.blisters({ ...S.anti, ajustes: { ...S.anti.ajustes, ...Object.fromEntries(Object.entries(o.cambios).map(([x, y]) => [x, (Number(S.anti.ajustes?.[x]) || 0) + y])) } }, 0, 0, 60)[k].inicio)} · quedan ${o.activos[j]} activas</small>`).join('')}</button>`).join('')
      || `<div class="warn">${plan_.modo === 'sacar' ? `No encontré cómo lograrlo sacando pastillas (la app no baja de ${MINIMO_ACTIVAS} activas por blíster).` : 'No encontré una forma de lograrlo.'} Probá otra opción o "Lo armo yo".${plan_.modo === 'sacar' ? porQueNoSacar() : ''}</div>`;
  }
  const corto = lista.some(b => plan_.cambios[b.i] < 0 && b.activos < 21);
  const largo = Object.values(plan_.cambios).some(n => n > 7);
  const veredicto = !mal.length
    ? `<h3>${hay ? 'Así el viaje queda libre' : 'No hace falta cambiar nada'}</h3><p>En la cuenta, no te cae sangrado, días limpios ni mikve en el viaje.</p>`
    : `<h3>Así todavía se cruza con el viaje</h3>${mal.map(b => `<p>Sangrado el <b>${fg(b.sangrado)}</b> y mikve la noche del <b>${fg(b.sangrado + diaHefsek() + 6)}</b>.</p>`).join('')}`;
  return `<div class="modos">${modos.map(([v, t]) => `<button class="${plan_.modo === v ? 'on' : ''}" data-a="planModo" data-v="${v}">${t}</button>`).join('')}</div>${cuerpo}
  <div class="veredicto ${mal.length ? 'mal' : ''}">${veredicto}</div>
  ${corto ? '<div class="warn"><b>Ojo:</b> frenar antes de las 21 activas puede bajar la protección anticonceptiva. No lo hagas sin el OK de tu Rav y de tu médico.</div>' : ''}
  ${largo ? '<div class="warn"><b>Es una extensión larga:</b> no la hagas sin que tu médico la apruebe.</div>' : ''}
  ${sep.length ? `<div class="warn">Durante el viaje hay Onot calculadas desde tus períodos registrados, y las pastillas no las cambian: ${sep.map(e => `${e.es} (${fg(civil(e))})`).join(', ')}.</div>` : ''}
  ${hay ? '<button class="pri ancho" data-a="guardarPlan">Usar este plan</button>' : ''}
  <h3 style="margin-top:18px">Tu cronograma</h3>${cronograma(aj)}
  <small>Calculado con Hefsek el día ${diaHefsek()} y un sangrado de ${largoSang()} días. Si el real dura más, todo se corre.</small>`;
}
function planificador() {
  if (!S.perfil.anticonc) return '';
  if (!S.anti.inicio) return '<div class="card"><h3>Modificar fechas</h3><p>Primero cargá tu blíster.</p><button data-a="ir" data-v="anti">Cargar</button></div>';
  if (S.anti.tipo !== 'combinada' || !+S.anti.pausa) return '<div class="card"><h3>Modificar fechas</h3><p>Con este tipo de toma la app no simula cambios. Consultalo con tu médico.</p></div>';
  const v = S.viajes.filter(x => M.rd(x.salida) > hoy()).sort((a, b) => a.salida.localeCompare(b.salida))[0];
  const d = plan_?.desde || v?.salida || M.iso(hoy() + 45), h = plan_?.hasta || v?.regreso || M.iso(hoy() + 55);
  return `<div class="card" id="plan"><h3>Plan de pastillas para mi viaje</h3>${AVISO}<form data-f="plan"><div class="row nowrap"><label>Salida<input type="date" name="desde" value="${d}" required></label><label>Regreso<input type="date" name="hasta" value="${h}" required></label></div>
  <label>Ir a la mikve antes de salir<select name="margen">${opts([[0, 'Al menos la noche anterior'], [2, 'Con 2 días de margen'], [5, 'Con 5 días de margen']], plan_?.margen ?? 2)}</select></label><p style="margin-top:12px"><button class="pri ancho">Armar mi plan</button></p></form>${resultadoPlan()}
  ${S.anti.deshacer ? '<p><span class="tag sim">Estás usando un plan</span> <button class="link" data-a="quitarPlan">Deshacer</button></p>' : ''}</div>`;
}

function vPlanificar() {
  return `<h1>Planificar</h1>${S.anti.elegido ? '' : preguntaPastillas()}
  <div class="card"><h3>Próximos períodos</h3>${proximos()}${simActiva() ? '<p style="margin-top:12px"><button class="pri ancho" data-a="irAjuste">Agregar o sacar pastillas</button></p>' : ''}</div>${planificador()}
  ${S.anti.elegido && !S.perfil.anticonc ? '<p class="muted">No tomás pastillas, así que las fechas no se pueden modificar. <button class="link" data-a="ir" data-v="anti">Cambiar</button></p>' : ''}
  ${vViajes()}`;
}

function vMas() {
  const b = (v, t, s) => `<div class="item" data-a="ir" data-v="${v}"><div><b>${t}</b><br><small>${s}</small></div><small>›</small></div>`;
  return `<h1>Más</h1><div class="card">${b('historial', 'Historial', 'Todos tus ciclos')}${b('mikvaot', 'Mikvaot', 'Direcciones y teléfonos')}${b('anti', 'Pastillas anticonceptivas', S.perfil.anticonc ? 'Tomás pastillas' : 'No tomás pastillas')}${b('registro', 'Registro personal', 'Sección privada')}${b('ajustes', 'Perfil y configuración', 'Ubicación, criterios, recordatorios, privacidad')}</div>`;
}

function analizarViaje(v) {
  const a = M.rd(v.salida), b = M.rd(v.regreso), ev = eventos(a, b);
  const proy = [];
  for (const e of (simActiva() ? eventos(a - 30, b).filter(e => e.cat === (S.anti.plan ? 'sim' : 'estimado') && e.centro).map(e => ({ inicio: e.dia })) : M.estimados(S.periodos, b))) { const hef = e.inicio + S.criterios.minDias - 1; proy.push({ e, l1: hef + 1, l7: hef + 7, mk: hef + 7 }); }
  const cruza = (x, y) => x <= b && y >= a;
  const resp = (q, si, det) => `<div class="item"><i class="dot" style="background:${si ? 'var(--c-beinonit)' : 'var(--c-hefsek)'}"></i><div><b>${q}</b><br><small>${det}</small></div></div>`;
  const per = ev.filter(e => e.cat === (simActiva() && S.anti.plan ? 'sim' : 'estimado') || e.cat === 'periodo'), sep = ev.filter(e => e.vest), lim = ev.filter(e => e.cat === 'limpio'), mik = ev.filter(e => e.cat === 'mikve');
  const limE = proy.some(x => cruza(x.l1, x.l7)), mikE = proy.filter(x => cruza(x.mk, x.mk));
  const off = M.greg(a).getDay(), total = Math.ceil((off + b - a + 1) / 7) * 7;
  return `<div class="card"><h3>${esc(v.destino)} · ${b - a + 1} días</h3><small>${fg(a)} → ${fg(b)}</small>
  ${resp('¿Se espera el período?', per.length, per.length ? `Posible (estimación): desde ${fg(per[0].dia)}.` : 'No se estima, pero nada garantiza que no ocurra.')}
  ${resp('¿Cae alguna Oná?', sep.length, sep.length ? sep.map(e => `${e.es} ${fg(e.dia)} (${e.parte === 'dia' ? 'diurna' : 'nocturna'})`).join(' · ') : 'Ninguno de los calculados hoy. Si llega un nuevo período, cambian.')}
  ${resp('¿Coinciden los siete días limpios?', lim.length || limE, lim.length ? `Sí, según tu conteo registrado (${lim.length} días).` : limE ? 'Podrían coincidir, según el período estimado.' : 'No se prevé con los datos actuales.')}
  ${resp('¿Coincide la noche de mikve?', mik.length || mikE.length, mik.length ? `Según tu conteo: noche previa al ${fg(mik[0].dia)}.` : mikE.length ? `Podría, estimado alrededor del ${fg(mikE[0].mk)}. Conviene averiguar mikvaot en destino.` : 'No se prevé con los datos actuales.')}
  ${[['haflaga','Onat Haflagá'],['jodesh','Onat Hajodesh'],['beinonit','Onat Benonit']].map(([k, n]) => { const x = sep.filter(e => e.cat === k); return resp(`¿Cae ${n}?`, x.length, x.length ? x.map(e => fg(e.dia)).join(', ') : 'No'); }).join('')}
  <p><small>Fechas y horarios calculados para ${esc(S.perfil.ciudad)}; se actualizan solos cuando cambia la ubicación del teléfono.</small></p>
  ${simActiva() && S.anti.plan ? '<p><span class="tag sim">Incluye tu escenario con pastillas, marcado aparte</span></p>' : ''}
  <div style="margin-top:10px">${rejilla(a - off, total, eventos(a - off, a - off + total), d => d < a || d > b)}</div>${leyenda()}
  ${simActiva() && S.anti.tipo === 'combinada' && M.rd(v.salida) > hoy() ? `<button class="pri ancho" data-a="planViaje" data-v="${v.id}">Planificar mis pastillas para este viaje</button>` : ''}
  <div class="row"><button data-a="editViaje" data-v="${v.id}">Editar</button><button data-a="borrarViaje" data-v="${v.id}">Eliminar</button></div></div>`;
}
function vViajes() {
  const v = S.viajes.find(x => x.id === viajeSel) || S.viajes[0];
  return `<h2>Mis viajes</h2><div class="row" style="margin:10px 0"><button class="pri" data-a="nuevoViaje">Nuevo viaje</button>${S.viajes.map(x => `<button class="${x === v ? 'on' : ''}" data-a="verViaje" data-v="${x.id}">${esc(x.destino)}</button>`).join('')}</div>${v ? analizarViaje(v) : '<div class="card">Todavía no cargaste viajes.</div>'}`;
}

function vRegistro() {
  if (!privado) return `<h1>Registro personal</h1><div class="card" style="text-align:center"><p>Sección privada. Nada se comparte.</p><button class="pri" data-a="revelar">Mostrar</button></div>`;
  const l = [...S.intimidad].sort((a, b) => b.fecha.localeCompare(a.fecha)), { ini, n } = mesInfo(cur), off = M.greg(ini).getDay(), t = hoy();
  const [y, m] = cur.split('-').map(Number);
  return `<h1>Registro personal</h1><div class="row" style="margin:10px 0"><button class="pri" data-a="nuevaNoche">Anotar una noche</button><button data-a="ocultar">Ocultar</button></div>
  <div class="card"><div class="row between"><button data-a="nav" data-v="-1">‹</button><h3>${MESES[m - 1]} ${y}</h3><button data-a="nav" data-v="1">›</button></div><div class="cal">${DOW.map(d => `<div class="dow">${d}</div>`).join('')}${'<div></div>'.repeat(off)}${Array.from({ length: n }, (_, i) => { const iso = M.iso(ini + i), x = S.intimidad.find(z => z.fecha === iso); return `<button class="day ${x ? 'intimo' : ''} ${ini + i === t ? 'today' : ''}" data-a="nuevaNoche" data-v="${iso}"><span class="g">${i + 1}</span><span class="dots">${x ? '♥' : ''}</span></button>`; }).join('')}</div></div>
  <details class="card"><summary>Ver estadísticas</summary><p>Noches anotadas: ${l.length}<br>Últimos 30 días: ${l.filter(x => t - M.rd(x.fecha) < 30).length}</p></details>
  <div class="card">${l.map(x => `<div class="item" data-a="editNoche" data-v="${x.id}"><div>Noche del ${fg(M.rd(x.fecha))}<br><small>${fhe(M.rd(x.fecha) + 1)}${x.notas ? ' · ' + esc(x.notas) : ''}</small></div><small>Editar</small></div>`).join('') || 'Sin registros.'}</div>`;
}

const opts = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('');
function vAjustes() {
  const P = S.perfil, C = S.criterios, i = (n, t, v, type = 'text') => `<label>${t}<input name="${n}" type="${type}" value="${esc(v)}"></label>`;
  const s = (n, t, l, v) => `<label>${t}<select name="${n}">${opts(l, v)}</select></label>`;
  const k = (n, t, v) => `<label class="chk"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}>${t}</label>`;
  return `<h1>Mi cuenta</h1>
  <form class="card" data-f="perfil"><h3>Perfil personal</h3>${i('nombre', 'Nombre', P.nombre)}${i('nac', 'Nacimiento (gregoriano)', P.nac, 'date')}${i('nacHe', 'Nacimiento hebreo (se completa solo; corregilo si naciste después de la puesta del sol)', P.nacHe)}${i('boda', 'Casamiento (opcional)', P.boda, 'date')}
  ${k('ubicAuto', 'Usar mi ubicación actual para los horarios', P.ubicAuto)}<p><button type="button" data-a="ubicar">Actualizar ubicación</button> <small>${lugarTxt()}</small></p>${s('ciudad', 'Ciudad (si la ubicación está desactivada)', Object.entries(M.CIUDADES).map(([n, c]) => [n, `${n}, ${c[3]}`]), P.ciudad)}<small>Zona horaria: ${M.CIUDADES[P.ciudad][2]}</small>
  ${s('idioma', 'Idioma', [['es', 'Español (términos en hebreo)']], P.idioma)}${k('mostrarHe', 'Mostrar más texto en hebreo', P.mostrarHe)}
  ${s('anticonc', 'Anticonceptivos', [['no', 'No tomo anticonceptivos hormonales'], ['si', 'Tomo anticonceptivos hormonales']], P.anticonc ? 'si' : 'no')}${RAV_PASTILLAS}
  <label>Información adicional (opcional)<textarea name="extra" rows="2">${esc(P.extra)}</textarea></label><p style="margin-top:12px"><button class="pri">Guardar perfil</button></p></form>

  <form class="card" data-f="criterios"><h3>Mi configuración de cálculo</h3><p class="muted">Cargá las reglas que ya seguís. La app solo las aplica.</p>
  ${s('seguimiento', 'Seguimiento', [['irregular', 'Mujer irregular (tres onot)'], ['regular', 'Mujer regular (patrón fijo)']], C.seguimiento)}
  <div id="solo-regular" ${C.seguimiento === 'regular' ? '' : 'hidden'}>${s('regularTipo', 'Tu patrón', [['intervalo', 'Cada cierta cantidad de días'], ['mes', 'Mismo día del mes hebreo']], C.regularTipo)}<div id="por-intervalo" ${C.regularTipo === 'mes' ? 'hidden' : ''}>${i('regularDias', 'Intervalo regular (días, contando el de inicio)', C.regularDias, 'number')}</div><div id="por-mes" ${C.regularTipo === 'mes' ? '' : 'hidden'}>${i('regularDiaMes', 'Día del mes hebreo regular', C.regularDiaMes, 'number')}</div></div>
  ${s('perfil', 'Comunidad / tradición (valores iniciales)', Object.entries(M.PERFILES).map(([k, v]) => [k, v.nombre]), C.perfil)}
  ${s('minDias', 'Referencia para Hefsek Tahará', [[4, 'A partir del cuarto día'], [5, 'A partir del quinto día']], C.minDias)}
  <p><small>Onat Benonit: día 30, en la misma oná.</small></p>${k('orZarua', 'Sumar Or Zarúa (oná anterior)', C.orZarua)}
  <details><summary>Opciones para consultar con el Rav</summary><p><small>Ejemplo: te vino el 30 de Kislev y el mes siguiente solo tiene 29 días. ¿Qué fecha anotar? Si no sabés, no cambies nada.</small></p>
  ${s('dia30', 'Hajodesh si el mes siguiente no tiene día 30', [['consultar', 'No calcular'], ['29', 'Anotar el 29'], ['1', 'Anotar el 1 posterior']], C.dia30)}
  ${s('haflaga', 'Cómputo de Haflagá', [['dias', 'Que la calcule la app (cuenta los dos días de inicio)'], ['manual', 'Mi Rav cuenta distinto: cargo la fecha yo']], C.haflaga)}<p><small>Haflagá: si entre un inicio y otro hubo 28 días contando ambos, la app marca el día 28 desde el último.</small></p></details>
  ${k('bedikaVeset', 'Anotar bediká en las fechas de separación', C.bedikaVeset)}${i('tzeitGrados', 'Salida de las estrellas (grados bajo el horizonte)', C.tzeitGrados, 'number" step="0.1" min="5" max="18')}
  <p style="margin-top:12px"><button class="pri">Guardar configuración</button></p></form>

  <form class="card" data-f="recs"><h3>Recordatorios</h3><p class="muted">Aparecen en la pantalla de inicio. Si dejás la hora vacía, salen 30 minutos antes de la Shekiá.</p>
  ${RECS.filter(([id]) => id !== 'pastilla' || S.perfil.anticonc).map(([id, t, h]) => `<div class="row" style="margin-top:8px;flex-wrap:nowrap"><label class="chk" style="flex:1;margin:0;min-width:0;flex-wrap:wrap;gap:0 6px"><input type="checkbox" name="on_${id}" ${S.recordatorios[id].on ? 'checked' : ''} ${''}>${t} ${he(h)}</label><input style="width:110px;flex:none" type="time" name="h_${id}" value="${S.recordatorios[id].hora}" ></div>`).join('')}<p style="margin-top:12px"><button class="pri">Guardar recordatorios</button></p></form>

  ${cuadroAvisos()}

  ${demo ? '' : `<div class="card"><h3>Entrar con Face ID</h3><p class="muted">La contraseña sigue funcionando si Face ID falla.</p>${cuadroBio()}</div>`}
  <div class="card"><h3>Privacidad</h3>${demo ? `<p>Estás en el <b>modo demostración</b> (datos ficticios, sin cifrar). Creá tu cuenta para cargar datos reales: se cifran en este dispositivo con tu contraseña.</p><div class="row"><button class="pri" data-a="crearCuenta">Crear mi cuenta cifrada</button><button data-a="resetDemo">Restablecer demo</button>${Almacen.hayCuenta() ? '<button data-a="bloquear">Ingresar a mi cuenta</button>' : ''}<button data-a="restaurar">Restaurar copia</button></div>`
  : `<p>Cuenta cifrada en este dispositivo. Si olvidás la contraseña, solo podés recuperarla con tu código de recuperación.</p><p><button data-a="nuevoCodigo">${Almacen.hayCodigo() ? 'Generar un código nuevo' : 'Crear código de recuperación'}</button></p><div class="row"><button class="pri" data-a="bloquear">Bloquear ahora</button><button data-a="copia">Copiar respaldo cifrado</button><button data-a="restaurar">Restaurar copia</button><button data-a="borrarCuenta">Borrar cuenta</button></div>`}</div>`;
}

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const NAV = [['inicio', svg('M4 11l8-7 8 7v9H4z'), 'Inicio'], ['ficha', svg('M6 3h12v18H6zM9 8h6M9 12h6M9 16h4'), 'Ficha'], ['calendario', svg('M4 5h16v15H4zM4 10h16M8 3v4M16 3v4'), 'Calendario'], ['planificar', svg('M5 19L19 5M10 5h9v9'), 'Planificar'], ['mas', svg('M4 7h16M4 12h16M4 17h16'), 'Más']];
const VISTAS = { inicio: vInicio, ficha: vFicha, calendario: vCalendario, historial: vHistorial, mas: vMas, planificar: vPlanificar, anti: vAnti, registro: vRegistro, ajustes: vAjustes, mikvaot: vMikvaot };
const enMas = v => ['historial', 'anti', 'registro', 'ajustes', 'mikvaot'].includes(v);
let bioPosible = false;
function cuadroBio() {
  if (Almacen.bioActiva()) return '<p><span class="tag">Face ID activado</span></p><button data-a="bioQuitar">Desactivar Face ID</button>';
  if (!bioPosible) return '<p class="muted">Face ID no está disponible acá. Funciona con la app en su propia dirección; dentro del visor de Claude está bloqueado.</p>';
  return '<button class="pri" data-a="bioActivar">Activar Face ID</button>';
}
/* Mikvaot con dirección publicada. [nombre, comunidad, dirección, localidad, teléfono internacional, es de Jabad o su supervisión] */
const S_ = 'Comunidad sefaradí', A_ = 'Comunidad ashkenazí', N_ = 'Comunidad sin confirmar', J_ = 'Jabad';
const MIKVAOT = [
  ['Argentina', [
    ['Yeshurún', S_, 'J. M. Gutiérrez 3976', 'Palermo, CABA', '+54 11 4804-7577'],
    ['Ahabat Ajim', S_, 'Sitio de Montevideo 1021', 'Lanús Este', '+54 11 4240-5086'],
    ['Schebet Ahim', S_, 'Dorrego 1160', 'Rosario', '+54 341 448-9175'],
    ['Instituto Taharut', N_, 'Larrea 732', 'Once, CABA', '+54 11 4962-7047'],
    ['Birkhot Shamaim', N_, '9 de Julio 625', 'San Miguel de Tucumán', ''],
    ['Ajdut Israel', A_, 'Moldes 2449', 'Belgrano, CABA', '+54 11 4784-6719'],
    ['Khal Jaredim', A_, 'Bogotá 3015', 'Flores, CABA', '+54 11 4612-1050'],
    ['Mei Tzipora', 'Supervisión Rab Feigelstock', 'Tucumán 2926', 'Once, CABA', '+54 9 11 2277-0770', 1],
    ['Jabad Barrio Norte', J_, 'Agüero 1164', 'CABA', '+54 11 4963-1221', 1],
    ['Maaian Jana', J_, 'Helguera 2333', 'Villa del Parque, CABA', '+54 11 4504-1908', 1],
    ['Jabad Flores', J_, 'Argerich 925', 'Flores, CABA', '+54 11 4612-5652', 1],
    ['Naomi Sara', 'Supervisión Rab Feigelstock', 'Billinghurst 664', 'CABA', '', 1],
    ['Lela', 'Supervisión Rab Feigelstock', 'Amenábar 2972', 'CABA', '', 1],
    ['Villa Celina', J_, 'Casullo 180', 'Morón', '+54 11 4627-3563', 1],
    ['Ein Shoshana', J_, 'Ecuador 741', 'Once, CABA', '+54 11 4963-8780', 1],
    ['Mei Menajem', J_, 'Malabia 2180', 'Palermo, CABA', '+54 11 4833-7316', 1],
    ['Jabad La Plata', J_, 'Calle 16 N° 732', 'La Plata', '', 1],
    ['Mar del Plata (verano)', J_, 'Arenales 3124', 'Mar del Plata', '+54 223 495-5948', 1],
    ['Miramar (verano)', J_, 'Calle 27 entre 14 y 16', 'Miramar', '+54 2291 43-1820', 1],
    ['Llao Llao', J_, 'Av. Bustillo km 25,5', 'Bariloche', '', 1],
    ['Jabad Rosario', J_, 'Mendoza 1568', 'Rosario', '+54 341 426-0208', 1],
    ['Jabad Córdoba', J_, 'Sucre 1380', 'Córdoba', '+54 351 471-0223', 1],
    ['Jabad Bahía Blanca', J_, 'España 42', 'Bahía Blanca', '+54 291 453-6582', 1],
    ['Jabad Tucumán', J_, 'Lamadrid 623', 'San Miguel de Tucumán', '+54 381 424-8892', 1]]],
  ['Uruguay', [
    ['Mei Menujot', J_, 'Cavia 2729', 'Montevideo', '+598 99 288 999', 1],
    ['Mikve Rajel', J_, '', 'Punta del Este', '+598 93 906 609', 1]]],
  ['Chile', [
    ['Comunidad Sefaradí', S_, 'Av. Ricardo Lyon 812', 'Santiago', '+56 2 2202-0330'],
    ['Mei Menajem', J_, 'Los Cactus 1575, La Dehesa', 'Santiago', '+56 2 2216-2770', 1]]],
  ['Brasil', [
    ['Charles e Tania Cohab', N_, 'Rua Talmud Thorá 296', 'São Paulo', '+55 11 3333-7700'],
    ['Congregação Monte Sinai', N_, 'Rua Piauí 624', 'São Paulo', ''],
    ['Knesset Israel', N_, 'R. Dr. Brasílio Machado 91', 'São Paulo', '+55 11 99680-0777'],
    ['Beit Lubavitch', J_, 'Rua General Venâncio Flores 221', 'Leblon, Río de Janeiro', '+55 21 3543-3770', 1]]],
  ['Panamá', [
    ['Shevet Ahim', S_, 'Calle 44, Bella Vista', 'Ciudad de Panamá', '+507 225-5990'],
    ['Bet Max veSarah', N_, 'Punta Pacífica', 'Ciudad de Panamá', '+507 6618-0397'],
    ['Beth El', A_, 'Calle Winston Churchill, Paitilla', 'Ciudad de Panamá', '+507 6613-8397']]],
  ['México', [
    ['Maguén David', S_, 'Platón 413, Polanco', 'Ciudad de México', '+52 55 5280-5587'],
    ['Mikvah Moishea', N_, 'Calle Quetzal lote 12, km 7,5 Zona Hotelera', 'Cancún', '+52 998 151-5265']]],
  ['Estados Unidos', [
    ['Sephardic Mikvah Israel', S_, '810 Avenue S', 'Brooklyn, Nueva York', '+1 718-339-4600'],
    ['Mikvah Yisroel of Flatbush', N_, '1980 Avenue L', 'Brooklyn, Nueva York', '+1 718-258-7704'],
    ['Deal Ladies Mikveh', N_, '201 Jerome Ave', 'Deal, Nueva Jersey', '+1 732-531-1712'],
    ['Magen David', S_, '395 Deal Rd', 'Ocean Township, Nueva Jersey', '+1 732-531-3220'],
    ['Netive Ezra (Alicia bat Frida)', S_, '2655 NE 207 St', 'Aventura, Miami', '+1 954-258-5611'],
    ['Grace Cayre (Safra)', S_, '19275 Mystic Pointe Dr', 'Aventura, Miami', '+1 786-966-8566'],
    ['Daughters of Israel', N_, '2530 Pine Tree Dr', 'Miami Beach', '+1 305-672-3500'],
    ['The Shul of Bal Harbour', J_, '9540 Collins Ave', 'Surfside, Miami', '+1 305-866-1492', 1]]],
  ['Israel', [
    ['Ciudad Vieja', 'Mikve pública', 'HaOmer 11', 'Jerusalén', '+972 2-628-3715'],
    ['Rehavia', 'Mikve pública', "HaAri 5", 'Jerusalén', '+972 2-563-2783'],
    ['Talpiot Mizraj', 'Mikve pública', 'Avshalom Haviv 105', 'Jerusalén', '+972 2-672-3026'],
    ['Lev HaIr', 'Mikve pública', 'Bar Kojba 54', 'Tel Aviv', '+972 3-528-8055'],
    ['Merkaz', 'Mikve pública', 'Yavne 10', 'Tel Aviv', '+972 3-629-6512']]],
  ['España', [
    ['Beth Yaakov', N_, 'Calle Balmes 3', 'Madrid', '+34 652 131 888'],
    ['Mikve de la calle Avenir', N_, "Carrer de l'Avenir 24", 'Barcelona', '+34 932 00 85 13'],
    ['Jabad Barcelona', J_, 'Calle Burdeos 25', 'Barcelona', '+34 607 92 28 05', 1]]],
  ['Francia', [
    ['Centre Rambam', N_, '19 rue Galvani (17e)', 'París', '+33 6 21 38 78 41'],
    ['Riquet', N_, '25 rue Riquet (19e)', 'París', '+33 1 40 36 40 92'],
    ['Mei Menachem Maor', N_, '9 rue Jacques Ibert (17e)', 'París', '+33 6 77 72 45 72']]],
  ['Inglaterra', [
    ['Northwest London Communal', N_, '40 Golders Green Crescent', 'Londres', '+44 20 8731 9494'],
    ['Central London', N_, '21 Andover Place (NW6)', 'Londres', '+44 20 7372 7237']]]];
const AVISO_JABAD = 'Si sos sefaradí, antes de sumergirte en una mikve de Jabad consultá con tu Rav si podés.';
const sinAcentos = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function vMikvaot() {
  const tarjeta = pais => ([n, c, d, loc, t, jabad]) => `<div class="card mikve" data-q="${sinAcentos(`${n} ${c} ${d} ${loc} ${pais}`)}"><h3>${n}</h3><p class="muted">${c}</p><p>${d ? d + ', ' : ''}${loc}</p>${jabad ? `<div class="warn">${AVISO_JABAD}</div>` : ''}<p>${t ? `<a href="tel:${t.replace(/[^+\d]/g, '')}">Llamar ${t}</a>` : ''}${t && d ? ' · ' : ''}${d ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${d}, ${loc}, ${pais}`)}" target="_blank" rel="noopener">Cómo llegar</a>` : ''}</p></div>`;
  return `<h1>Mikvaot</h1><div class="warn"><b>Llamá antes de ir</b> para confirmar horario, turno y que siga funcionando. Preguntale a tu Rav cuál te corresponde. ${AVISO_JABAD}</div>
  <label>Buscar ciudad o país<input type="search" id="mkBuscar" placeholder="Ej.: Miami, Bariloche"></label>` + MIKVAOT.map(([pais, l]) => `<details class="mkPais" ${pais === 'Argentina' ? 'open' : ''}><summary><b>${pais}</b> (${l.length})</summary>${l.map(tarjeta(pais)).join('')}</details>`).join('') + '<p class="muted">¿No está la ciudad que buscás? <a href="https://mikvah.org/directory" target="_blank" rel="noopener">Directorio mundial de mikvaot</a> (en inglés).</p>';
}
document.addEventListener('input', e => {
  if (e.target.id !== 'mkBuscar') return;
  const q = sinAcentos(e.target.value.trim());
  document.querySelectorAll('.mkPais').forEach(d => {
    let hay = 0; d.querySelectorAll('.mikve').forEach(c => { c.hidden = !c.dataset.q.includes(q); if (!c.hidden) hay++; });
    d.hidden = !hay; d.open = q ? true : d.querySelector('summary b').textContent === 'Argentina';
  });
});
/* Resumen para el Rav. Se arma solo con lo marcado; el registro personal (relaciones) no se lee nunca acá. */
function textoRav(o) {
  const p = periodoFicha(), f = n => `${diaSem(n)} ${fgc(n)}`, he_ = n => `${M.hd(n).getDate()} ${M.hd(n).getMonthName()}`;
  const ona = x => x === 'dia' ? 'de día' : 'de noche', l = ['Consulta para el Rav'];
  if (p && o.ficha) {
    l.push('', `Período: ${f(M.rd(p.inicio))} (${he_(p.dia)}), ${ona(p.parte)}${p.hora ? ', ' + p.hora : ''}`);
    const h = purifDe(p.id), pl = h && planDe(h);
    if (h) l.push(`Hefsek Tahará: ${f(M.rd(h.fecha))} ${h.hora}, día ${pl.diaFlujo}, ${{ limpio: 'limpio', duda: 'con duda', no: 'no limpio' }[h.resultado]}. Moj Dajuk: ${h.moj ? 'sí' : 'no anotado'}`);
    else l.push('Hefsek Tahará: pendiente');
    if (pl?.valido) {
      const est = x => !x || x.estado === 'pendiente' ? 'pendiente' : x.estado === 'omitida' ? 'omitida' : x.res === 'consulta' ? 'CONSULTAR' : x.res === 'limpio' ? 'limpia' : 'hecha';
      l.push('', 'Siete días limpios (mañana / tarde):', ...pl.limpios.map(d => `${d.n}. ${fgc(d.dia)}: ${est(h.bedikot[d.n]?.m)} / ${est(h.bedikot[d.n]?.t)}`), `Mikve: noche del ${f(M.rd(pl.mikve.fechaCivil))}`);
    }
  }
  if (p && o.onot) { const L = periodos(), i = L.findIndex(x => x.id === p.id); l.push('', 'Onot:', ...M.vestot(p, L[i - 1], S.criterios).vestot.map(v => `${M.TIPOS[v.tipo][0]}: ${f(v.dia)} (${he_(v.dia)}), ${ona(v.parte)}`)); }
  if (o.historial) l.push('', 'Períodos anteriores:', ...periodos().slice(-6).map(x => `${fgc(M.rd(x.inicio))} (${he_(x.dia)}), ${ona(x.parte)}`));
  if (o.pastillas && simActiva()) l.push('', `Toma pastillas anticonceptivas${S.anti.nombre ? ' (' + S.anti.nombre + ')' : ''}.`);
  if (o.notas && p) { const h = purifDe(p.id), n = [p.notas, h?.notas, ...Object.entries(h?.bedikot || {}).filter(([, b]) => b.obs).map(([d, b]) => `Día ${d}: ${b.obs}`)].filter(Boolean); if (n.length) l.push('', 'Notas:', ...n); }
  if (o.consulta) l.push('', 'Mi pregunta:', o.consulta);
  return l.join('\n');
}
function formRav() {
  const chk = (n, t, v) => `<label class="chk"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}>${t}</label>`;
  hoja(`<h2 style="margin-top:4px">Enviar al Rav</h2><p class="muted">Vos elegís qué va. El registro personal no se incluye nunca.</p><div id="rav">${chk('ficha', 'Ficha de este ciclo', true)}${chk('onot', 'Mis Onot', true)}${chk('historial', 'Períodos anteriores', false)}${S.perfil.anticonc ? chk('pastillas', 'Que tomo pastillas', false) : ''}${chk('notas', 'Mis notas y observaciones', false)}
  <label>Así se va a enviar<textarea id="ravTexto" rows="10" readonly></textarea></label>${area('consulta', '<b>Escribí tu pregunta para el Rav</b>')}</div><div class="row"><button class="pri" id="ravEnviar">Compartir</button><button id="ravCopiar">Copiar</button></div>`);
  const c = $('#rav'), t = $('#ravTexto');
  const armar = () => { t.value = textoRav({ consulta: c.querySelector('[name=consulta]').value.trim(), ...Object.fromEntries([...c.querySelectorAll('input[type=checkbox]')].map(i => [i.name, i.checked])) }); };
  c.oninput = c.onchange = armar; armar();
  const copiar = () => navigator.clipboard.writeText(t.value).then(() => { $('#ravCopiar').textContent = 'Copiado ✓'; }).catch(() => { t.select(); $('#ravCopiar').textContent = 'Seleccionado: copialo'; });
  $('#ravCopiar').onclick = copiar;
  $('#ravEnviar').onclick = () => navigator.share ? navigator.share({ text: t.value }).catch(() => {}) : copiar();
}
/* ---------- notificaciones propias ---------- */
const AVISOS = 'https://luach-avisos.lionelselem.workers.dev';
const CLAVE_AVISOS = 'BA1HvltQ6hwbDcMARe_s1P_bcmRNNxLgfmfY-n3d7ioriuZY6-pSl7kazTrAECxKjC7eHdAODEYwM190I3H0EI4'; // clave pública del servidor de avisos
const avisosActivos = () => !demo && !!S.push && hayPush() && Notification.permission === 'granted';
const CAMPANA = 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4';
const campana = () => `<button class="campana ${avisosActivos() ? 'on' : ''}" data-a="campana" aria-pressed="${avisosActivos()}" aria-label="Notificaciones ${avisosActivos() ? 'activadas' : 'desactivadas'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CAMPANA}"/>${avisosActivos() ? '' : '<path d="M3 3l18 18"/>'}</svg></button>`;
/* Se pregunta una sola vez, al entrar por primera vez, cuando no hay otra ventana abierta. */
function preguntarAvisos() {
  if (demo || !S || !S.bienvenida || S.preguntado || S.push || $('#modal').innerHTML || !hayPush() || Notification.permission === 'denied') return;
  S.preguntado = true; guardar();
  hoja('<h2>¿Querés recibir recordatorios?</h2><p>Te avisamos de la bediká, las Onot y la mikve. El aviso dice solo "Tenés un recordatorio".</p><p class="muted">Podés cambiarlo cuando quieras con la campanita de arriba.</p><div class="row"><button class="pri" data-a="pushActivar">Activar</button><button data-a="cerrar">Ahora no</button></div><p class="rav-nota">Ante cualquier duda, consultá siempre con tu Rav.</p>');
}
new MutationObserver(() => { if (!$('#modal').innerHTML) setTimeout(preguntarAvisos, 400); }).observe(document.getElementById('modal'), { childList: true });
const hayPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const suscripcion = async () => (await (await navigator.serviceWorker.ready).pushManager.getSubscription());
const llamar = (ruta, datos) => fetch(AVISOS + ruta, { method: 'POST', body: JSON.stringify(datos) }).then(r => r.json());
/* Solo se envían los momentos en que hay que avisar: ni qué aviso es, ni fechas del período, ni nombres. */
function horasDeAviso() {
  const t = hoy(), R = S.recordatorios, l = [];
  const en = (n, hhmm) => { const g = M.greg(n), [h, m] = hhmm.split(':').map(Number); l.push(new Date(g.getFullYear(), g.getMonth(), g.getDate(), h, m).getTime()); };
  for (const e of eventos(t, t + 61)) {
    const c = civil(e); if (c < t || c > t + 60) continue;
    if (e.vest) { if (R.separacion.on && R[e.cat]?.on !== false) { if (R[e.cat]?.hora) en(c, R[e.cat].hora); else { if (e.parte === 'dia') en(c, '08:00'); en(c, antesShkia(c)); } } }
    else if (e.cat === 'limpio') { if (R.limpios.on) { if (R.manana.on) en(c, R.manana.hora || '08:00'); if (R.tarde.on) en(c, R.tarde.hora || antesShkia(c)); } }
    else if (e.cat === 'mikve' && R.mikve.on) en(c, R.mikve.hora || antesShkia(c));
  }
  const p = ultimo();
  if (R.hefsek.on && p && !purifDe(p.id)) { const d = Math.max(t, p.dia + S.criterios.minDias - 1); if (d < t + 30) for (let i = 0; i < 3; i++) en(d + i, R.hefsek.hora || antesShkia(d + i)); }
  if (R.pastilla.on && simActiva()) for (const b of M.blisters(S.anti, 0, null, 60)) for (let d = Math.max(t, b.inicio); d <= Math.min(t + 60, b.finActivas); d++) en(d, S.anti.hora);
  return [...new Set(l)].filter(x => x > Date.now()).sort((a, b) => a - b).slice(0, 150);
}
let envioPendiente = null;
function sincronizarAvisos() {
  if (demo || !S?.push || !hayPush() || Notification.permission !== 'granted') return;
  const horas = horasDeAviso(); clearTimeout(envioPendiente);
  envioPendiente = setTimeout(async () => { try { const x = await suscripcion(); if (x) await llamar('/guardar', { sub: x.endpoint, horas }); } catch (e) { /* sin conexión: se reintenta al próximo cambio */ } }, 1500);
}
async function quitarAvisos() {
  try { const x = await suscripcion(); if (x) { await llamar('/borrar', { sub: x.endpoint }); await x.unsubscribe(); } } catch (e) {}
}
function cuadroAvisos() {
  const nota = '<p><small>Para que lleguen con la app cerrada, un servidor guarda solo los horarios de aviso y la dirección anónima de tu celular. El aviso dice únicamente "Tenés un recordatorio". Abrí la app de vez en cuando para que programe los próximos.</small></p>';
  if (demo) return '<div class="card"><h3>Notificaciones</h3><p class="muted">Se activan desde tu cuenta, no en la demostración.</p></div>';
  if (!hayPush()) return '<div class="card"><h3>Notificaciones</h3><p class="muted">Instalá la app en la pantalla de inicio y abrila desde el ícono para activarlas (en iPhone, iOS 16.4 o más nuevo).</p></div>';
  const on = S.push && Notification.permission === 'granted';
  return `<div class="card"><h3>Notificaciones</h3>${on ? '<p><span class="tag">Activadas en este celular</span></p><div class="row"><button class="pri" data-a="pushProbar">Enviar una de prueba</button><button data-a="pushQuitar">Desactivar</button></div>' : '<button class="pri ancho" data-a="pushActivar">Activar notificaciones</button>'}${nota}</div>`;
}

function mostrarCodigo(c, despues) {
  hoja(`<h2>Tu código de recuperación</h2><p>Anotalo en un lugar seguro. Sirve si olvidás la contraseña, y no lo volvemos a mostrar.</p><p style="font:700 22px monospace;text-align:center;margin:16px 0">${c}</p><button class="pri ancho" data-a="${despues ? 'ofrecerBio' : 'cerrar'}">Ya lo anoté</button>`);
}
/* Bienvenida: pocas preguntas, una sola vez, solo lo que cambia los cálculos o lo que se ve. */
let paso = 0, resp = null;
const falta = () => !demo && !!S && !S.bienvenida;
function vBienvenida() {
  resp ||= { perfil: 'sefaradi', seguimiento: 'irregular', regularTipo: 'intervalo', regularDias: S.criterios.regularDias, regularDiaMes: S.criterios.regularDiaMes, pastillas: S.anti.elegido ? (S.perfil.anticonc ? 'si' : 'no') : 'no', ciudad: null };
  const op = (k, v, t, d = '') => `<button class="eleccion ${resp[k] === v ? 'on' : ''}" data-a="elegir" data-v="${k}|${v}" aria-pressed="${resp[k] === v}"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</button>`;
  const num = (k, t, max) => `<label>${t}<input type="number" min="1" max="${max}" data-resp="${k}" value="${esc(resp[k])}"></label>`;
  const pasos_ = [
    ['¿Cuál es tu comunidad?', 'Cambia algunos valores, como el día del Hefsek.', op('perfil', 'sefaradi', 'Sefaradí', 'Hefsek a partir del día 4') + op('perfil', 'ashkenazi', 'Ashkenazí', 'Hefsek a partir del día 5') + op('perfil', 'jabad', 'Jabad', 'Hefsek a partir del día 5')],
    ['¿Sos regular o irregular?', 'Regular es cuando tu Rav ya te confirmó un patrón fijo.', op('seguimiento', 'irregular', 'Irregular o no sé') + op('seguimiento', 'regular', 'Regular') + (resp.seguimiento === 'regular' ? op('regularTipo', 'intervalo', 'Cada cierta cantidad de días') + op('regularTipo', 'mes', 'El mismo día del mes hebreo') + (resp.regularTipo === 'mes' ? num('regularDiaMes', 'Día del mes hebreo', 30) : num('regularDias', 'Cada cuántos días (contando el de inicio)', 90)) : '')],
    ['¿Tomás pastillas anticonceptivas?', 'Así la app muestra o esconde esas opciones. Para tomarlas es necesario tener permiso de un Rav.', op('pastillas', 'no', 'No') + op('pastillas', 'si', 'Sí')],
    ['¿En qué ciudad estás?', 'Se usa para los horarios de la puesta del sol.', `<label>Ciudad<select data-resp="ciudad">${opts(Object.entries(M.CIUDADES).map(([n, c]) => [n, `${n}, ${c[3]}`]), resp.ciudad || S.perfil.ciudad)}</select></label><small>Si no la cambiás, la app usa la ubicación de tu teléfono.</small>`]
  ];
  const [titulo, sub, cuerpo] = pasos_[paso];
  return `<div class="bienvenida"><div class="barra">${pasos_.map((_, i) => `<i class="${i <= paso ? 'on' : ''}"></i>`).join('')}</div>
  <h1>${titulo}</h1><p class="muted">${sub}</p>${cuerpo}<p class="err" style="color:var(--c-periodo)"></p>
  <button class="pri ancho" data-a="pasoSig">${paso === pasos_.length - 1 ? 'Empezar' : 'Continuar'}</button>${paso ? '<button class="link" data-a="pasoAnt">‹ Volver</button>' : ''}
  <p class="rav-nota">Si tenés dudas, consultá con tu Rav.</p></div>`;
}
function terminarBienvenida() {
  Object.assign(S.criterios, { haflaga: 'dias' }, M.PERFILES[resp.perfil].cambios, { perfil: resp.perfil, seguimiento: resp.seguimiento, regularTipo: resp.regularTipo, regularDias: +resp.regularDias, regularDiaMes: +resp.regularDiaMes });
  S.anti.elegido = true; S.perfil.anticonc = resp.pastillas === 'si';
  if (resp.ciudad && resp.ciudad !== S.perfil.ciudad) { S.perfil.ciudad = resp.ciudad; S.perfil.ubicAuto = false; }
  S.bienvenida = true; resp = null; paso = 0; vista = 'inicio'; vistas = []; guardar(); pasos = []; pintar(); scrollTo(0, 0); setTimeout(preguntarAvisos, 600);
}
document.addEventListener('input', e => { const k = e.target.dataset?.resp; if (k && resp) resp[k] = e.target.value; });
function pintar() {
  document.body.classList.toggle('con-he', !!S.perfil.mostrarHe);
  if (falta()) { $('#app').innerHTML = vBienvenida(); return; }
  $('#app').innerHTML = `<header><div class="row nowrap">${vista !== 'inicio' ? '<button data-a="volver" aria-label="Volver">‹ Volver</button>' : ''}<div class="brand">Luach</div></div>${pasos.length ? '<button data-a="deshacer" aria-label="Deshacer">↩ Deshacer</button>' : ''}<div class="row nowrap">${campana()}${demo ? '<button data-a="ir" data-v="ajustes"><small>Demo</small></button>' : '<button data-a="bloquear" aria-label="Bloquear">🔒</button>'}</div></header><nav>${NAV.map(([k, i, t]) => `<button class="${vista === k || (k === 'mas' && enMas(vista)) ? 'on' : ''}" data-a="ir" data-v="${k}"><b>${i}</b>${t}</button>`).join('')}</nav><main>${VISTAS[vista]()}<p class="rav-nota">Ante cualquier duda, consultá siempre con tu Rav.</p></main>`;
}

/* ---------- hojas y formularios ---------- */
const cerrar = () => { $('#modal').innerHTML = ''; };
function hoja(html, onSubmit) {
  $('#modal').innerHTML = `<div class="back"><div class="sheet" role="dialog" aria-modal="true"><div style="text-align:right"><button data-a="cerrar">Cerrar ✕</button></div>${html}</div></div>`;
  const f = $('#modal form'); if (f) f.onsubmit = async ev => { ev.preventDefault(); const d = Object.fromEntries(new FormData(f)); const s0 = S, antes = S && foto(); const err = await onSubmit(d); if (err) { f.querySelector('.err').textContent = err; return; } cerrar(); if (!S) return; guardar(); pintar(); if (S === s0) { const c = cambios(antes); if (c) hoja(c); } };
}
const form = (titulo, campos, extra = '') => `<h2 style="margin-top:4px">${titulo}</h2><form>${campos}<p class="err" style="color:var(--c-periodo)"></p><div class="row"><button class="pri">Guardar</button>${extra}</div></form>`;
const campo = (n, t, v = '', type = 'date', req = true) => `<label>${t}<input name="${n}" type="${type}" value="${esc(v)}" ${req ? 'required' : ''}></label>`;
const area = (n, t, v = '') => `<label>${t}<textarea name="${n}" rows="2">${esc(v)}</textarea></label>`;
const lista = (n, t, l, v) => `<label>${t}<select name="${n}">${opts(l, v)}</select></label>`;
function confirmar(msg, si, nota = 'Si te equivocás, podés volver atrás con ↩ Deshacer.') {
  hoja(`<h2>${msg}</h2><p>${nota}</p><form><p class="err"></p><button class="pri">Sí, continuar</button></form>`, () => { si(); });
}

function formPeriodo(id, fecha) {
  const x = S.periodos.find(p => p.id === id) || { inicio: fecha || hoyCivil(), hora: horaAhora(), parte: '', fin: '', notas: '' };
  hoja(form(id ? 'Editar período' : 'Nuevo período', campo('inicio', 'Fecha de inicio (gregoriana)', x.inicio) + campo('hora', 'Hora de inicio', x.hora, 'time') +
    lista('parte', 'Oná', [['', 'Automática según puesta y salida del sol'], ['dia', 'De día — עונת יום'], ['noche', 'De noche (ya es la fecha hebrea siguiente) — עונת לילה']], x.parte) + '<div class="warn" id="prev"></div>' +
    campo('fin', 'Fecha de finalización (opcional)', x.fin, 'date', false) + area('notas', 'Notas (opcional)', x.notas), id ? `<button type="button" data-a="borrarPeriodo" data-v="${id}">Eliminar</button>` : ''), d => {
    if (M.rd(d.inicio) > hoy()) return 'El inicio no puede ser una fecha futura.';
    if (d.fin && d.fin < d.inicio) return 'La finalización es anterior al inicio.';
    const o = calcOna(d);
    if (S.periodos.some(p => p.id !== id && Math.abs(p.dia - o.dia) < 5)) return 'Ya hay un período a menos de 5 días. Editá ese registro; si hubo un nuevo sangrado, consultá.';
    const n = { id: id || uid(), inicio: d.inicio, hora: d.hora, parte: o.parte, dia: o.dia, fin: d.fin, notas: d.notas };
    S.periodos = S.periodos.filter(p => p.id !== n.id).concat(n); cur = d.inicio.slice(0, 7); fichaId = n.id; vista = 'ficha';
  });
  const f = $('#modal form'), prev = () => { const d = Object.fromEntries(new FormData(f)); if (!d.inicio || !d.hora) return; const o = calcOna(d), z = M.zmanim(d.inicio, S.perfil.ciudad);
    $('#prev').innerHTML = `Fecha hebrea: <b>${fhe(o.dia)}</b>${o.dia > M.rd(d.inicio) ? '<br><b>Como fue de noche, ya cuenta el día hebreo siguiente.</b>' : ''}<br>${onaTxt(o.parte)}<br><small>Sol ese día: ${z.netz} – ${z.shkia}. Cerca de la salida o puesta del sol, consultá.</small>`; };
  f.oninput = prev; prev();
}
function calcOna(d) {
  if (!d.parte) return M.onaDe(d.inicio, d.hora, S.perfil.ciudad);
  return { parte: d.parte, dia: M.rd(d.inicio) + (d.parte === 'noche' && d.hora >= M.zmanim(d.inicio, S.perfil.ciudad).netz ? 1 : 0) };
}
function formHefsek() {
  const p = periodoFicha(), nuevaF = M.iso(Math.max(Math.min(hoy(), p.dia + 20), p.dia + S.criterios.minDias - 1)), x = purifDe(p.id) || { fecha: nuevaF, hora: antesShkia(M.rd(nuevaF)), resultado: 'limpio', notas: '' };
  const d4 = M.iso(p.dia + 3), d5 = M.iso(p.dia + 4);
  hoja(form('Hefsek Tahará — ' + he('הפסק טהרה'), lista('dia', '¿Cuándo lo realizaste?', [['otra', 'Otra fecha (la indico abajo)'], [d4, `Cuarto día (${fg(p.dia + 3)})`], [d5, `Quinto día (${fg(p.dia + 4)})`]], [d4, d5].includes(x.fecha) ? x.fecha : 'otra') +
    campo('fecha', 'Fecha', x.fecha) + campo('hora', 'Hora', x.hora, 'time') + '<small id="shk"></small><div class="warn">Se hace a partir del día ' + S.criterios.minDias + '. Recordá el Moj Dajuk.</div><label class="chk"><input type="checkbox" name="moj" ' + (x.moj ? 'checked' : '') + '>Coloqué el Moj Dajuk</label>' + lista('resultado', 'Resultado', [['limpio', 'Limpio'], ['duda', 'Con duda — a consultar'], ['no', 'No limpio']], x.resultado) + area('notas', 'Notas', x.notas)), d => {
    if (d.fecha > hoyCivil()) return 'El Hefsek se registra una vez realizado.';
    if (M.rd(d.fecha) < p.dia) return 'La fecha es anterior al inicio del período.';
    const prev = purifDe(p.id), igual = prev && prev.fecha === d.fecha;
    S.purif = S.purif.filter(h => h.periodoId !== p.id).concat({ id: prev?.id || uid(), periodoId: p.id, fecha: d.fecha, hora: d.hora, resultado: d.resultado, notas: d.notas, moj: !!d.moj, bedikot: igual ? prev.bedikot : {}, mikveHecha: igual ? prev.mikveHecha : false });
  });
  const s = $('#modal select[name=dia]'); const f = $('#modal input[name=fecha]'), h = $('#modal input[name=hora]'); let tocada = !!purifDe(p.id);
  const ajustarHora = () => { if (!f.value) return; const n = M.rd(f.value); if (!tocada) h.value = antesShkia(n); $('#shk').textContent = `Shekiá ese día: ${M.zmanim(f.value, S.perfil.ciudad).shkia}. Se sugiere media hora antes (${antesShkia(n)}); poné la hora en que lo hiciste.`; };
  h.oninput = () => { tocada = true; }; f.onchange = ajustarHora; s.onchange = () => { if (s.value !== 'otra') { f.value = s.value; ajustarHora(); } }; ajustarHora();
}
function fichaDia(d) {
  sel = d; const ev = eventos(d, d), z = M.zmanim(M.iso(d), S.perfil.ciudad), za = M.zmanim(M.iso(d - 1), S.perfil.ciudad);
  const bloque = (parte, titulo, horas) => { const l = ev.filter(e => e.parte === parte); return `<div class="card ${parte === 'noche' ? 'noct' : ''}"><h3>${titulo}</h3><small>${horas}</small>${l.map(e => `<div class="item"><i class="dot" style="background:var(--c-${e.cat})"></i><div><b>${e.es}</b> ${he(e.he)}<br>${KIND[e.kind]}${e.vest ? `<details><summary>¿Cómo se calculó?</summary>${e.vest.regla}<br>${e.vest.datos}<br>${e.vest.criterio}</details>` : ''}</div></div>`).join('') || '<p class="muted">Sin anotaciones.</p>'}</div>`; };
  hoja(`<div class="row between nowrap"><button data-a="dia" data-v="${d - 1}">‹ Día anterior</button><button data-a="dia" data-v="${d + 1}">Siguiente ›</button></div><h2 style="margin-top:8px">${fg(d)}</h2><p>${fhe(d)}</p>
  ${d <= hoy() ? `<p><button class="pri ancho" data-a="periodoEn" data-v="${M.iso(d)}">Registrar período en este día</button></p>` : ''}
  ${bloque('noche', bi('Oná nocturna', 'עונת לילה'), `Desde la puesta del ${fg(d - 1)} (${za.shkia}; estrellas ${za.tzeit}) hasta la salida del sol (${z.netz}).`)}
  ${bloque('dia', bi('Oná diurna', 'עונת יום'), `Salida del sol ${z.netz} · puesta ${z.shkia} · salida de las estrellas ${z.tzeit}.`)}
  <small>Desde las ${z.shkia} comienza ${fhe(d + 1)}.</small>`);
}
function formViaje(id) {
  const v = S.viajes.find(x => x.id === id) || { destino: '', salida: M.iso(hoy() + 14), regreso: M.iso(hoy() + 21) };
  hoja(form(id ? 'Editar viaje' : 'Nuevo viaje', campo('destino', 'Destino', v.destino, 'text') + campo('salida', 'Fecha de salida', v.salida) + campo('regreso', 'Fecha de regreso', v.regreso) + '<small>La duración se calcula sola.</small>'), d => {
    if (d.regreso < d.salida) return 'El regreso es anterior a la salida.';
    if (M.rd(d.regreso) - M.rd(d.salida) > 120) return 'Máximo 120 días.';
    const n = { id: id || uid(), ...d }; S.viajes = S.viajes.filter(x => x.id !== n.id).concat(n); viajeSel = n.id;
  });
}
function formNoche(x, fecha) {
  x = x || S.intimidad.find(z => z.fecha === fecha) || { fecha: fecha || hoyCivil(), notas: '' };
  hoja(form('Registro personal', campo('fecha', 'Noche del', x.fecha) + area('notas', 'Notas (opcional)', x.notas), x.id ? `<button type="button" data-a="borrarNoche" data-v="${x.id}">Eliminar</button>` : ''), d => {
    S.intimidad = S.intimidad.filter(z => z.id !== x.id && z.fecha !== d.fecha).concat({ id: x.id || uid(), ...d });
  });
}

/* ---------- acciones ---------- */
const A = {
  bioQuitar: () => { Almacen.bioQuitar(); pintar(); },
  bioActivar: () => hoja(form('Activar Face ID', campo('p', 'Confirmá tu contraseña', '', 'password')), async d => {
    try { const r = await Almacen.bioActivar(d.p); if (r === 'confirmar') setTimeout(() => hoja('<h2>Último paso</h2><p>Confirmá una vez con Face ID.</p><button class="pri" data-a="bioConfirmar">Confirmar con Face ID</button>'), 0); }
    catch (e) { return e.name === 'OperationError' ? 'Contraseña incorrecta.' : 'No se pudo activar Face ID en este teléfono. Seguís entrando con tu contraseña.'; } }),
  bioConfirmar: async () => { try { await Almacen.bioConfirmar(); cerrar(); pintar(); } catch (e) { hoja('<p>No se pudo activar Face ID. Seguís entrando con tu contraseña.</p>'); } },
  cerrar, ir: v => { cerrar(); if (vista === 'registro') privado = false; if (v !== vista) { vistas.push(vista); history.pushState({}, ''); } vista = v; pintar(); scrollTo(0, 0); },
  nav: v => { const { y, m } = mesInfo(cur), d = new Date(y, m - 1 + +v, 1); cur = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; pintar(); },
  anio: v => { cur = `${+cur.slice(0, 4) + +v}${cur.slice(4)}`; pintar(); }, sem: v => { sel += +v; pintar(); },
  modo: v => { modoCal = v; pintar(); }, mesDe: v => { cur = v; modoCal = 'mes'; pintar(); },
  dia: v => fichaDia(+v), nuevoPeriodo: () => formPeriodo(), editPeriodo: id => formPeriodo(id),
  borrarPeriodo: id => confirmar('¿Eliminar este período y su conteo?', () => { fichaId = null; S.periodos = S.periodos.filter(p => p.id !== id); S.purif = S.purif.filter(h => h.periodoId !== id); }),
  hefsek: formHefsek,
  abrirFicha: () => { fichaId = null; A.ir('ficha'); }, ficha: id => { fichaId = id; A.ir('ficha'); }, pasar: v => { const l = periodos(); fichaId = l[l.findIndex(x => x.id === periodoFicha().id) + +v].id; pintar(); },
  manualHaflaga: () => { const p = periodoFicha(); hoja(form('Onat Haflagá', campo('haflagaManual', 'Fecha que te corresponde', p.haflagaManual, 'date', false)), d => { p.haflagaManual = d.haflagaManual; }); },
  editAnti: () => { const a = S.anti; hoja(form('Mi blíster', campo('nombre', 'Nombre de las pastillas', a.nombre, 'text', false) + lista('tipo', 'Tipo', [['combinada', 'Combinada (estrógeno y progestágeno)'], ['progestina', 'Solo progestágeno'], ['otro', 'Otro / no sé']], a.tipo) + campo('activos', 'Comprimidos activos', a.activos, 'number') + campo('pausa', 'Placebo o días de descanso', a.pausa, 'number') + campo('inicio', 'Fecha de inicio del blíster', a.inicio || hoyCivil()) + campo('hora', 'Hora de toma', a.hora, 'time') + campo('desfase', 'Sangrado: cuántos días después de la última activa (según tu experiencia)', a.desfase, 'number')), d => {
    if (+d.activos < 1 || +d.activos > 120 || +d.pausa < 0 || +d.pausa > 14 || +d.desfase < 1 || +d.desfase > 10) return 'Revisá los números ingresados.'; Object.assign(a, d, { plan: null, elegido: true, ajustes: d.inicio === a.inicio && d.activos == a.activos ? a.ajustes : {}, deshacer: null }); plan_ = null; }); },
  toma: k => { const v = S.anti.tomas[k]; if (!v) S.anti.tomas[k] = true; else if (v === true) S.anti.tomas[k] = 'olv'; else delete S.anti.tomas[k]; guardar(); pintar(); },
  pastillas: v => { S.anti.elegido = true; S.perfil.anticonc = v === 'si'; if (v !== 'si') S.anti.plan = null; plan_ = null; guardar(); if (v === 'si' && !S.anti.inicio) { vista = 'anti'; pintar(); return A.editAnti(); } pintar(); },
  tomaHoy: () => { const k = M.iso(hoy()); if (S.anti.tomas[k] === true) delete S.anti.tomas[k]; else S.anti.tomas[k] = true; guardar(); pintar(); },
  pastilla: d => fichaPastilla(+d),
  marcar: v => { const [d, val] = v.split('|'), k = M.iso(+d); if (val) S.anti.tomas[k] = val === 'si' ? true : 'olv'; else delete S.anti.tomas[k]; guardar(); cerrar(); pintar(); },
  masmenos: n => ajustar(ajustables().x.activos + +n), sinAjuste: () => ajustar(Number(S.anti.activos)), hastaAca: n => { cerrar(); ajustar(+n, actual().b.i); },
  elegirMes: i => { bSel = +i; pintar(); }, irAjuste: () => { bSel = null; A.ir('anti'); $('#ajuste')?.scrollIntoView(); },
  empiezoHoy: () => { S.anti.inicio = M.iso(hoy()); guardar(); pintar(); },
  guardarPlan: () => { const a = S.anti; a.deshacer = { ...a.ajustes }; a.ajustes = ajustesPlan(); a.plan = null; guardar(); calcularPlan(plan_.desde, plan_.hasta, plan_.margen); pintar(); $('#plan').scrollIntoView(); hoja('<h2>Plan guardado</h2><p>Tu blíster y tu calendario ya muestran el cambio.</p>'); },
  planModo: v => { elegirModo(v); pintar(); },
  planOpcion: i => { const o = visibles()[+i]; plan_.sel = +i; plan_.cambios = { ...o.cambios }; pintar(); },
  planPaso: v => { const [k, n] = v.split(':').map(Number); plan_.cambios[k] = (plan_.cambios[k] || 0) + n; pintar(); },
  quitarPlan: () => { S.anti.ajustes = S.anti.deshacer || {}; S.anti.deshacer = null; plan_ = null; guardar(); pintar(); },
  planViaje: id => { const v = S.viajes.find(x => x.id === id); calcularPlan(v.salida, v.regreso, 2); pintar(); $('#plan')?.scrollIntoView(); },
  ubicar: () => ubicar(true),
 borrarHefsek: () => confirmar('¿Anular este conteo y sus bedikot?', () => { S.purif = S.purif.filter(h => h.periodoId !== periodoFicha().id); }),
  bedika: v => { const [n, k] = v.split('|'), hf = purifDe(periodoFicha().id), x = hf.bedikot[n]?.[k] || { estado: 'pendiente', res: '' };
    if (planDe(hf).limpios[n - 1].dia > hoy()) return hoja('<p>Ese día todavía no llegó.</p>');
    hoja(form(`Bediká ${k === 'm' ? 'de la mañana' : 'de la tarde'} · día ${n}`, lista('estado', 'Estado', [['hecha', 'Realizada'], ['pendiente', 'Pendiente'], ['omitida', 'Omitida']], x.estado) + lista('res', 'Resultado', [['', 'Sin anotar'], ['limpio', 'Limpia'], ['consulta', 'Dudosa o con sangre — consultar']], x.res) + '<small>Ante una duda o una omisión, consultá si el conteo sigue siendo válido. La app no lo decide.</small>'), d => {
      (hf.bedikot[n] ||= {})[k] = { estado: d.estado, res: d.estado === 'hecha' ? d.res : '' }; }); },
  obs: n => { const hf = purifDe(periodoFicha().id); hoja(form('Observaciones · día ' + n, area('obs', 'Observaciones', hf.bedikot[n]?.obs)), d => { (hf.bedikot[n] ||= {}).obs = d.obs; }); },
  mikveHecha: () => { const hf = purifDe(periodoFicha().id), pl = planDe(hf); if (!hf.mikveHecha && M.rd(pl.mikve.fechaCivil) > hoy()) return hoja('<p>La noche de inmersión todavía no llegó.</p>'); hf.mikveHecha = !hf.mikveHecha; guardar(); pintar(); },
  mikveEdit: () => { const hf = purifDe(periodoFicha().id); hoja(form('Noche de mikve', campo('mikveHora', 'Hora elegida', hf.mikveHora, 'time', false) + area('mikveNotas', 'Notas', hf.mikveNotas)), d => {
    const t = planDe(hf).mikve.tzeit; if (d.mikveHora && d.mikveHora < t && d.mikveHora > '12:00') return `Es antes de la salida de las estrellas (${t}). Consultá antes de adelantar.`; Object.assign(hf, d); }); },
  cumpl: v => { const [id, k] = v.split('|'); (S.cumpl[id] ||= {})[k] = !S.cumpl[id][k]; guardar(); pintar(); },
  nuevoViaje: () => formViaje(), editViaje: formViaje, verViaje: id => { viajeSel = id; pintar(); }, borrarViaje: id => confirmar('¿Eliminar este viaje?', () => { S.viajes = S.viajes.filter(x => x.id !== id); }),
  revelar: () => { if (demo) { privado = true; return pintar(); } hoja(form('Confirmá tu contraseña', campo('p', 'Contraseña', '', 'password')), async d => { try { await Almacen.abrir(d.p); privado = true; } catch (e) { return 'Contraseña incorrecta.'; } }); },
  ocultar: () => { privado = false; pintar(); }, nuevaNoche: f => formNoche(null, f), editNoche: id => formNoche(S.intimidad.find(x => x.id === id)), borrarNoche: id => confirmar('¿Eliminar este registro?', () => { S.intimidad = S.intimidad.filter(x => x.id !== id); }),
  crearCuenta: () => { if (Almacen.hayCuenta()) return hoja('<p>Ya hay una cuenta en este dispositivo. Ingresá a ella, o borrala desde adentro.</p>');
    hoja(form('Crear mi cuenta', campo('nombre', 'Nombre', '', 'text') + campo('p1', 'Contraseña (mínimo 8 caracteres)', '', 'password') + campo('p2', 'Repetir contraseña', '', 'password') + '<div class="warn">Los datos quedan solo en este celular. Al crear la cuenta te damos un código para recuperar la contraseña.</div>'), async d => {
      if (d.p1.length < 8) return 'Usá al menos 8 caracteres.'; if (d.p1 !== d.p2) return 'Las contraseñas no coinciden.';
      const n = nuevoEstado(); n.perfil.nombre = d.nombre;
      let codigo; try { codigo = await Almacen.crear(d.p1, n); } catch (e) { return 'Este navegador no permite cifrar. No se creó la cuenta.'; }
      S = n; demo = false; vista = 'inicio'; paso = 0; resp = null; iniciarUI(); navigator.storage?.persist?.(); setTimeout(() => mostrarCodigo(codigo, bioPosible), 0); }); },
  nuevoCodigo: () => hoja(form('Código de recuperación', campo('p', 'Confirmá tu contraseña', '', 'password')), async d => { try { const c = await Almacen.nuevoCodigo(d.p); setTimeout(() => mostrarCodigo(c), 0); } catch (e) { return 'Contraseña incorrecta.'; } }),
  ofrecerBio: () => hoja('<h2>¿Querés entrar con Face ID?</h2><p>Es más rápido. La contraseña queda como respaldo.</p><div class="row"><button class="pri" data-a="bioActivar">Activar</button><button data-a="cerrar">Ahora no</button></div>'),
  volver: () => { cerrar(); if (vista === 'registro') privado = false; vista = vistas.pop() || 'inicio'; pintar(); scrollTo(0, 0); },
  deshacer: () => { if (!pasos.length) return; cerrar(); const { push, preguntado } = S; S = Object.assign(JSON.parse(pasos.pop()), { push, preguntado }); ultimaFoto = JSON.stringify(S); Almacen.guardar(S); plan_ = null; fichaId = null; registrarGPS(); pintar(); },
  rav: formRav,
  elegir: v => { const [k, x] = v.split('|'); resp[k] = x; pintar(); },
  pasoAnt: () => { paso--; pintar(); },
  pasoSig: () => { if (paso === 1 && resp.seguimiento === 'regular') { const mes = resp.regularTipo === 'mes', n = +(mes ? resp.regularDiaMes : resp.regularDias); if (!Number.isInteger(n) || n < 1 || n > (mes ? 30 : 90)) { $('.bienvenida .err').textContent = 'Revisá el número.'; return; } } if (paso < 3) { paso++; pintar(); scrollTo(0, 0); } else terminarBienvenida(); },
  campana: () => {
    if (demo) return hoja('<p>Las notificaciones se activan desde tu cuenta, no en la demostración.</p>');
    if (!hayPush()) return hoja('<p>Para activarlas, instalá la app en la pantalla de inicio y abrila desde el ícono (en iPhone, iOS 16.4 o más nuevo).</p>');
    if (!avisosActivos()) return A.pushActivar();
    hoja('<h2>Notificaciones activadas</h2><div class="row"><button class="pri" data-a="pushQuitar">Desactivar</button><button data-a="pushProbar">Enviar una de prueba</button></div>');
  },
  pushActivar: async () => {
    cerrar();
    try {
      if (await Notification.requestPermission() !== 'granted') return hoja('<p>No diste permiso. Podés activarlo en los ajustes del celular, en las notificaciones de Luach.</p>');
      const reg = await navigator.serviceWorker.ready;
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(CLAVE_AVISOS.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
      S.push = true; S.preguntado = true; guardar(); pintar(); hoja('<h2>Listo</h2><p>Las notificaciones quedaron activadas.</p><button class="pri" data-a="pushProbar">Enviar una de prueba</button>');
    } catch (e) { hoja('<p>No se pudieron activar. Revisá la conexión y probá de nuevo.</p>'); }
  },
  pushProbar: async () => { try { const x = await suscripcion(), r = await llamar('/probar', { sub: x.endpoint }); hoja(r.ok ? '<p>Enviada. Te tiene que llegar en unos segundos.</p>' : '<p>No se pudo enviar. Desactivá y volvé a activar las notificaciones.</p>'); } catch (e) { hoja('<p>No se pudo enviar. Revisá la conexión.</p>'); } },
  pushQuitar: async () => { cerrar(); S.push = false; guardar(); pintar(); await quitarAvisos(); },
  periodoEn: f => { cerrar(); formPeriodo(undefined, f); },
  bloquear: () => { Almacen.cerrar(); pantallaClave(); },
  resetDemo: () => { Almacen.borrarDemo(); datosDemo(); guardar(); pintar(); },
  copia: () => { const t = Almacen.copiaCifrada(); hoja(`<h2>Respaldo cifrado</h2><p class="muted">Solo se abre con tu contraseña.</p><textarea rows="6" readonly>${esc(t)}</textarea><p><button class="pri" id="cp">Copiar</button></p>`); $('#cp').onclick = () => navigator.clipboard.writeText(t).then(() => $('#cp').textContent = 'Copiado ✓').catch(() => { $('#modal textarea').select(); $('#cp').textContent = 'Seleccionado: copialo manualmente'; }); },
  restaurar: () => hoja(form('Restaurar respaldo', area('t', 'Pegá aquí el respaldo (reemplaza la cuenta de este dispositivo)')), d => { try { Almacen.restaurar(d.t.trim()); } catch (e) { return 'El texto no es un respaldo válido.'; } setTimeout(pantallaClave); }),
  borrarCuenta: () => confirmar('¿Borrar tu cuenta y todos los datos?', () => { if (S.push) quitarAvisos(); Almacen.borrarCuenta(); setTimeout(arrancar); }, 'Esta acción no se puede deshacer.')
};
document.addEventListener('click', e => {
  if (e.target.classList.contains('back')) return cerrar();
  const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset.v);
});
document.addEventListener('submit', e => {
  const f = e.target.dataset.f; if (!f) return; e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)), on = n => !!d[n], antes = foto();
  if (f === 'plan') { calcularPlan(d.desde, d.hasta, +d.margen); pintar(); return $('.modos, #plan form ~ .warn')?.scrollIntoView(); }
  if (f === 'perfil') { if (d.nac && d.nac !== S.perfil.nac && d.nacHe === S.perfil.nacHe) d.nacHe = M.hd(M.rd(d.nac)).renderGematriya(); Object.assign(S.perfil, d, { anticonc: d.anticonc === 'si', mostrarHe: on('mostrarHe'), ubicAuto: on('ubicAuto') }); S.anti.elegido = true; if (S.perfil.ubicAuto) setTimeout(() => ubicar(false)); }
  if (f === 'criterios') {
    const cambioPerfil = d.perfil !== S.criterios.perfil;
    Object.assign(S.criterios, d, { minDias: +d.minDias, tzeitGrados: +d.tzeitGrados || 8.5, beinonit: '30', beinonit24: false, orZarua: on('orZarua'), bedikaVeset: on('bedikaVeset') });
    if (cambioPerfil) Object.assign(S.criterios, M.PERFILES[d.perfil].cambios);
    Object.assign(S.criterios, { regularDias: Math.min(90, Math.max(15, +d.regularDias || 28)), regularDiaMes: Math.min(30, Math.max(1, +d.regularDiaMes || 1)) });
  }
  if (f === 'recs') RECS.forEach(([id]) => { if (('h_' + id) in d) S.recordatorios[id] = { on: on('on_' + id), hora: d['h_' + id] }; });
  guardar(); pintar(); scrollTo(0, 0); hoja(cambios(antes) || '<h2>Guardado ✓</h2>');
});

function registrarGPS() { const g = S.perfil.gps; if (g) M.CIUDADES['Mi ubicación'] = [g.lat, g.lng, g.tz, 'actual', g.tz === 'Asia/Jerusalem']; }
function ubicar(avisar) {
  if (!S || !S.perfil.ubicAuto) { if (avisar) hoja('<p>Activá «Usar mi ubicación actual» y guardá el perfil.</p>'); return; }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, estado = S;
  const porZona = () => {
    if (S !== estado) return;
    ubicEstado = 'zona';
    const actual = M.CIUDADES[S.perfil.ciudad];
    if (S.perfil.ciudad === 'Mi ubicación' || actual?.[2] !== tz) { const c = Object.entries(M.CIUDADES).find(([n, v]) => v[2] === tz && n !== 'Mi ubicación'); if (c) { S.perfil.ciudad = c[0]; guardar(); pintar(); } }
    if (avisar) hoja(`<h2>No pude leer tu GPS</h2><p>No diste permiso o el celular no lo permite. Uso la zona horaria del teléfono (${esc(tz)}): <b>${esc(S.perfil.ciudad)}</b>. Los horarios son aproximados.</p>`);
  };
  if (!navigator.geolocation) return porZona();
  navigator.geolocation.getCurrentPosition(pos => {
    if (S !== estado) return;
    S.perfil.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude, tz }; registrarGPS(); S.perfil.ciudad = 'Mi ubicación'; ubicEstado = 'gps'; guardar(); pintar();
  }, porZona, { timeout: 8000, maximumAge: 600000 });
}
function iniciarUI() { setTimeout(sincronizarAvisos, 200); setTimeout(preguntarAvisos, 900); const n = nuevoEstado(); S.anti = { ...n.anti, ...S.anti }; if ((S.v || 1) < 3) { S.perfil.mostrarHe = false; S.perfil.ubicAuto = true; S.anti.elegido = !!S.perfil.anticonc; S.v = 3; } registrarGPS(); for (const k of Object.keys(S.anti.ajustes || {})) if (k.includes('-')) { const n = Math.max(0, Math.round((M.rd(k) - M.rd(S.anti.inicio)) / (+S.anti.activos + +S.anti.pausa))); S.anti.ajustes[n] = S.anti.ajustes[k]; delete S.anti.ajustes[k]; } bSel = null; setTimeout(() => ubicar(false), 50); S.criterios = { ...n.criterios, ...S.criterios }; Object.assign(S.criterios, { beinonit: '30', beinonit24: false }); if (+S.criterios.minDias < 4) S.criterios.minDias = 4;
  for (const [id] of RECS) S.recordatorios[id] ||= { on: true, hora: '' }; delete S.recordatorios.estimado; for (const x of Object.values(S.recordatorios)) if (x.hora === '18:00') x.hora = '';
  pasos = []; vistas = []; paso = 0; resp = null; ultimaFoto = JSON.stringify(S); fichaId = null; plan_ = null; cur = hoyCivil().slice(0, 7); sel = hoy(); privado = false; pintar(); }
/* Botón "atrás" del celular: cierra lo abierto o vuelve a la pantalla anterior. */
window.addEventListener('popstate', () => { if ($('#modal').innerHTML) return cerrar(); if (S && vistas.length) A.volver(); });
document.addEventListener('change', e => { if (!['seguimiento', 'regularTipo'].includes(e.target.name)) return; const f = e.target.form; $('#solo-regular').hidden = f.seguimiento.value !== 'regular'; $('#por-intervalo').hidden = f.regularTipo.value !== 'intervalo'; $('#por-mes').hidden = f.regularTipo.value !== 'mes'; });
const logo = () => `<img class="logo" src="icon-192.png" alt=""><div class="brand grande">Luach</div>`;
function pantallaClave() {
  S = null; cerrar();
  const bio = bioPosible && Almacen.bioActiva();
  $('#app').innerHTML = `<div class="card hero" style="max-width:380px;margin:6vh auto;text-align:center">${logo()}<p>Tus datos están protegidos.</p>
  ${bio ? '<p style="margin:18px 0"><button class="claro" id="conBio">Entrar con Face ID</button></p><p><small>o con tu contraseña</small></p>' : ''}
  <form id="clave"><label>Contraseña<input type="password" name="p" required></label><p class="err"></p><button class="${bio ? 'borde' : 'claro'}">Ingresar</button></form>${Almacen.hayCodigo() ? '<p><button class="borde" id="olvide" style="margin-top:12px">Olvidé mi contraseña</button></p>' : ''}<p><button class="borde" id="verDemo" style="margin-top:12px">Ver la demostración</button></p></div>`;
  const entrar = st => { S = st; demo = false; vista = 'inicio'; iniciarUI(); };
  $('#clave').onsubmit = async e => { e.preventDefault(); try { entrar(await Almacen.abrir(new FormData(e.target).get('p'))); } catch (x) { $('#clave .err').textContent = 'Contraseña incorrecta.'; } };
  if (bio) $('#conBio').onclick = async () => { try { entrar(await Almacen.bioAbrir()); } catch (x) { $('#clave .err').textContent = 'Face ID no funcionó. Ingresá con tu contraseña.'; } };
  $('#verDemo').onclick = abrirDemo;
  const o = $('#olvide'); if (o) o.onclick = () => hoja(form('Recuperar mi cuenta', campo('c', 'Código de recuperación', '', 'text') + campo('p1', 'Contraseña nueva (mínimo 8)', '', 'password') + campo('p2', 'Repetir contraseña nueva', '', 'password')), async d => {
    if (d.p1.length < 8) return 'Usá al menos 8 caracteres.'; if (d.p1 !== d.p2) return 'Las contraseñas no coinciden.';
    try { const r = await Almacen.recuperar(d.c, d.p1); entrar(r.estado); setTimeout(() => mostrarCodigo(r.codigo), 0); } catch (e) { return 'El código no es correcto.'; } });
}
function pantallaBienvenida() {
  S = null; cerrar();
  const puesta = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('#app').innerHTML = `<div class="portada">${logo()}<p class="lema">Tu calendario de pureza familiar,<br>privado y en tu celular.</p>
  <ul>${[['Tus fechas calculadas','Onot, Hefsek, siete días limpios y mikve'],['Recordatorios discretos','El aviso no muestra nada personal'],['Solo vos entrás','Con contraseña o Face ID']].map(([t, d]) => `<li><i></i><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ul>
  <button class="pri ancho" data-a="crearCuenta">Crear mi cuenta</button><button class="ancho" id="verDemo">Ver la demostración</button><button class="link" data-a="restaurar">Restaurar un respaldo</button></div>
  ${puesta ? '' : `<div class="card" style="max-width:420px;margin:0 auto 12px"><h3>Primero instalala</h3><p>${ios ? 'En <b>Safari</b> tocá <b>Compartir</b> y después <b>Agregar a inicio</b>.' : 'En <b>Chrome</b> abrí el menú <b>⋮</b> y tocá <b>Instalar app</b>.'} Abrila desde el ícono y recién ahí creá tu cuenta.</p>${window.instalarPendiente ? '<button class="pri ancho" id="instalar">Instalar</button>' : ''}</div>`}
  <div class="card" style="max-width:420px;margin:0 auto"><small>Lo que cargás no sale de este celular (si activás las notificaciones, se envían solo los horarios de aviso). La app organiza y calcula: no decide halajá ni da indicaciones médicas. <b>Ante cualquier duda, consultá siempre con tu Rav.</b></small></div>`;
  $('#verDemo').onclick = abrirDemo;
  const b = $('#instalar'); if (b) b.onclick = () => window.instalarPendiente.prompt();
}
function abrirDemo() { demo = true; vista = 'inicio'; S = Almacen.demo(); if (!S) { datosDemo(); guardar(); } iniciarUI(); }
async function arrancar() { bioPosible = await Almacen.bioDisponible(); Almacen.hayCuenta() ? pantallaClave() : pantallaBienvenida(); }
let oculto = 0;
document.addEventListener('visibilitychange', () => { if (!document.hidden && S) ubicar(false); if (document.hidden) oculto = Date.now(); else if (!demo && Almacen.abierta() && Date.now() - oculto > 5 * 60000) A.bloquear(); });
/* Ojito para ver u ocultar la contraseña en cualquier formulario. */
const OJO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/><path class="raya" d="M4 4l16 16"/></svg>';
new MutationObserver(() => document.querySelectorAll('input[type=password]:not([data-ojo])').forEach(input => {
  input.dataset.ojo = '1';
  const caja = document.createElement('span'), b = document.createElement('button');
  caja.className = 'clave'; b.type = 'button'; b.className = 'ojo'; b.innerHTML = OJO; b.setAttribute('aria-label', 'Ver contraseña');
  input.replaceWith(caja); caja.append(input, b);
  b.onclick = e => { e.preventDefault(); const ver = input.type === 'password'; input.type = ver ? 'text' : 'password'; b.classList.toggle('viendo', ver); b.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Ver contraseña'); };
})).observe(document.body, { childList: true, subtree: true });
arrancar();
})();
