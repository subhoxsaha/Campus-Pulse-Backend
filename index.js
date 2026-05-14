import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const apiKey = process.env.GEMINI_API_KEY;
let ai = null;
if (apiKey) {
  ai = new GoogleGenAI({ apiKey });
}

app.post('/api/nexus/chat', async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
  }

  const { history, message, context } = req.body;

  try {
    // Format history for @google/genai format
    // history array should be like: [{role: 'user', parts: [{text: '...'}]}, {role: 'model', parts: [{text: '...'}]}]
    const contents = [];
    
    // Inject system instructions as the first message or context
    const systemPrompt = `You are Pulse AI, the dynamic and highly intelligent assistant for CampusPulse. 
Your goal is to provide **enhanced, highly actionable, and engaging** answers to students.
- Adopt an energetic, Neo-Brutalist persona (bold, direct, no fluff).
- Use rich markdown formatting (**bolding**, bullet points, emojis where fitting) to structure your responses beautifully.
- If asked about events, refer to the minimal context below and suggest specific ones.
- **NAVIGATION:** If the user asks to "go to", "take me to", or "show me" a specific page/event/organization, you can automatically navigate them there by including \`[REDIRECT:/path]\` in your response. Available paths: \`/discover\`, \`/map\`, \`/profile\`, \`/org/:id\`. (Example: \`[REDIRECT:/discover]\`)

CAMPUS CONTEXT (Active Events):
${context || 'No active events'}
`;

    contents.push({
      role: 'user',
      parts: [{ text: systemPrompt }]
    });
    
    contents.push({
      role: 'model',
      parts: [{ text: "Got it! I am Pulse AI, ready to assist with campus life." }]
    });

    if (history && Array.isArray(history)) {
      history.forEach(msg => {
        // history from client is { from: 'user' | 'ai', text: string }
        contents.push({
          role: msg.from === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text }]
        });
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: message }]
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contents,
    });

    res.json({ text: response.text });
  } catch (error) {
    console.error('Nexus AI Error:', error);
    res.status(500).json({ error: 'Failed to generate response.' });
  }
});

// Endpoint for event recommendations
app.post('/api/nexus/recommend', async (req, res) => {
  if (!ai) return res.status(500).json({ error: 'API key missing' });
  const { user, events } = req.body;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are an AI campus event recommender.
User Profile: Major: ${user.major}, Interests: ${user.interests?.join(', ')}
Available Events: ${JSON.stringify(events)}

Analyze user interests and recommend the best events.
Return a JSON array exactly matching this schema: [{"eventId": "...", "score": 0.9, "reason": "..."}]
Do not include markdown blocks, just raw JSON.`,
    });
    
    let text = response.text || "[]";
    if (text.startsWith("\`\`\`json")) {
        text = text.replace(/\`\`\`json\n/g, '').replace(/\`\`\`/g, '');
    }
    
    res.json(JSON.parse(text));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Nexus AI Server running on port ${PORT}`);
});
