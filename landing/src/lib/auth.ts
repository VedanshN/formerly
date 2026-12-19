export const GOOGLE_FORMS_SCOPE = 'https://www.googleapis.com/auth/forms.body'

interface TokenResponse {
  access_token?: string
  error?: string
  error_description?: string
}

interface TokenClientError {
  type?: string
  message?: string
}

interface TokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string
    scope: string
    callback: (response: TokenResponse) => void
    error_callback?: (error: TokenClientError) => void
  }) => TokenClient
  revoke: (token: string, done?: () => void) => void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2
      }
    }
  }
}

export function isGoogleIdentityLoaded(): boolean {
  return Boolean(window.google?.accounts?.oauth2)
}

export function requestAccessToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const trimmedClientId = clientId.trim()
    if (!trimmedClientId) {
      reject(new Error('Google OAuth Client ID is not configured (VITE_GOOGLE_CLIENT_ID).'))
      return
    }

    const oauth2 = window.google?.accounts?.oauth2
    if (!oauth2) {
      reject(new Error('Google Identity Services failed to load. Check your connection or ad blocker and try again.'))
      return
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: trimmedClientId,
      scope: GOOGLE_FORMS_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error || 'Google sign-in failed.'))
          return
        }
        if (!response.access_token) {
          reject(new Error('No access token returned by Google.'))
          return
        }
        resolve(response.access_token)
      },
      error_callback: (err) => {
        if (err.type === 'popup_closed') {
          reject(new Error('Sign-in popup was closed before finishing.'))
          return
        }
        if (err.type === 'popup_failed_to_open') {
          reject(new Error('Sign-in popup was blocked by your browser. Please allow popups and try again.'))
          return
        }
        reject(new Error(err.message || 'Google sign-in failed.'))
      },
    })

    tokenClient.requestAccessToken({ prompt: '' })
  })
}

export async function validateToken(token: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`
    )
    return res.ok
  } catch {
    return false
  }
}

export function revokeToken(token: string): void {
  const oauth2 = window.google?.accounts?.oauth2
  if (oauth2 && token) {
    oauth2.revoke(token, () => {})
  }
}
