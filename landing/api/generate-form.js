import { GoogleGenAI, Type } from '@google/genai'

const SYSTEM_PROMPT = `You are an expert Google Forms creator. The user will give you a prompt explaining the form they need.

Return ONLY valid JSON matching the required schema:
- Choose the best question type from: 'SHORT_ANSWER', 'PARAGRAPH', 'MULTIPLE_CHOICE', 'CHECKBOXES', 'DROPDOWN', 'SCALE', 'SECTION_HEADER'.
- Provide 'options' ONLY for 'MULTIPLE_CHOICE', 'CHECKBOXES', or 'DROPDOWN'.
- Provide 'scale' ONLY for 'SCALE' ('low' must be 0 or 1; 'high' must be 2 to 10).
- Provide 'description' on a question item ONLY when type is 'SECTION_HEADER'.`

const FORM_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'The title of the Google Form.',
    },
    description: {
      type: Type.STRING,
      description: 'The description of the Google Form.',
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'The question text (or Section Title if type is SECTION_HEADER).',
          },
          type: {
            type: Type.STRING,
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
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Choices for MULTIPLE_CHOICE, CHECKBOXES, or DROPDOWN questions.',
          },
          scale: {
            type: Type.OBJECT,
            properties: {
              low: { type: Type.INTEGER, description: 'Must be 0 or 1.' },
              high: { type: Type.INTEGER, description: 'Must be between 2 and 10.' },
              lowLabel: { type: Type.STRING },
              highLabel: { type: Type.STRING },
            },
          },
          description: {
            type: Type.STRING,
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
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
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
    return res.status(500).json({ error: 'Failed to generate form data' })
  }
}
