import { useCallback, useEffect, useRef, useState } from 'react'
import { isDialogue, loadRecordings, saveRecording, updateSection, practiceDate, type Script, type Section } from './library'
import { useDialogueRecorder } from './useDialogueRecorder'

interface Track {
  dialogueId: string
  sectionId: string
  number: number
  file: File
}

function releaseSource(audio: HTMLAudioElement | null, url: string | null) {
  if (audio) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  if (url) URL.revokeObjectURL(url)
}

interface PracticeProps {
  script: Script
  section: Section
  onPlaybackSection: (id: string) => void
  onUpdate: (script: Script) => void
}

export function Practice({ script, section, onPlaybackSection, onUpdate }: PracticeProps) {
  // Recording keys stay the same when a learning record is updated.
  const dialogues = script.sections.flatMap(({ entries, id }, sectionIndex) => entries.filter(isDialogue)
    .map((entry) => ({ entry, sectionId: id, sectionIndex })))
  const [originalDialogues] = useState(() => dialogues.map(({ entry }) => entry))
  const [recordings, setRecordings] = useState<Map<string, File> | null>(null)
  const [saving, setSaving] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState('')
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [playbackStatus, setPlaybackStatus] = useState('')
  const player = useRef<HTMLAudioElement>(null)
  const playback = useRef<{ url: string; sectionId: string; remaining: Track[] } | null>(null)
  const microphone = useDialogueRecorder(section.id, storeAudio, setError)

  useEffect(() => {
    let active = true
    const audio = player.current

    loadRecordings(originalDialogues).then((files) => {
      if (active) setRecordings(files)
    }).catch(() => {
      if (active) setError('登録済みの音声を読み込めませんでした。ページを開き直してください。')
    })

    return () => {
      active = false
      const previous = playback.current
      playback.current = null
      releaseSource(audio, previous?.url ?? null)
    }
  }, [originalDialogues])

  const selectedIndex = script.sections.findIndex(({ id }) => id === section.id)
  const tracks = dialogues.flatMap(({ entry, sectionId, sectionIndex }, index): Track[] => {
    const file = recordings?.get(entry.id)
    return file && sectionIndex >= selectedIndex
      ? [{ dialogueId: entry.id, sectionId, number: index + 1, file }]
      : []
  })
  let dialogueNumber = dialogues.filter(({ sectionIndex }) => sectionIndex < selectedIndex).length

  const stopPlayback = useCallback((message = '') => {
    const previous = playback.current
    playback.current = null
    releaseSource(player.current, previous?.url ?? null)
    setPlayingId(null)
    setPlaybackStatus(message)
  }, [])

  useEffect(() => {
    if (playback.current && playback.current.sectionId !== section.id) {
      stopPlayback()
    }
  }, [section.id, stopPlayback])

  function playTracks([track, ...remaining]: Track[]) {
    const audio = player.current
    if (!audio || !track || microphone.capture) return

    stopPlayback()
    setError('')
    const url = URL.createObjectURL(track.file)
    playback.current = { url, sectionId: track.sectionId, remaining }
    audio.src = url
    onPlaybackSection(track.sectionId)
    setPlayingId(track.dialogueId)
    setPlaybackStatus(`セリフ ${track.number} を再生中`)
    void audio.play().catch(() => {
      if (playback.current?.url === url) {
        stopPlayback()
        setError('音声を再生できませんでした。再生ボタンを押し直すか、対応する音声ファイルに差し替えてください。')
      }
    })
  }

  function nextTrack() {
    const current = playback.current
    if (!current) return

    if (current.remaining.length) {
      playTracks(current.remaining)
    } else {
      stopPlayback('再生が終わりました。')
    }
  }

  async function storeAudio(dialogueId: string, file: File) {
    await saveRecording(dialogueId, file)
    if (playback.current) stopPlayback()
    setRecordings((files) => new Map(files).set(dialogueId, file))
  }

  async function upload(dialogueId: string, file: File) {
    if (!recordings || saving || microphone.capture) return
    if (file.size === 0 || (!file.type.startsWith('audio/') && !/\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i.test(file.name))) {
      setError('再生する音声ファイルを選んでください。')
      return
    }

    setSaving(true)
    setError('')
    try {
      await storeAudio(dialogueId, file)
    } catch {
      setError('音声を保存できませんでした。ブラウザの空き容量を確認してください。')
    } finally {
      setSaving(false)
    }
  }

  async function record(sectionId: string, action: 'practice' | 'toggle-memorized') {
    if (saving) return

    setSaving(true)
    setError('')
    try {
      onUpdate(await updateSection(script.id, sectionId, action))
    } catch {
      setError('学習記録を保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <section className="panel practice-heading" aria-labelledby="practice-title">
        <h2 id="practice-title">{section.title}</h2>
        <div className="study-row">
          <p className="muted">
            練習 {section.practiceCount} 回
            {section.lastPracticedAt !== null && ` ・ 前回 ${practiceDate.format(section.lastPracticedAt)}`}
          </p>
          <div className="actions">
            <button type="button" disabled={saving} onClick={() => void record(section.id, 'practice')}>練習を記録</button>
            <button type="button" disabled={saving} aria-pressed={section.memorized}
              onClick={() => void record(section.id, 'toggle-memorized')}>覚えた</button>
          </div>
        </div>
        <div className="actions playback-actions">
          <button className="primary" type="button" disabled={!tracks.length || !!microphone.capture}
            onClick={() => playTracks(tracks)}>▶ ここから連続再生</button>
          <button type="button" disabled={!playingId} onClick={() => stopPlayback('再生を停止しました。')}>停止</button>
          <button type="button" aria-pressed={hidden} disabled={!section.entries.some(isDialogue)}
            onClick={() => setHidden(!hidden)}>{hidden ? 'セリフを表示' : 'セリフを隠す'}</button>
        </div>
        <p className="muted playback-note" role="status">
          {playbackStatus || '音声が登録されたセリフを、選択中のセクションから台本順に再生します。'}
        </p>
      </section>

      <audio ref={player} onEnded={nextTrack} onError={() => {
        if (playback.current && player.current?.error) {
          stopPlayback()
          setError('音声の読み込みに失敗しました。対応する音声ファイルに差し替えてください。')
        }
      }} />

      {error && <p className="panel error" role="alert">{error}</p>}
      {!microphone.supported && section.entries.some(isDialogue) && (
        <p className="muted">この環境ではマイク録音を利用できません。音声ファイルは登録できます。</p>
      )}
      <ol className="sections">
        {section.entries.map((entry) => {
          if (!isDialogue(entry)) {
            return (
              <li key={entry.id} className="stage-direction">
                <span>ト書き</span>
                <p>{entry.text}</p>
              </li>
            )
          }

          const number = ++dialogueNumber
          const file = recordings?.get(entry.id)
          const playing = playingId === entry.id
          const capture = microphone.capture?.dialogueId === entry.id ? microphone.capture : null
          return (
            <li key={entry.id} className={playing ? 'panel section is-playing' : 'panel section'}>
              <h3>
                セリフ {number}
                {entry.speaker && <span className="speaker">{entry.speaker}</span>}
              </h3>
              <p className={hidden ? 'passage hidden-passage' : 'passage'}>
                {hidden ? 'セリフを非表示にしています' : entry.text}
              </p>
              <div className="recording-row">
                <div className="actions">
                  <button type="button" disabled={!file || !!microphone.capture} aria-label={`セリフ ${number} を再生`}
                    onClick={() => {
                      if (file) playTracks([{ dialogueId: entry.id, sectionId: section.id, number, file }])
                    }}>▶ 再生</button>
                  <label className="upload-button">
                    <span>{file ? '音声を差し替え' : '音声を登録'}</span>
                    <input type="file" accept="audio/*,.m4a,.webm,.opus" disabled={saving || !recordings || !!microphone.capture}
                      aria-label={`セリフ ${number} の音声を${file ? '差し替え' : '登録'}`}
                      onChange={(event) => {
                        const selected = event.currentTarget.files?.[0]
                        event.currentTarget.value = ''
                        if (selected) void upload(entry.id, selected)
                      }} />
                  </label>
                  {microphone.supported && !capture && (
                    <button type="button" aria-label={`セリフ ${number} を録音`}
                      disabled={!recordings || saving || !!microphone.capture}
                      onClick={() => {
                        stopPlayback()
                        setError('')
                        void microphone.start(entry.id, number)
                      }}>{file ? '録音で差し替え' : '録音'}</button>
                  )}
                  {capture?.phase === 'recording' && (
                    <button type="button" className="primary" onClick={microphone.finish}>停止して保存</button>
                  )}
                  {capture && capture.phase !== 'saving' && (
                    <button type="button" onClick={microphone.cancel}>録音をキャンセル</button>
                  )}
                </div>
                <span className="recording-name muted" title={file?.name}>
                  {file?.name ?? (recordings ? '音声未登録' : '音声を読み込み中…')}
                </span>
              </div>
              {capture && (
                <p className="muted playback-note" role="status">
                  {capture.phase === 'requesting' && 'マイクの許可を待っています…'}
                  {capture.phase === 'recording' && '● 録音中'}
                  {capture.phase === 'saving' && '録音を保存中…'}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
