/* Instalación y actualizaciones automáticas. Solo se cambian los archivos de la app: los datos no se tocan. */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.instalarPendiente = e; });
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller; let recargado = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !recargado) { recargado = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    if (!reg) return;
    const avisar = () => {
      if (!reg.waiting || !navigator.serviceWorker.controller || document.getElementById('nueva')) return;
      const d = document.createElement('div'); d.id = 'nueva';
      d.innerHTML = '<span>Hay una versión nueva</span><button>Actualizar</button>';
      d.querySelector('button').onclick = () => reg.waiting && reg.waiting.postMessage('activar');
      document.body.append(d);
    };
    avisar();
    reg.addEventListener('updatefound', () => reg.installing.addEventListener('statechange', avisar));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  });
}
