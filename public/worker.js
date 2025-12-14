
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.2.0/dist/transformers.min.js';

// Skip local check to ensure we use valid remote models or chached ones
env.allowLocalModels = false;
env.useBrowserCache = true;

let mapperModel = null;
let cleanerModel = null;

const MAPPING_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
const CLEANING_MODEL_ID = 'Xenova/LaMini-Flan-T5-77M';

// Singleton loader
async function getMapperModel() {
    if (!mapperModel) {
        console.log('Loading mapping model...');
        // feature-extraction pipeline
        mapperModel = await pipeline('feature-extraction', MAPPING_MODEL_ID, {
            quantized: true,
        });
    }
    return mapperModel;
}

async function getCleanerModel() {
    if (!cleanerModel) {
        console.log('Loading cleaning model...');
        // text2text-generation pipeline
        cleanerModel = await pipeline('text2text-generation', CLEANING_MODEL_ID, {
            quantized: true,
        });
    }
    return cleanerModel;
}

// Cosine similarity
function cosineSimilarity(a, b) {
    let dotProduct = 0;
    let magnitudeA = 0;
    let magnitudeB = 0;
    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        magnitudeA += a[i] * a[i];
        magnitudeB += b[i] * b[i];
    }
    return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
}

const RULES = {
    "電話番号": {
        check: (val) => /^0\d{1,4}-?\d{1,4}-?\d{4}$/.test(val) || /^0\d{9,10}$/.test(val),
        instruction: "Normalize this phone number to half-width digits and remove hyphens. Output only the number.",
    },
    "顧客番号": {
        check: (val) => /^\d+$/.test(val),
        instruction: "Convert to half-width digits. Remove non-numeric characters. Output only the number.",
    },
    "メールアドレス": {
        check: (val) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(val),
        instruction: "Correct this email address. Convert to half-width and fix obvious typos. Output only the email.",
    },
    "性別": {
        check: (val) => /^(Male|Female|Other)$/i.test(val) || /^(男|女)$/.test(val),
        instruction: "Standardize gender to 'Male', 'Female', or 'Other'.",
    },
    "日付": {
        check: (val) => !isNaN(Date.parse(val)),
        instruction: "Convert date to YYYY/MM/DD format.",
    }
};

// Heuristic check helper
function checkValue(value, type) {
    // Map specific column names to generic types if needed, or use direct name match
    // Simple direct match for now
    if (RULES[type]) {
        return RULES[type].check(value);
    }
    // Default pass if no rule
    return true;
}

