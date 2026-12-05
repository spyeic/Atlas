import { brand } from '../brand'
import { t } from '../language'
import { useEffect, useEffectEvent, useRef, useState, type Ref } from 'react'
import type { Photo } from '../contract'
import PhotoWall from './PhotoWall'
import { holdBackLinkPassword, isLinkPasswordHeldBack, isLinkPasswordRefused, refuseLinkPassword } from './private-reveal'

type Props = {
  /** This journey's private photographs; empty until they are unlocked. */
  photos: Photo[]
  unlocked: boolean
  unlock: (password: string) => Promise<boolean>
  lock: () => void
  /** Opens the lightbox at this photograph's position in `photos`. */
  onOpen: (index: number) => void
  /** The shared password the address carries (`?pwd=…`), which opens the album without typing; null without one. */
  password: string | null
  /** The section, which the journey page animates and scrolls to when the private word shows or hides it. */
  ref?: Ref<HTMLElement>
}

/** No password typed, a password that does not open the collection, or a collection that could not be loaded. */
type Problem = 'empty' | 'wrong' | 'failed'
/** What the polite status line last reported. Kept as a code so it follows the language switch. */
type Status = 'pending' | 'error' | 'shown' | 'locked'

/**
 * Photographs kept behind a shared password. Locked, the section is its heading and one row: the password field
 * and its button. Unlocked, it is a second photo wall with a way to lock it again beside the heading. No account:
 * a password in the address opens it without typing, and the trip, its day and stop, and the map are untouched
 * either way.
 */
