import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Atualização automática: o GitHub Pages pode servir a página antiga por alguns minutos.
// A cabine confere se saiu versão nova (ao abrir, ao voltar para a aba e a cada 2 min) e recarrega sozinha.
async function checarVersao() {
  try {
    const atual = document.querySelector('script[type="module"][src*="assets/index-"]')?.getAttribute('src')?.match(/index-[\w-]+\.js/)?.[0]
    const html = await (await fetch(`./index.html?v=${Date.now()}`, { cache: 'no-store' })).text()
    const nova = html.match(/assets\/(index-[\w-]+\.js)/)?.[1]
    if (atual && nova && atual !== nova && sessionStorage.getItem('recarregou_para') !== nova) {
      sessionStorage.setItem('recarregou_para', nova)
      location.reload()
    }
  } catch { /* sem rede: tenta de novo depois */ }
}
checarVersao()
setInterval(checarVersao, 120000)
window.addEventListener('focus', () => { checarVersao() })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
