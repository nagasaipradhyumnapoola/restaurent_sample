import { getDb } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/http";
import { getStaffDashboardSnapshot } from "@/lib/services/table-state";

function maskApiKey(raw: string | undefined | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.length <= 6) return "••••••";
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`;
}

export async function GET() {
  try {
    const staff = await requireStaffPermission();
    const db = getDb();
    const snapshot = getStaffDashboardSnapshot(db, staff.restaurantId);

    let modelIntegration: {
      modelProvider: string;
      modelName: string;
      modelBaseUrl: string;
      hasSavedKey: boolean;
      maskedKey: string | null;
      envConfiguredProviders: string[];
    } | null = null;

    if (staff.permissions.has("menu:manage")) {
      const row = db
        .prepare(`SELECT * FROM restaurant_integrations WHERE restaurant_id = ?`)
        .get(staff.restaurantId) as
        | {
            model_provider: string;
            model_name: string;
            model_api_key: string;
            model_base_url: string;
          }
        | undefined;

      const envProviders = [
        ["Custom/Generic", process.env.AI_MODEL_API_KEY],
        ["Groq (Free tier)", process.env.GROQ_API_KEY],
        ["Gemini (Free tier)", process.env.GEMINI_API_KEY],
        ["Hugging Face (Free tier)", process.env.HUGGINGFACE_API_KEY],
        ["Mistral (Free tier)", process.env.MISTRAL_API_KEY],
        ["Cohere (Free tier)", process.env.COHERE_API_KEY],
        ["OpenRouter (Free models)", process.env.OPENROUTER_API_KEY],
        ["Ollama (Local)", process.env.OLLAMA_BASE_URL],
        ["Sarvam", process.env.SARVAM_API_KEY],
        ["OpenAI", process.env.OPENAI_API_KEY],
        ["Anthropic", process.env.ANTHROPIC_API_KEY],
      ]
        .filter(([, val]) => Boolean(val && val.trim()))
        .map(([label]) => label as string);

      const savedKey = row?.model_api_key || process.env.AI_MODEL_API_KEY || "";
      modelIntegration = {
        modelProvider: row?.model_provider || process.env.AI_MODEL_PROVIDER || "",
        modelName: row?.model_name || process.env.AI_MODEL_NAME || "",
        modelBaseUrl: row?.model_base_url || process.env.AI_MODEL_BASE_URL || "",
        hasSavedKey: Boolean(savedKey.trim()),
        maskedKey: maskApiKey(savedKey),
        envConfiguredProviders: envProviders,
      };
    }

    return jsonOk({
      staff: {
        id: staff.staffId,
        username: staff.username,
        displayName: staff.displayName,
        roleName: staff.roleName,
        roleDisplayName: staff.roleDisplayName,
        permissions: Array.from(staff.permissions),
      },
      modelIntegration,
      ...snapshot,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
