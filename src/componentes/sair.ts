export async function sair() {
  await fetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }).catch(() => null);
  // Recarrega tudo: nada da pessoa anterior continua na tela.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a recarga completa é de propósito
  window.location.assign("/entrar");
}
