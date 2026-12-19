export type QuestionType =
  | 'SHORT_ANSWER'
  | 'PARAGRAPH'
  | 'MULTIPLE_CHOICE'
  | 'CHECKBOXES'
  | 'DROPDOWN'
  | 'SCALE'
  | 'SECTION_HEADER'

export interface FormScale {
  low?: number
  high?: number
  lowLabel?: string
  highLabel?: string
}

export interface FormQuestion {
  title: string
  type: QuestionType | string
  options?: string[]
  scale?: FormScale
  description?: string
}

export interface GeneratedFormData {
  title: string
  description?: string
  questions: FormQuestion[]
}

export interface GoogleFormsBatchRequest {
  updateFormInfo?: {
    info: { description: string }
    updateMask: string
  }
  createItem?: {
    item: Record<string, unknown>
    location: { index: number }
  }
}

export interface CreateFormResult {
  formId: string
  title: string
  editUrl: string
}

export class UnauthorizedError extends Error {
  constructor(message = 'Session expired. Please sign in with Google again.') {
    super(message)
    this.name = 'UnauthorizedError'
  }
}

function getApiUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim()
  return configured || '/api/generate-form'
}

export async function generateFormStructure(prompt: string): Promise<GeneratedFormData> {
  const response = await fetch(getApiUrl(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt }),
  })

  if (!response.ok) {
    let message = `Backend error: ${response.status}`
    try {
      const errBody = (await response.json()) as { error?: string; details?: string }
      if (errBody.details) {
        message = `${errBody.error || 'Error'}: ${errBody.details}`
      } else if (errBody.error) {
        message = errBody.error
      }
    } catch {
      // keep default status message
    }
    throw new Error(message)
  }

  return (await response.json()) as GeneratedFormData
}

export function buildBatchUpdates(aiData: GeneratedFormData): GoogleFormsBatchRequest[] {
  const requests: GoogleFormsBatchRequest[] = []

  if (aiData.description) {
    requests.push({
      updateFormInfo: {
        info: { description: aiData.description },
        updateMask: 'description',
      },
    })
  }

  if (aiData.questions && aiData.questions.length > 0) {
    aiData.questions.forEach((q, index) => {
      const item: Record<string, unknown> = {
        title: q.title,
      }

      if (q.description && q.type === 'SECTION_HEADER') {
        item.description = q.description
      }

      if (q.type === 'SECTION_HEADER') {
        item.pageBreakItem = {}
      } else {
        const question: Record<string, unknown> = {}

        if (q.type === 'SHORT_ANSWER') {
          question.textQuestion = {}
        } else if (q.type === 'PARAGRAPH') {
          question.textQuestion = { paragraph: true }
        } else if (q.type === 'SCALE') {
          const rawLow = q.scale?.low ?? 1
          const rawHigh = q.scale?.high ?? 5
          question.scaleQuestion = {
            low: rawLow === 0 ? 0 : 1,
            high: Math.min(10, Math.max(2, rawHigh)),
            lowLabel: q.scale?.lowLabel || '',
            highLabel: q.scale?.highLabel || '',
          }
        } else if (
          q.type === 'MULTIPLE_CHOICE' ||
          q.type === 'CHECKBOXES' ||
          q.type === 'DROPDOWN'
        ) {
          question.choiceQuestion = {
            type:
              q.type === 'MULTIPLE_CHOICE'
                ? 'RADIO'
                : q.type === 'CHECKBOXES'
                  ? 'CHECKBOX'
                  : 'DROP_DOWN',
            options: (q.options && q.options.length > 0 ? q.options : ['Option 1']).map(
              (opt) => ({ value: opt })
            ),
          }
        } else {
          question.textQuestion = {}
        }

        item.questionItem = { question }
      }

      requests.push({
        createItem: {
          item,
          location: { index },
        },
      })
    })
  }

  return requests
}

export async function createGoogleForm(
  token: string,
  aiFormData: GeneratedFormData
): Promise<CreateFormResult> {
  const title = aiFormData.title || 'Untitled Form'

  const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: { title },
    }),
  })

  if (createRes.status === 401) {
    throw new UnauthorizedError()
  }

  if (!createRes.ok) {
    throw new Error(`Forms API create error: ${createRes.status}`)
  }

  const formMetadata = (await createRes.json()) as { formId: string }
  const formId = formMetadata.formId

  const updates = buildBatchUpdates(aiFormData)
  if (updates.length > 0) {
    const updateRes = await fetch(
      `https://forms.googleapis.com/v1/forms/${formId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: updates }),
      }
    )

    if (updateRes.status === 401) {
      throw new UnauthorizedError()
    }

    if (!updateRes.ok) {
      const errText = await updateRes.text()
      throw new Error(`Forms API update error: ${updateRes.status} - ${errText}`)
    }
  }

  return {
    formId,
    title,
    editUrl: `https://docs.google.com/forms/d/${formId}/edit`,
  }
}
