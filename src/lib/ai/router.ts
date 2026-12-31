export interface LlmJsonResult<T> {
  data: T;
  source: "groq" | "gemini";
  model: string;
}

const GEMINI_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
];

const GROQ_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
];

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function callStructuredLlm<T>(
  systemPrompt: string,
  userPrompt: string,
  validate: (raw: unknown) => T | null
): Promise<LlmJsonResult<T> | null> {
  // 1. PRIMARY: Google Gemini (free tier via AI Studio)
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.45,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(26000),
        });
        if (!res.ok) {
          console.warn(`[llm/gemini] ${model} HTTP ${res.status}`);
          continue;
        }
        const json = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) continue;
        const parsed = JSON.parse(extractJsonObject(text));
        const validated = validate(parsed);
        if (validated) {
          console.info(`[llm/gemini] OK using ${model}`);
          return { data: validated, source: "gemini", model };
        }
        console.warn(`[llm/gemini] ${model} JSON failed schema validation`);
      } catch (err) {
        console.warn(
          `[llm/gemini] ${model} error:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  // 2. FALLBACK: Groq
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    for (const model of GROQ_MODELS) {
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.45,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(24000),
        });
        if (!res.ok) {
          console.warn(`[llm/groq] ${model} HTTP ${res.status}`);
          continue;
        }
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content;
        if (!content) continue;
        const parsed = JSON.parse(extractJsonObject(content));
        const validated = validate(parsed);
        if (validated) {
          console.info(`[llm/groq] OK using ${model}`);
          return { data: validated, source: "groq", model };
        }
        console.warn(`[llm/groq] ${model} JSON failed schema validation`);
      } catch (err) {
        console.warn(
          `[llm/groq] ${model} error:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  return null;
}
