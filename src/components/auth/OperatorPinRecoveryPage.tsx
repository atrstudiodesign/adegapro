import { useState } from 'react';
import type { FormEvent } from 'react';
import { operatorPinRecovery } from '../../services/operatorPinRecovery';

export function OperatorPinRecoveryPage() {
  const [recoveryId, setRecoveryId] = useState('');
  const [code, setCode] = useState('');
  const [grant, setGrant] = useState('');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (grant && (pin !== confirmation || !/^\d{4,8}$/.test(pin))) {
      setError('Confirme o novo PIN de 4 a 8 dígitos.');
      return;
    }
    setBusy(true);
    try {
      if (grant) {
        await operatorPinRecovery({ action: 'finish', recoveryId, grant, pin });
        setDone(true);
        setGrant('');
        setPin('');
        setConfirmation('');
      } else {
        const result = await operatorPinRecovery({ action: 'verify', code });
        if (!result.grant || !result.recoveryId) throw new Error('Não foi possível confirmar o PIN temporário.');
        setCode('');
        setGrant(result.grant);
        setRecoveryId(result.recoveryId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível continuar.');
    } finally {
      setBusy(false);
    }
  };
  const classInput = 'mt-2 w-full rounded-lg border border-neutral-700 bg-neutral-950 p-3';
  return <main className="min-h-dvh grid place-items-center bg-neutral-950 p-4 text-white">
    <section className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
      <p className="text-sm font-bold text-amber-400">Adega Pro</p>
      <h1 className="mt-2 text-xl font-black">{done ? 'PIN redefinido' : grant ? 'Crie um novo PIN' : 'Recuperar PIN do operador'}</h1>
      {done ? <>
        <p className="mt-3 text-sm text-neutral-300">Volte à tela de entrada e digite seu novo PIN. A senha da conta não mudou.</p>
        <a className="mt-4 inline-block rounded-lg bg-amber-400 px-4 py-2 font-bold text-neutral-950" href="/entrar">Voltar ao Adega</a>
      </> : <>
        <p className="mt-3 text-sm text-neutral-300">{grant ? 'Escolha um PIN de 4 a 8 dígitos, diferente do antigo e do temporário.' : 'Digite o PIN temporário que você recebeu no e-mail cadastrado.'}</p>
        <form onSubmit={submit} className="mt-4 space-y-4">
          {grant ? <>
            <label className="block text-sm">Novo PIN<input type="password" inputMode="numeric" autoComplete="new-password" className={classInput} required minLength={4} maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></label>
            <label className="block text-sm">Confirme o novo PIN<input type="password" inputMode="numeric" autoComplete="new-password" className={classInput} required minLength={4} maxLength={8} value={confirmation} onChange={e => setConfirmation(e.target.value.replace(/\D/g, ''))} /></label>
          </> : <label className="block text-sm">PIN temporário<input type="text" inputMode="numeric" autoComplete="one-time-code" className={classInput} required minLength={6} maxLength={10} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>}
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-50">{busy ? 'Aguarde…' : grant ? 'Salvar novo PIN' : 'Confirmar PIN temporário'}</button>
        </form>
        <a href="/entrar" target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm text-amber-400">Entrar na conta em outra aba</a>
      </>}
    </section>
  </main>;
}
