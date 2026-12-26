import { useState, type FormEvent } from 'react'
import { isDialogue, practiceDate, updateSetting, type Script } from './library'
import { scriptHref } from './routes'

interface ScriptOverviewProps {
  script: Script
  onUpdate: (script: Script) => void
}

export function ScriptOverview({ script, onUpdate }: ScriptOverviewProps) {
  const [setting, setSetting] = useState(script.setting ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const memorized = script.sections.filter((section) => section.memorized).length

  async function saveSetting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || setting.trim() === (script.setting ?? '')) return
    setSaving(true)
    setError('')
    try {
      const updated = await updateSetting(script.id, setting.trim())
      onUpdate(updated)
      setSetting(updated.setting ?? '')
      setSaved(true)
    } catch {
      setError('舞台設定を保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <section className="panel" aria-labelledby="overview-title">
        <h2 id="overview-title">{script.title}</h2>
        <form className="setting-form" onSubmit={saveSetting}>
          <label htmlFor="stage-setting">舞台設定</label>
          <textarea id="stage-setting" rows={4} value={setting} disabled={saving}
            placeholder="時代・場所・登場人物など"
            onChange={(event) => { setSetting(event.currentTarget.value); setSaved(false); setError('') }} />
          <div className="actions">
            <button disabled={saving || setting.trim() === (script.setting ?? '')}>
              {saving ? '保存中…' : '舞台設定を保存'}
            </button>
            {saved && <span role="status" className="muted">保存しました。</span>}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      </section>
      <section className="panel" aria-labelledby="progress-title">
        <h3 id="progress-title">暗記進捗</h3>
        <div className="progress-row">
          <progress aria-label="覚えたセクション" value={memorized} max={script.sections.length} />
          <span>{memorized} / {script.sections.length} セクション習得</span>
        </div>
        <ul className="script-list overview-list">
          {script.sections.map((section) => (
            <li key={section.id}>
              <a href={scriptHref(script.id, section.id)}>
                <strong>{section.title}</strong>
                <span>セリフ {section.entries.filter(isDialogue).length} 件 ・ 練習 {section.practiceCount} 回
                  {section.memorized && ' ・ 覚えた'}
                  {section.lastPracticedAt !== null && ` ・ 前回 ${practiceDate.format(section.lastPracticedAt)}`}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