self.addEventListener('message', async (event) => {
    const { type, data, id } = event.data;

    try {
        if (type === 'init') {
            await getMapperModel();
            // We can load cleaner lazily or now
            self.postMessage({ type: 'status', status: 'ready', id });
        } else if (type === 'analyze_columns') {
            const { headers, targetColumns } = data;
            const model = await getMapperModel();

            // Embed headers and targets
            // output is a Tensor, we need to flatten/array it
            // For feature-extraction with a list, it might return a list of Tensors or a batched Tensor

            // We process one by one to be safe and simple
            const headerEmbeddings = [];
            for (const h of headers) {
                const out = await model(h, { pooling: 'mean', normalize: true });
                headerEmbeddings.push(out.data);
            }

            const targetEmbeddings = [];
            for (const t of targetColumns) {
                const out = await model(t, { pooling: 'mean', normalize: true });
                targetEmbeddings.push({ name: t, embedding: out.data });
            }



            // Keyword Heuristics for common English/Japanese headers
            const KEYWORD_MAP = {
                "電話番号": ["tel", "phone", "mobile", "cell", "電話"],
                "顧客番号": ["id", "user", "customer", "member", "no", "番号"],
                "顧客名": ["name", "customer", "full", "名前", "氏名"],
                "住所": ["address", "city", "pref", "住所"],
                "メールアドレス": ["email", "mail", "e-mail", "メール"],
                "性別": ["gender", "sex", "性別"],
                "生年月日": ["birth", "dob", "誕生日"],
                "LINE ID": ["line", "lineid"]
            };

            // Calculate all possible scores first
            const candidates = []; // { header: string, target: string, score: number }

            for (let i = 0; i < headers.length; i++) {
                const hStart = headers[i].toLowerCase();

                // 1. Keyword Matches
                for (const [target, keywords] of Object.entries(KEYWORD_MAP)) {
                    if (keywords.some(k => hStart.includes(k))) {
                        candidates.push({ header: headers[i], target: target, score: 0.95 });
                    }
                }

                // 2. AI Embedding Matches
                for (const target of targetEmbeddings) {
                    const score = cosineSimilarity(headerEmbeddings[i], target.embedding);
                    if (score > 0.4) {
                        candidates.push({ header: headers[i], target: target.name, score: score });
                    }
                }
            }

            // Sort by score descending (Greedy approach)
            candidates.sort((a, b) => b.score - a.score);

            const mapping = {};
            const usedHeaders = new Set();
            const usedTargets = new Set();

            for (const c of candidates) {
                if (!usedHeaders.has(c.header) && !usedTargets.has(c.target)) {
                    mapping[c.header] = { target: c.target, score: c.score };
                    usedHeaders.add(c.header);
                    usedTargets.add(c.target);
                }
            }

            self.postMessage({ type: 'analysis_result', result: mapping, id });

        } else if (type === 'audit_and_clean') {
            const { fullData, mapping, headers } = data;
            // fullData is array of arrays (including header? assume No, passed data slice)
            // Actually let's assume fullData does NOT contain header row here for simplicity

            const model = await getCleanerModel();
            const auditResults = [];

            // We only check rows that assume to be mapped
            // Identify index of columns that have rules
            const ruleIndices = {};
            headers.forEach((h, idx) => {
                const target = mapping[h]?.target;
                // Check if target has a rule (Direct match or category match)
                if (target && RULES[target]) {
                    ruleIndices[idx] = target;
                } else if (target && (target.includes("日") || target.includes("Date"))) {
                    ruleIndices[idx] = "日付"; // Fallback for date fields
                }
            });

            for (let r = 0; r < fullData.length; r++) {
                const row = fullData[r];
                const rowResult = { rowId: r, original: row, changes: [], isValid: true };

                for (const [colIdx, ruleType] of Object.entries(ruleIndices)) {
                    const val = row[colIdx];
                    if (!val) continue; // Skip empty?? or check empty?

                    if (!checkValue(val, ruleType)) {
                        rowResult.isValid = false;

                        // Try AI Correction
                        const instruction = RULES[ruleType].instruction;
                        const prompt = `Instruction: ${instruction}\nInput: ${val}`;

                        // Generate
                        const out = await model(prompt, { max_new_tokens: 32 });
                        const fixedVal = out[0].generated_text.trim();

                        rowResult.changes.push({
                            col: headers[colIdx],
                            original: val,
                            fixed: fixedVal,
                            rule: ruleType
                        });
                    }
                }

                // If there are changes, or if it was invalid
                if (!rowResult.isValid) {
                    auditResults.push(rowResult);
                    // Send incremental update to UI for "Streaming" feel
                    self.postMessage({ type: 'audit_progress', result: rowResult, id });
                }
            }

            self.postMessage({ type: 'audit_complete', results: auditResults, id });

        } else if (type === 'clean_data') {
            const { value, instruction } = data;
            const model = await getCleanerModel();

            const prompt = `Instruction: ${instruction}\nInput: ${value}`;
            const out = await model(prompt, { max_new_tokens: 64 });

            self.postMessage({ type: 'clean_result', result: out[0].generated_text, id });
        }
    } catch (error) {
        console.error("Worker error:", error);
        self.postMessage({ type: 'error', error: error.message, id });
    }
});
