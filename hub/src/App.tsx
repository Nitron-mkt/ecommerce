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
import { FiltroProvider } from './lib/filtro'

export default function App() {
  const [authed, setAuthed] = useState(!!getKey())
  const [tab, setTab] = useState<Tab>('dashboard')
  const [pend, setPend] = useState<number>(0)
  const [nav, setNav] = useState<{ tab: Tab; p: any; k: number } | null>(null)
  const ir = (t: Tab, p: any) => { setNav({ tab: t, p, k: Date.now() }); setTab(t); window.scrollTo({ top: 0 }) }
  const ini = (t: Tab) => (nav && nav.tab === t ? nav.p : undefined)
  const kk = (t: Tab) => (nav && nav.tab === t ? nav.k : 0)

  useEffect(() => { document.title = 'Mundo D · Commerce Hub' }, [])

  if (!authed) return <Login onOk={() => setAuthed(true)} />

  return (
    <FiltroProvider>
    <Shell tab={tab} setTab={(t: Tab) => { setNav(null); setTab(t) }} pendentes={pend} onLogout={() => { clearKey(); setAuthed(false) }}>
      {nav && nav.tab === tab && nav.p?.origem && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2.5 text-sm text-slate-200">
          <span>Você veio do <b>Radar</b>: {nav.p.origem}</span>
          <button onClick={() => { setNav(null); setTab('inteligencia') }} className="text-xs font-semibold text-brand-300 hover:text-white">← voltar ao Radar</button>
        </div>
      )}
      {tab === 'dashboard' && <Dashboard onPend={setPend} />}
      {tab === 'produtos' && <Produtos />}
      {tab === 'precificacao' && <Precificacao key={kk('precificacao')} inicial={ini('precificacao')} />}
      {tab === 'inteligencia' && <Inteligencia ir={ir} />}
      {tab === 'financeiro' && <Financeiro />}
      {tab === 'conteudo' && <Conteudo />}
      {tab === 'integracoes' && <Integracoes />}
      {tab === 'logistica' && <Logistica key={kk('logistica')} inicial={ini('logistica')} />}
      {tab === 'afiliados' && <Afiliados />}
      {tab === 'sac' && <Sac key={kk('sac')} inicial={ini('sac')} />}
      {tab === 'ia' && <IA />}
      {tab === 'aprovacoes' && <Aprovacoes onPend={setPend} />}
      {tab === 'ads' && <Ads />}
    </Shell>
    </FiltroProvider>
  )
}
