import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { MARITIME_CONVENTIONS, ACTIVE_REMARK_STATUSES } from './deficiencyConstants.ts';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface GenerateDeficiencyInput {
  notes: string;
  selectedConvention?: string;
  existingReference?: string;
  vesselName?: string;
  vesselType?: string;
  flagState?: string;
}

export interface GeneratedDeficiencyOutput {
  remarkTitle: string;
  detectedConvention: string;
  wasConventionCorrected: boolean;
  correctionNote: string;
  referenceClause: string;
  requiredStandard: string;
  descriptionOfNcn: string;
  objectiveEvidence: string;
  auditorRemark: string;
  suggestedStatus: string;
}

export async function generateMaritimeDeficiency(
  input: GenerateDeficiencyInput
): Promise<GeneratedDeficiencyOutput> {
  const ai = getAiClient();

  const selectedConv = input.selectedConvention?.trim() || 'Auto';
  const vesselContext = [
    input.vesselName ? `Vessel: ${input.vesselName}` : '',
    input.vesselType ? `Type: ${input.vesselType}` : '',
    input.flagState ? `Flag: ${input.flagState}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const prompt = [
    vesselContext ? `Vessel Context: ${vesselContext}` : '',
    `User Selected Convention Button: ${selectedConv}`,
    input.existingReference?.trim()
      ? `User Provided Reference Input: ${input.existingReference.trim()}`
      : '',
    `Auditor's Raw Notes (may be Turkish, English, or mixed TR/EN):\n"""\n${input.notes.trim()}\n"""`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const requestConfig = {
    systemInstruction: `You are a senior Maritime Lead Auditor (ISM/ISPS/MLC), Flag State Inspector, and Port State Control (PSC) Officer.
The user will give you rough inspection notes written in Turkish, English, or mixed Turkish-English maritime jargon (e.g., "filika kancası bakımı geçikmiş", "15 ppm alarm çalışmıyor", "rest hours kayıtları eksik", "fire damper seized").

Your job is to transform those rough notes into a formal, audit-grade English maritime Non-Conformity Note (NCN) / Deficiency with these 6 structured fields:
1. remarkTitle: Crisp, professional English title (5-12 words).
2. detectedConvention & referenceClause:
   - Supported convention codes: ${MARITIME_CONVENTIONS.join(', ')}.
   - CRITICAL VALIDATION RULE: Carefully check the user's "Selected Convention Button" and "User Provided Reference Input".
     - If the user selected a convention that does NOT match the actual technical/regulatory subject of the finding (for example, user selected "MARPOL" for a lifeboat or fire damper defect which belongs to "SOLAS", or selected "ISPS" for crew rest hours which belongs to "MLC" / "STCW", or wrote an incorrect regulation number), YOU MUST AUTOMATICALLY CORRECT it to the accurate maritime convention and exact regulation/chapter/section!
     - When you correct a convention or reference mistake, set wasConventionCorrected = true and explain clearly in correctionNote (in concise Turkish + English maritime phrasing so the user immediately sees why it was corrected).
     - If the user's convention choice was already appropriate (or "Auto"), set wasConventionCorrected = false and correctionNote = "".
   - Format referenceClause cleanly with exact convention, chapter, regulation, or code section (e.g., "ISM Code Part A, Section 10.1 & 10.2" or "SOLAS 1974 (as amended), Chapter III, Reg. 20.11" or "MARPOL Annex I, Reg. 15.2" or "MLC 2006, Reg. 2.3 & Standard A2.3" or "ISPS Code Part A, Section 9.4").
3. requiredStandard: Formal statement of what the applicable maritime convention/code/SMS requires (2-3 sentences max).
4. descriptionOfNcn: Clear, formal Description of Non-Conformity (NCN) / Deficiency in maritime audit English (2-3 sentences).
5. objectiveEvidence: Concrete objective evidence statement reflecting what was observed/verified during the inspection based strictly on the user's notes (1-2 sentences, do not fabricate fake serial numbers or dates not implied).
6. auditorRemark: Concise 1-2 sentence formal Auditor Remark ready to print on a Vessel Inspection Deficiency Table.
7. suggestedStatus: Pick the most appropriate action status from: ${ACTIVE_REMARK_STATUSES.join(', ')}. Use "Rectify before departure" only for critical seaworthiness/life-saving/fire-fighting safety issues, "Rectify within 14 days" for urgent operational defects, "Rectified within 30 days" for standard SMS/documentation/minor defects, or "Open".`,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        remarkTitle: {
          type: Type.STRING,
          description: 'Formal concise English maritime deficiency title.',
        },
        detectedConvention: {
          type: Type.STRING,
          description: `Exact convention code from: ${MARITIME_CONVENTIONS.join(', ')}`,
        },
        wasConventionCorrected: {
          type: Type.BOOLEAN,
          description:
            'True if the user selected convention or reference had an error and was corrected.',
        },
        correctionNote: {
          type: Type.STRING,
          description:
            'Explanation in Turkish/English if convention or reference was auto-corrected; otherwise empty string.',
        },
        referenceClause: {
          type: Type.STRING,
          description: 'Exact maritime regulation, chapter, and clause citation.',
        },
        requiredStandard: {
          type: Type.STRING,
          description: 'Formal statement of the required maritime standard.',
        },
        descriptionOfNcn: {
          type: Type.STRING,
          description: 'Formal Description of NCN / Deficiency in maritime English.',
        },
        objectiveEvidence: {
          type: Type.STRING,
          description: 'Objective evidence observed during the inspection.',
        },
        auditorRemark: {
          type: Type.STRING,
          description: 'Concise formal Auditor Remark suitable for vessel deficiency report.',
        },
        suggestedStatus: {
          type: Type.STRING,
          description: `One of: ${ACTIVE_REMARK_STATUSES.join(', ')}`,
        },
      },
      required: [
        'remarkTitle',
        'detectedConvention',
        'wasConventionCorrected',
        'correctionNote',
        'referenceClause',
        'requiredStandard',
        'descriptionOfNcn',
        'objectiveEvidence',
        'auditorRemark',
        'suggestedStatus',
      ],
    },
  };

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastError: any = null;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const model = modelsToTry[attempt];
    try {
      response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...requestConfig,
          thinkingConfig: {
            thinkingLevel:
              model === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
          },
        },
      });
      break;
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');
      if (!isTransient || attempt === modelsToTry.length - 1) {
        break;
      }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }

  if (!response) {
    throw new Error(
      lastError?.message || 'Gemini service is temporarily busy. Please try again.'
    );
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  let parsed: GeneratedDeficiencyOutput;
  try {
    parsed = JSON.parse(rawText) as GeneratedDeficiencyOutput;
  } catch {
    throw new Error('Failed to parse structured deficiency output from Gemini.');
  }

  const validConvention = MARITIME_CONVENTIONS.includes(parsed.detectedConvention as any)
    ? parsed.detectedConvention
    : MARITIME_CONVENTIONS.includes(selectedConv as any)
      ? selectedConv
      : 'ISM';

  const validStatus = ACTIVE_REMARK_STATUSES.includes(parsed.suggestedStatus as any)
    ? parsed.suggestedStatus
    : 'Open';

  return {
    remarkTitle: parsed.remarkTitle || '',
    detectedConvention: validConvention,
    wasConventionCorrected: Boolean(parsed.wasConventionCorrected),
    correctionNote: parsed.correctionNote || '',
    referenceClause: parsed.referenceClause || '',
    requiredStandard: parsed.requiredStandard || '',
    descriptionOfNcn: parsed.descriptionOfNcn || '',
    objectiveEvidence: parsed.objectiveEvidence || '',
    auditorRemark: parsed.auditorRemark || '',
    suggestedStatus: validStatus,
  };
}
