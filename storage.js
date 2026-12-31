/* Capa de persistencia. Para pasar a cuentas en servidor se reemplaza solo este archivo.
   Cuenta propia: AES-GCM 256 con clave derivada (PBKDF2) de la contraseña; sin ella no se puede leer. */
(function () {
  const VAULT = 'luach.vault', DEMO = 'luach.demo', BIO = 'luach.bio', REC = 'luach.rec';
  const mem = {};
  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; return false; } return true; },
    del: k => { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} }
  };
  const b64 = a => { let s = ''; new Uint8Array(a).forEach(x => s += String.fromCharCode(x)); return btoa(s); };
  const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function bitsDe(pass, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, 256);
  }
  const claveDe = bits => crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const derive = async (pass, salt) => claveDe(await bitsDe(pass, salt));
  const azar = n => crypto.getRandomValues(new Uint8Array(n));
  /* Face ID / huella: passkey con extensión PRF. El secreto que entrega el teléfono tras reconocer a la persona
     cifra la clave de la cuenta. Sin reconocimiento no se puede abrir; la contraseña sigue sirviendo. */
  async function envoltorio(prf) {
    const base = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode('luach-bio') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function pedirPRF(id, prfSalt) {
    const c = await navigator.credentials.get({ publicKey: { challenge: azar(32), allowCredentials: [{ type: 'public-key', id }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: prfSalt } } } } });
    const r = c.getClientExtensionResults().prf?.results?.first;
    if (!r) throw new Error('sin-prf');
    return r;
  }
  let pendiente = null;
  async function sellar(prf) {
    const iv = azar(12), sobre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await envoltorio(prf), pendiente.bits);
    ls.set(BIO, JSON.stringify({ id: b64(pendiente.id), prfSalt: b64(pendiente.prfSalt), iv: b64(iv), sobre: b64(sobre) }));
    pendiente = null;
  }
  let key = null, salt = null, cola = Promise.resolve();
  /* Código de recuperación: guarda la clave de la cuenta cifrada con un código al azar que solo tiene la persona. */
  const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const limpiar = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
  async function crearCodigo(bits) {
    const codigo = [...azar(16)].map(n => LETRAS[n % LETRAS.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
    const s = azar(16), iv = azar(12), sobre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(limpiar(codigo), s), bits);
    ls.set(REC, JSON.stringify({ salt: b64(s), iv: b64(iv), sobre: b64(sobre) }));
    return codigo;
  }
  async function escribir(state) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(state)));
    ls.set(VAULT, JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), data: b64(data) }));
  }
  window.Almacen = {
    async bioDisponible() {
      try { return window.top === window && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; }
    },
    bioActiva: () => !!ls.get(BIO),
    bioQuitar: () => ls.del(BIO),
    /* Devuelve 'listo' o 'confirmar' (iPhone pide un segundo toque). */
    async bioActivar(pass) {
      const o = JSON.parse(ls.get(VAULT)), s = un(o.salt), bits = await bitsDe(pass, s);
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, await claveDe(bits), un(o.data)); // contraseña correcta
      const prfSalt = azar(32);
      const c = await navigator.credentials.create({ publicKey: { challenge: azar(32), rp: { name: 'Luach' }, user: { id: azar(16), name: 'Luach', displayName: 'Luach' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, extensions: { prf: { eval: { first: prfSalt } } } } });
      const ext = c.getClientExtensionResults().prf;
      pendiente = { id: new Uint8Array(c.rawId), prfSalt, bits };
      if (ext?.results?.first) { await sellar(ext.results.first); return 'listo'; }
      if (ext && ext.enabled === false) { pendiente = null; throw new Error('sin-prf'); }
      return 'confirmar';
    },
    async bioConfirmar() { await sellar(await pedirPRF(pendiente.id, pendiente.prfSalt)); },
    async bioAbrir() {
      const b = JSON.parse(ls.get(BIO)), o = JSON.parse(ls.get(VAULT));
      const prf = await pedirPRF(un(b.id), un(b.prfSalt));
      const bits = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(b.iv) }, await envoltorio(prf), un(b.sobre));
      const k = await claveDe(bits);
      const d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, k, un(o.data));
      key = k; salt = un(o.salt); return JSON.parse(new TextDecoder().decode(d));
    },
    hayCuenta: () => !!ls.get(VAULT),
    async crear(pass, state) { salt = azar(16); const bits = await bitsDe(pass, salt); key = await claveDe(bits); ls.del(BIO); await escribir(state); return crearCodigo(bits); },
    hayCodigo: () => !!ls.get(REC),
    async nuevoCodigo(pass) { const o = JSON.parse(ls.get(VAULT)), bits = await bitsDe(pass, un(o.salt));
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, await claveDe(bits), un(o.data)); return crearCodigo(bits); },
    /* Con el código se abre la cuenta y se elige una contraseña nueva. Devuelve {estado, codigo}: el código anterior deja de servir. */
    async recuperar(codigo, passNueva) {
      const c = JSON.parse(ls.get(REC)), o = JSON.parse(ls.get(VAULT));
      const bits = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(c.iv) }, await derive(limpiar(codigo), un(c.salt)), un(c.sobre));
      const estado = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, await claveDe(bits), un(o.data))));
      return { estado, codigo: await this.crear(passNueva, estado) };
    },
    async abrir(pass) {
      const o = JSON.parse(ls.get(VAULT)); const s = un(o.salt); const k = await derive(pass, s);
      const d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, k, un(o.data));
      key = k; salt = s; return JSON.parse(new TextDecoder().decode(d));
    },
    cerrar() { key = null; },
    abierta: () => !!key,
    guardar(state) {
      if (key) cola = cola.then(() => escribir(state)).catch(() => {});
      else ls.set(DEMO, JSON.stringify(state));
    },
    demo() { try { return JSON.parse(ls.get(DEMO)); } catch (e) { return null; } },
    borrarDemo: () => ls.del(DEMO),
    borrarCuenta: () => { key = null; ls.del(VAULT); ls.del(BIO); ls.del(REC); },
    copiaCifrada: () => ls.get(VAULT),
    restaurar(txt) { const o = JSON.parse(txt); if (!o.salt || !o.iv || !o.data) throw new Error('formato'); ls.set(VAULT, txt); ls.del(BIO); ls.del(REC); key = null; }
  };
})();