export default function PrivatePhotos({ photos, unlocked, unlock, lock, onOpen, password, ref }: Props) {
  // A link's password the album already refused is still marked wrong when the section comes back.
  const [problem, setProblem] = useState<Problem | null>(() => (password && isLinkPasswordRefused(password) ? 'wrong' : null))
  const [pending, setPending] = useState(false)
  const [shown, setShown] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const field = useRef<HTMLInputElement>(null)
  /** Whether focus is in the form. Kept by its own focus events, as the opened album can remove the form first. */
  const inForm = useRef(false)

  /**
   * Tries a password. One typed in the form moves focus on, like any form; the address's password is tried as the
   * section appears, so it only moves focus when the reader is already in the form.
   */
  const open = async (value: string, source: 'form' | 'link' = 'form') => {
    if (pending) return
    if (!value) {
      fail('empty')
      return
    }
    setProblem(null)
    setPending(true)
    setStatus('pending')
    let outcome: 'opened' | Problem
    try {
      outcome = await unlock(value) ? 'opened' : 'wrong'
    } catch {
      outcome = 'failed'
    }
    setPending(false)
    // Locked by hand meanwhile: the attempt was abandoned, not refused.
    if (source === 'link' && isLinkPasswordHeldBack(value)) {
      setStatus(null)
      return
    }
    const moveFocus = source === 'form' || inForm.current
    if (outcome === 'opened') {
      // The form is leaving the page, so focus moves to the section it belongs to.
      inForm.current = false
      setShown(false)
      if (moveFocus) heading.current?.focus()
      setStatus('shown')
      return
    }
    if (source === 'link' && outcome === 'wrong') {
      refuseLinkPassword(value)
      // The field held the address's password; leave it empty for the right one.
      if (field.current?.value === value) field.current.value = ''
    }
    fail(outcome, moveFocus)
  }

  // Focus goes to the field so its error is read with it. If the field already has focus, or the address's password
  // failed while the reader is elsewhere on the page, the status line says it instead.
  const fail = (kind: Problem, moveFocus = true) => {
    setProblem(kind)
    const input = field.current
    if (input && (document.activeElement === input || !moveFocus)) {
      setStatus('error')
    } else {
      setStatus(null)
      input?.focus()
    }
    if (kind !== 'empty' && moveFocus) input?.select()
  }

  // The address's password opens the album as the section appears, and again if the address changes it, unless the
  // reader locked the album by hand on this page or the album refused that password.
  const openFromLink = useEffectEvent(() => {
    if (password && !unlocked && !isLinkPasswordHeldBack(password) && !isLinkPasswordRefused(password)) {
      void open(password, 'link')
    }
  })
  useEffect(() => openFromLink(), [password, unlocked])

  const relock = () => {
    // Links keep the password, but it stops opening the album by itself on this page.
    holdBackLinkPassword(password)
    lock()
    setProblem(null)
    setStatus('locked')
    // The lock button leaves with the photographs; keep focus in this section without opening a keyboard.
    heading.current?.focus()
  }

  const errorId = 'private-password-error'
  const errorText = {
    empty: t('Enter the password.', '请输入密码。'),
    wrong: t('Incorrect password.', '密码不正确。'),
    failed: t('Could not load the photographs. Try again.', '照片无法载入，请重试。'),
  }[problem ?? 'wrong']
  const count = photos.length
  const statusText = status && {
    pending: t('Unlocking the private photographs…', '正在解锁私密照片……'),
    error: problem ? errorText : '',
    shown: count
      ? t(`${count} private ${count === 1 ? 'photograph is' : 'photographs are'} now shown.`, `已显示 ${count} 张私密照片。`)
      : t('The private photographs are unlocked.', '私密照片已解锁。'),
    locked: t('Private photographs locked again.', '私密照片已重新上锁。'),
  }[status]

  return (
    <section ref={ref} className="photos private" aria-labelledby="private-heading" data-state={unlocked ? 'unlocked' : 'locked'}>
      <div className="private__head">
        <h2 className="section-heading" id="private-heading" ref={heading} tabIndex={-1}>
          <span>{t('Private photographs', '私密照片')}</span>
          {unlocked && count > 0 && <span className="section-heading__aside mono">{count}</span>}
        </h2>
        {unlocked ? (
          <button type="button" className="private__lock" onClick={relock}>
            <LockGlyph />
            {t('Lock again', '重新上锁')}
          </button>
        ) : (
          <LockGlyph />
        )}
      </div>

      {unlocked ? (
        count > 0 && <div className="private__open"><PhotoWall photos={photos} onOpen={onOpen} /></div>
      ) : (
        <form className="private__form" aria-labelledby="private-heading" noValidate onFocus={() => { inForm.current = true }} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) inForm.current = false
        }} onSubmit={event => {
          event.preventDefault()
          void open(field.current?.value ?? '')
        }} aria-busy={pending || undefined}>
          {/* Password managers file a password under a username; the shared password has one for the whole atlas. */}
          <input type="text" name="username" autoComplete="username" value={brand.name} readOnly hidden />
          <div className="private__row">
            <label className="private__label" htmlFor="private-password">{t('Password', '密码')}</label>
            <div className="private__field" data-invalid={problem ? '' : undefined}>
              <input
                ref={field}
                id="private-password"
                name="password"
                type={shown ? 'text' : 'password'}
                // The address's password waits in the field, so Unlock opens the album again after a lock or a failed load.
                defaultValue={password !== null && !isLinkPasswordRefused(password) ? password : undefined}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                required
                aria-invalid={problem ? 'true' : 'false'}
                aria-describedby={problem ? errorId : undefined}
                onInput={() => { if (problem) { setProblem(null); setStatus(null) } }}
              />
              <button
                type="button"
                className="private__reveal"
                aria-pressed={shown}
                aria-label={t('Show password', '显示密码')}
                onClick={() => setShown((value) => !value)}
              >
                <EyeGlyph crossed={shown} />
              </button>
            </div>
            {/* The word and the working ring share one cell, so the button keeps its width while it works. The heading
                already says what is unlocked, so only the spoken name repeats it; while working, the name is the ring's. */}
            <button
              type="submit"
              className="private__submit"
              aria-label={pending ? undefined : t('Unlock photographs', '解锁照片')}
              aria-disabled={pending || undefined}
              data-pending={pending ? '' : undefined}
            >
              <span className="private__submit-idle">{t('Unlock', '解锁')}</span>
              <span className="private__submit-busy">
                <svg className="private__spinner" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="10" r="7.25" />
                  <path d="M10 2.75a7.25 7.25 0 0 1 7.25 7.25" />
                </svg>
                <span className="sr-only">{t('Unlocking…', '正在解锁…')}</span>
              </span>
            </button>
            <p className="private__error" id={errorId} hidden={!problem}>
              <span className="private__error-mark" aria-hidden="true">!</span>
              <span>{errorText}</span>
            </p>
          </div>
        </form>
      )}

      <p className="sr-only" role="status">{statusText}</p>
    </section>
  )
}

/** A small padlock drawn with the same pen as the day switch arrows. */
function LockGlyph() {
  return (
    <svg className="private__glyph" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
      <rect x="4" y="9" width="12" height="8.5" rx="2" />
      <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
    </svg>
  )
}

function EyeGlyph({ crossed }: { crossed: boolean }) {
  return (
    <svg className="private__glyph" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
      <path d="M1.75 10S4.75 4.5 10 4.5 18.25 10 18.25 10 15.25 15.5 10 15.5 1.75 10 1.75 10Z" />
      <circle cx="10" cy="10" r="2.5" />
      {crossed && <path d="M3.5 3.5l13 13" />}
    </svg>
  )
}
