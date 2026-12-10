// Roda no <head> da landing (index.html), antes de pintar a página. Fica em arquivo próprio por causa da CSP.
// Links de e-mail do Supabase (confirmação de cadastro, nova senha) que caírem em "/" seguem para o app,
// com o código intacto. Acontece com e-mails antigos ou se /app não estiver nas Redirect URLs do Supabase.
// Não redireciona por "sessão salva": ela pode estar vencida, e a pessoa ficaria presa no login sem ver a landing.
// Quem está logado clica em "Entrar" e o app abre direto no painel.
(function () {
  var q = location.search, h = location.hash
  if (/[?&](code|error|error_description)=/.test(q) || /(access_token|error)=/.test(h)) {
    location.replace('/app/' + q + h)
  }
})()
