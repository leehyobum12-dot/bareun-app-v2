// 친구에게 보일 별명을 정하고, 처음이면 정보 이용에 동의한다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import LegalModal from '@/shared/ui/LegalModal'
import { FRIENDS_CONSENT_DOC, FRIENDS_RULES_DOC } from '@/shared/legal/termsContent'
import { tr, trLegal } from '@/core/i18n'
import { FriendsApi } from '../api/friends.api'
import { useFriendAction } from '../hooks/useFriends'

export default function NameForm({ name: saved = '', label, onDone }) {
  const [name, setName] = useState(saved)
  const [agree, setAgree] = useState(Boolean(saved))
  const [rules, setRules] = useState(false)
  const save = useFriendAction(() => FriendsApi.saveName(name.trim(), agree), onDone)
  const ready = name.trim().length >= 2 && agree && name.trim() !== saved
  return (
    <form className="fr-form" onSubmit={(e) => { e.preventDefault(); if (ready && !save.isPending) save.mutate() }}>
      <div>
        <label className="label" htmlFor="fr-name">{tr('친구에게 보일 별명')}</label>
        <input id="fr-name" className="input" value={name} maxLength={10} autoComplete="off" onChange={(e) => setName(e.target.value)} aria-describedby="fr-name-hint" />
        <p id="fr-name-hint" className="fr-hint">{tr('2자에서 10자. 이름이나 전화번호는 적지 않는 것이 안전해요.')}</p>
      </div>
      {!saved && (
        <section className="fr-consent">
          <h2>{tr(FRIENDS_CONSENT_DOC.title)}</h2>
          <dl>{FRIENDS_CONSENT_DOC.rows.map(([what, text]) => <div key={what}><dt>{tr(what)}</dt><dd>{trLegal(text)}</dd></div>)}</dl>
          <button type="button" className="fr-link" onClick={() => setRules(true)}>{tr('이용 규칙 보기')}</button>
          <label className="fr-check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />{tr('이용 규칙을 읽었고, 정보를 모으고 쓰는 데 동의해요')}</label>
        </section>
      )}
      <Button type="submit" size="lg" block disabled={!ready || save.isPending}>{label}</Button>
      {rules && <LegalModal doc={FRIENDS_RULES_DOC} onClose={() => setRules(false)} />}
    </form>
  )
}
