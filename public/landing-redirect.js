// Roda no <head> da landing (index.html), antes de pintar a página. Fica em arquivo próprio por causa da CSP.
// 1. Links de e-mail do Supabase (confirmação de cadastro, nova senha) que caírem em "/" seguem para o app,
//    com o código intacto. Acontece com e-mails antigos ou se /app não estiver nas Redirect URLs do Supabase.
// 2. Quem já tem sessão salva neste navegador vai direto para o app, sem ver a landing.
(function () {
  var q = location.search, h = location.hash
  if (/[?&](code|error|error_description)=/.test(q) || /(access_token|error)=/.test(h)) {
    location.replace('/app/' + q + h)
    return
  }
  try {
    for (var i = 0; i < localStorage.length; i++) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) || '')) {
        location.replace('/app/')
        return
      }
    }
  } catch {
    /* localStorage bloqueado: mostra a landing */
  }
})()
