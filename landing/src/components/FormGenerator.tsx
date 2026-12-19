import { useState, useRef } from 'react'
import { requestAccessToken, validateToken, revokeToken } from '../lib/auth'
import {
  generateFormStructure,
  createGoogleForm,
  UnauthorizedError,
  type CreateFormResult,
} from '../lib/forms'
import './FormGenerator.css'

const QUICK_PROMPTS: Record<string, string> = {
  'Event RSVP':
    'An event RSVP form with name, email, number of guests, dietary restrictions, and attendance confirmation.',
  'Feedback survey':
    'A customer feedback survey with a rating scale, open-ended comments, NPS score, and contact info.',
  'Job application':
    'A job application form with name, email, phone, LinkedIn URL, and a cover letter paragraph.',
  'Scheduling poll':
    'A meeting scheduling poll with name, email, preferred dates checkboxes, time zone dropdown, and notes.',
}

type StatusKind = 'idle' | 'loading' | 'success' | 'error'

export default function FormGenerator() {
  const [token, setToken] = useState<string | null>(null)
  const [authenticating, setAuthenticating] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [statusKind, setStatusKind] = useState<StatusKind>('idle')
  const [statusMsg, setStatusMsg] = useState('')
  const [lastResult, setLastResult] = useState<CreateFormResult | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || ''

  const handleSignIn = async () => {
    setAuthenticating(true)
    setStatusKind('idle')
    setStatusMsg('')
    setLastResult(null)

    try {
      const accessToken = await requestAccessToken(clientId)
      setToken(accessToken)
    } catch (err) {
      setStatusKind('error')
      setStatusMsg(err instanceof Error ? err.message : 'Google sign-in failed.')
    } finally {
      setAuthenticating(false)
    }
  }

  const handleSignOut = () => {
    if (token) {
      revokeToken(token)
    }
    setToken(null)
    setStatusKind('idle')
    setStatusMsg('')
    setLastResult(null)
  }

  const handleChipClick = (label: string) => {
    setPrompt(QUICK_PROMPTS[label] || '')
    textareaRef.current?.focus()
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = prompt.trim()
    if (!trimmed || !token || generating) return

    setGenerating(true)
    setLastResult(null)
    setStatusKind('loading')
    setStatusMsg('Validating session...')

    try {
      const isValid = await validateToken(token)
      if (!isValid) {
        throw new UnauthorizedError(
          'Authentication token is invalid or expired. Please sign in again.'
        )
      }

      setStatusMsg('Asking AI for form structure...')
      const aiFormData = await generateFormStructure(trimmed)

      setStatusMsg('Creating form in Google Drive...')
      const result = await createGoogleForm(token, aiFormData)

      setLastResult(result)
      setStatusKind('success')
      setStatusMsg(`Created "${result.title}".`)
      window.open(result.editUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setToken(null)
      }
      setStatusKind('error')
      setStatusMsg(err instanceof Error ? err.message : 'Failed to generate form.')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <section className="generator section" id="app">
      <div className="container">
        <div className="generator__header">
          <span className="label">Web App</span>
          <h2 className="generator__heading">
            Create a form <em>right here.</em>
          </h2>
          <p className="generator__sub">
            Sign in with Google, describe what you need, and Formerly builds it directly in your Drive.
          </p>
        </div>

        <div className="generator__card">
          <div className="generator__card-top">
            <div className="generator__logo">
              <span className="generator__logo-mark">F</span>
              <span className="generator__logo-text">ormerly</span>
            </div>
            <div className="generator__card-meta">
              {token ? (
                <button
                  type="button"
                  className="generator__signout"
                  onClick={handleSignOut}
                  disabled={generating}
                >
                  Sign out
                </button>
              ) : (
                <span className="generator__badge">AI Forms</span>
              )}
            </div>
          </div>

          <div className="generator__card-body">
            {!token ? (
              <div className="generator__signin">
                <div className="generator__signin-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                </div>
                <h3 className="generator__signin-title">Connect your Google account</h3>
                <p className="generator__signin-desc">
                  We only request permission to create and edit Google Forms in your Drive.
                  Your access token stays in memory and is never sent to our server.
                </p>
                <button
                  type="button"
                  className="generator__btn generator__btn--outline"
                  onClick={handleSignIn}
                  disabled={authenticating}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                  {authenticating ? 'Authenticating...' : 'Sign in with Google'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleGenerate} className="generator__form">
                <label htmlFor="formerly-prompt" className="generator__field-label">
                  Describe your form
                </label>
                <textarea
                  id="formerly-prompt"
                  ref={textareaRef}
                  className="generator__textarea"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. A volunteer sign-up sheet with name, availability, and t-shirt size…"
                  disabled={generating}
                />

                <div className="generator__chips">
                  {Object.keys(QUICK_PROMPTS).map((label) => (
                    <button
                      type="button"
                      key={label}
                      className="generator__chip"
                      onClick={() => handleChipClick(label)}
                      disabled={generating}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  className="generator__btn generator__btn--primary"
                  disabled={generating || !prompt.trim()}
                >
                  {generating ? 'Generating...' : 'Generate Form →'}
                </button>
              </form>
            )}

            {statusMsg && (
              <div
                className={`generator__status generator__status--${statusKind}`}
                role={statusKind === 'error' ? 'alert' : 'status'}
              >
                {statusKind === 'loading' && (
                  <span className="generator__loader" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                )}
                <span>{statusMsg}</span>
              </div>
            )}

            {lastResult && (
              <div className="generator__result">
                <a
                  href={lastResult.editUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="generator__result-link"
                >
                  Open &ldquo;{lastResult.title}&rdquo; in Google Forms ↗
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
