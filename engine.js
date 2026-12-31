/* Motor de cálculo. Sin interfaz ni almacenamiento: recibe datos y criterios, devuelve fechas explicadas.
   Convención: un día hebreo se identifica con el número R.D. de su parte DIURNA.
   La oná nocturna de ese día comienza con la puesta del sol del día civil anterior. */
(function (root) {
  const H = root.Hebcal || require('@hebcal/core');
  const { HDate, Location, Zmanim } = H;

  const CIUDADES = {
    'Buenos Aires': [-34.6037, -58.3816, 'America/Argentina/Buenos_Aires', 'Argentina'],
    'Jerusalén': [31.778, 35.2354, 'Asia/Jerusalem', 'Israel', true],
    'Tel Aviv': [32.0853, 34.7818, 'Asia/Jerusalem', 'Israel', true],
    'Nueva York': [40.7128, -74.006, 'America/New_York', 'Estados Unidos'],
    'Miami': [25.7617, -80.1918, 'America/New_York', 'Estados Unidos'],
    'Ciudad de México': [19.4326, -99.1332, 'America/Mexico_City', 'México'],
    'Ciudad de Panamá': [8.9824, -79.5199, 'America/Panama', 'Panamá'],
    'Cancún': [21.1619, -86.8515, 'America/Cancun', 'México'],
    'Montevideo': [-34.9011, -56.1645, 'America/Montevideo', 'Uruguay'],
    'Santiago de Chile': [-33.4489, -70.6693, 'America/Santiago', 'Chile'],
    'San Pablo': [-23.5505, -46.6333, 'America/Sao_Paulo', 'Brasil'],
    'Madrid': [40.4168, -3.7038, 'Europe/Madrid', 'España'],
    'Londres': [51.5074, -0.1278, 'Europe/London', 'Reino Unido'],
    'París': [48.8566, 2.3522, 'Europe/Paris', 'Francia']
  };

  /* Los perfiles son PUNTOS DE PARTIDA editables, no dictámenes. */
  const CRITERIOS_BASE = {
    perfil: 'ashkenazi',
    minDias: 5,          // día mínimo para Hefsek Tahará
    beinonit: '30',      // '30' | '31' | '30y31'
    beinonit24: false,
    orZarua: false,
    dia30: 'consultar',  // 'consultar' | '29' | '1'
    haflaga: 'dias',     // 'dias' | 'manual'
    seguimiento: 'irregular', // 'irregular' | 'regular' (lo define la usuaria)
    regularTipo: 'intervalo', // 'intervalo' | 'mes'
    regularDias: 28,
    regularDiaMes: 1,
    bedikaVeset: true,
    tzeitGrados: 8.5,
    validadoPor: '',
    validadoFecha: ''
  };
  const PERFILES = {
    ashkenazi: { nombre: 'Ashkenazí', cambios: { minDias: 5 } },
    sefaradi: { nombre: 'Sefaradí', cambios: { minDias: 4 } },
    jabad: { nombre: 'Jabad', cambios: { minDias: 5, haflaga: 'manual' } },
    personal: { nombre: 'Personalizado (según mi Rav / asesora)', cambios: {} }
  };

  const pad = n => String(n).padStart(2, '0');
  const rd = iso => { const [y, m, d] = iso.split('-').map(Number); return new HDate(new Date(y, m - 1, d, 12)).abs(); };
  const greg = n => new HDate(n).greg();
  const iso = n => { const g = greg(n); return `${g.getFullYear()}-${pad(g.getMonth() + 1)}-${pad(g.getDate())}`; };
  const hd = n => new HDate(n);

  function lugar(ciudad) {
    const c = CIUDADES[ciudad] || CIUDADES['Buenos Aires'];
    return new Location(c[0], c[1], !!c[4], c[2], ciudad, '');
  }
  function zmanim(isoCivil, ciudad, grados) {
    const loc = lugar(ciudad);
    const z = new Zmanim(loc, greg(rd(isoCivil)), false);
    const f = d => (d && !isNaN(d)) ? new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: loc.getTzid() }).format(d) : null;
    return { netz: f(z.sunrise()), shkia: f(z.sunset()), tzeit: f(z.tzeit(grados || 8.5)) };
  }
  /* Fecha civil + hora local -> {día hebreo, oná} */
  function onaDe(isoCivil, hora, ciudad) {
    const z = zmanim(isoCivil, ciudad);
    const n = rd(isoCivil);
    if (hora >= z.shkia) return { dia: n + 1, parte: 'noche' };
    if (hora < z.netz) return { dia: n, parte: 'noche' };
    return { dia: n, parte: 'dia' };
  }
  const onaPrevia = (o) => o.parte === 'dia' ? { dia: o.dia, parte: 'noche' } : { dia: o.dia - 1, parte: 'dia' };

  function mesSiguiente(h) {
    const m = h.getMonth(), y = h.getFullYear();
    if (m === 6) return { m: 7, y: y + 1 };               // Elul -> Tishrei
    if (m === HDate.monthsInYear(y)) return { m: 1, y };  // Adar / Adar II -> Nisán
    return { m: m + 1, y };
  }

  const ordenar = ps => [...ps].sort((a, b) => a.dia - b.dia);

  const TIPOS = {
    haflaga: ['Onat HaFlagá', 'וסת הפלגה'],
    jodesh: ['Onat HaJodesh', 'וסת החודש'],
    beinonit: ['Onat Benonit', 'וסת הבינונית'],
    orzarua: ['Oná Or Zarúa', 'עונת אור זרוע']
  };

  /* Onot que corresponden al período p (con el anterior q, si existe). */
  function vestot(p, q, c) {
    const out = [], consultas = [];
    const add = (tipo, dia, parte, ex, sufijo) => out.push({
      id: `${tipo}-${dia}-${parte}-${p.id}${sufijo || ''}`, tipo, dia, parte, periodo: p.id, bedika: !!c.bedikaVeset && tipo !== 'orzarua', ...ex
    });
    const onaTxt = p.parte === 'dia' ? 'diurna' : 'nocturna';

    if (c.seguimiento === 'regular') {
      if (c.regularTipo === 'intervalo') {
        const k = Number(c.regularDias);
        add('haflaga', p.dia + k - 1, p.parte, { intervalo: k, regla: `Seguimiento regular configurado: cada ${k} días, contando el día de inicio como día 1.`, datos: `Último inicio: ${hd(p.dia).render('es')} (oná ${onaTxt}).`, criterio: 'Mujer regular, por intervalo (tu configuración).' });
      } else {
        const h0 = hd(p.dia), dm = Number(c.regularDiaMes);
        let m = h0.getMonth(), y = h0.getFullYear(), dia = null;
        if (h0.getDate() >= dm) { const s = mesSiguiente(h0); m = s.m; y = s.y; }
        if (dm <= HDate.daysInMonth(m, y)) dia = new HDate(dm, m, y).abs();
        if (dia) add('jodesh', dia, p.parte, { regla: `Seguimiento regular configurado: día ${dm} de cada mes hebreo.`, datos: `Último inicio: ${h0.render('es')} (oná ${onaTxt}).`, criterio: 'Mujer regular, por día del mes (tu configuración).' });
        else consultas.push(`El mes que corresponde no tiene día ${dm}. Cargá el criterio que te indicaron.`);
      }
      return cerrar();
    }

    if (!q) consultas.push('Onat HaFlagá: se necesitan dos períodos registrados para conocer el intervalo.');
    else if (c.haflaga === 'manual' && p.haflagaManual) add('haflaga', rd(p.haflagaManual), p.parte, { regla: 'Fecha cargada a mano.', datos: `Fecha ingresada: ${p.haflagaManual}.`, criterio: 'Método propio.' });
    else if (c.haflaga === 'manual') consultas.push('Onat HaFlagá: con tu método la fecha se carga a mano en la ficha.');
    else {
      const intervalo = p.dia - q.dia + 1;
      add('haflaga', p.dia + intervalo - 1, p.parte, {
        intervalo,
        regla: 'Se cuenta del inicio del período anterior al inicio del último, incluyendo ambos días hebreos, y se repite ese intervalo desde el último inicio.',
        datos: `Inicio anterior: ${hd(q.dia).render('es')}. Último inicio: ${hd(p.dia).render('es')} (oná ${onaTxt}). Intervalo: ${intervalo} días.`,
        criterio: 'Conteo inclusivo por días hebreos (práctica común).'
      });
    }

    const h = hd(p.dia), d = h.getDate(), sig = mesSiguiente(h);
    const largo = HDate.daysInMonth(sig.m, sig.y);
    const jod = (dia, criterio) => add('jodesh', dia, p.parte, {
      regla: 'Mismo día del mes hebreo siguiente, en la misma oná.',
      datos: `Último inicio: ${h.render('es')} (oná ${onaTxt}).`, criterio
    });
    if (d <= largo) jod(new HDate(d, sig.m, sig.y).abs(), 'Misma fecha del mes hebreo.');
    else if (c.dia30 === '29') jod(new HDate(29, sig.m, sig.y).abs(), 'El mes siguiente no tiene día 30: se configuró observar el 29.');
    else if (c.dia30 === '1') jod(new HDate(29, sig.m, sig.y).abs() + 1, 'El mes siguiente no tiene día 30: se configuró observar el 1 del mes posterior.');
    else consultas.push('Onat HaJodesh: el mes siguiente no tiene día 30. Elegí en Configuración qué fecha anotar.');

    const dias = c.beinonit === '30y31' ? [30, 31] : [Number(c.beinonit)];
    for (const k of dias) {
      const dia = p.dia + k - 1;
      const partes = c.beinonit24 ? ['noche', 'dia'] : [p.parte];
      for (const parte of partes) add('beinonit', dia, parte, {
        intervalo: k,
        regla: `Día ${k} contando el día de inicio como día 1${c.beinonit24 ? ', durante las 24 horas' : ', en la misma oná'}.`,
        datos: `Último inicio: ${h.render('es')} (oná ${onaTxt}).`,
        criterio: `Onat Benonit: día ${c.beinonit === '30y31' ? '30 y 31' : c.beinonit}.`
      });
    }

    return cerrar();

    function cerrar() {
    if (c.orZarua) for (const v of [...out]) {
      const o = onaPrevia(v);
      if (!out.some(x => x.dia === o.dia && x.parte === o.parte)) add('orzarua', o.dia, o.parte, {
        regla: `Oná anterior a ${TIPOS[v.tipo][0]}.`, datos: `${TIPOS[v.tipo][0]}: ${hd(v.dia).render('es')}.`,
        criterio: 'Costumbre Or Zarúa activada en Ajustes.'
      }, '-' + v.tipo);
    }
    out.sort((a, b) => a.dia - b.dia || (a.parte === 'noche' ? -1 : 1));
    return { vestot: out, consultas };
    }
  }

  /* Plan de purificación a partir de la fecha civil del Hefsek. */
  function purificacion(periodo, hefsek, ciudad, c) {
    const d = rd(hefsek.fecha);
    const diaFlujo = d - periodo.dia + 1;
    const z = zmanim(hefsek.fecha, ciudad);
    const avisos = [];
    if (diaFlujo < c.minDias) avisos.push(`Hefsek en el día ${diaFlujo}; tu referencia configurada es el día ${c.minDias}.`);
    if (hefsek.hora && hefsek.hora >= z.shkia) avisos.push(`La hora cargada es posterior a la puesta del sol (${z.shkia}).`);
    const limpios = [1, 2, 3, 4, 5, 6, 7].map(n => ({ n, dia: d + n }));
    const vispera = iso(d + 7);
    const mikve = { dia: d + 8, parte: 'noche', fechaCivil: vispera, tzeit: zmanim(vispera, ciudad, c.tzeitGrados).tzeit };
    const dow = greg(d + 7).getDay();
    if (dow === 5) avisos.push('La noche de mikve cae en viernes a la noche (Shabat).');
    return { diaFlujo, limpios, mikve, avisos, valido: hefsek.resultado === 'limpio' };
  }

  function estadisticas(periodos) {
    const p = ordenar(periodos);
    const int = p.slice(1).map((x, i) => rd(x.inicio) - rd(p[i].inicio));
    const dur = p.filter(x => x.fin).map(x => rd(x.fin) - rd(x.inicio) + 1);
    const prom = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length * 10) / 10 : null;
    const rec = int.slice(-6);
    return { intervalos: int, promCiclo: prom(rec), min: rec.length ? Math.min(...rec) : null, max: rec.length ? Math.max(...rec) : null, promDur: prom(dur) };
  }
  /* Estimación estadística (no halájica) de próximos períodos. */
  function estimados(periodos, hasta) {
    const p = ordenar(periodos), e = estadisticas(periodos);
    if (!p.length || !e.promCiclo) return [];
    const ult = rd(p[p.length - 1].inicio), paso = Math.round(e.promCiclo), dur = Math.round(e.promDur || 5);
    const margen = Math.max(1, Math.ceil((e.max - e.min) / 2)), out = [];
    for (let k = 1; k <= 24 && ult + k * paso - margen <= hasta; k++) out.push({ inicio: ult + k * paso, desde: ult + k * paso - margen, hasta: ult + k * paso + margen + dur - 1, k });
    return out;
  }

  /* Simulación de blísters: solo aritmética de calendario. desfase = días entre fin de activas y sangrado (ingresado por la usuaria). */
  function blisters(a, extra, k, cuantos, nuevoInicio) {
    const out = [];
    let d = rd(a.inicio);
    for (let i = 0; i < cuantos; i++) {
      if (nuevoInicio && i === k + 1) d = rd(nuevoInicio);
      const ajuste = Number(a.ajustes?.[i] || 0); // por número de blíster: no se pierde si se corren las fechas
      const activos = Math.max(1, Number(a.activos) + ajuste + (i === k ? Number(extra || 0) : 0)), pausa = Number(a.pausa);
      out.push({ i, ajuste, inicio: d, finActivas: d + activos - 1, sangrado: pausa ? d + activos + Number(a.desfase) - 1 : null, activos, pausa });
      d += activos + pausa;
    }
    return out;
  }
  /* Aritmética: menor cantidad de activas extra para que ningún sangrado estimado toque el rango [desde, hasta]. */
  function planificar(a, k0, desde, hasta, largo, hoy) {
    const base = blisters(a, 0, k0, 60);
    const toca = l => l.some(b => b.sangrado && b.sangrado <= hasta && b.sangrado + largo - 1 >= desde);
    if (!toca(blisters(a, 0, k0, 60))) return { necesario: false };
    for (let extra = 1; extra <= 63; extra++) for (let k = k0; k < k0 + 14; k++) if (!(base[k].finActivas < hoy) && !toca(blisters(a, extra, k, 60))) return { necesario: true, extra, k };
    return { necesario: true, extra: null };
  }
  /* Formas de dejar libre el rango sumando o sacando activas: en un blíster y, si así no se llega, repartido en dos.
     Nunca baja de `minimo` activas ni frena en el pasado. */
  function opciones(a, k0, desde, hasta, largo, hoy, minimo) {
    const base = blisters(a, 0, k0, 60), out = [];
    const probar = cambios => {
      const aj = { ...a.ajustes };
      for (const [k, n] of Object.entries(cambios)) { if (base[k].finActivas < hoy || (n < 0 && base[k].activos + n < minimo)) return false; aj[k] = Number(aj[k] || 0) + n; }
      const l = blisters({ ...a, ajustes: aj }, 0, 0, 60);
      if (Object.keys(cambios).some(k => l[k].finActivas < hoy) || l.some(b => b.sangrado && b.sangrado <= hasta && b.sangrado + largo - 1 >= desde)) return false;
      out.push({ cambios, total: Object.values(cambios).reduce((t, n) => t + n, 0), activos: Object.keys(cambios).map(k => l[k].activos) });
      return true;
    };
    for (const dir of [-1, 1]) {
      let hubo = false;
      for (let k = k0; k < k0 + 8; k++) for (let n = 1; n <= 63; n++) if (probar({ [k]: dir * n })) { hubo = true; break; }
      if (hubo) continue;
      for (let t = 2; t <= 28; t++) {
        for (let k = k0; k < k0 + 6; k++) for (let j = k + 1; j < k0 + 7; j++) for (let n = 1; n < t; n++) if (!hubo && probar({ [k]: dir * n, [j]: dir * (t - n) })) hubo = true;
        if (hubo) break;
      }
    }
    return out.sort((x, y) => Math.abs(x.total) - Math.abs(y.total));
  }
  /* Aviso de posible patrón fijo: tres intervalos iguales seguidos, o tres inicios seguidos el mismo día del mes hebreo, siempre en la misma oná.
     No decide que haya veset kavúa: solo sirve para sugerir la consulta. */
  function patron(periodos) {
    const p = ordenar(periodos), u = p.slice(-4), misma = l => l.every(x => x.parte === l[0].parte);
    if (u.length === 4 && misma(u.slice(1))) { const i = u.slice(1).map((x, k) => x.dia - u[k].dia + 1); if (i.every(n => n === i[0])) return { tipo: 'intervalo', valor: i[0] }; }
    const t = p.slice(-3);
    if (t.length === 3 && misma(t)) { const d = t.map(x => hd(x.dia).getDate()); if (d.every(n => n === d[0]) && t[2].dia - t[0].dia < 75) return { tipo: 'mes', valor: d[0] }; }
    return null;
  }
  const api = { patron, blisters, planificar, opciones, CIUDADES, CRITERIOS_BASE, PERFILES, TIPOS, rd, iso, hd, greg, zmanim, onaDe, onaPrevia, vestot, purificacion, estadisticas, estimados, ordenar };
  if (typeof module !== 'undefined') module.exports = api; else root.Motor = api;
})(typeof window !== 'undefined' ? window : globalThis);
