import { useEffect, useState } from 'react'
import { getKey, clearKey } from './lib/api'
import { Login } from './pages/Login'
import { Shell, Tab } from './components/Shell'
import { Dashboard } from './pages/Dashboard'
import { Aprovacoes } from './pages/Aprovacoes'
import { Ads } from './pages/Ads'
import { Produtos } from './pages/Produtos'
import { Precificacao } from './pages/Precificacao'
import { Inteligencia } from './pages/Inteligencia'
import { Logistica } from './pages/Logistica'
import { Afiliados } from './pages/Afiliados'
import { Sac } from './pages/Sac'
import { IA } from './pages/IA'
import { Financeiro } from './pages/Financeiro'
import { Conteudo } from './pages/Conteudo'
import { Integracoes } from './pages/Integracoes'

export default function App() {
  const [authed, setAuthed] = useState(!!getKey())
  const [tab, setTab] = useState<Tab>('dashboard')
  const [pend, setPend] = useState<number>(0)

  useEffect(() => { document.title = 'Mundo D · Commerce Hub' }, [])

  if (!authed) return <Login onOk={() => setAuthed(true)} />

  return (
    <Shell tab={tab} setTab={setTab} pendentes={pend} onLogout={() => { clearKey(); setAuthed(false) }}>
      {tab === 'dashboard' && <Dashboard onPend={setPend} />}
      {tab === 'produtos' && <Produtos />}
      {tab === 'precificacao' && <Precificacao />}
      {tab === 'inteligencia' && <Inteligencia />}
      {tab === 'financeiro' && <Financeiro />}
      {tab === 'conteudo' && <Conteudo />}
      {tab === 'integracoes' && <Integracoes />}
      {tab === 'logistica' && <Logistica />}
      {tab === 'afiliados' && <Afiliados />}
      {tab === 'sac' && <Sac />}
      {tab === 'ia' && <IA />}
      {tab === 'aprovacoes' && <Aprovacoes onPend={setPend} />}
      {tab === 'ads' && <Ads />}
    </Shell>
  )
}
