import { useState } from 'react'
import { setKey, api } from '../lib/api'
import { KeyRound } from 'lucide-react'

export function Login({ onOk }: { onOk: () => void }) {
  const [k, setK] = useState('')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)

  async function entrar() {
    setErr(''); setLoading(true)
    setKey(k)
    try {
      await api.dashboard()
      onOk()
    } catch (e: any) {
      setErr(e.status === 401 ? 'Chave inválida.' : 'Falha ao conectar. Tente de novo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="card w-full max-w-sm p-7">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 text-lg font-black text-white">M</div>
          <div>
            <div className="text-base font-bold text-white">Mundo D · Commerce Hub</div>
            <div className="text-xs text-slate-400">Cabine de operação</div>
          </div>
        </div>
        <label className="text-xs font-semibold text-slate-400">Chave de acesso</label>
        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/10 bg-ink-900/60 px-3">
          <KeyRound size={16} className="text-slate-500" />
          <input
            type="password" value={k} autoFocus
            onChange={(e) => setK(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && entrar()}
            placeholder="mdch-••••••••"
            className="w-full bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-slate-600"
          />
        </div>
        {err && <div className="mt-2 text-xs text-rose-400">{err}</div>}
        <button onClick={entrar} disabled={!k || loading} className="btn-primary mt-4 w-full">
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="mt-4 text-center text-[11px] text-slate-500">Acesso restrito à operação Nitron / Mundo UD</p>
      </div>
    </div>
  )
}
