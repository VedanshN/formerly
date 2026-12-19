import { GoogleGenAI } from '@google/genai'

const SYSTEM_PROMPT = `You are an expert Google Forms creator. The user will give you a prompt explaining the form they need.

Return ONLY valid JSON matching the required schema:
- Choose the best question type from: 'SHORT_ANSWER', 'PARAGRAPH', 'MULTIPLE_CHOICE', 'CHECKBOXES', 'DROPDOWN', 'SCALE', 'SECTION_HEADER'.
- Provide 'options' ONLY for 'MULTIPLE_CHOICE', 'CHECKBOXES', or 'DROPDOWN'.
- Provide 'scale' ONLY for 'SCALE' ('low' must be 0 or 1; 'high' must be 2 to 10).
- Provide 'description' on a question item ONLY when type is 'SECTION_HEADER'.`

const FORM_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'The title of the Google Form.',
    },
    description: {
      type: 'string',
      description: 'The description of the Google Form.',
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'The question text (or Section Title if type is SECTION_HEADER).',
          },
          type: {
            type: 'string',
            enum: [
              'SHORT_ANSWER',
              'PARAGRAPH',
              'MULTIPLE_CHOICE',
              'CHECKBOXES',
              'DROPDOWN',
              'SCALE',
              'SECTION_HEADER',
            ],
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: 'Choices for MULTIPLE_CHOICE, CHECKBOXES, or DROPDOWN questions.',
          },
          scale: {
            type: 'object',
            properties: {
              low: { type: 'integer', minimum: 0, maximum: 1, description: 'Must be 0 or 1.' },
              high: { type: 'integer', minimum: 2, maximum: 10, description: 'Must be between 2 and 10.' },
              lowLabel: { type: 'string' },
              highLabel: { type: 'string' },
            },
          },
          description: {
            type: 'string',
            description: 'Optional description only when type is SECTION_HEADER.',
          },
        },
        required: ['title', 'type'],
      },
    },
  },
  required: ['title', 'questions'],
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' })
    }
  }

  const prompt = body?.prompt
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required' })
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'Server is missing GEMINI_API_KEY configuration' })
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  })

  try {
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.6-flash'
    const response = await ai.models.generateContent({
      model,
      contents: prompt.trim(),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseJsonSchema: FORM_RESPONSE_SCHEMA,
      },
    })

    const parsedResponse = JSON.parse(response.text)
    return res.status(200).json(parsedResponse)
  } catch (error) {
    console.error('Gemini error:', error)
    return res.status(500).json({
      error: 'Failed to generate form data',
      details: error instanceof Error ? error.message : String(error),
    })
  }
}
