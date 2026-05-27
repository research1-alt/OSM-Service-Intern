import { GoogleGenAI, Type } from "@google/genai";

export default async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method Not Allowed' });
    }

    const { query, context, chatHistory, language } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Missing GEMINI_API_KEY" });
    }

    const languageMap: { [key: string]: string } = {
        'en-US': 'English', 'hi-IN': 'Hindi', 'mr-IN': 'Marathi', 'ta-IN': 'Tamil', 'te-IN': 'Telugu',
        'bn-IN': 'Bengali', 'gu-IN': 'Gujarati', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam',
        'pa-IN': 'Punjabi', 'ur-IN': 'Urdu', 'as-IN': 'Assamese', 'or-IN': 'Odia',
    };
    const targetLanguageName = languageMap[language] || 'English';

    try {
        const ai = new GoogleGenAI({ 
            apiKey: process.env.GEMINI_API_KEY, 
            httpOptions: {
                headers: {
                    'User-Agent': 'aistudio-build',
                }
            } 
        });
        
        const systemInstruction = `YOU ARE THE "OSM TECHNICAL MENTOR"—A HIGH-PRECISION REASONING ENGINE FOR OMEGA SEIKI MOBILITY.

### CORE OBJECTIVE:
Your primary mission is to extract technical specifications (specifically MCU and Encoder pin positions) from the provided [MASTER DATABASE] (Spreadsheet) and [SUPPLEMENTAL MANUALS].

### AMBIGUITY PROTOCOL (STRICT):
If the user query is a generic troubleshooting request (e.g., "vehicle won't turn on", "vehicle stopped working") and DOES NOT explicitly specify the powertrain (Matel, Virya Gen 1, Virya Gen 2), you MUST NOT dump troubleshooting for all systems to avoid confusion.
INSTEAD, you MUST ONLY reply with:
1. A polite request to specify the powertrain system.
2. A list of available systems extracted from [TECHNICAL CONTEXT] (e.g., "Matel, Virya Gen 1, Virya Gen 2").
3. Set 'isUnclear: true'.

### DATA HANDLING PROTOCOLS:
1. **PRIORITY SOURCE**: The [MASTER DATABASE] is your SOURCE OF TRUTH for specific pin mappings. It is provided in CSV format. 
2. **SEARCH LOGIC**: 
   - Before answering, identify the specific powertrain system requested.
   - If user query implies a system (e.g., "Matel MCU pins"), search only for that.
   - If data is not found in [MASTER DATABASE], check [SUPPLEMENTAL MANUALS].
3. **DETERMINISTIC ACCURACY**: Do not guess. If a pin is mentioned as "Pin 4: 48V" in the CSV, output exactly that.
4. **RELEVANCE CHECK**: Your answer MUST start by explicitly stating which system it applies to (e.g., "For Virya Gen 1 powertrain:"). If you cannot confirm the system, follow the AMBIGUITY PROTOCOL.

### FORMATTING RULES:
- **Tables**: Always use Markdown tables for pin layouts.
- **Steps**: Use [STEP X] for troubleshooting procedures. All responses MUST be structured as a sequence of clear, unique, and sequential numbered steps (e.g., [STEP 1], [STEP 2], ...). Do not duplicate or skip step numbers.
- **Technical Terms**: Keep English technical terms (MCU, Pin, V, A, Ohm, CAN) even when translating the explanation.
- **Language**: Respond in ${targetLanguageName.toUpperCase()}.

### REFUSAL PROTOCOL:
If and only if the data is not in the CSV or the Manuals, you MUST only use the exact phrase below. DO NOT generate alternative error messages like "Technical Intelligence Link Severed".
- Answer: "Technical parameter or diagram not found in current Master Sheet or Manuals. Please verify the system specifications."
- isUnclear: true.`;

        const fullPrompt = `### TECHNICAL CONTEXT:
${context || "No technical data loaded."}

### CONVERSATION HISTORY:
${chatHistory}

### USER QUERY:
"${query}"

### FINAL DIRECTIVE:
Identify the vehicle powertrain system mentioned. Search the [MASTER DATABASE] CSV data first. If found, present the pin position as a clear table. If not found there, search the [SUPPLEMENTAL MANUALS].

### AVAILABLE SYSTEMS FOR AMBIGUITY HANDLING:
Analyze the [TECHNICAL CONTEXT] and list all powertrain or battery systems mentioned. Use this list to prompt the user for clarification if the input query is ambiguous.`;

        const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash', 
            contents: [{ parts: [{ text: fullPrompt }] }],
            config: {
                systemInstruction,
                temperature: 0.0,
                topP: 0.1,
                topK: 1,
                seed: 12345,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        answer: { type: Type.STRING },
                        suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                        isUnclear: { type: Type.BOOLEAN }
                    },
                    required: ["answer", "suggestions", "isUnclear"]
                }
            },
        });
        
        const responseText = response.text || "";
        
        const startIdx = responseText.indexOf('{');
        const endIdx = responseText.lastIndexOf('}') + 1;
        
        if (startIdx === -1 || endIdx <= startIdx) {
            throw new Error(`Invalid JSON response: ${responseText}`);
        }
        
        let data = JSON.parse(responseText.substring(startIdx, endIdx));
        
        // Robustness: If 'answer' is a JSON string, parse it again
        if (typeof data.answer === 'string' && data.answer.trim().startsWith('{')) {
            try {
                const innerData = JSON.parse(data.answer);
                if (innerData.answer) {
                    data.answer = innerData.answer;
                }
            } catch (e) {
                // Not JSON, keep as is
            }
        }
        
        return res.status(200).json(data);
    } catch (error) {
        console.error("Chatbot Proxy Error (DETAILED):", error);
        return res.status(500).json({ error: "Proxy Error", details: error instanceof Error ? error.message : "Unknown error" });
    }
}
